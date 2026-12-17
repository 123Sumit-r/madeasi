package com.mediqueue.beta;

import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.DataClassRowMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
@Profile("beta")
public class BetaFeedbackRepository {
    private final JdbcTemplate db;
    private static final String LIVE = " created_at > now() - interval '30 days' ";
    private static final DataClassRowMapper<BetaFeedback> ROW = new DataClassRowMapper<>(BetaFeedback.class);

    public BetaFeedbackRepository(JdbcTemplate db) { this.db = db; }

    long lockAuthor(String email) {
        return db.queryForObject("select id from users where email=? and is_active for update", Long.class, email);
    }

    List<BetaFeedback> recent(long author) {
        return db.query("select * from beta_feedback where author_id=? and created_at > now()-interval '1 hour'", ROW, author);
    }

    long insert(long author, FeedbackRequest r) {
        return db.queryForObject("""
            insert into beta_feedback(author_id,alias,category,overall,design,usability,performance,mobile,description,suggestion)
            values(?,?,?,?,?,?,?,?,?,?) returning id
            """, Long.class, author, r.alias(), r.category().name(), r.overall(), r.design(), r.usability(),
                r.performance(), r.mobile(), r.description(), r.suggestion());
    }

    boolean change(long id, BetaFeedback.Status status) {
        return db.update("update beta_feedback set status=?,updated_at=now() where id=? and "+LIVE,status.name(),id)==1;
    }

    FeedbackResponse.Inbox inbox(int page) {
        var totals = db.queryForMap("""
            select count(*) as total,
              count(*) filter(where description<>'' and status not in ('RESOLVED','CLOSED')) as bugs,
              count(*) filter(where status='RESOLVED') as resolved,
              avg(overall) as overall, avg(design) as design, avg(usability) as usability,
              avg(performance) as performance, avg(mobile) as mobile
            from beta_feedback where
            """+LIVE);
        Map<String,Double> averages = new LinkedHashMap<>();
        for (String key : List.of("overall","design","usability","performance","mobile")) {
            averages.put(key, totals.get(key) instanceof Number value ? value.doubleValue() : 0.0);
        }
        Map<String,Long> categories = new LinkedHashMap<>();
        db.query("select category,count(*) from beta_feedback where "+LIVE+"group by category",
                rs -> { categories.put(rs.getString(1),rs.getLong(2)); });
        var items = db.query("select * from beta_feedback where "+LIVE+"order by created_at desc,id desc limit 10 offset ?",
                ROW,page*10L).stream().map(FeedbackResponse::from).toList();
        return new FeedbackResponse.Inbox((Long)totals.get("total"), (Long)totals.get("bugs"),
                (Long)totals.get("resolved"),averages,categories,items);
    }

    void purge() { db.update("delete from beta_feedback where created_at <= now()-interval '30 days'"); }
}
