-- Run after workbridge.sql and before deploying the email notification code.
begin;
create table if not exists public.workbridge_application_email (
  submission_id uuid primary key references public.workbridge_submissions(id) on delete cascade,
  state text not null default 'pending' check (state in ('pending','sending','retry','accepted','review')),
  attempts integer not null default 0 check (attempts between 0 and 5),
  first_attempt_at timestamptz,
  next_attempt_at timestamptz not null default now(),
  lease_until timestamptz,
  claim_token uuid,
  config_hash text,
  reason text,
  provider_id text,
  updated_at timestamptz not null default now()
);
alter table public.workbridge_application_email enable row level security;
revoke all on public.workbridge_application_email from public, anon, authenticated;
grant select, insert, update, delete on public.workbridge_application_email to service_role;

create or replace function public.workbridge_enqueue_application_email()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.kind = 'application' then
    insert into public.workbridge_application_email(submission_id) values(new.id) on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.workbridge_enqueue_application_email() from public, anon, authenticated;
grant execute on function public.workbridge_enqueue_application_email() to service_role;
drop trigger if exists workbridge_application_email_enqueue on public.workbridge_submissions;
create trigger workbridge_application_email_enqueue after insert on public.workbridge_submissions
for each row execute function public.workbridge_enqueue_application_email();

-- One owner per submission. Expired leases can be reclaimed, but never
-- automatically re-send beyond Resend's 24-hour idempotency horizon.
create or replace function public.workbridge_claim_application_email(p_id uuid,p_config_hash text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare r public.workbridge_application_email%rowtype; t timestamptz; v_details jsonb; v_token uuid;
begin
  if p_id is null or p_config_hash is null or p_config_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_claim'; end if;
  select * into r from public.workbridge_application_email where submission_id=p_id for update;
  if not found then return jsonb_build_object('state','missing'); end if;
  t := clock_timestamp();
  if r.state in ('accepted','review') then return jsonb_build_object('state',r.state); end if;
  if r.state='sending' and r.lease_until > t then return jsonb_build_object('state','busy'); end if;
  if r.attempts >= 5 or (r.first_attempt_at is not null and r.first_attempt_at <= t-interval '23 hours')
     or (r.config_hash is not null and r.config_hash <> p_config_hash) then
    update public.workbridge_application_email set state='review',reason='retry-safety-limit',claim_token=null,lease_until=null,updated_at=t where submission_id=p_id;
    return jsonb_build_object('state','review');
  end if;
  if r.next_attempt_at > t then return jsonb_build_object('state','busy'); end if;
  select details into v_details from public.workbridge_submissions where id=p_id and kind='application';
  if not found then return jsonb_build_object('state','missing'); end if;
  v_token := gen_random_uuid();
  update public.workbridge_application_email set state='sending',attempts=r.attempts+1,
    first_attempt_at=coalesce(r.first_attempt_at,t),config_hash=p_config_hash,claim_token=v_token,
    lease_until=t+interval '60 seconds',updated_at=t where submission_id=p_id;
  return jsonb_build_object('state','claimed','token',v_token,'attempts',r.attempts+1,'details',v_details);
end;
$$;

create or replace function public.workbridge_finish_application_email(
  p_id uuid,p_token uuid,p_state text,p_reason text,p_provider_id text,p_delay integer
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare t timestamptz := clock_timestamp();
begin
  if p_id is null or p_token is null or p_state is null or p_state not in ('accepted','retry','review')
    or p_delay is null or p_delay not between 60 and 82800
    or (p_reason is not null and p_reason !~ '^[a-z0-9-]{1,80}$')
    or (p_state='accepted' and (p_provider_id is null or p_provider_id !~ '^[A-Za-z0-9_-]{1,128}$'))
    or (p_state<>'accepted' and p_provider_id is not null) then raise exception 'invalid_completion'; end if;
  update public.workbridge_application_email set state=case when p_state='retry' and attempts>=5 then 'review' else p_state end,
    reason=p_reason,provider_id=p_provider_id,next_attempt_at=t+make_interval(secs=>p_delay),
    claim_token=null,lease_until=null,updated_at=t
    where submission_id=p_id and state='sending' and claim_token=p_token;
  return found;
end;
$$;
revoke all on function public.workbridge_claim_application_email(uuid,text) from public, anon, authenticated;
revoke all on function public.workbridge_finish_application_email(uuid,uuid,text,text,text,integer) from public, anon, authenticated;
grant execute on function public.workbridge_claim_application_email(uuid,text) to service_role;
grant execute on function public.workbridge_finish_application_email(uuid,uuid,text,text,text,integer) to service_role;
commit;
notify pgrst,'reload schema';
