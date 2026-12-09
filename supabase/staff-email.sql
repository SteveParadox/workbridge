-- Run once AFTER supabase/application-email.sql, before merging/deploying the staff notification code.
-- Repeatable: existing application states and provider IDs remain unchanged.
begin;
set local lock_timeout = '5s';
-- Prevent an insertion race while changing the trigger and backfilling missed staff requests.
lock table public.workbridge_submissions in share row exclusive mode;
create or replace function public.workbridge_enqueue_application_email()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.kind in ('application','staff') then
    insert into public.workbridge_application_email(submission_id) values(new.id) on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.workbridge_enqueue_application_email() from public, anon, authenticated;
grant execute on function public.workbridge_enqueue_application_email() to service_role;
-- Reattach the trigger even if a prior manual setup omitted it.
drop trigger if exists workbridge_application_email_enqueue on public.workbridge_submissions;
create trigger workbridge_application_email_enqueue after insert on public.workbridge_submissions
for each row execute function public.workbridge_enqueue_application_email();
-- Queue previously missed staff requests for manual administrator recovery only.
insert into public.workbridge_application_email(submission_id)
select id from public.workbridge_submissions where kind='staff' and status in ('new','reviewing')
on conflict do nothing;

create or replace function public.workbridge_claim_staff_email(p_id uuid,p_config_hash text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare r public.workbridge_application_email%rowtype; t timestamptz; v_details jsonb; v_token uuid;
begin
  if p_id is null or p_config_hash is null or p_config_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_claim'; end if;
  if not exists (select 1 from public.workbridge_submissions where id=p_id and kind='staff') then return jsonb_build_object('state','missing'); end if;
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
  select details into v_details from public.workbridge_submissions where id=p_id and kind='staff';
  if not found then return jsonb_build_object('state','missing'); end if;
  v_token := gen_random_uuid();
  update public.workbridge_application_email set state='sending',attempts=r.attempts+1,
    first_attempt_at=coalesce(r.first_attempt_at,t),config_hash=p_config_hash,claim_token=v_token,
    lease_until=t+interval '60 seconds',updated_at=t where submission_id=p_id;
  return jsonb_build_object('state','claimed','token',v_token,'attempts',r.attempts+1,'details',v_details);
end;
$$;

create or replace function public.workbridge_claim_application_email(p_id uuid,p_config_hash text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare r public.workbridge_application_email%rowtype; t timestamptz; v_details jsonb; v_token uuid;
begin
  if p_id is null or p_config_hash is null or p_config_hash !~ '^[0-9a-f]{64}$' then raise exception 'invalid_claim'; end if;
  if not exists (select 1 from public.workbridge_submissions where id=p_id and kind='application') then return jsonb_build_object('state','missing'); end if;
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

revoke all on function public.workbridge_claim_application_email(uuid,text) from public, anon, authenticated;
grant execute on function public.workbridge_claim_application_email(uuid,text) to service_role;
revoke all on function public.workbridge_claim_staff_email(uuid,text) from public, anon, authenticated;
grant execute on function public.workbridge_claim_staff_email(uuid,text) to service_role;
commit;
notify pgrst,'reload schema';
