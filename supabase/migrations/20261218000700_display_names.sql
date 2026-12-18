-- Human-facing display names are non-unique; usernames remain unique internal identifiers.
-- The migration runs in one transaction: block concurrent legacy-trigger inserts from the backfill
-- through SET NOT NULL and the trigger replacement. The lock is released at commit.
lock table public.profiles in access exclusive mode;

-- Backfill existing profiles deterministically before tightening the constraint.
update public.profiles
set display_name = left(
  coalesce(
    nullif(regexp_replace(display_name, '^[[:space:]]+|[[:space:]]+$', '', 'g'), ''),
    username
  ),
  60
)
where display_name is null
   or display_name !~ '[^[:space:]]'
   or display_name ~ '^[[:space:]]|[[:space:]]$';

alter table public.profiles
  alter column display_name set not null,
  add constraint profiles_display_name_nonblank check (
    char_length(display_name) between 1 and 60 and display_name ~ '[^[:space:]]'
  );

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_base text;
  v_username text;
  v_display_name text;
  v_requested text := lower(coalesce(new.raw_user_meta_data ->> 'username', ''));
begin
  if v_requested ~ '^[a-z0-9_]{3,24}$'
     and not exists (select 1 from public.profiles p where p.username = v_requested) then
    v_username := v_requested;
  else
    v_base := left(regexp_replace(lower(split_part(coalesce(new.email, ''), '@', 1)), '[^a-z0-9_]', '', 'g'), 18);
    if char_length(v_base) < 3 then
      v_base := 'player';
    end if;
    v_username := v_base;
    while exists (select 1 from public.profiles p where p.username = v_username) loop
      v_username := v_base || '_' || lpad((floor(random() * 10000))::int::text, 4, '0');
    end loop;
  end if;

  -- Preserve human capitalization and inner spaces. Older clients may send username/full_name.
  v_display_name := left(regexp_replace(coalesce(
    new.raw_user_meta_data ->> 'display_name',
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'username',
    ''
  ), '^[[:space:]]+|[[:space:]]+$', '', 'g'), 60);
  if v_display_name !~ '[^[:space:]]' then
    v_display_name := v_username;
  end if;

  -- The exists-check above can race a concurrent signup; on collision retry with a fresh suffix.
  for attempt in 1 .. 5 loop
    begin
      insert into public.profiles (id, username, display_name)
      values (new.id, v_username, v_display_name);
      return new;
    exception when unique_violation then
      v_username := left(coalesce(v_base, v_username), 18) || '_' || lpad((floor(random() * 10000))::int::text, 4, '0');
    end;
  end loop;
  raise exception 'could not allocate a username' using errcode = 'JM500';
end;
$$;

create or replace function public.invite_preview(p_code text)
returns table (jolly_name text, inviter text, member_count integer, is_valid boolean, already_member boolean)
language sql stable security definer set search_path = '' as $$
  select j.name,
         coalesce(nullif(btrim(p.display_name), ''), p.username),
         (select count(*)::int from public.memberships m where m.jolly_id = j.id),
         (i.revoked_at is null
           and (i.expires_at is null or i.expires_at > now())
           and (i.max_uses is null or i.use_count < i.max_uses)
           and (select count(*) from public.memberships m where m.jolly_id = j.id) < j.member_cap),
         exists (select 1 from public.memberships m where m.jolly_id = j.id and m.user_id = (select auth.uid()))
  from public.invites i
  join public.jollies j on j.id = i.jolly_id
  join public.profiles p on p.id = i.created_by
  where i.code = lower(btrim(p_code));
$$;
