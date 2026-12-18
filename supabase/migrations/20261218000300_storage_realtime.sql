-- Resolution evidence bucket + Realtime publication.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'evidence', 'evidence', false, 10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf', 'text/plain']
)
on conflict (id) do nothing;

-- Object names are "<jolly_id>/<market_id>/<file>". Parsed defensively: a malformed name is simply denied.
create function public.evidence_path_readable(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_jolly text := split_part(p_name, '/', 1);
begin
  if v_jolly !~ '^[0-9a-f-]{36}$' then
    return false;
  end if;
  return public.is_member(v_jolly::uuid);
end;
$$;

create function public.evidence_path_writable(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  v_jolly text := split_part(p_name, '/', 1);
  v_market text := split_part(p_name, '/', 2);
begin
  if v_jolly !~ '^[0-9a-f-]{36}$' or v_market !~ '^[0-9a-f-]{36}$' or split_part(p_name, '/', 3) = '' then
    return false;
  end if;
  return exists (
    select 1 from public.markets mk
    where mk.id = v_market::uuid and mk.jolly_id = v_jolly::uuid and mk.status = 'open'
  ) and public.can_resolve_market(v_market::uuid);
end;
$$;

revoke execute on function public.evidence_path_readable(text), public.evidence_path_writable(text) from public, anon;
grant execute on function public.evidence_path_readable(text), public.evidence_path_writable(text) to authenticated;

create policy evidence_read on storage.objects for select to authenticated
  using (bucket_id = 'evidence' and public.evidence_path_readable(name));

create policy evidence_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'evidence' and public.evidence_path_writable(name));

-- Realtime: clients subscribe per Jolly (filter jolly_id=eq.<id>); RLS still applies.
alter publication supabase_realtime add table
  public.markets, public.outcomes, public.trades, public.positions, public.accounts,
  public.memberships, public.resolutions;
