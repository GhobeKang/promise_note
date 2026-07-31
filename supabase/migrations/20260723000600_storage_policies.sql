insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('promise-evidence','promise-evidence',false,6291456,array['image/jpeg']::text[])
on conflict (id) do update set name=excluded.name, public=excluded.public, file_size_limit=excluded.file_size_limit, allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "promise evidence owner insert" on storage.objects;
create policy "promise evidence owner insert" on storage.objects for insert to authenticated with check (
 bucket_id='promise-evidence' and owner_id=(select auth.uid()::text)
 and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')
 and lower(coalesce(metadata->>'mimetype',''))='image/jpeg'
 and (metadata->>'size')::bigint <= 6291456
 and exists (select 1 from app_private.execution_evidence e where e.user_id::text=(select auth.uid()::text) and e.object_path=storage.objects.name and e.status in ('pending_upload','linked') and split_part(storage.objects.name,'/',2)=e.execution_id::text)
);
drop policy if exists "promise evidence owner select" on storage.objects;
create policy "promise evidence owner select" on storage.objects for select to authenticated using (
 bucket_id='promise-evidence' and owner_id=(select auth.uid()::text)
 and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')
 and exists (select 1 from app_private.execution_evidence e where e.user_id::text=(select auth.uid()::text) and e.object_path=storage.objects.name and e.status in ('pending_upload','linked') and split_part(storage.objects.name,'/',2)=e.execution_id::text)
);
