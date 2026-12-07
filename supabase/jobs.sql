-- Run after supabase/workbridge.sql. Safe to rerun.
begin;
create table if not exists public.workbridge_jobs (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(title) between 1 and 150),
  employer text not null default '' check (length(employer) <= 150),
  location text not null default '' check (length(location) <= 150),
  employment_type text not null check (employment_type in ('Full-time','Part-time','Contract','Temporary','Internship')),
  salary text not null default '' check (length(salary) <= 120),
  description text not null default '' check (length(description) <= 8000),
  requirements text not null default '' check (length(requirements) <= 5000),
  deadline date,
  status text not null default 'draft' check (status in ('draft','published','closed')),
  created_at timestamptz not null default now(),
  published_at timestamptz,
  version integer not null default 1,
  check (status <> 'published' or (length(btrim(location)) > 0 and length(btrim(description)) > 0 and published_at is not null))
);
alter table public.workbridge_jobs enable row level security;
revoke all on public.workbridge_jobs from public, anon, authenticated;
grant select, insert, update on public.workbridge_jobs to service_role;
create index if not exists workbridge_jobs_public on public.workbridge_jobs (status,published_at desc,id desc);
create index if not exists workbridge_jobs_created on public.workbridge_jobs (created_at desc,id desc);

create or replace function public.workbridge_job_revision()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.version := old.version + 1;
    new.created_at := old.created_at;
    new.published_at := old.published_at;
  else
    new.version := 1;
    new.created_at := now();
    new.published_at := null;
  end if;
  if new.status = 'published' then
    if new.deadline is not null and new.deadline < (now() at time zone 'Africa/Lagos')::date then
      raise exception 'job_expired';
    end if;
    if new.published_at is null then new.published_at := now(); end if;
  end if;
  return new;
end;
$$;
drop trigger if exists workbridge_job_revision on public.workbridge_jobs;
create trigger workbridge_job_revision before insert or update on public.workbridge_jobs
for each row execute function public.workbridge_job_revision();

-- Validate availability atomically with the existing submission RPC. Row lock
-- serializes applications against job edits/closure; persist the actual title.
create or replace function public.workbridge_link_job()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_title text;
  v_job text := new.details->>'jobId';
begin
  if v_job is null then return new; end if;
  if new.kind <> 'application' or v_job !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'job_unavailable';
  end if;
  select title into v_title from public.workbridge_jobs
    where id = v_job::uuid and status = 'published'
    and (deadline is null or deadline >= (now() at time zone 'Africa/Lagos')::date)
    for share;
  if not found then raise exception 'job_unavailable'; end if;
  new.details := jsonb_set(new.details, '{position}', to_jsonb(v_title), true);
  return new;
end;
$$;
drop trigger if exists workbridge_link_job on public.workbridge_submissions;
create trigger workbridge_link_job before insert on public.workbridge_submissions
for each row execute function public.workbridge_link_job();
commit;
