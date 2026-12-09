-- Disposable migrated Supabase only; rolls back fixtures.
begin;
do $$
declare a uuid; s uuid; i uuid; r uuid; c jsonb; tok uuid; next_tok uuid; h text := repeat('a',64);
begin
 insert into public.workbridge_submissions(kind,details,cv_name,cv_mime,cv_data) values('application','{}','a.pdf','application/pdf','JVBERg==') returning id into a;
 insert into public.workbridge_submissions(kind,details) values('staff','{"companyName":"Synthetic Employer","role":"Driver","count":"2"}') returning id into s;
 insert into public.workbridge_submissions(kind,details) values('inquiry','{}') returning id into i;
 if not exists(select 1 from public.workbridge_application_email where submission_id=s and state='pending') then raise exception 'staff not enqueued'; end if;
 if exists(select 1 from public.workbridge_application_email where submission_id=i) then raise exception 'inquiry enqueued'; end if;
 if public.workbridge_claim_application_email(s,h)->>'state' is distinct from 'missing' or public.workbridge_claim_staff_email(a,h)->>'state' is distinct from 'missing' then raise exception 'wrong kind admitted'; end if;
 if exists(select 1 from public.workbridge_application_email where submission_id in (a,s) and attempts<>0) then raise exception 'wrong kind changed state'; end if;
 c:=public.workbridge_claim_staff_email(s,h); tok:=(c->>'token')::uuid;
 if c->>'state' is distinct from 'claimed' or c->'details'->>'companyName' is distinct from 'Synthetic Employer' then raise exception 'staff claim failed'; end if;
 if public.workbridge_claim_staff_email(s,h)->>'state' is distinct from 'busy' then raise exception 'duplicate claim admitted'; end if;
 if public.workbridge_finish_application_email(s,gen_random_uuid(),'accepted',null,'bad',60) then raise exception 'wrong claim owner accepted'; end if;
 if not public.workbridge_finish_application_email(s,tok,'accepted',null,'staff-id',60) then raise exception 'staff completion failed'; end if;
 if public.workbridge_claim_staff_email(s,h)->>'state' is distinct from 'accepted' then raise exception 'staff resend allowed'; end if;
 if public.workbridge_claim_application_email(s,h)->>'state' is distinct from 'missing' then raise exception 'application claim disclosed staff status'; end if;
 insert into public.workbridge_submissions(kind,details) values('staff','{}') returning id into r;
 c:=public.workbridge_claim_staff_email(r,h); tok:=(c->>'token')::uuid;
 if not public.workbridge_finish_application_email(r,tok,'retry','provider-http-429',null,180) then raise exception 'staff retry completion failed'; end if;
 if public.workbridge_claim_staff_email(r,h)->>'state' is distinct from 'busy' then raise exception 'staff cooldown ignored'; end if;
 update public.workbridge_application_email set next_attempt_at=now()-interval '1 second' where submission_id=r;
 c:=public.workbridge_claim_staff_email(r,h); tok:=(c->>'token')::uuid;
 update public.workbridge_application_email set lease_until=now()-interval '1 second' where submission_id=r;
 c:=public.workbridge_claim_staff_email(r,h); next_tok:=(c->>'token')::uuid;
 if c->>'state' is distinct from 'claimed' or next_tok=tok then raise exception 'staff lease recovery failed'; end if;
 if public.workbridge_finish_application_email(r,tok,'accepted',null,'stale',60) then raise exception 'stale staff owner accepted'; end if;
 update public.workbridge_application_email set lease_until=now()-interval '1 second',first_attempt_at=now()-interval '23 hours 1 minute' where submission_id=r;
 if public.workbridge_claim_staff_email(r,h)->>'state' is distinct from 'review' then raise exception 'unsafe staff resend admitted'; end if;
 if has_function_privilege('anon','public.workbridge_claim_staff_email(uuid,text)','EXECUTE') or has_function_privilege('authenticated','public.workbridge_claim_staff_email(uuid,text)','EXECUTE') then raise exception 'public RPC access'; end if;
end;
$$;
rollback;
