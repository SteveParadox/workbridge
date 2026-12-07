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
    if new.deadline is not null and new.deadline < (clock_timestamp() at time zone 'Africa/Lagos')::date then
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
  v_record public.workbridge_jobs%rowtype;
  v_job text := new.details->>'jobId';
begin
  if v_job is null then return new; end if;
  if new.kind <> 'application' or v_job !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'job_unavailable';
  end if;
  -- Acquire the job lock after the submission quota locks, including on old callers.
  select j.* into v_record from public.workbridge_jobs j where j.id=v_job::uuid for share;
  if not found or v_record.status <> 'published' or
     (v_record.deadline is not null and v_record.deadline < (clock_timestamp() at time zone 'Africa/Lagos')::date) then
    raise exception 'job_unavailable';
  end if;
  if v_record.version::text is distinct from new.details->>'jobVersion' then raise exception 'job_changed'; end if;
  new.details := jsonb_set(new.details, '{position}', to_jsonb(v_record.title), true);
  return new;
end;
$$;
drop trigger if exists workbridge_link_job on public.workbridge_submissions;
create trigger workbridge_link_job before insert on public.workbridge_submissions
for each row execute function public.workbridge_link_job();

-- Persist the most recent mutation identifier for safe retry after a lost response.
alter table public.workbridge_jobs add column if not exists last_operation uuid;

create or replace function public.workbridge_save_job(
  p_id uuid, p_version integer, p_operation uuid, p_input jsonb, p_status text
) returns table(id uuid, version integer, status text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := coalesce(p_id,p_operation);
  v_job public.workbridge_jobs%rowtype;
begin
  if p_operation is null or p_status is null or p_status not in ('draft','published','closed') then
    raise exception 'invalid_job';
  end if;
  -- The new job ID is the operation UUID, so simultaneous retries serialize.
  perform pg_advisory_xact_lock(hashtextextended(v_id::text, 0));
  select j.* into v_job from public.workbridge_jobs j where j.id = v_id for update;
  if found then
    if v_job.last_operation = p_operation then
      if v_job.status <> p_status or
        jsonb_build_object('title',v_job.title,'employer',v_job.employer,'location',v_job.location,
          'employment_type',v_job.employment_type,'salary',v_job.salary,'description',v_job.description,
          'requirements',v_job.requirements,'deadline',coalesce(to_char(v_job.deadline,'YYYY-MM-DD'),'')) <> p_input
      then raise exception 'job_conflict'; end if;
      return query select v_job.id,v_job.version,v_job.status;
      return;
    end if;
    if p_id is null or v_job.version is distinct from p_version then raise exception 'job_conflict'; end if;
    update public.workbridge_jobs j set title=p_input->>'title', employer=p_input->>'employer',
      location=p_input->>'location', employment_type=p_input->>'employment_type', salary=p_input->>'salary',
      description=p_input->>'description', requirements=p_input->>'requirements',
      deadline=nullif(p_input->>'deadline','')::date, status=p_status,last_operation=p_operation
      where j.id=v_id returning j.* into v_job;
  else
    if p_id is not null or p_version is not null or p_status='closed' then raise exception 'job_conflict'; end if;
    insert into public.workbridge_jobs as j (id,title,employer,location,employment_type,salary,description,requirements,deadline,status,last_operation)
    values(v_id,p_input->>'title',p_input->>'employer',p_input->>'location',p_input->>'employment_type',
      p_input->>'salary',p_input->>'description',p_input->>'requirements',nullif(p_input->>'deadline','')::date,p_status,p_operation)
    returning j.* into v_job;
  end if;
  return query select v_job.id,v_job.version,v_job.status;
end;
$$;
revoke all on function public.workbridge_save_job(uuid,integer,uuid,jsonb,text) from public, anon, authenticated;
grant execute on function public.workbridge_save_job(uuid,integer,uuid,jsonb,text) to service_role;

-- A separate RPC deliberately fails closed if the job migration is missing.
-- Lock and validate the exact version viewed by the applicant before inserting.
create or replace function public.workbridge_submit_job(
  p_kind text, p_details jsonb, p_cv_name text, p_cv_mime text, p_cv_data text, p_bucket text
) returns uuid language plpgsql security invoker set search_path = '' as $$
begin
  if p_kind is distinct from 'application' or coalesce(p_details->>'jobId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'job_unavailable';
  end if;
  -- Keep the quota -> job lock order in the existing RPC and insert trigger.
  return public.workbridge_submit(p_kind,p_details,p_cv_name,p_cv_mime,p_cv_data,p_bucket);
end;
$$;
revoke all on function public.workbridge_submit_job(text,jsonb,text,text,text,text) from public, anon, authenticated;
grant execute on function public.workbridge_submit_job(text,jsonb,text,text,text,text) to service_role;
create index if not exists workbridge_submissions_job on public.workbridge_submissions ((details->>'jobId'),created_at desc,id desc) where kind='application';
commit;
notify pgrst, 'reload schema';
