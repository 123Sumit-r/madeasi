\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
  IF current_database() <> 'madeasi_beta' OR current_user <> 'beta_init'
     OR to_regclass('public.beta_feedback') IS NULL THEN
    RAISE EXCEPTION 'Wrong seed target';
  END IF;
END $$;
-- The operator supplies only generated demo logins via COPY on stdin.
CREATE TEMP TABLE identities(n int primary key, email text, pass text, role text) ON COMMIT DROP;
COPY identities FROM STDIN;
-- INSERT_PRIVATE_ROWS
\.
INSERT INTO users (email,phone,password_hash,role,is_verified)
SELECT email,'BETA-STAFF-'||n,crypt(pass,gen_salt('bf',11)),role,true FROM identities
ON CONFLICT(email) DO NOTHING;
DO $$ BEGIN
 IF (SELECT count(*) FROM identities i JOIN users u USING(email)
      WHERE u.role=i.role AND crypt(i.pass,u.password_hash)=u.password_hash) <> 21 THEN
    RAISE EXCEPTION 'Unexpected staff set. Check the project and local keys.';
 END IF;
END $$;
WITH sites AS (
 SELECT * FROM (VALUES (1,'Juniper','Aster Lane'),(2,'Moonstone','Ripple Way'),
 (3,'Sunbird','Mosaic Road'),(4,'Fern Valley','Lantern Walk'),(5,'Blue Orchard','Orbit Avenue')) s(n,site,street)
)
INSERT INTO hospitals(admin_user_id,registration_number,name,hospital_type,phone,address_line,city,state,pincode,
 total_beds,available_icu_beds,is_verified,emergency_available)
SELECT u.id,'BETA-H-'||n,site||' Demo Hospital','MULTI_SPECIALTY','BETA-H-'||n,
 (10+n)||' '||street,'Demo City','Fictional District','000000',40,4,true,false
FROM sites JOIN users u ON u.phone='BETA-STAFF-'||n
ON CONFLICT(registration_number) DO NOTHING;
WITH people AS (
 SELECT i, (ARRAY['General Medicine','Cardiology','Orthopedics','Dermatology','Pediatrics'])[1+(i-1)%5] AS specialty,
 (ARRAY['Aster','Birch','Coral','Dune','Ember','Flint','Grove','Hazel','Indigo','Jade','Kite','Lumen','Maple','Nova','Opal'])[i] AS label
 FROM generate_series(1,15) i
)
INSERT INTO doctors(user_id,hospital_id,medical_license_no,full_name,specialization,department,qualification,
 consultation_fee,emergency_priority_fee,avg_consultation_mins)
SELECT u.id,h.id,'BETA-D-'||i,'Dr '||label||' (Demo)',specialty,specialty,'Simulated provider',0,0,30
FROM people JOIN users u ON u.phone='BETA-STAFF-'||(5+i)
JOIN hospitals h ON h.registration_number='BETA-H-'||(1+(i-1)/3)
ON CONFLICT(medical_license_no) DO NOTHING;
INSERT INTO hospital_services(hospital_id,service_name,department,available_slots,operating_hours)
SELECT hospital_id,specialization||' demo clinic',department,16,'Daily 09:00–17:00 (demo time)'
FROM doctors WHERE medical_license_no LIKE 'BETA-D-%'
ON CONFLICT(hospital_id,service_name) DO NOTHING;
COMMIT;
