-- Run once on a new Supabase demo project.
create table public.admin_users (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.admin_users enable row level security;
create policy "Read own admin membership" on public.admin_users for select to authenticated using (user_id = auth.uid());

create table public.content (
  id text primary key,
  kind text not null check (kind in ('home','recordings','events','articles','links','filters')),
  published boolean not null default false,
  payload jsonb not null check (jsonb_typeof(payload) = 'object')
);
create index content_kind_published_idx on public.content (kind, published);
alter table public.content enable row level security;
create policy "Read published content" on public.content for select to anon, authenticated using (published);
create policy "Manage content as CTLC admin" on public.content for all to authenticated
using (exists (select 1 from public.admin_users where user_id = auth.uid()))
with check (exists (select 1 from public.admin_users where user_id = auth.uid()));
grant select on public.content to anon, authenticated;
grant insert, update, delete on public.content to authenticated;
grant select on public.admin_users to authenticated;

insert into storage.buckets (id,name,public,allowed_mime_types,file_size_limit)
values ('recordings','recordings',true,array['audio/*'],52428800);
create policy "Upload recordings as CTLC admin" on storage.objects for insert to authenticated
with check (bucket_id = 'recordings' and exists (select 1 from public.admin_users where user_id = auth.uid()));
create policy "Read own CTLC uploads" on storage.objects for select to authenticated using (bucket_id='recordings' and owner_id=auth.uid()::text and exists(select 1 from public.admin_users where user_id=auth.uid()));
create policy "Remove own unused CTLC uploads" on storage.objects for delete to authenticated using (bucket_id='recordings' and owner_id=auth.uid()::text and exists(select 1 from public.admin_users where user_id=auth.uid()) and not exists(select 1 from public.content c where c.kind='recordings' and right(c.payload->>'audio',length(storage.objects.name)+1)='/'||storage.objects.name));
