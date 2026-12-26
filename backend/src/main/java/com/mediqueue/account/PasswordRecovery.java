package com.mediqueue.account;

import com.mediqueue.exception.InvalidOperationException;
import java.util.Locale;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.DataClassRowMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@Profile("accounts")
public class PasswordRecovery {
    @org.springframework.beans.factory.annotation.Autowired private org.springframework.context.ApplicationEventPublisher events;
    @org.springframework.beans.factory.annotation.Autowired private org.springframework.core.env.Environment env;
    private final PasswordPolicy policy;
    private final JdbcTemplate db;
    private final TransactionTemplate tx;
    private final PasswordEncoder encoder;
    private final AccountOperations ops;
    private final AccountMail mail;
    PasswordRecovery(PasswordPolicy policy,JdbcTemplate db,TransactionTemplate tx,PasswordEncoder encoder,
                     AccountOperations ops,AccountMail mail) {
        this.policy=policy; this.db=db; this.tx=tx; this.encoder=encoder; this.ops=ops; this.mail=mail;
    }

    public void request(String input) {
        String email=input.trim().toLowerCase(Locale.ROOT);
        ops.dispatch(()->{
            if (!ops.allow("reset-user",email,4)) { ops.audit(null,"RESET_SUPPRESSED"); return; }
            String secret=ActionTokens.issue();
            String hash=ActionTokens.digest(secret);
            Long id=tx.execute(status->{
                var ids=db.queryForList("select id from users where lower(email)=? and is_active for update",Long.class,email);
                if (ids.size()!=1) { ops.audit(null,"RESET_REQUEST"); return null; }
                long user=ids.getFirst();
                revoke(user);
                db.update("""
                    insert into password_reset_tokens(user_id,email,token_hash,expires_at)
                    values (?,?,?,clock_timestamp()+interval '15 minutes')
                    """,user,email,hash);
                ops.audit(user,"RESET_REQUEST");
                return user;
            });
            if (id!=null && !mail.reset(email,secret)) {
                db.update("update password_reset_tokens set revoked=true where token_hash=?",hash);
                ops.audit(id,"RESET_MAIL_FAILED");
            }
        });
    }

    void reset(String token,String password,String confirm) {
        if (!password.equals(confirm)) throw new InvalidOperationException("Passwords do not match.");
        policy.validate(password);
        String hash=ActionTokens.digest(token);
        PasswordResetToken result=tx.execute(status->{
            var rows=db.query("""
                select t.* from password_reset_tokens t join users u on u.id=t.user_id
                where t.token_hash=? and t.email=lower(u.email) and u.is_active
                and t.used_at is null and not t.revoked and t.expires_at>clock_timestamp()
                for update of u
                """,new DataClassRowMapper<>(PasswordResetToken.class),hash);
            if (rows.size()!=1) return null;
            var row=rows.getFirst();
            int claimed=db.update("""
                update password_reset_tokens set used_at=clock_timestamp() where id=? and used_at is null
                and not revoked and expires_at>clock_timestamp()
                """,row.id());
            if (claimed!=1) return null;
            db.update("update users set password_hash=?,updated_at=clock_timestamp() where id=?",
                    encoder.encode(password),row.userId());
            if (env!=null && env.matchesProfiles("local & !beta") && db.update("""
                    update hospital_receptionists set must_change_password=false, temporary_expires_at=null,
                    updated_at=now() where user_id=?
                    """,row.userId())>0)
                events.publishEvent(new com.mediqueue.service.HospitalOperationsService.CredentialsChanged(row.userId()));
            if (env!=null && env.matchesProfiles("local & !beta") && db.update("""
                    update lab_staff set must_change_password=false,temporary_expires_at=null,updated_at=now()
                    where user_id=?
                    """,row.userId())>0)
                events.publishEvent(new com.mediqueue.service.HospitalOperationsService.CredentialsChanged(row.userId()));
            revoke(row.userId());
            ops.audit(row.userId(),"PASSWORD_CHANGED");
            return row;
        });
        if (result==null) {
            ops.audit(null,"RESET_REJECTED");
            throw new InvalidOperationException("This link is invalid or expired. Request a new link.");
        }
        ops.dispatch(()->{
            if (!mail.changed(result.email())) ops.audit(result.userId(),"PASSWORD_NOTICE_FAILED");
        });
    }

    private void revoke(long id) {
        db.update("update password_reset_tokens set revoked=true where user_id=? and used_at is null and not revoked",id);
    }
    @Scheduled(fixedDelay=3600000)
    void cleanup() {
        db.update("delete from password_reset_tokens where expires_at<=clock_timestamp()");
    }
}
