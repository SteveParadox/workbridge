-- Run only in a disposable migrated Supabase database. All writes roll back.
begin;
do $$
declare
  a uuid; b uuid; c uuid; d uuid; s uuid; token1 uuid; token2 uuid; claim jsonb;
  h text := repeat('a',64); h2 text := repeat('b',64);
begin
  insert into public.workbridge_submissions(kind,details,cv_name,cv_mime,cv_data)
  values('application','{"fullName":"Synthetic applicant","position":"Test"}','test.pdf','application/pdf','JVBERg==') returning id into a;
  insert into public.workbridge_submissions(kind,details) values('inquiry','{}') returning id into s;
  if not exists(select 1 from public.workbridge_application_email where submission_id=a and state='pending') then raise exception 'application not enqueued'; end if;
  if exists(select 1 from public.workbridge_application_email where submission_id=s) then raise exception 'non-application enqueued'; end if;
  claim:=public.workbridge_claim_application_email(a,h);
  if claim->>'state' is distinct from 'claimed' or (claim->>'attempts')::integer is distinct from 1 then raise exception 'initial claim failed'; end if;
  token1:=(claim->>'token')::uuid;
  if public.workbridge_claim_application_email(a,h)->>'state' is distinct from 'busy' then raise exception 'concurrent claim admitted'; end if;
  if public.workbridge_finish_application_email(a,gen_random_uuid(),'accepted',null,'fake',60) then raise exception 'wrong owner finalized'; end if;
  if not public.workbridge_finish_application_email(a,token1,'retry','provider-http-429',null,180) then raise exception 'retry completion failed'; end if;
  if public.workbridge_claim_application_email(a,h)->>'state' is distinct from 'busy' then raise exception 'cooldown ignored'; end if;
  update public.workbridge_application_email set next_attempt_at=now()-interval '1 minute' where submission_id=a;
  claim:=public.workbridge_claim_application_email(a,h); token2:=(claim->>'token')::uuid;
  if claim->>'state' is distinct from 'claimed' or token2=token1 then raise exception 'retry claim failed'; end if;
  if public.workbridge_finish_application_email(a,token1,'accepted',null,'fake',60) then raise exception 'stale claim finalized'; end if;
  if not public.workbridge_finish_application_email(a,token2,'accepted',null,'provider-id',60) then raise exception 'acceptance failed'; end if;
  if public.workbridge_claim_application_email(a,h)->>'state' is distinct from 'accepted' then raise exception 'accepted notification repeated'; end if;
  insert into public.workbridge_submissions(kind,details,cv_name,cv_mime,cv_data) values('application','{}','b.pdf','application/pdf','JVBERg==') returning id into b;
  claim:=public.workbridge_claim_application_email(b,h); token1:=(claim->>'token')::uuid;
  update public.workbridge_application_email set lease_until=now()-interval '1 minute' where submission_id=b;
  claim:=public.workbridge_claim_application_email(b,h); token2:=(claim->>'token')::uuid;
  if claim->>'state' is distinct from 'claimed' or token1=token2 then raise exception 'expired lease not reclaimed'; end if;
  if public.workbridge_finish_application_email(b,token1,'accepted',null,'late',60) then raise exception 'expired owner finalized newer lease'; end if;
  update public.workbridge_application_email set lease_until=now()-interval '1 minute',first_attempt_at=now()-interval '23 hours 1 minute' where submission_id=b;
  if public.workbridge_claim_application_email(b,h)->>'state' is distinct from 'review' then raise exception 'unsafe retry horizon'; end if;
  insert into public.workbridge_submissions(kind,details,cv_name,cv_mime,cv_data) values('application','{}','c.pdf','application/pdf','JVBERg==') returning id into c;
  claim:=public.workbridge_claim_application_email(c,h); token1:=(claim->>'token')::uuid;
  if not public.workbridge_finish_application_email(c,token1,'retry','provider-http-503',null,60) then raise exception 'retry completion failed'; end if;
  if public.workbridge_claim_application_email(c,h2)->>'state' is distinct from 'review' then raise exception 'changed configuration allowed retry'; end if;
  insert into public.workbridge_submissions(kind,details,cv_name,cv_mime,cv_data) values('application','{}','d.pdf','application/pdf','JVBERg==') returning id into d;
  update public.workbridge_application_email set attempts=4,first_attempt_at=now(),config_hash=h where submission_id=d;
  claim:=public.workbridge_claim_application_email(d,h); token1:=(claim->>'token')::uuid;
  if (claim->>'attempts')::integer is distinct from 5 then raise exception 'final attempt not admitted'; end if;
  if not public.workbridge_finish_application_email(d,token1,'retry','provider-http-503',null,60) then raise exception 'final attempt completion failed'; end if;
  if public.workbridge_claim_application_email(d,h)->>'state' is distinct from 'review' then raise exception 'attempt cap not enforced'; end if;
  delete from public.workbridge_submissions where id=a;
  if exists(select 1 from public.workbridge_application_email where submission_id=a) then raise exception 'outbox not deleted'; end if;
  if has_table_privilege('anon','public.workbridge_application_email','SELECT') or has_table_privilege('authenticated','public.workbridge_application_email','SELECT')
    or has_function_privilege('anon','public.workbridge_claim_application_email(uuid,text)','EXECUTE')
    or has_function_privilege('authenticated','public.workbridge_finish_application_email(uuid,uuid,text,text,text,integer)','EXECUTE') then raise exception 'public notification access'; end if;
end;
$$;
rollback;
