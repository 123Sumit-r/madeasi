package com.mediqueue.security;

import com.mediqueue.entity.Doctor;
import com.mediqueue.repository.DoctorRepository;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Optional;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
@Profile("local & !beta")
public class DoctorScope {
    private final JdbcTemplate db;
    private final DoctorRepository doctors;
    private final HttpServletRequest request;

    public DoctorScope(JdbcTemplate db,DoctorRepository doctors,HttpServletRequest request) {
        this.db=db;
        this.doctors=doctors;
        this.request=request;
    }

    public Optional<Doctor> selected(long user) {
        String site=request.getHeader("X-Doctor-Site");
        return db.queryForList("""
                select id from operational_doctors where user_id=? and id::text=coalesce(?,id::text)
                order by id limit 1
                """,Long.class,user,site).stream().findFirst().flatMap(doctors::findById);
    }

    public boolean active(long doctor) {
        return !db.queryForList("select id from operational_doctors where id=?",doctor).isEmpty();
    }
}
