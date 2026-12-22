package com.mediqueue.account;

import com.mediqueue.dto.RegisterRequest;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.Gender;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.service.PatientService;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.DataClassRowMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.*;

@Service
@Profile("accounts")
public class EmailVerification {
    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final PatientService patients;
    private final AccountOperations ops;
    private final AccountMail mail;
    private final boolean beta;
    private final boolean local;
    public record Status(boolean emailVerified,OffsetDateTime emailVerifiedAt,boolean emailVerificationRequired) {}
    private record Recipient(long id,long version) {}

    EmailVerification(JdbcTemplate db,TransactionTemplate tx,PatientService patients,AccountOperations ops,AccountMail mail,
                      Environment environment) {
        this.beta=environment.matchesProfiles("beta");
        this.local=environment.matchesProfiles("local & !beta");
        this.db=db; this.tx=tx; this.patients=patients; this.ops=ops; this.mail=mail;
    }

    public void registered(User user, RegisterRequest.Profile profile) {
        String email=user.getEmail();
        Patient p=new Patient();
        if (beta) {
            if (!email.matches("tester-[a-f0-9]{16}@beta\\.example\\.test"))
                throw new InvalidOperationException("Use a generated demo identity.");
            String key=email.substring(7,23);
            p.setMadeasiHealthId("DEMO-"+key);
            p.setFullName("Tester "+key.substring(0,6));
            p.setDateOfBirth(LocalDate.of(2000,1,1));
            p.setGender(Gender.OTHER);
        } else {
            if (profile==null) throw new InvalidOperationException("Patient details are required to issue a Health ID.");
            p.setMadeasiHealthId(profile.madeasiHealthId());
            p.setFullName(profile.fullName().trim());
            p.setDateOfBirth(profile.dateOfBirth());
            p.setGender(profile.gender());
            p.setBloodGroup(profile.bloodGroup());
        }
        patients.createPatient(p,user.getId());
        verifyAfterCommit(email);
    }

    public void verifyAfterCommit(String email) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization(){
            @Override public void afterCommit() { queue(email,false); }
        });
    }

    public Status status(String email) {
        return db.queryForObject("""
                select email_verified_at,role from users where lower(email)=lower(?) and is_active
                """,(rs,i)->{
            var at=rs.getObject(1,OffsetDateTime.class);
            String role=rs.getString(2);
            return new Status(at!=null,at,at==null && ("PATIENT".equals(role) ||
                    (local && "DOCTOR".equals(role) && doctorApplicant(email)) ||
                    (local && "HOSPITAL_ADMIN".equals(role) && applicant(email))));
        },email);
    }

    private boolean doctorApplicant(String email) {
        return Boolean.TRUE.equals(db.queryForObject("""
            select exists(select from doctor_applications a join users u on u.id=a.user_id
                where lower(u.email)=lower(?))
            """,Boolean.class,email));
    }

    public boolean doctorAccess(String email,String path) {
        if (!local) return true;
        if (status(email).emailVerificationRequired()) return false;
        if (path.startsWith("/api/v1/doctor-applications/")) return true;
        return Boolean.TRUE.equals(db.queryForObject("""
            select exists(select from operational_doctors d join users u on u.id=d.user_id where lower(u.email)=lower(?))
            """,Boolean.class,email));
    }

    private boolean applicant(String email) {
        return Boolean.TRUE.equals(db.queryForObject("""
            select exists(select from hospitals h join users u on u.id=h.admin_user_id
                where lower(u.email)=lower(?) and h.application_status is not null)
            """,Boolean.class,email));
    }

    public boolean hospitalAccess(String email, String path) {
        if (!local || !applicant(email)) return true;
        if (!status(email).emailVerified()) return false;
        if (path.startsWith("/api/v1/hospital-applications/")) return true;
        return Boolean.TRUE.equals(db.queryForObject("""
            select exists(select from hospitals h join users u on u.id=h.admin_user_id
                where lower(u.email)=lower(?) and h.application_status='APPROVED' and h.is_active)
            """,Boolean.class,email));
    }

    Map<Long,Boolean> overview(List<Long> ids) {
        if (ids.isEmpty() || ids.size()>50) throw new InvalidOperationException("Invalid page.");
        Map<Long,Boolean> result=new HashMap<>();
        new NamedParameterJdbcTemplate(db).query(
                "select id,email_verified_at is not null from users where id in (:ids)",Map.of("ids",ids),
                rs->{result.put(rs.getLong(1),rs.getBoolean(2));});
        return result;
    }

    void queue(String address,boolean resend) {
        String email=address.trim().toLowerCase(Locale.ROOT);
        ops.dispatch(()->{
            if (resend && (!ops.allow("verify-address",email,4)
                    || !ops.allow("verify-cooldown",email,1,60000))) {
                ops.audit(null,"RESEND_SUPPRESSED"); return;
            }
            String token=ActionTokens.issue();
            String hash=ActionTokens.digest(token);
            Long user=tx.execute(s->{
                var matches=db.query("""
                    select id,email_version from users where lower(email)=? and is_active
                    and email_verified_at is null for update
                    """,(rs,i)->new Recipient(rs.getLong(1),rs.getLong(2)),email);
                if(matches.size()!=1) { ops.audit(null,"VERIFICATION_REQUEST"); return null; }
                var target=matches.getFirst();
                db.update("update email_verification_tokens set revoked=true where user_id=? and used_at is null and not revoked",target.id());
                db.update("""
                    insert into email_verification_tokens(user_id,email_version,token_hash,expires_at)
                    values(?,?,?,clock_timestamp()+interval '24 hours')
                    """,target.id(),target.version(),hash);
                ops.audit(target.id(),resend?"VERIFICATION_RESEND":"VERIFICATION_REQUEST");
                return target.id();
            });
            if(user!=null && !mail.verification(email,token,resend)) {
                db.update("update email_verification_tokens set revoked=true where token_hash=?",hash);
                ops.audit(user,"VERIFICATION_MAIL_FAILED");
            }
        });
    }

    void verify(String email,String token) {
        record Confirmation(long userId, boolean welcome) {}
        Confirmation confirmed=tx.execute(s->{
            var rows=db.query("""
                select t.* from email_verification_tokens t join users u on u.id=t.user_id
                where t.token_hash=? and u.email=? and u.is_active and u.email_verified_at is null
                and u.email_version=t.email_version and t.used_at is null and not t.revoked
                and t.expires_at>clock_timestamp() for update of u
                """,new DataClassRowMapper<>(EmailVerificationToken.class),ActionTokens.digest(token),email);
            if (rows.size()!=1) return null;
            var row=rows.getFirst();
            if (db.update("""
                update email_verification_tokens set used_at=clock_timestamp()
                where id=? and used_at is null and not revoked and expires_at>clock_timestamp()
                """,row.id())!=1) return null;
            Boolean welcome=db.queryForObject("""
                    update users set email_verified_at=clock_timestamp(),updated_at=clock_timestamp()
                    where id=? returning role='PATIENT' and email_version=0
                    """,Boolean.class,row.userId());
            ops.audit(row.userId(),"EMAIL_CONFIRMED");
            return new Confirmation(row.userId(),Boolean.TRUE.equals(welcome));
        });
        if(confirmed==null){
            ops.audit(null,"VERIFICATION_REJECTED");
            throw new InvalidOperationException("Invalid or expired verification link.");
        }
        ops.dispatch(()->{
            if (!mail.verified(email)) ops.audit(confirmed.userId(),"VERIFICATION_NOTICE_FAILED");
            if (confirmed.welcome() && !mail.welcome(email)) ops.audit(confirmed.userId(),"WELCOME_MAIL_FAILED");
        });
    }

    @Scheduled(fixedDelay=3600000)
    void cleanup() {
        db.update("delete from email_verification_tokens where expires_at<=clock_timestamp()");
    }
}
