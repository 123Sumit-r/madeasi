package com.mediqueue.service;

import com.mediqueue.account.PasswordRecovery;
import com.mediqueue.dto.DoctorSchedule;
import com.mediqueue.account.PasswordPolicy;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.UserRole;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.UserRepository;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.security.SecureRandom;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@org.springframework.context.annotation.Profile("local & !beta")
public class HospitalOperationsService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final String TEMP_UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final String TEMP_LOWER = "abcdefghijkmnopqrstuvwxyz";
    private static final String TEMP_DIGIT = "23456789";
    private static final String TEMP_ALL = TEMP_UPPER + TEMP_LOWER + TEMP_DIGIT;

    public record CreateReceptionistRequest(
            @NotBlank(message = "Full name is required")
            @Size(min = 2, max = 150, message = "Full name must be 2-150 characters")
            String fullName,

            @NotBlank(message = "Email is required")
            @Email(message = "Valid email is required")
            @Size(max = 255)
            String email,

            @NotBlank(message = "Mobile number is required")
            @Pattern(regexp = "^[0-9+\\-\\s]{7,20}$", message = "Valid mobile number is required")
            String phone
    ) {
        @Override
        public String toString() {
            return "CreateReceptionistRequest[email=" + email + "]";
        }
    }

    public record ReceptionistSummary(
            Long id,
            Long userId,
            Long hospitalId,
            String hospitalName,
            String fullName,
            String email,
            String phone,
            Boolean isActive,
            Boolean mustChangePassword,
            OffsetDateTime lastLoginAt,
            OffsetDateTime createdAt,
            Long recentActionsCount
    ) {
    }

    public record CreateReceptionistResult(
            ReceptionistSummary receptionist,
            String temporaryPassword
    ) {
        @Override
        public String toString() {
            return "CreateReceptionistResult[id=" + receptionist.id() + "]";
        }
    }

    public record ResetAccessRequest(Boolean sendEmailNotice) {
    }

    public record ResetAccessResult(
            Long receptionistId,
            Long userId,
            String email,
            String temporaryPassword,
            boolean mailDispatched
    ) {
        @Override
        public String toString() {
            return "ResetAccessResult[id=" + receptionistId + "]";
        }
    }

    public record OperationalPolicyDto(
            Long hospitalId,
            Integer lateArrivalGraceMins,
            Integer noShowCutoffMins,
            Boolean allowLateCheckIn,
            Boolean releaseNoShowSlot,
            QueueSettings queue,
            OffsetDateTime updatedAt
    ) {
    }

    public record OperationalPolicyUpdateRequest(
            @Min(value = 0, message = "Late arrival grace minutes cannot be negative")
            @Max(value = 240, message = "Late arrival grace minutes cannot exceed 240")
            Integer lateArrivalGraceMins,

            @Min(value = 0, message = "No-show cutoff minutes cannot be negative")
            @Max(value = 480, message = "No-show cutoff minutes cannot exceed 480")
            Integer noShowCutoffMins,

            @NotNull(message = "allowLateCheckIn is required")
            Boolean allowLateCheckIn,

            @NotNull(message = "releaseNoShowSlot is required")
            Boolean releaseNoShowSlot,
            @jakarta.validation.Valid QueueSettings queue
    ) {
    }

    private final JdbcTemplate db;
    private final UserRepository userRepository;
    private final HospitalRepository hospitalRepository;
    private final PasswordEncoder passwordEncoder;
    private final PasswordPolicy passwordPolicy;

    @Autowired private tools.jackson.databind.json.JsonMapper mapper;
    @Autowired private LiveUpdates queueLive;
    @Autowired private PasswordRecovery recovery;
    @Autowired private org.springframework.context.ApplicationEventPublisher events;
    @org.springframework.beans.factory.annotation.Value("${accounts.receptionist-temporary-minutes:}")
    private Long temporaryMinutes;
    @org.springframework.beans.factory.annotation.Value("${EMAIL_PROVIDER:mock}")
    private String provider;

    public record CredentialsChanged(long userId) {}
    public record RecoveryRequested(String email) {}
    @org.springframework.transaction.event.TransactionalEventListener
    public void deliver(RecoveryRequested request) {
        recovery.request(request.email());
    }

    private OffsetDateTime expiry() {
        if (temporaryMinutes==null) return null;
        if (temporaryMinutes<1) throw new InvalidOperationException("Configure positive temporary password minutes.");
        return OffsetDateTime.now().plusMinutes(temporaryMinutes);
    }

    // Serialize login against resets and suspensions. Never issue a temporary-session JWT.
    public void checkLogin(User user,String replacement) {
        String table=user.getRole()==UserRole.LAB_TECHNICIAN ? "lab_staff" : "hospital_receptionists";
        var rows=db.queryForList("""
            select r.id, r.must_change_password, r.temporary_expires_at<=clock_timestamp() expired
            from users u join %s r on r.user_id=u.id
            join hospitals h on h.id=r.hospital_id
            where u.id=? and u.password_hash=? and u.is_active and h.is_active
            for update of u
            """.formatted(table),user.getId(),user.getPasswordHash());
        if(rows.size()!=1) throw new InvalidOperationException("Access changed. Sign in again.");
        var row=rows.getFirst();
        if (!Boolean.TRUE.equals(row.get("must_change_password"))) return;
        if (Boolean.TRUE.equals(row.get("expired")))
            throw new InvalidOperationException("Temporary password expired. Contact your hospital administrator.");
        if (replacement==null) throw new InvalidOperationException("Change your temporary password to continue.");
        passwordPolicy.validate(replacement);
        if (passwordEncoder.matches(replacement,user.getPasswordHash()))
            throw new InvalidOperationException("Choose a different password.");
        user.setPasswordHash(passwordEncoder.encode(replacement));
        db.update("update "+table+" set must_change_password=false,temporary_expires_at=null,updated_at=now() where user_id=?",user.getId());
        revoke(user.getId());
        audit(user.getId(),table,(Long)row.get("id"),"UPDATE","Temporary password changed");
    }

    void revoke(long userId) {
        db.update("update password_reset_tokens set revoked=true where user_id=? and used_at is null and not revoked",userId);
        events.publishEvent(new CredentialsChanged(userId));
    }

    public HospitalOperationsService(
            JdbcTemplate db,
            UserRepository userRepository,
            HospitalRepository hospitalRepository,
            PasswordEncoder passwordEncoder,
            PasswordPolicy passwordPolicy) {
        this.db = db;
        this.userRepository = userRepository;
        this.hospitalRepository = hospitalRepository;
        this.passwordEncoder = passwordEncoder;
        this.passwordPolicy = passwordPolicy;
    }

    public Map<String, Object> myHospital(String adminEmail) {
        User admin = actor(adminEmail);
        Hospital hospital = hospitalRepository.findByAdminUserId(admin.getId()).stream()
                .filter(h -> Boolean.TRUE.equals(h.getIsActive()))
                .findFirst()
                .orElseGet(() -> hospitalRepository.findByAdminUserId(admin.getId()).stream().findFirst()
                        .orElseThrow(() -> new ResourceNotFoundException("Hospital", "adminEmail", adminEmail)));
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", hospital.getId());
        result.put("name", hospital.getName());
        result.put("city", hospital.getCity());
        result.put("state", hospital.getState());
        result.put("isActive", hospital.getIsActive());
        result.put("policy", getPolicy(hospital.getId()));
        return result;
    }

    @Transactional
    public CreateReceptionistResult createReceptionist(
            String adminEmail,
            long hospitalId,
            CreateReceptionistRequest request) {
        User admin = actor(adminEmail);
        Hospital hospital = requireHospital(hospitalId);

        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        String normalizedPhone = request.phone().trim();
        String fullName = request.fullName().trim();

        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new DuplicateResourceException("User", "email", normalizedEmail);
        }
        if (userRepository.existsByPhone(normalizedPhone)) {
            throw new DuplicateResourceException("User", "phone", normalizedPhone);
        }

        String rawPassword = generateCompliantPassword();
        passwordPolicy.validate(rawPassword);

        User user = new User();
        user.setEmail(normalizedEmail);
        user.setPhone(normalizedPhone);
        user.setPasswordHash(passwordEncoder.encode(rawPassword));
        user.setRole(UserRole.RECEPTIONIST);
        user.setIsActive(Boolean.TRUE);
        user.setIsVerified(Boolean.TRUE);
        User savedUser = userRepository.save(user);

        Long receptionistId = db.queryForObject("""
                INSERT INTO hospital_receptionists (user_id, hospital_id, full_name, created_by_user_id, must_change_password)
                VALUES (?, ?, ?, ?, TRUE)
                RETURNING id
                """, Long.class, savedUser.getId(), hospital.getId(), fullName, admin.getId());

        db.update("update hospital_receptionists set temporary_expires_at=? where id=?",expiry(),receptionistId);
        audit(admin.getId(), "hospital_receptionists", receptionistId, "CREATE",
                "Created receptionist " + fullName + " for hospital #" + hospital.getId());

        ReceptionistSummary summary = new ReceptionistSummary(
                receptionistId,
                savedUser.getId(),
                hospital.getId(),
                hospital.getName(),
                fullName,
                savedUser.getEmail(),
                savedUser.getPhone(),
                savedUser.getIsActive(),
                Boolean.TRUE,
                savedUser.getLastLoginAt(),
                savedUser.getCreatedAt(),
                0L
        );
        return new CreateReceptionistResult(summary, rawPassword);
    }

    public List<ReceptionistSummary> listReceptionists(long hospitalId) {
        requireHospital(hospitalId);
        return db.query("""
                SELECT r.id, r.user_id, r.hospital_id, h.name AS hospital_name,
                       r.full_name, u.email, u.phone, u.is_active, r.must_change_password,
                       u.last_login_at, r.created_at,
                       (SELECT COUNT(*) FROM audit_logs al
                        WHERE al.actor_user_id = r.user_id
                          AND al.target_table IN ('appointments', 'patients', 'hospital_receptionists', 'prescription_versions')) AS actions_count
                FROM hospital_receptionists r
                JOIN users u ON u.id = r.user_id
                JOIN hospitals h ON h.id = r.hospital_id
                WHERE r.hospital_id = ?
                ORDER BY r.id DESC
                """, (rs, idx) -> new ReceptionistSummary(
                rs.getLong("id"),
                rs.getLong("user_id"),
                rs.getLong("hospital_id"),
                rs.getString("hospital_name"),
                rs.getString("full_name"),
                rs.getString("email"),
                rs.getString("phone"),
                rs.getBoolean("is_active"),
                rs.getBoolean("must_change_password"),
                rs.getObject("last_login_at", OffsetDateTime.class),
                rs.getObject("created_at", OffsetDateTime.class),
                rs.getLong("actions_count")
        ), hospitalId);
    }

    @Transactional
    public ReceptionistSummary updateReceptionistStatus(
            String adminEmail,
            long hospitalId,
            long receptionistId,
            boolean active) {
        User admin = actor(adminEmail);
        ReceptionistSummary existing = requireReceptionist(hospitalId, receptionistId);
        db.update("UPDATE users SET is_active = ?, updated_at = clock_timestamp() WHERE id = ?",
                active, existing.userId());
        if(!active) revoke(existing.userId());
        db.update("UPDATE hospital_receptionists SET updated_at = clock_timestamp() WHERE id = ?",
                receptionistId);
        audit(admin.getId(), "hospital_receptionists", receptionistId, "UPDATE",
                (active ? "Activated" : "Deactivated") + " receptionist #" + receptionistId);
        return requireReceptionist(hospitalId, receptionistId);
    }

    @Transactional
    public ResetAccessResult resetReceptionistAccess(
            String adminEmail,
            long hospitalId,
            long receptionistId,
            boolean sendEmailNotice) {
        User admin = actor(adminEmail);
        Hospital hospital = requireHospital(hospitalId);
        ReceptionistSummary existing = requireReceptionist(hospitalId, receptionistId);

        String tempPassword = generateCompliantPassword();
        passwordPolicy.validate(tempPassword);

        // Changing password_hash automatically invalidates active JWT sessions when bind-password is enabled.
        db.update("UPDATE users SET password_hash = ?, updated_at = clock_timestamp() WHERE id = ?",
                passwordEncoder.encode(tempPassword), existing.userId());
        db.update("UPDATE hospital_receptionists SET must_change_password = TRUE, temporary_expires_at=?, updated_at = clock_timestamp() WHERE id = ?",
                expiry(),receptionistId);
        revoke(existing.userId());

        audit(admin.getId(), "hospital_receptionists", receptionistId, "UPDATE",
                "Reset receptionist credentials and revoked prior sessions for #" + receptionistId);

        boolean dispatched = sendEmailNotice && !provider.equals("mock") && existing.isActive();
        if (dispatched) events.publishEvent(new RecoveryRequested(existing.email()));
        return new ResetAccessResult(receptionistId, existing.userId(), existing.email(), tempPassword, dispatched);
    }

    public List<Map<String, Object>> receptionistActivity(long hospitalId, Long userIdFilter) {
        requireHospital(hospitalId);
        return db.queryForList("""
                SELECT al.id, al.actor_user_id AS user_id, r.full_name, u.email,
                       al.target_table, al.target_record_id, al.action,
                       al.details_json->>'event' AS event,
                       al.created_at
                FROM audit_logs al
                JOIN hospital_receptionists r ON r.user_id = al.actor_user_id
                JOIN users u ON u.id = r.user_id
                WHERE r.hospital_id = ?
                  AND (?::BIGINT IS NULL OR r.user_id = ?)
                  AND al.target_table IN ('appointments', 'patients', 'hospital_receptionists', 'prescription_versions')
                ORDER BY al.created_at DESC
                LIMIT 100
                """, hospitalId, userIdFilter, userIdFilter);
    }

    public OperationalPolicyDto getPolicy(long hospitalId) {
        requireHospital(hospitalId);
        var rows = db.query("""
                SELECT hospital_id, late_arrival_grace_mins, no_show_cutoff_mins,
                       allow_late_check_in, release_no_show_slot, queue_settings, updated_at
                FROM hospital_operational_policies
                WHERE hospital_id = ?
                """, (rs, idx) -> new OperationalPolicyDto(
                rs.getLong("hospital_id"),
                (Integer) rs.getObject("late_arrival_grace_mins"),
                (Integer) rs.getObject("no_show_cutoff_mins"),
                rs.getBoolean("allow_late_check_in"),
                rs.getBoolean("release_no_show_slot"),
                rs.getString("queue_settings")==null ? QueueSettings.UNSET : mapper.readValue(rs.getString("queue_settings"),QueueSettings.class),
                rs.getObject("updated_at", OffsetDateTime.class)
        ), hospitalId);
        if (!rows.isEmpty()) {
            return rows.getFirst();
        }
        // Grace and cutoff stay null until configured by the hospital administrator.
        return new OperationalPolicyDto(hospitalId, null, null, Boolean.TRUE, Boolean.TRUE, QueueSettings.UNSET, null);
    }

    @Transactional
    public OperationalPolicyDto updatePolicy(
            String adminEmail,
            long hospitalId,
            OperationalPolicyUpdateRequest request) {
        User admin = actor(adminEmail);
        requireHospital(hospitalId);
        db.update("""
                INSERT INTO hospital_operational_policies (
                    hospital_id, late_arrival_grace_mins, no_show_cutoff_mins,
                    allow_late_check_in, release_no_show_slot, queue_settings, updated_by_user_id, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?::jsonb, ?, clock_timestamp())
                ON CONFLICT (hospital_id) DO UPDATE SET
                    late_arrival_grace_mins = EXCLUDED.late_arrival_grace_mins,
                    no_show_cutoff_mins = EXCLUDED.no_show_cutoff_mins,
                    allow_late_check_in = EXCLUDED.allow_late_check_in,
                    release_no_show_slot = EXCLUDED.release_no_show_slot,
                    queue_settings = coalesce(EXCLUDED.queue_settings,hospital_operational_policies.queue_settings),
                    updated_by_user_id = EXCLUDED.updated_by_user_id,
                    updated_at = clock_timestamp()
                """,
                hospitalId,
                request.lateArrivalGraceMins(),
                request.noShowCutoffMins(),
                request.allowLateCheckIn(),
                request.releaseNoShowSlot(),
                request.queue()==null ? null : mapper.writeValueAsString(request.queue()), admin.getId());
        for(long doctor:db.queryForList("select id from doctors where hospital_id=? order by id for update",Long.class,hospitalId))
            queueLive.doctor(doctor,null,false);

        audit(admin.getId(), "hospital_operational_policies", hospitalId, "UPDATE",
                "Updated hospital operational policy for hospital #" + hospitalId);
        return getPolicy(hospitalId);
    }

    public Map<String, Object> statistics(long hospitalId, LocalDate date) {
        Hospital hospital = requireHospital(hospitalId);
        LocalDate targetDate = date != null ? date : LocalDate.now(DoctorSchedule.ZONE);

        Map<String, Object> counts = db.queryForMap("""
                SELECT
                    COUNT(*)::BIGINT AS total_appointments,
                    COUNT(*) FILTER (WHERE booking_source = 'ONLINE')::BIGINT AS online_appointments,
                    COUNT(*) FILTER (WHERE booking_source = 'WALK_IN')::BIGINT AS walk_in_appointments,
                    COUNT(*) FILTER (WHERE status IN ('CONFIRMED', 'BOOKED'))::BIGINT AS confirmed_count,
                    COUNT(*) FILTER (WHERE status = 'CHECKED_IN')::BIGINT AS checked_in_count,
                    COUNT(*) FILTER (WHERE status = 'WAITING')::BIGINT AS waiting_count,
                    COUNT(*) FILTER (WHERE status = 'CALLED')::BIGINT AS called_count,
                    COUNT(*) FILTER (WHERE status = 'IN_CONSULTATION')::BIGINT AS in_consultation_count,
                    COUNT(*) FILTER (WHERE status = 'CONSULTATION_COMPLETED')::BIGINT AS consultation_completed_count,
                    COUNT(*) FILTER (WHERE status IN ('VISIT_COMPLETED', 'COMPLETED'))::BIGINT AS completed_visits_count,
                    COUNT(*) FILTER (WHERE status = 'CANCELLED')::BIGINT AS cancelled_count,
                    COUNT(*) FILTER (WHERE status = 'NO_SHOW')::BIGINT AS no_show_count,
                    COUNT(*) FILTER (WHERE status = 'RESCHEDULED')::BIGINT AS rescheduled_count,
                    ROUND(AVG(
                        EXTRACT(EPOCH FROM (COALESCE(consultation_started_at, called_at) - checked_in_at)) / 60.0
                    ) FILTER (WHERE checked_in_at IS NOT NULL AND COALESCE(consultation_started_at, called_at) IS NOT NULL), 1) AS avg_wait_mins
                FROM appointments
                WHERE hospital_id = ? AND appointment_date = ?
                """, hospitalId, targetDate);

        Long activeReceptionists = db.queryForObject("""
                SELECT COUNT(*) FROM hospital_receptionists r
                JOIN users u ON u.id = r.user_id
                WHERE r.hospital_id = ? AND u.is_active = TRUE
                """, Long.class, hospitalId);

        List<Map<String, Object>> doctorWorkload = db.queryForList("""
                SELECT d.id AS doctor_id,
                       d.full_name AS doctor_name,
                       d.department,
                       d.specialization,
                       d.is_available,
                       EXISTS (
                           SELECT 1 FROM doctor_profile_details qp
                           WHERE qp.doctor_id = d.id AND qp.queue_paused_on = ?
                       ) AS queue_paused,
                       COUNT(a.id)::BIGINT AS total_today,
                       COUNT(a.id) FILTER (WHERE a.status IN ('CHECKED_IN', 'WAITING', 'CALLED'))::BIGINT AS waiting_count,
                       COUNT(a.id) FILTER (WHERE a.status = 'IN_CONSULTATION')::BIGINT AS in_consultation_count,
                       COUNT(a.id) FILTER (WHERE a.status = 'CONSULTATION_COMPLETED')::BIGINT AS consultation_completed_count,
                       COUNT(a.id) FILTER (WHERE a.status IN ('VISIT_COMPLETED', 'COMPLETED'))::BIGINT AS completed_visits_count,
                       COUNT(a.id) FILTER (WHERE a.status = 'NO_SHOW')::BIGINT AS no_show_count,
                       COUNT(a.id) FILTER (WHERE a.status = 'CANCELLED')::BIGINT AS cancelled_count,
                       MIN(a.queue_token) FILTER (WHERE a.status IN ('CALLED', 'IN_CONSULTATION')) AS current_token
                FROM doctors d
                JOIN users du ON du.id = d.user_id
                LEFT JOIN appointments a
                       ON a.doctor_id = d.id AND a.hospital_id = d.hospital_id AND a.appointment_date = ?
                WHERE d.hospital_id = ? AND d.association_status = 'ACTIVE' AND du.is_active = TRUE
                GROUP BY d.id, d.full_name, d.department, d.specialization, d.is_available
                ORDER BY d.full_name
                """, targetDate, targetDate, hospitalId);

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("hospitalId", hospital.getId());
        response.put("hospitalName", hospital.getName());
        response.put("date", targetDate);
        response.put("activeReceptionists", activeReceptionists == null ? 0L : activeReceptionists);
        response.put("totalAppointments", ((Number) counts.get("total_appointments")).longValue());
        response.put("onlineAppointments", ((Number) counts.get("online_appointments")).longValue());
        response.put("walkInAppointments", ((Number) counts.get("walk_in_appointments")).longValue());
        response.put("confirmedCount", ((Number) counts.get("confirmed_count")).longValue());
        response.put("checkedInCount", ((Number) counts.get("checked_in_count")).longValue());
        response.put("waitingCount", ((Number) counts.get("waiting_count")).longValue());
        response.put("calledCount", ((Number) counts.get("called_count")).longValue());
        response.put("inConsultationCount", ((Number) counts.get("in_consultation_count")).longValue());
        response.put("consultationCompletedCount", ((Number) counts.get("consultation_completed_count")).longValue());
        response.put("completedVisitsCount", ((Number) counts.get("completed_visits_count")).longValue());
        response.put("cancelledCount", ((Number) counts.get("cancelled_count")).longValue());
        response.put("noShowCount", ((Number) counts.get("no_show_count")).longValue());
        response.put("rescheduledCount", ((Number) counts.get("rescheduled_count")).longValue());
        response.put("averageWaitingMins", counts.get("avg_wait_mins"));
        response.put("doctorWorkload", doctorWorkload);
        return response;
    }

    private ReceptionistSummary requireReceptionist(long hospitalId, long receptionistId) {
        var rows = db.query("""
                SELECT r.id, r.user_id, r.hospital_id, h.name AS hospital_name,
                       r.full_name, u.email, u.phone, u.is_active, r.must_change_password,
                       u.last_login_at, r.created_at,
                       (SELECT COUNT(*) FROM audit_logs al
                        WHERE al.actor_user_id = r.user_id
                          AND al.target_table IN ('appointments', 'patients', 'hospital_receptionists', 'prescription_versions')) AS actions_count
                FROM hospital_receptionists r
                JOIN users u ON u.id = r.user_id
                JOIN hospitals h ON h.id = r.hospital_id
                WHERE r.hospital_id = ? AND r.id = ? AND u.role='RECEPTIONIST'
                """, (rs, idx) -> new ReceptionistSummary(
                rs.getLong("id"),
                rs.getLong("user_id"),
                rs.getLong("hospital_id"),
                rs.getString("hospital_name"),
                rs.getString("full_name"),
                rs.getString("email"),
                rs.getString("phone"),
                rs.getBoolean("is_active"),
                rs.getBoolean("must_change_password"),
                rs.getObject("last_login_at", OffsetDateTime.class),
                rs.getObject("created_at", OffsetDateTime.class),
                rs.getLong("actions_count")
        ), hospitalId, receptionistId);
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Receptionist", "id", receptionistId);
        }
        return rows.getFirst();
    }

    private Hospital requireHospital(long hospitalId) {
        return hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new ResourceNotFoundException("Hospital", "id", hospitalId));
    }

    private User actor(String email) {
        return userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new InvalidOperationException("Authenticated administrator account not found"));
    }

    private void audit(long actorUserId, String targetTable, Long targetId, String action, String event) {
        db.update("""
                INSERT INTO audit_logs (actor_user_id, target_table, target_record_id, action, details_json)
                VALUES (?, ?, ?, ?, jsonb_build_object('event', CAST(? AS text)))
                """, actorUserId, targetTable, targetId, action, event);
    }

    String generateCompliantPassword() {
        StringBuilder sb = new StringBuilder("-");
        sb.append(TEMP_UPPER.charAt(RANDOM.nextInt(TEMP_UPPER.length())));
        sb.append(TEMP_LOWER.charAt(RANDOM.nextInt(TEMP_LOWER.length())));
        sb.append(TEMP_DIGIT.charAt(RANDOM.nextInt(TEMP_DIGIT.length())));
        while (sb.length() < Math.max(20,passwordPolicy.minimumLength())) {
            sb.append(TEMP_ALL.charAt(RANDOM.nextInt(TEMP_ALL.length())));
        }
        return sb.toString();
    }
}
