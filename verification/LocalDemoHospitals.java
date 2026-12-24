import java.io.*;
import java.nio.file.*;
import java.sql.*;
import java.util.*;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.font.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

/** Standalone Windows fixture repair. Never loaded by Spring or packaged with the application. */
class LocalDemoHospitals {
    static void require(boolean ok) {
        if(!ok) throw new IllegalStateException("Local demo identity or state check failed. No changes committed.");
    }
    static PreparedStatement statement(Connection db,String sql,Object... params) throws SQLException {
        var st=db.prepareStatement(sql);
        for(int i=0;i<params.length;i++) st.setObject(i+1,params[i]);
        return st;
    }
    static void write(Connection db,String sql,Object... params) throws SQLException {
        try(var st=statement(db,sql,params)){ require(st.executeUpdate()==1); }
    }
    static byte[] example(String site,String kind) throws IOException {
        try(var pdf=new PDDocument();var bytes=new ByteArrayOutputStream()){
            var page=new PDPage();
            pdf.addPage(page);
            try(var s=new PDPageContentStream(pdf,page)){
                s.beginText();
                s.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD),16);
                s.newLineAtOffset(48,690);
                s.showText("MADEASI / LOCAL DEMONSTRATION ONLY");
                s.newLineAtOffset(0,-42);
                s.showText(site+" / "+kind+" placeholder");
                s.newLineAtOffset(0,-42);
                s.showText("Synthetic test data. No credential or legal validity.");
                s.endText();
            }
            pdf.save(bytes);
            return bytes.toByteArray();
        }
    }
    static void reconcile(Connection db,BufferedReader input) throws Exception {
        // Bind to this original workstation's specific development cluster, not just its database name.
        try(var st=db.createStatement()){
            st.execute("set local search_path=public");
            st.execute("set local lock_timeout='5s'");
            try(var r=st.executeQuery("""
                select current_database()='mediqueue_db' and inet_server_addr()=inet '127.0.0.1'
                    and inet_client_addr()=inet '127.0.0.1' and system_identifier=7677519714381290580
                    and to_regclass('association_hospitals') is not null
                from pg_control_system()
                """)){require(r.next()&&r.getBoolean(1));}
        }
        String[] cities={"Noida","Delhi","Ghaziabad"};
        String[] titles={"Riverleaf Hospital","Orchid Family Clinic","Meadow Care Hospital"};
        int updated=0;
        for(int n=1;n<=9;n++){
            String code="MDEMO-H0"+n, city=cities[(n-1)/3], name=titles[(n-1)%3]+" \u00b7 "+city+" (Demo)";
            String secret=input.readLine();
            require(secret!=null && secret.matches("[A-Za-z0-9+/]{43}="));
            long hospital,admin;
            try(var st=statement(db,"""
                    select h.id,u.id,h.application_status,h.revision=0 and h.is_active and not h.is_verified
                        and h.status_at is null and h.submitted_at is null and u.is_active
                        and u.email_verified_at is null and u.password_hash like '!disabled-%'
                        and not exists(select from hospital_documents where hospital_id=h.id)
                        and not exists(select from hospital_services where hospital_id=h.id)
                        and not exists(select from hospital_status_history where hospital_id=h.id)
                        and (select count(*) from doctors d where d.hospital_id=h.id and d.is_demo
                          and d.medical_license_no in (h.registration_number||'-D1',h.registration_number||'-D2',
                             h.registration_number||'-D3'))=3
                    from hospitals h join users u on u.id=h.admin_user_id
                    where h.is_demo and h.registration_number=? and h.name=? and h.city=?
                      and u.email=lower(h.registration_number)||'@demo.invalid' and u.role='HOSPITAL_ADMIN'
                      and u.phone=? and h.email=? and h.address_line like 'Demo Block %'
                    for update of h,u
                    """,code,name,city,"000010000"+n,"desk"+n+"@demo.invalid");var r=st.executeQuery()) {
                require(r.next());
                hospital=r.getLong(1);admin=r.getLong(2);
                if(r.getString(3)!=null)continue; // Never reapprove or reset a migrated identity.
                require(r.getBoolean(4));
            }
            write(db,"update users set email_verified_at=now(),password_hash=?,updated_at=now() where id=?",
                new BCryptPasswordEncoder().encode(secret),admin);
            for(String dept:List.of("General Medicine","Dermatology","Orthopaedics"))
                write(db,"insert into hospital_services(hospital_id,department,service_name) values (?,?,?)",hospital,dept,dept);
            for(String kind:List.of("certificate","licence","authorization"))
                write(db,"insert into hospital_documents(hospital_id,kind,media_type,content) values (?,?,'application/pdf',?)",
                    hospital,kind,example(code,kind));
            write(db,"""
                update hospitals set established=2018,representative='Local demonstration administrator',
                    description='Synthetic demonstration hospital. No actual services or credentials.',
                    opening_hours='08:00 - 22:00',application_status='APPROVED',revision=1,
                    submitted_at=now(),status_at=now(),updated_at=now(),is_verified=true
                where id=? and is_demo and application_status is null
                """,hospital);
            // This is an imported state, not a decision attributed to a real system reviewer.
            write(db,"""
                insert into hospital_status_history(hospital_id,revision,actor_id,status,reason)
                values (?,1,?,'APPROVED','Local demo import only. Simulated email and approval. No genuine credentials.')
                """,hospital,admin);
            write(db,"""
                insert into audit_logs(target_table,target_record_id,action,details_json)
                values ('hospitals',?,'UPDATE','{"event":"LOCAL_DEMO_FIXTURE_IMPORT","synthetic":true}'::jsonb)
                """,hospital);
            updated++;
        }
        db.commit();
        System.out.println("Reconciled Day 18 demonstration hospitals: "+updated);
    }
    public static void main(String[] args) throws Exception {
        require(args.length==1 && "--local-demo-only".equals(args[0])
            && Path.of("").toRealPath().equals(Path.of("C:/mediqueue"))
            && System.getProperty("os.name").startsWith("Windows")
            && "local,accounts".equals(System.getenv("SPRING_PROFILES_ACTIVE")));
        try(var db=DriverManager.getConnection("jdbc:postgresql://127.0.0.1:5432/mediqueue_db","postgres",System.getenv("DB_PASSWORD"))){
            db.setAutoCommit(false);
            try { reconcile(db,new BufferedReader(new InputStreamReader(System.in))); }
            catch(Exception failure) { db.rollback();throw failure; }
        }
    }
}
