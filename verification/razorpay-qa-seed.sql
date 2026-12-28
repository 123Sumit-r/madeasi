-- Run only through the QA helper, which captures and encrypts the two generated login values.
\set ON_ERROR_STOP on
begin;
do $$
begin
  if current_database() <> 'madeasi_reception_qa_29181229'
     or exists(select from users) or exists(select from appointments)
     or exists(select from billing_orders) or exists(select from patients)
     or exists(select from hospitals) or exists(select from qa_provider)
  then raise exception 'Expected the dedicated empty payment acceptance database';
  end if;
end $$;
create temporary table acceptance_login on commit drop as
  select 'patient' as kind, encode(gen_random_bytes(18),'hex') as pass
  union all select 'finance',encode(gen_random_bytes(18),'hex');
insert into users(email,phone,role,is_verified,email_verified_at,password_hash)
  select kind||'@day29.example.test',case when kind='patient' then '9000002901' else '9000002902' end,
    case when kind='patient' then 'PATIENT' else 'SYSTEM_ADMIN' end,true,now(),crypt(pass,gen_salt('bf',10))
  from acceptance_login;
insert into users(email,phone,role,is_verified,email_verified_at,password_hash) values
  ('clinic@day29.example.test','9000002903','HOSPITAL_ADMIN',true,now(),crypt(encode(gen_random_bytes(18),'hex'),gen_salt('bf',10))),
  ('doctor@day29.example.test','9000002904','DOCTOR',true,now(),crypt(encode(gen_random_bytes(18),'hex'),gen_salt('bf',10)));
insert into patients(user_id,madeasi_health_id,full_name,date_of_birth,gender,identity_verified)
  select id,'QA-DAY29-0001','Synthetic Patient','1991-01-01','OTHER',true from users where role='PATIENT';
insert into hospitals(admin_user_id,registration_number,name,hospital_type,phone,address_line,city,state,pincode,
  is_verified,application_status,status_at,submitted_at)
  select id,'QA-292-H','MADEASI Test Clinic','CLINIC','9000002905','QA Campus','Noida','UP','201301',
  true,'APPROVED',now(),now() from users where role='HOSPITAL_ADMIN';
insert into doctor_applications(user_id,full_name,status,authority,registration,registered_year)
  select id,'Synthetic Clinician','APPROVED','NMC','QA-292-MED',2014 from users where role='DOCTOR';
insert into doctors(user_id,hospital_id,medical_license_no,full_name,specialization,department,qualification,consultation_fee)
  select u.id,h.id,'QA-292-LIC','Synthetic Clinician','General Medicine','OPD','MBBS',500.00
  from users u cross join hospitals h where u.role='DOCTOR';
insert into doctor_profile_details(doctor_id,schedule)
  select id,jsonb_build_object('revision',1,'types',jsonb_build_array('REGULAR_OPD'),'dates','[]'::jsonb,
    'week',(select jsonb_agg(jsonb_build_object('day',n,'hours',jsonb_build_object('start','08:00','end','22:00',
      'minutes',15,'breaks','[]'::jsonb)) order by n) from generate_series(1,7) n)) from doctors;
select kind,pass from acceptance_login order by kind;
commit;
