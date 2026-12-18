-- Lets a resolver delete an evidence object that never got its resolution_evidence row
-- (upload succeeded, add_resolution_evidence failed). Recorded evidence stays immutable.

create function public.evidence_path_orphaned(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.evidence_path_writable(p_name)
    and not exists (select 1 from public.resolution_evidence e where e.storage_path = p_name);
$$;

revoke execute on function public.evidence_path_orphaned(text) from public, anon;
grant execute on function public.evidence_path_orphaned(text) to authenticated;

create policy evidence_delete_orphan on storage.objects for delete to authenticated
  using (bucket_id = 'evidence' and public.evidence_path_orphaned(name));
