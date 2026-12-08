-- Run in Supabase SQL Editor. Do not create any public data access policies.
create table if not exists public.mastering_submissions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  artist text not null,
  track text not null,
  email text not null,
  notes text not null default '',
  reference_link text not null default '',
  direction text not null default 'Your judgment',
  source_type text not null check(source_type in ('upload','link')),
  source_url text,
  storage_path text,
  original_filename text,
  file_size bigint,
  status text not null default 'Received' check(status in ('Awaiting upload','Received','In progress','Needs info','Ready','Delivered','On hold')),
  paid boolean not null default false,
  due_date date,
  delivered_at timestamptz,
  internal_notes text not null default '',
  upload_key uuid,
  constraint source_exclusive check ((source_type='upload' and storage_path is not null) or (source_type='link' and source_url is not null))
);
alter table public.mastering_submissions enable row level security;
-- No anonymous SELECT/INSERT/UPDATE policies. Only the backend service key may access this table.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('mastering-uploads','mastering-uploads',false,1073741824,null)
on conflict (id) do update set public = false;
