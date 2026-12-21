package com.mediqueue.service;

import com.mediqueue.dto.DoctorSchedule;
import com.mediqueue.dto.PagedResponse;
import com.mediqueue.entity.enums.AppointmentType;
import com.mediqueue.entity.enums.HospitalType;
import com.mediqueue.exception.InvalidOperationException;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

@Service
@Profile("local & !beta")
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class DiscoveryService {
    private final NamedParameterJdbcTemplate db;
    private final JsonMapper json;

    public DiscoveryService(NamedParameterJdbcTemplate db, JsonMapper json) {
        this.db = db;
        this.json = json;
    }

    public enum Sort { NAME, FEE_ASC, FEE_DESC, EXPERIENCE, EARLIEST }
    public record DoctorQuery(@Size(max=150) String q, @Size(max=120) String specialization,
            @Size(max=200) String hospital, @Positive Long hospitalId, @Size(max=150) String location,
            @Size(max=200) String qualification, @Size(max=100) String language, AppointmentType visit,
            @PositiveOrZero @Digits(integer=8,fraction=2) BigDecimal minFee,
            @PositiveOrZero @Digits(integer=8,fraction=2) BigDecimal maxFee,
            @Min(0) @Max(100) Integer experience, LocalDate date, Sort sort,
            @Min(0) @Max(100000) Integer page, @Min(1) @Max(24) Integer size) {}
    public record HospitalQuery(@Size(max=200) String q, @Size(max=150) String location, HospitalType type,
            @Size(max=120) String department, @Size(max=120) String specialization,
            @Size(max=150) String facility, @Size(max=150) String doctor,
            @Min(0) @Max(100000) Integer page, @Min(1) @Max(24) Integer size) {}

    public record DoctorCard(long id, String fullName, String specialization, String qualification,
            int experienceYears, long hospitalId, String hospital, String city, BigDecimal consultationFee,
            String languages, byte[] photo, BigDecimal rating, List<AppointmentType> types,
            String status, LocalTime start, LocalTime end, boolean emergency, LocalDateTime next) {}
    public record HospitalCard(long id, String name, String address, String city, String state,
            String pincode, String type, boolean verified, int doctorCount, List<String> departments,
            List<String> specializations, List<String> facilities) {}

    // Only fixed SQL fragments reach this builder. Substrings treat percent and underscore literally.
    private static class Filter {
        final Map<String,Object> args = new HashMap<>();
        final StringBuilder where = new StringBuilder(" where h.is_active ");
        final int page, size;

        Filter(Integer page, Integer size, String location) {
            this.page = page == null ? 0 : page;
            this.size = size == null ? 6 : size;
            args.put("limit", this.size);
            args.put("offset", this.size * this.page);
            contains("location", location, "concat_ws(' ', h.city,h.address_line,h.state,h.pincode)");
        }

        void add(String key, Object value, String condition) {
            if (value == null) return;
            args.put(key, value);
            where.append(" and ").append(condition);
        }

        void contains(String key, String value, String field) {
            if (value != null && !value.isBlank())
                add(key, value.strip(), "strpos(lower(" + field + "), lower(:" + key + ")) > 0");
        }

        <T> PagedResponse<T> page(List<T> rows, long count) {
            return new PagedResponse<>(rows, page, size, count, (int)((count + size - 1) / size),
                    (long)(page + 1) * size >= count);
        }
    }

    private static final String DOCTORS = """
            from doctors d join users u on u.id=d.user_id and u.is_active
            join hospitals h on h.id=d.hospital_id
            left join doctor_profile_details p on p.doctor_id=d.id
            """;
    private static final String PAGE = " limit :limit offset :offset";
    private record Candidate(long id, boolean accepting, String schedule) {}
    private record Match(long id, DoctorSchedule schedule, DoctorCalendar.PatientDay today,
                         boolean emergency, LocalDateTime next) {}

    public PagedResponse<DoctorCard> doctors(DoctorQuery q) {
        var now = LocalDateTime.now(DoctorSchedule.ZONE);
        if (q.date != null && (q.date.isBefore(now.toLocalDate()) || q.date.getYear() > 9999))
            throw new InvalidOperationException("Choose today or a future date.");
        if (q.minFee != null && q.maxFee != null && q.minFee.compareTo(q.maxFee) > 0)
            throw new InvalidOperationException("Minimum fee cannot exceed maximum fee.");
        var f = new Filter(q.page, q.size, q.location);
        f.contains("q", q.q, "concat_ws(' ',d.full_name,d.specialization,d.department,d.qualification,h.name,h.city,h.address_line,p.languages)");
        f.contains("specialty", q.specialization, "d.specialization");
        f.contains("hospital", q.hospital, "h.name");
        f.add("hospitalId", q.hospitalId, "h.id=:hospitalId");
        f.contains("qualification", q.qualification, "d.qualification");
        f.contains("language", q.language, "p.languages");
        f.add("minFee", q.minFee, "d.consultation_fee>=:minFee");
        f.add("maxFee", q.maxFee, "d.consultation_fee<=:maxFee");
        f.add("experience", q.experience, "d.experience_years>=:experience");
        if (q.visit != null) f.add("visit", q.visit.name(),
                "(p.schedule is null or jsonb_exists(p.schedule->'types',:visit))");
        if (q.date != null) f.where.append(" and d.is_available");
        String order = switch (q.sort == null ? Sort.NAME : q.sort) {
            case FEE_ASC -> "d.consultation_fee,";
            case FEE_DESC -> "d.consultation_fee desc,";
            case EXPERIENCE -> "d.experience_years desc,";
            default -> "";
        };
        String from = DOCTORS + f.where;
        boolean dynamic = q.date != null || q.sort == Sort.EARLIEST;
        String sql = "select d.id,d.is_available,p.schedule " + from + " order by " + order
                + "lower(d.full_name),d.id" + (dynamic ? "" : PAGE);
        var matched = new ArrayList<Match>();
        // Static sorts page in SQL. Calendar filters need all matching schedules before counting.
        // Stream lightweight candidates in groups, leaving photos and ratings until the page is known.
        var batch = new ArrayList<Candidate>(128);
        db.query(sql, f.args, rs -> {
            batch.add(new Candidate(rs.getLong(1), rs.getBoolean(2), rs.getString(3)));
            if (batch.size() == 128) {
                evaluate(batch, q, f, now, matched);
                batch.clear();
            }
        });
        if (!batch.isEmpty()) evaluate(batch, q, f, now, matched);
        if (q.sort == Sort.EARLIEST)
            matched.sort(Comparator.comparing(Match::next, Comparator.nullsLast(Comparator.naturalOrder())));
        long total = dynamic ? matched.size() : db.queryForObject("select count(*) " + from, f.args, Long.class);
        var page = matched.stream().skip(dynamic ? (long) f.size * f.page : 0).limit(f.size).toList();
        return f.page(cards(page), total);
    }

    private void evaluate(List<Candidate> batch, DoctorQuery q, Filter f, LocalDateTime now, List<Match> matched) {
        var today = now.toLocalDate();
        var ids = batch.stream().map(Candidate::id).toList();
        var occupied = new HashMap<Long,Map<LocalDate,Set<LocalTime>>>();
        var closures = new HashMap<Long,List<DoctorCalendar.Closure>>();
        var params = Map.of("ids", ids, "today", today);
        db.query("""
                select doctor_id, appointment_date, slot_time from appointments
                where doctor_id in (:ids) and appointment_date>=:today and slot_time is not null and status<>'CANCELLED'
                """, params, rs -> {
            occupied.computeIfAbsent(rs.getLong(1), k -> new HashMap<>())
                    .computeIfAbsent(rs.getObject(2,LocalDate.class), k -> new HashSet<>())
                    .add(rs.getObject(3,LocalTime.class));
        });
        db.query("""
                select doctor_id,leave_date,starts_at,ends_at from doctor_emergency_leave
                where doctor_id in (:ids) and withdrawn_at is null and leave_date>=:today
                """, params, rs -> {
            closures.computeIfAbsent(rs.getLong(1), k -> new ArrayList<>()).add(new DoctorCalendar.Closure(
                    rs.getObject(2,LocalDate.class),rs.getObject(3,LocalTime.class),rs.getObject(4,LocalTime.class)));
        });
        for (var c : batch) {
            var base = c.schedule == null ? DoctorSchedule.defaults() : json.readValue(c.schedule, DoctorSchedule.class);
            var blocked = closures.getOrDefault(c.id, List.of());
            var schedule = DoctorCalendar.effective(base, blocked);
            var booked = occupied.getOrDefault(c.id, Map.of());
            if (q.date != null) {
                var hours = schedule.hours(q.date);
                var taken = booked.getOrDefault(q.date, Set.of());
                if (hours == null || hours.slots().stream().noneMatch(t -> hours.accepts(t) &&
                        q.date.atTime(t).isAfter(now) && !taken.contains(t))) continue;
                if (q.sort != Sort.EARLIEST && matched.size() / f.size != f.page) {
                    matched.add(null); // Count off-page matches without calculating their next opening.
                    continue;
                }
            }
            var current = DoctorCalendar.patientDay(c.accepting, schedule, today, booked.getOrDefault(today, Set.of()), now);
            var emergency = blocked.stream().anyMatch(p -> p.date().equals(today)
                    && (p.end() == null || p.end().isAfter(now.toLocalTime())));
            var next = c.accepting ? DoctorCalendar.nextVisit(schedule, booked, now) : null;
            matched.add(new Match(c.id, base, current, emergency, next));
        }
    }

    private List<DoctorCard> cards(List<Match> page) {
        if (page.isEmpty()) return List.of();
        var matches = new LinkedHashMap<Long,Match>();
        page.forEach(m -> matches.put(m.id, m));
        var cards = new HashMap<Long,DoctorCard>();
        db.query("""
                select d.id,d.full_name,d.specialization,d.qualification,d.experience_years,h.id,h.name,h.city,
                       d.consultation_fee,p.languages,p.photo_jpeg,r.rating
                """ + DOCTORS + """
                left join (select f.doctor_id, round(avg(f.rating),1) rating from feedback f
                    join appointments a on a.id=f.appointment_id and a.status='COMPLETED'
                      and a.doctor_id=f.doctor_id and a.patient_id=f.patient_id and a.hospital_id=f.hospital_id
                    where f.doctor_id in (:ids) group by f.doctor_id) r on r.doctor_id=d.id
                where d.id in (:ids)
                """, Map.of("ids", matches.keySet()), rs -> {
            var m = matches.get(rs.getLong(1));
            cards.put(m.id, new DoctorCard(m.id,rs.getString(2),rs.getString(3),rs.getString(4),rs.getInt(5),
                    rs.getLong(6),rs.getString(7),rs.getString(8),rs.getBigDecimal(9),rs.getString(10),
                    rs.getBytes(11),rs.getBigDecimal(12),m.schedule.types(),m.today.status(),m.today.start(),
                    m.today.end(),m.emergency,m.next));
        });
        return matches.keySet().stream().map(cards::get).toList();
    }

    private static final String HOSPITALS = """
            from hospitals h
            left join (
                select d.hospital_id, count(*) doctor_count, string_agg(d.full_name,' ') doctors,
                    array_agg(distinct d.department order by d.department) departments,
                    array_agg(distinct d.specialization order by d.specialization) specialties
                from doctors d join users u on u.id=d.user_id and u.is_active group by d.hospital_id
            ) t on t.hospital_id=h.id
            left join (
                select hospital_id,array_agg(distinct department order by department) departments,
                    array_agg(service_name order by service_name) facilities
                from hospital_services where is_available group by hospital_id
            ) s on s.hospital_id=h.id and h.is_verified
            """;
    private static final String DEPARTMENTS = "array_cat(t.departments,s.departments)";
    private static final String FACILITIES = """
            array_remove(array_cat(s.facilities, array[
              case when h.is_verified and h.emergency_available then 'Emergency care' end,
              case when h.is_verified and h.available_icu_beds>0 then 'ICU' end]),null)
            """;

    public PagedResponse<HospitalCard> hospitals(HospitalQuery q) {
        var f = new Filter(q.page, q.size, q.location);
        String depts = "array_to_string(" + DEPARTMENTS + ",' ')";
        String facilities = "array_to_string(" + FACILITIES + ",' ')";
        String specialties = "array_to_string(t.specialties,' ')";
        f.contains("q", q.q, "concat_ws(' ',h.name,h.city,h.address_line,h.state,h.pincode,replace(h.hospital_type,'_',' '),"
                + "t.doctors," + depts + "," + specialties + "," + facilities + ")");
        if (q.type != null) f.add("type", q.type.name(), "h.hospital_type=:type");
        f.contains("department",q.department,depts);
        f.contains("specialty",q.specialization,specialties);
        f.contains("facility",q.facility,facilities);
        f.contains("doctor",q.doctor,"t.doctors");
        String from = HOSPITALS + f.where;
        var count = db.queryForObject("select count(*) " + from, f.args, Long.class);
        var rows = db.query("select h.id,h.name,h.address_line,h.city,h.state,h.pincode,h.hospital_type,h.is_verified,"
                + "coalesce(t.doctor_count,0)," + DEPARTMENTS + ",t.specialties," + FACILITIES
                + " " + from + " order by lower(h.name),h.id" + PAGE, f.args, (rs,i) -> new HospitalCard(
                rs.getLong(1),rs.getString(2),rs.getString(3),rs.getString(4),rs.getString(5),rs.getString(6),
                rs.getString(7),rs.getBoolean(8),rs.getInt(9),values(rs.getArray(10)),values(rs.getArray(11)),
                values(rs.getArray(12))));
        return f.page(rows, count);
    }

    private static List<String> values(java.sql.Array array) throws java.sql.SQLException {
        return array == null ? List.of() : Arrays.stream((String[])array.getArray()).distinct().sorted().toList();
    }
}
