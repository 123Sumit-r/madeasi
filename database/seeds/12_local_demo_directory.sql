\set ON_ERROR_STOP on
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL search_path = public;
DO $$ BEGIN
    IF current_database() <> 'mediqueue_db' OR to_regclass('public.doctor_emergency_leave') IS NULL THEN
        RAISE EXCEPTION 'Expected the original local MADEASI installation';
    END IF;
END $$;
-- Explicit local opt-in. Demo identities use reserved addresses and unusable
-- password hashes. Never reset credentials, overwrite profiles or reopen schedules on replay.
DO $seed$
DECLARE
    site record;
    specialty record;
    staff bigint;
    facility bigint;
    provider bigint;
    code text;
    staff_code text;
    week jsonb;
    names text[] := ARRAY[
        'Ira Sen','Dev Mehra','Ria Sethi','Nikhil Roy','Aditi Jain','Anil Suri','Sana Gupta','Pia Kapoor','Omar Shah',
        'Leena Batra','Nitin Rao','Maya Kaur','Tara Joshi','Arjun Saini','Isha Das','Kunal Bose','Reva Nair','Anya Paul',
        'Vivek Gill','Rhea Jain','Varun Sen','Asha Singh','Neha Ali','Naman Roy','Kiara Sood','Rahul Kapoor','Diya Rao'
    ];
BEGIN
    FOR site IN SELECT * FROM (VALUES
        (1,'Noida','Uttar Pradesh','Sector 18','201301','Riverleaf Hospital','MULTI_SPECIALTY'),
        (2,'Noida','Uttar Pradesh','Sector 62','201309','Orchid Family Clinic','CLINIC'),
        (3,'Noida','Uttar Pradesh','Sector 137','201305','Meadow Care Hospital','PRIVATE'),
        (4,'Delhi','Delhi','Dwarka Sector 12','110078','Riverleaf Hospital','MULTI_SPECIALTY'),
        (5,'Delhi','Delhi','Lajpat Nagar','110024','Orchid Family Clinic','CLINIC'),
        (6,'Delhi','Delhi','Rohini Sector 9','110085','Meadow Care Hospital','PRIVATE'),
        (7,'Ghaziabad','Uttar Pradesh','Indirapuram','201014','Riverleaf Hospital','MULTI_SPECIALTY'),
        (8,'Ghaziabad','Uttar Pradesh','Vaishali Sector 4','201010','Orchid Family Clinic','CLINIC'),
        (9,'Ghaziabad','Uttar Pradesh','Raj Nagar','201002','Meadow Care Hospital','PRIVATE')
    ) AS h(n,city,state,area,pin,title,kind) LOOP
        code := 'MDEMO-H0' || site.n;
        INSERT INTO users(email,phone,password_hash,role)
            VALUES (lower(code)||'@demo.invalid','000010000'||site.n,'!disabled-'||gen_random_uuid(),'HOSPITAL_ADMIN')
            ON CONFLICT (email) DO NOTHING;
        SELECT id INTO STRICT staff FROM users WHERE email=lower(code)||'@demo.invalid'
            AND phone='000010000'||site.n AND role='HOSPITAL_ADMIN';
        INSERT INTO hospitals(admin_user_id,registration_number,name,hospital_type,email,phone,address_line,locality,
            city,state,pincode,emergency_available,is_demo,opening_hours)
        VALUES(staff,code,site.title||' · '||site.city||' (Demo)',site.kind,'desk'||site.n||'@demo.invalid',
            '0000-000-00'||site.n,'Demo Block '||site.n||', '||site.area,site.area,site.city,site.state,site.pin,
            false,true,'Daily 08:00–22:00 IST')
        ON CONFLICT (registration_number) DO NOTHING;
        SELECT id INTO STRICT facility FROM hospitals WHERE registration_number=code AND is_demo AND admin_user_id=staff;
        FOR specialty IN SELECT * FROM (VALUES
          (1,'General Medicine','General Practice','MBBS, MD','Fever, cough, routine checkups and blood pressure reviews','09:00','22:00'),
          (2,'Dermatology','Dermatology','MBBS, MD','Acne, eczema, rashes and scalp concerns','10:00','20:00'),
          (3,'Orthopaedics','Orthopaedic Surgery','MBBS, MS','Knee pain, sprains, back pain and joint injuries','11:00','21:00')
        ) AS s(n,dept,spec,degree,conditions,starts,ends) LOOP
            staff_code := code||'-D'||specialty.n;
            INSERT INTO users(email,phone,password_hash,role)
                VALUES (lower(staff_code)||'@demo.invalid','00002000'||site.n||specialty.n,
                        '!disabled-'||gen_random_uuid(),'DOCTOR')
                ON CONFLICT (email) DO NOTHING;
            SELECT id INTO STRICT staff FROM users WHERE email=lower(staff_code)||'@demo.invalid'
                AND phone='00002000'||site.n||specialty.n AND role='DOCTOR';
            INSERT INTO doctors(user_id,hospital_id,medical_license_no,full_name,specialization,department,
                qualification,experience_years,consultation_fee,avg_consultation_mins,is_demo,conditions_treated)
            VALUES(staff,facility,staff_code,'Dr '||names[(site.n-1)*3+specialty.n]||' (Demo)',specialty.spec,
                specialty.dept,specialty.degree,4+site.n+specialty.n,300+100*specialty.n+25*site.n,30,true,specialty.conditions)
            ON CONFLICT (medical_license_no) DO NOTHING;
            SELECT id INTO STRICT provider FROM doctors WHERE medical_license_no=staff_code AND is_demo
                AND user_id=staff AND hospital_id=facility;
            SELECT jsonb_agg(jsonb_build_object('day',day,'hours',jsonb_build_object('start',specialty.starts,
                'end',specialty.ends,'minutes',30,'breaks','[{"start":"13:00","end":"14:00"}]'::jsonb)) ORDER BY day)
                INTO week FROM generate_series(1,7) day;
            INSERT INTO doctor_profile_details(doctor_id,languages,schedule)
            VALUES(provider,CASE WHEN specialty.n=3 THEN 'Hindi' ELSE 'Hindi, English' END,
                jsonb_build_object('revision',1,'types',CASE WHEN specialty.n=3 THEN '["REGULAR_OPD"]'::jsonb
                  ELSE '["REGULAR_OPD","TELECONSULT"]'::jsonb END,'week',week,'dates','[]'::jsonb))
            ON CONFLICT (doctor_id) DO NOTHING;
        END LOOP;
    END LOOP;
END $seed$;
COMMIT;
