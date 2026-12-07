-- Run in the SQL editor of the dedicated WorkBridge Supabase project.
create table if not exists public.workbridge_submissions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('application','staff','inquiry')),
  status text not null default 'new' check (status in ('new','reviewing','closed')),
  created_at timestamptz not null default now(),
  details jsonb not null check (jsonb_typeof(details) = 'object' and octet_length(details::text) <= 16000),
  cv_name text,
  cv_mime text,
  cv_data text check (length(cv_data) <= 2796204),
  check ((kind = 'application' and cv_name is not null and cv_mime is not null and cv_data is not null)
      or (kind <> 'application' and cv_name is null and cv_mime is null and cv_data is null))
);
create index if not exists workbridge_submissions_created on public.workbridge_submissions (created_at desc, id desc);
alter table public.workbridge_submissions enable row level security;
revoke all on public.workbridge_submissions from public, anon, authenticated;
grant select, insert, update, delete on public.workbridge_submissions to service_role;

create table if not exists public.workbridge_rate (
  bucket text not null,
  hour_start timestamptz not null,
  hits integer not null,
  primary key (bucket, hour_start)
);
alter table public.workbridge_rate enable row level security;
revoke all on public.workbridge_rate from public, anon, authenticated;
grant select, insert, update, delete on public.workbridge_rate to service_role;

create or replace function public.workbridge_submit(
  p_kind text, p_details jsonb, p_cv_name text, p_cv_mime text, p_cv_data text, p_bucket text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_hour timestamptz := date_trunc('hour', now());
  v_hits integer;
  v_id uuid;
begin
  if p_bucket !~ '^[0-9a-f]{64}$' then raise exception 'invalid_bucket'; end if;
  -- Global and per-client quotas are updated transactionally with the submission.
  insert into public.workbridge_rate as r (bucket, hour_start, hits)
  values ('global', v_hour, 1)
  on conflict (bucket, hour_start) do update set hits = r.hits + 1
  returning hits into v_hits;
  if v_hits > 200 then raise exception 'rate_limited'; end if;
  insert into public.workbridge_rate as r (bucket, hour_start, hits)
  values (p_bucket, v_hour, 1)
  on conflict (bucket, hour_start) do update set hits = r.hits + 1
  returning hits into v_hits;
  if v_hits > 10 then raise exception 'rate_limited'; end if;
  insert into public.workbridge_submissions (kind,details,cv_name,cv_mime,cv_data)
  values (p_kind,p_details,p_cv_name,p_cv_mime,p_cv_data) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.workbridge_submit(text,jsonb,text,text,text,text) from public, anon, authenticated;
grant execute on function public.workbridge_submit(text,jsonb,text,text,text,text) to service_role;
