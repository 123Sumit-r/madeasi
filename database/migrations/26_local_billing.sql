-- MADEASI local profile. Additive only. Apply once after migration 25.
begin;
alter table appointments add column billing_fee_paise bigint;
create function billing_fee_snapshot() returns trigger language plpgsql as $$
begin
 if new.booking_source='ONLINE' then
   select consultation_fee*100 into new.billing_fee_paise from doctors where id=new.doctor_id;
   if exists(select from billing_free_followups f join follow_up_recommendations r on f.hospital_id=r.hospital_id
     where f.enabled and r.id=new.follow_up_id and r.doctor_id=new.doctor_id and r.patient_id=new.patient_id
     and r.status in ('RECOMMENDED','OVERDUE')) then new.billing_fee_paise=0; end if;
 end if;
 return new;
end $$;
create table billing_free_followups (
 hospital_id bigint primary key references hospitals, enabled boolean not null default false
);
create table billing_orders (
 ref uuid primary key, hospital_id bigint not null references hospitals, doctor_id bigint not null references doctors,
 payer_id bigint not null references users, patient_id bigint not null references patients,
 visit_date date not null, slot time not null, visit_type varchar(40) not null, follow_up_id bigint references follow_up_recommendations,
 family boolean not null default false, walk_in boolean not null default false, relationship varchar(40), new_patient boolean not null default false,
 fee_paise bigint not null check(fee_paise>0), currency varchar(3) not null default 'INR' check(currency='INR'),
 method varchar(12) not null check(method in ('RAZORPAY','CASH','EXTERNAL')), external_ref varchar(80),
 created_at timestamptz not null default clock_timestamp(), expires_at timestamptz not null,
 holding boolean not null default true,
 state varchar(24) not null check(state in ('PROCESSING','PENDING','AUTHORIZED','FAILED','EXPIRED','CAPTURED','CONFIRMING','SUCCESS','REVIEW')),
 gateway_order varchar(80) unique, gateway_payment varchar(80) unique, captured_at timestamptz,
 appointment_id bigint unique references appointments, payment_id bigint unique references payments,
 review varchar(120), last_check timestamptz, check(state<>'SUCCESS' or (payment_id is not null and appointment_id is not null)),
 check(method<>'RAZORPAY' or captured_at is null or (gateway_payment is not null and gateway_order is not null))
);
create trigger billing_snapshot before insert on appointments for each row execute function billing_fee_snapshot();
create unique index billing_slot on billing_orders(doctor_id,visit_date,slot) where holding;
create unique index billing_person on billing_orders(patient_id,visit_date,slot) where holding;
create unique index billing_follow on billing_orders(follow_up_id) where holding;
create unique index billing_manual_ref on billing_orders(hospital_id,external_ref) where method='EXTERNAL';
create index billing_expiry on billing_orders(expires_at) where holding;
create index billing_payer on billing_orders(payer_id,created_at desc);
create index billing_site on billing_orders(hospital_id,created_at desc);
-- Separate private booking draft. Never included in financial projections or gateway metadata.
create table billing_drafts (ref uuid primary key references billing_orders, complaint varchar(2000));
create table billing_attempts (
 gateway_payment varchar(80) primary key, ref uuid not null references billing_orders,
 status varchar(30) not null, amount bigint not null, observed_at timestamptz not null default clock_timestamp()
);
create table billing_receipts (
 ref uuid primary key references billing_orders, number bigint generated always as identity unique,
 issued_at timestamptz not null default clock_timestamp(), document bytea
);
create table billing_refunds (
 request_id uuid primary key, ref uuid not null references billing_orders, actor bigint not null references users,
 amount bigint not null check(amount>0), reason varchar(200) not null,
 state varchar(16) not null check(state in ('SUBMITTING','PENDING','PROCESSED','FAILED','REVIEW')),
 gateway_refund varchar(80) unique, created_at timestamptz not null default clock_timestamp(),
 updated_at timestamptz not null default clock_timestamp()
);
create index billing_refund_order on billing_refunds(ref);
create table billing_events (
 digest varchar(64) primary key, event_id varchar(160) unique, kind varchar(60) not null,
 state varchar(12) not null, updated_at timestamptz not null default clock_timestamp()
);
create table billing_audit (
 id bigint generated always as identity primary key, ref uuid references billing_orders,
 actor bigint references users, event varchar(128) not null, recorded_at timestamptz not null default clock_timestamp()
);
create index billing_audit_order on billing_audit(ref,recorded_at);
create table billing_limits (actor bigint primary key references users, since timestamptz not null, hits int not null);
create function billing_refund_change() returns trigger language plpgsql as $$
begin
 insert into billing_audit(ref,actor,event) values(new.ref,new.actor,concat('REFUND ',new.request_id,' ',new.state,' ',new.amount));
 return new;
end $$;
create trigger billing_refund_transition after insert or update of state on billing_refunds for each row execute function billing_refund_change();
create function billing_record_change() returns trigger language plpgsql as $$
begin
 if tg_op='INSERT' or new.state is distinct from old.state or new.review is distinct from old.review then
   insert into billing_audit(ref,event) values(new.ref,concat(new.state,' ',new.review));
 end if;
 return new;
end $$;
create trigger billing_transition after insert or update on billing_orders for each row execute function billing_record_change();
create function billing_visit_change() returns trigger language plpgsql as $$
begin
 if new.status <> old.status and new.status in ('CANCELLED','EMERGENCY_LEAVE','NO_SHOW') then
   update billing_orders set review=new.status where appointment_id=new.id and state='SUCCESS';
 elsif new.status='CONFIRMED' and old.status='EMERGENCY_LEAVE' then
   update billing_orders set review=null where appointment_id=new.id and review='EMERGENCY_LEAVE';
 end if;
 if (new.appointment_date,new.slot_time) is distinct from (old.appointment_date,old.slot_time) then
   insert into billing_audit(ref,event) select ref,'RESCHEDULED' from billing_orders where appointment_id=new.id;
 end if;
 return new;
end $$;
create trigger billing_visit after update of status,appointment_date,slot_time on appointments for each row execute function billing_visit_change();
commit;
