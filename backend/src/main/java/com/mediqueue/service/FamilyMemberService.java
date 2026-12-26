package com.mediqueue.service;

import com.mediqueue.dto.DoctorSchedule;
import com.mediqueue.entity.Notification;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.enums.Gender;
import com.mediqueue.entity.enums.NotificationChannel;
import com.mediqueue.entity.enums.NotificationStatus;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.PatientRepository;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.Period;
import java.util.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@Profile("local & !beta")
@Transactional
public class FamilyMemberService {

    public static final Set<String> SUPPORTED_RELATIONSHIPS = Set.of(
            "Mother", "Father", "Spouse", "Son", "Daughter", "Brother", "Sister", "Parent", "Other");

    public record NewMemberRequest(
            @NotBlank(message = "Full name is required")
            @Size(min = 2, max = 150, message = "Full name must be 2 to 150 characters")
            String fullName,

            @NotNull(message = "Date of birth is required")
            @PastOrPresent(message = "Date of birth cannot be in the future")
            LocalDate dateOfBirth,

            @NotNull(message = "Gender is required")
            Gender gender,

            @NotBlank(message = "Relationship is required")
            @Size(max = 40)
            String relationship,

            @Size(max = 20)
            String contactPhone,

            Boolean guardianConfirmed,

            @Size(max = 100)
            List<@NotNull Long> distinctFrom
    ) {
        @Override
        public String toString() {
            return "NewMemberRequest[relationship=" + relationship + "]";
        }
    }

    public record LinkExistingRequest(
            @NotBlank(message = "MADEASI Health ID is required")
            @Size(max = 32)
            String healthId,

            @NotNull(message = "Date of birth is required")
            LocalDate dateOfBirth,

            @NotBlank(message = "Registered mobile number is required")
            @Size(max = 20)
            String phone,

            @NotBlank(message = "Relationship is required")
            @Size(max = 40)
            String relationship
    ) {
        @Override
        public String toString() {
            return "LinkExistingRequest[relationship=" + relationship + "]";
        }
    }

    public record UpdateMemberRequest(
            @NotBlank(message = "Relationship is required")
            @Size(max = 40)
            String relationship,

            @Size(min = 2, max = 150)
            String fullName,

            @PastOrPresent
            LocalDate dateOfBirth,

            Gender gender,

            @Size(max = 20)
            String contactPhone
    ) {
        @Override
        public String toString() {
            return "UpdateMemberRequest[relationship=" + relationship + "]";
        }
    }

    public record FamilyMemberSummary(
            Long linkId,
            Long patientId,
            String fullName,
            LocalDate dateOfBirth,
            Integer age,
            Gender gender,
            String healthId,
            String relationship,
            String contactPhone,
            String linkMethod,
            String consentStatus,
            boolean identityVerified,
            boolean hasAccount,
            boolean shareMedicalHistory,
            boolean isGuardian,
            boolean checkedInBefore,
            long upcomingAppointmentsCount,
            OffsetDateTime createdAt
    ) {
    }

    public record IncomingLinkSummary(
            Long linkId,
            Long ownerUserId,
            String ownerName,
            String relationship,
            String consentStatus,
            boolean shareMedicalHistory,
            OffsetDateTime createdAt
    ) {
    }

    private final JdbcTemplate db;
    private final PatientRepository patients;
    private final NotificationService notifications;
    private final LiveUpdates live;
    private final TransactionTemplate independent;

    @Autowired(required = false)
    private Consultations consultations;

    @Autowired(required = false)
    private Prescriptions prescriptions;

    @Autowired(required = false)
    private FollowUpService followUps;

    public FamilyMemberService(
            JdbcTemplate db,
            PatientRepository patients,
            NotificationService notifications,
            LiveUpdates live,
            PlatformTransactionManager txManager) {
        this.db = db;
        this.patients = patients;
        this.notifications = notifications;
        this.live = live;
        this.independent = new TransactionTemplate(txManager);
        this.independent.setPropagationBehavior(TransactionTemplate.PROPAGATION_REQUIRES_NEW);
    }

    private long actorUserId(String email) {
        return db.queryForList("""
                SELECT id FROM users
                WHERE lower(email) = lower(?) AND is_active AND role = 'PATIENT' AND email_verified_at IS NOT NULL
                """, Long.class, email)
                .stream()
                .findFirst()
                .orElseThrow(() -> new AccessDeniedException("Verified patient account required."));
    }

    private static String normalizeRelationship(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new InvalidOperationException("Relationship is required.");
        }
        String trimmed = raw.trim();
        for (String allowed : SUPPORTED_RELATIONSHIPS) {
            if (allowed.equalsIgnoreCase(trimmed)) {
                return allowed;
            }
        }
        throw new InvalidOperationException("Choose a supported relationship (Mother, Father, Spouse, Son, Daughter, Brother, Sister, Other).");
    }

    private static String digitsOrNull(String value) {
        if (value == null || value.isBlank()) return null;
        String num = value.replaceAll("[ +()-]", "");
        if (!num.matches("[0-9]{7,15}")) {
            throw new InvalidOperationException("Enter a valid contact number (7-15 digits).");
        }
        return num;
    }

    private static boolean isMinor(LocalDate dob) {
        return Period.between(dob, LocalDate.now(DoctorSchedule.ZONE)).getYears() < 18;
    }

    private void audit(long actor, Long patientId, String table, Long recordId, String action, String event) {
        db.update("""
                INSERT INTO audit_logs(actor_user_id, patient_id, target_table, target_record_id, action, details_json)
                VALUES (?, ?, ?, ?, ?, jsonb_build_object('event', CAST(? AS text)))
                """, actor, patientId, table, recordId, action, event);
    }

    private AccessDeniedException denied(long actor, Long patientId, String table, Long recordId, String reason) {
        independent.executeWithoutResult(tx -> audit(actor, patientId, table, recordId, "ACCESS_DENIED", reason));
        return new AccessDeniedException(reason);
    }

    private void sendNotice(long recipientUserId, Long appointmentId, String type, String subject, String body) {
        Notification n = new Notification();
        n.setChannel(NotificationChannel.IN_APP);
        n.setStatus(NotificationStatus.DELIVERED);
        n.setRecipientAddress("user:" + recipientUserId);
        n.setNotificationType(type);
        n.setSubject(subject);
        n.setMessageBody(body);
        notifications.createNotification(n, recipientUserId, appointmentId);
        live.notifyPatientUser(recipientUserId);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> listMyFamily(String email) {
        long userId = actorUserId(email);
        LocalDate today = LocalDate.now(DoctorSchedule.ZONE);

        List<FamilyMemberSummary> members = db.query("""
                SELECT fm.id AS link_id,
                       p.id AS patient_id,
                       CASE WHEN fm.consent_status = 'GRANTED' THEN p.full_name ELSE 'Awaiting patient consent' END AS full_name,
                       CASE WHEN fm.consent_status = 'GRANTED' THEN p.date_of_birth ELSE NULL END AS date_of_birth,
                       p.gender,
                       p.madeasi_health_id,
                       fm.relationship,
                       CASE WHEN fm.consent_status = 'GRANTED' THEN COALESCE(u.phone, p.contact_phone) ELSE NULL END AS contact_phone,
                       fm.link_method,
                       fm.consent_status,
                       p.identity_verified,
                       p.has_account,
                       fm.share_medical_history,
                       fm.is_guardian,
                       EXISTS (
                           SELECT 1 FROM appointments a
                           WHERE a.patient_id = p.id AND a.checked_in_by_user_id IS NOT NULL
                       ) AS checked_in_before,
                       (
                           SELECT COUNT(*) FROM appointments a
                           WHERE a.patient_id = p.id
                             AND (a.booked_by_user_id = fm.owner_user_id OR fm.consent_status = 'GRANTED')
                             AND a.appointment_date >= ?
                             AND a.status IN ('CONFIRMED', 'BOOKED', 'CHECKED_IN', 'WAITING', 'CALLED', 'IN_CONSULTATION', 'EMERGENCY_LEAVE')
                       ) AS upcoming_count,
                       fm.created_at
                FROM family_members fm
                JOIN patients p ON p.id = fm.patient_id
                LEFT JOIN users u ON u.id = p.user_id
                WHERE fm.owner_user_id = ?
                  AND fm.consent_status IN ('PENDING', 'GRANTED')
                ORDER BY CASE WHEN fm.consent_status = 'GRANTED' THEN 0 ELSE 1 END, p.full_name, fm.id
                """, (rs, i) -> {
            LocalDate dob = rs.getObject("date_of_birth", LocalDate.class);
            Integer age = dob == null ? null : Period.between(dob, today).getYears();
            return new FamilyMemberSummary(
                    rs.getLong("link_id"),
                    rs.getLong("patient_id"),
                    rs.getString("full_name"),
                    dob,
                    age,
                    Gender.valueOf(rs.getString("gender")),
                    rs.getString("madeasi_health_id"),
                    rs.getString("relationship"),
                    rs.getString("contact_phone"),
                    rs.getString("link_method"),
                    rs.getString("consent_status"),
                    rs.getBoolean("identity_verified"),
                    rs.getBoolean("has_account"),
                    rs.getBoolean("share_medical_history"),
                    rs.getBoolean("is_guardian"),
                    rs.getBoolean("checked_in_before"),
                    rs.getLong("upcoming_count"),
                    rs.getObject("created_at", OffsetDateTime.class)
            );
        }, today, userId);

        List<IncomingLinkSummary> incoming = db.query("""
                SELECT fm.id AS link_id,
                       fm.owner_user_id,
                       COALESCE(op.full_name, ou.email) AS owner_name,
                       fm.relationship,
                       fm.consent_status,
                       fm.share_medical_history,
                       fm.created_at
                FROM family_members fm
                JOIN patients self_p ON self_p.id = fm.patient_id
                JOIN users ou ON ou.id = fm.owner_user_id
                LEFT JOIN patients op ON op.user_id = ou.id
                WHERE self_p.user_id = ?
                  AND fm.consent_status IN ('PENDING', 'GRANTED')
                ORDER BY CASE WHEN fm.consent_status = 'PENDING' THEN 0 ELSE 1 END, fm.id DESC
                """, (rs, i) -> new IncomingLinkSummary(
                rs.getLong("link_id"),
                rs.getLong("owner_user_id"),
                rs.getString("owner_name"),
                rs.getString("relationship"),
                rs.getString("consent_status"),
                rs.getBoolean("share_medical_history"),
                rs.getObject("created_at", OffsetDateTime.class)
        ), userId);

        return Map.of("members", members, "incomingRequests", incoming);
    }

    public FamilyMemberSummary addNewDependent(String email, NewMemberRequest request) {
        long userId = actorUserId(email);
        String relationship = normalizeRelationship(request.relationship());
        String trimmedName = request.fullName().trim();
        if (trimmedName.length() < 2) {
            throw new InvalidOperationException("Enter the family member's full name.");
        }
        String phone = digitsOrNull(request.contactPhone());
        boolean minor = isMinor(request.dateOfBirth());
        if (minor && !Boolean.TRUE.equals(request.guardianConfirmed())) {
            throw new InvalidOperationException("Confirm guardian authority before registering a minor.");
        }

        // Serialize additions for the same booking account.
        db.queryForList("SELECT pg_advisory_xact_lock(?)", userId);

        // Reject if an existing verified MADEASI account patient clearly matches name + DOB + phone.
        if (phone != null) {
            List<Long> verifiedMatches = db.queryForList("""
                    SELECT p.id FROM patients p
                    JOIN users u ON u.id = p.user_id
                    WHERE lower(btrim(p.full_name)) = lower(btrim(?))
                      AND p.date_of_birth = ?
                      AND regexp_replace(u.phone, '[^0-9]', '', 'g') = ?
                      AND u.is_active
                    """, Long.class, trimmedName, request.dateOfBirth(), phone);
            if (!verifiedMatches.isEmpty()) {
                throw new DuplicateResourceException(
                        "An existing MADEASI patient matches these details. Link them using their Health ID instead.");
            }
        }

        // Prevent duplicate unverified dependent profiles for the same owner unless explicitly distinct.
        List<Long> duplicateCandidates = db.queryForList("""
                SELECT p.id FROM family_members fm
                JOIN patients p ON p.id = fm.patient_id
                WHERE fm.owner_user_id = ?
                  AND fm.consent_status IN ('PENDING', 'GRANTED')
                  AND lower(btrim(p.full_name)) = lower(btrim(?))
                  AND p.date_of_birth = ?
                ORDER BY p.id
                """, Long.class, userId, trimmedName, request.dateOfBirth());

        if (!duplicateCandidates.isEmpty()) {
            Set<Long> confirmedDistinct = request.distinctFrom() == null ? Set.of() : new HashSet<>(request.distinctFrom());
            if (!confirmedDistinct.equals(new HashSet<>(duplicateCandidates))) {
                throw new DuplicateResourceException(
                        "A family member with matching name and date of birth is already linked. Select them or confirm this is a different person.");
            }
        }

        Patient p = new Patient();
        p.setUser(null);
        p.setHasAccount(Boolean.FALSE);
        p.setIdentityVerified(Boolean.FALSE);
        p.setFullName(trimmedName);
        p.setDateOfBirth(request.dateOfBirth());
        p.setGender(request.gender());
        p.setContactPhone(phone);
        p.setMadeasiHealthId("MQ-" + UUID.randomUUID().toString().replace("-", "").substring(0, 20));
        p.setHospitalPatientId(p.getMadeasiHealthId());
        Patient saved = patients.save(p);

        Long linkId = db.queryForObject("""
                INSERT INTO family_members (
                    owner_user_id, patient_id, relationship, link_method, consent_status,
                    share_medical_history, is_guardian, responded_at
                ) VALUES (?, ?, ?, 'NEW_DEPENDENT', 'GRANTED', FALSE, ?, clock_timestamp())
                RETURNING id
                """, Long.class, userId, saved.getId(), relationship, minor && Boolean.TRUE.equals(request.guardianConfirmed()));

        audit(userId, saved.getId(), "patients", saved.getId(), "CREATE", "Added unverified family member " + relationship);
        audit(userId, saved.getId(), "family_members", linkId, "CREATE", "Linked dependent (" + relationship + ")");

        return getOwnedSummary(userId, linkId);
    }

    public FamilyMemberSummary linkExistingPatient(String email, LinkExistingRequest request) {
        long userId = actorUserId(email);
        String relationship = normalizeRelationship(request.relationship());
        String healthId = request.healthId().trim();
        String digits = digitsOrNull(request.phone());
        if (digits == null) {
            throw new InvalidOperationException("Enter the patient's registered contact number.");
        }

        // Strict multi-factor match (Health ID + DOB + registered contact). Neutral error prevents enumeration.
        var matches = db.queryForList("""
                SELECT p.id, p.user_id, p.has_account, p.identity_verified
                FROM patients p
                LEFT JOIN users u ON u.id = p.user_id
                WHERE upper(btrim(p.madeasi_health_id)) = upper(?)
                  AND p.date_of_birth = ?
                  AND regexp_replace(COALESCE(u.phone, p.contact_phone, ''), '[^0-9]', '', 'g') = ?
                  AND (p.user_id IS NULL OR (u.is_active AND u.role = 'PATIENT'))
                """, healthId, request.dateOfBirth(), digits);

        if (matches.size() != 1) {
            audit(userId, null, "family_members", null, "ACCESS_DENIED", "Health ID link lookup mismatch");
            throw new InvalidOperationException(
                    "No matching patient record was found. Verify the Health ID, date of birth, and registered mobile number.");
        }

        var target = matches.getFirst();
        long targetPatientId = ((Number) target.get("id")).longValue();
        Long targetUserId = target.get("user_id") instanceof Number n ? n.longValue() : null;
        if (targetUserId != null && targetUserId == userId) {
            throw new InvalidOperationException("You cannot add your own patient profile as a family member.");
        }

        boolean alreadyLinked = !db.queryForList("""
                SELECT id FROM family_members
                WHERE owner_user_id = ? AND patient_id = ? AND consent_status IN ('PENDING', 'GRANTED')
                """, Long.class, userId, targetPatientId).isEmpty();
        if (alreadyLinked) {
            throw new DuplicateResourceException("This family member is already linked or pending approval.");
        }

        boolean requiresOwnerApproval = targetUserId != null;
        String initialStatus = requiresOwnerApproval ? "PENDING" : "GRANTED";
        Long linkId = db.queryForObject("""
                INSERT INTO family_members (
                    owner_user_id, patient_id, relationship, link_method, consent_status,
                    share_medical_history, is_guardian, responded_at
                ) VALUES (?, ?, ?, 'EXISTING_HEALTH_ID', ?, FALSE, FALSE, CASE WHEN ? = 'GRANTED' THEN clock_timestamp() ELSE NULL END)
                RETURNING id
                """, Long.class, userId, targetPatientId, relationship, initialStatus, initialStatus);

        audit(userId, targetPatientId, "family_members", linkId, "CREATE",
                "Requested Health ID link (" + initialStatus + ") for " + relationship);

        if (requiresOwnerApproval) {
            String requesterLabel = db.queryForList("""
                    SELECT COALESCE(p.full_name, u.email) FROM users u LEFT JOIN patients p ON p.user_id = u.id WHERE u.id = ?
                    """, String.class, userId).stream().findFirst().orElse("Another MADEASI account");
            sendNotice(targetUserId, null, "FAMILY_LINK_REQUEST", "Family link request",
                    requesterLabel + " requested to add you as a family member (" + relationship + ") to help book appointments. Review in My Family Members.");
        }

        return getOwnedSummary(userId, linkId);
    }

    public void respondToIncomingLink(String email, long linkId, boolean approve) {
        long userId = actorUserId(email);
        var rows = db.queryForList("""
                SELECT fm.id, fm.owner_user_id, fm.patient_id, fm.consent_status, fm.relationship
                FROM family_members fm
                JOIN patients p ON p.id = fm.patient_id
                WHERE fm.id = ? AND p.user_id = ?
                FOR UPDATE OF fm
                """, linkId, userId);
        if (rows.isEmpty()) {
            throw denied(userId, null, "family_members", linkId, "Unauthorized response to family link request");
        }
        var row = rows.getFirst();
        long ownerUserId = ((Number) row.get("owner_user_id")).longValue();
        long patientId = ((Number) row.get("patient_id")).longValue();

        if (approve) {
            db.update("""
                    UPDATE family_members
                    SET consent_status = 'GRANTED', responded_at = clock_timestamp(), revoked_at = NULL, updated_at = clock_timestamp()
                    WHERE id = ?
                    """, linkId);
            audit(userId, patientId, "family_members", linkId, "CONSENT_GRANTED", "Patient approved family booking link");
            sendNotice(ownerUserId, null, "FAMILY_LINK_APPROVED", "Family member link approved",
                    "Your family member request (" + row.get("relationship") + ") was approved for appointment booking.");
        } else {
            db.update("""
                    UPDATE family_members
                    SET consent_status = 'REVOKED', share_medical_history = FALSE, revoked_at = clock_timestamp(), updated_at = clock_timestamp()
                    WHERE id = ?
                    """, linkId);
            audit(userId, patientId, "family_members", linkId, "CONSENT_REVOKED", "Patient declined family booking link");
            live.notifyPatientUser(ownerUserId);
        }
    }

    public void updateMedicalAccess(String email, long linkId, boolean grant) {
        long userId = actorUserId(email);
        var rows = db.queryForList("""
                SELECT fm.id, fm.owner_user_id, fm.patient_id, fm.consent_status
                FROM family_members fm
                JOIN patients p ON p.id = fm.patient_id
                WHERE fm.id = ? AND p.user_id = ? AND fm.consent_status = 'GRANTED'
                FOR UPDATE OF fm
                """, linkId, userId);
        if (rows.isEmpty()) {
            throw denied(userId, null, "family_members", linkId, "Unauthorized family medical consent update");
        }
        var row = rows.getFirst();
        long ownerUserId = ((Number) row.get("owner_user_id")).longValue();
        long patientId = ((Number) row.get("patient_id")).longValue();

        db.update("""
                UPDATE family_members
                SET share_medical_history = ?, updated_at = clock_timestamp()
                WHERE id = ?
                """, grant, linkId);
        audit(userId, patientId, "family_members", linkId,
                grant ? "CONSENT_GRANTED" : "CONSENT_REVOKED",
                grant ? "Granted family member medical history access" : "Revoked family member medical history access");
        live.notifyPatientUser(ownerUserId);
    }

    public FamilyMemberSummary updateFamilyMember(String email, long linkId, UpdateMemberRequest request) {
        long userId = actorUserId(email);
        String relationship = normalizeRelationship(request.relationship());

        var rows = db.queryForList("""
                SELECT fm.id, p.id AS patient_id, p.user_id, p.has_account, p.identity_verified,
                       p.full_name, p.date_of_birth, p.gender, p.contact_phone
                FROM family_members fm
                JOIN patients p ON p.id = fm.patient_id
                WHERE fm.id = ? AND fm.owner_user_id = ? AND fm.consent_status = 'GRANTED'
                FOR UPDATE OF fm, p
                """, linkId, userId);
        if (rows.isEmpty()) {
            throw denied(userId, null, "family_members", linkId, "Unauthorized family member edit");
        }
        var row = rows.getFirst();
        long patientId = ((Number) row.get("patient_id")).longValue();
        boolean verifiedOrHasAccount = row.get("user_id") != null
                || Boolean.TRUE.equals(row.get("has_account"))
                || Boolean.TRUE.equals(row.get("identity_verified"));

        boolean demographicChangeRequested =
                (request.fullName() != null && !request.fullName().trim().equals(row.get("full_name")))
                || (request.dateOfBirth() != null && !request.dateOfBirth().equals(((java.sql.Date) row.get("date_of_birth")).toLocalDate()))
                || (request.gender() != null && !request.gender().name().equals(row.get("gender")))
                || (request.contactPhone() != null && !Objects.equals(digitsOrNull(request.contactPhone()), row.get("contact_phone")));

        if (verifiedOrHasAccount && demographicChangeRequested) {
            throw new InvalidOperationException(
                    "Verified patient identity fields cannot be modified from a family link. You can update the relationship label only.");
        }

        db.update("""
                UPDATE family_members SET relationship = ?, updated_at = clock_timestamp() WHERE id = ?
                """, relationship, linkId);

        if (!verifiedOrHasAccount && demographicChangeRequested) {
            String nextName = request.fullName() != null ? request.fullName().trim() : (String) row.get("full_name");
            LocalDate nextDob = request.dateOfBirth() != null
                    ? request.dateOfBirth()
                    : ((java.sql.Date) row.get("date_of_birth")).toLocalDate();
            String nextGender = request.gender() != null ? request.gender().name() : (String) row.get("gender");
            String nextPhone = request.contactPhone() != null
                    ? digitsOrNull(request.contactPhone())
                    : (String) row.get("contact_phone");

            db.update("""
                    UPDATE patients
                    SET full_name = ?, date_of_birth = ?, gender = ?, contact_phone = ?, updated_at = clock_timestamp()
                    WHERE id = ?
                    """, nextName, nextDob, nextGender, nextPhone, patientId);
        }

        audit(userId, patientId, "family_members", linkId, "UPDATE", "Updated family member relationship/profile");
        return getOwnedSummary(userId, linkId);
    }

    public void unlinkFamilyMember(String email, long linkId) {
        long userId = actorUserId(email);
        var rows = db.queryForList("""
                SELECT fm.id, fm.owner_user_id, fm.patient_id, p.user_id AS patient_user_id
                FROM family_members fm
                JOIN patients p ON p.id = fm.patient_id
                WHERE fm.id = ? AND fm.consent_status IN ('PENDING', 'GRANTED')
                FOR UPDATE OF fm
                """, linkId);
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Family link", "id", linkId);
        }
        var row = rows.getFirst();
        long ownerUserId = ((Number) row.get("owner_user_id")).longValue();
        Long patientUserId = row.get("patient_user_id") instanceof Number n ? n.longValue() : null;
        long patientId = ((Number) row.get("patient_id")).longValue();

        if (ownerUserId != userId && !Objects.equals(patientUserId, userId)) {
            throw denied(userId, patientId, "family_members", linkId, "Unauthorized unlink attempt");
        }

        // Remove only the relationship link. Never delete patient identity, appointments, or clinical records.
        db.update("""
                UPDATE family_members
                SET consent_status = 'REVOKED', share_medical_history = FALSE,
                    revoked_at = clock_timestamp(), updated_at = clock_timestamp()
                WHERE id = ?
                """, linkId);

        audit(userId, patientId, "family_members", linkId, "CONSENT_REVOKED",
                "Family member unlinked while preserving medical identity and records");
        live.notifyPatientUser(ownerUserId);
        if (patientUserId != null) {
            live.notifyPatientUser(patientUserId);
        }
    }

    public Map<String, Object> memberOverview(String email, long linkId) {
        long userId = actorUserId(email);
        FamilyMemberSummary member = getOwnedSummary(userId, linkId);
        if (!"GRANTED".equals(member.consentStatus())) {
            throw new InvalidOperationException("Waiting for the family member to approve this link.");
        }

        List<Map<String, Object>> appointments = db.queryForList("""
                SELECT a.id, to_char(a.appointment_date, 'YYYY-MM-DD') AS appointment_date,
                       to_char(a.slot_time, 'HH24:MI:SS') AS slot_time, a.status, a.queue_token,
                       a.booking_source, a.appointment_type, a.family_relationship,
                       d.full_name AS doctor_name, d.specialization, h.name AS hospital_name,
                       a.booked_by_user_id = ? AS booked_by_me
                FROM appointments a
                JOIN doctors d ON d.id = a.doctor_id
                JOIN hospitals h ON h.id = a.hospital_id
                WHERE a.patient_id = ?
                  AND (a.booked_by_user_id = ? OR ? = TRUE)
                ORDER BY a.appointment_date DESC, a.slot_time DESC, a.id DESC
                LIMIT 30
                """, userId, member.patientId(), userId, isMedicalAccessAuthorized(userId, linkId));

        boolean medicalAllowed = isMedicalAccessAuthorized(userId, linkId);
        audit(userId, member.patientId(), "family_members", linkId, "VIEW", "Viewed permitted family member appointment overview");

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("member", member);
        result.put("appointments", appointments);
        result.put("medicalAccessAuthorized", medicalAllowed);
        return result;
    }

    public List<Map<String, Object>> authorizedMedicalHistory(String email, long linkId) {
        long userId = actorUserId(email);
        var link = requireActiveLinkForMedicalAccess(userId, linkId);
        long patientId = ((Number) link.get("patient_id")).longValue();
        if (consultations == null) {
            return List.of();
        }
        return consultations.timeline(userId, patientId, null, null);
    }

    public Map<String, Object> authorizedHealthRecords(String email, long linkId) {
        long userId = actorUserId(email);
        var link = requireActiveLinkForMedicalAccess(userId, linkId);
        long patientId = ((Number) link.get("patient_id")).longValue();
        FamilyMemberSummary member = getOwnedSummary(userId, linkId);
        var today = LocalDate.now(DoctorSchedule.ZONE);
        var profile = db.queryForMap("""
                SELECT p.id AS patient_id, p.full_name, p.madeasi_health_id, p.gender,
                       to_char(p.date_of_birth, 'YYYY-MM-DD') AS date_of_birth,
                       CASE WHEN p.date_of_birth IS NULL OR p.date_of_birth > ? OR p.date_of_birth < DATE '1900-01-01' THEN NULL
                            ELSE extract(year from age(?, p.date_of_birth))::int END AS age,
                       p.blood_group, p.allergies_summary, p.chronic_conditions,
                       x.previous_surgeries, x.family_history, x.current_medications
                FROM patients p
                LEFT JOIN patient_profile_details x ON x.patient_id = p.id
                WHERE p.id = ?
                """, today, today, patientId);
        List<Map<String, Object>> records = consultations != null
                ? consultations.timeline(userId, patientId, null, null)
                : List.of();
        List<Map<String, Object>> memberFollowUps = followUps != null
                ? followUps.listForPatient(patientId)
                : List.of();
        return Map.of(
                "member", member,
                "profile", profile,
                "records", records,
                "followUps", memberFollowUps
        );
    }

    public byte[] authorizedPrescriptionPdf(String email, long linkId, long versionId) {
        long userId = actorUserId(email);
        var link = requireActiveLinkForMedicalAccess(userId, linkId);
        long patientId = ((Number) link.get("patient_id")).longValue();
        if (prescriptions == null) {
            throw new InvalidOperationException("Prescriptions service unavailable.");
        }
        var version = prescriptions.forAuthorizedPatient(patientId, versionId);
        long appointmentId = version.document().visit().appointment();
        byte[] pdf = PrescriptionPdf.render(version);
        audit(userId, patientId, "prescription_versions", appointmentId, "EXPORT",
                "Authorized family prescription PDF version " + version.version());
        return pdf;
    }

    private boolean isMedicalAccessAuthorized(long userId, long linkId) {
        var rows = db.queryForList("""
                SELECT fm.share_medical_history, fm.is_guardian,
                       p.user_id, p.has_account, p.identity_verified, p.date_of_birth
                FROM family_members fm
                JOIN patients p ON p.id = fm.patient_id
                WHERE fm.id = ? AND fm.owner_user_id = ? AND fm.consent_status = 'GRANTED'
                """, linkId, userId);
        if (rows.isEmpty()) return false;
        var row = rows.getFirst();
        if (Boolean.TRUE.equals(row.get("share_medical_history"))) {
            return true;
        }
        // Only a verified guardian of a minor (<18) without an independent account has guardian summary access.
        boolean noAccount = row.get("user_id") == null && !Boolean.TRUE.equals(row.get("has_account"));
        LocalDate dob = ((java.sql.Date) row.get("date_of_birth")).toLocalDate();
        return noAccount && Boolean.TRUE.equals(row.get("is_guardian"))
                && Boolean.TRUE.equals(row.get("identity_verified")) && isMinor(dob);
    }

    private Map<String, Object> requireActiveLinkForMedicalAccess(long userId, long linkId) {
        var rows = db.queryForList("""
                SELECT fm.id, fm.patient_id
                FROM family_members fm
                WHERE fm.id = ? AND fm.owner_user_id = ? AND fm.consent_status = 'GRANTED'
                """, linkId, userId);
        if (rows.isEmpty()) {
            throw denied(userId, null, "family_members", linkId, "No active family member link");
        }
        long patientId = ((Number) rows.getFirst().get("patient_id")).longValue();
        if (!isMedicalAccessAuthorized(userId, linkId)) {
            throw denied(userId, patientId, "health_records", linkId,
                    "Family medical records require explicit patient or guardian consent");
        }
        return rows.getFirst();
    }

    private FamilyMemberSummary getOwnedSummary(long userId, long linkId) {
        LocalDate today = LocalDate.now(DoctorSchedule.ZONE);
        var list = db.query("""
                SELECT fm.id AS link_id,
                       p.id AS patient_id,
                       CASE WHEN fm.consent_status = 'GRANTED' THEN p.full_name ELSE 'Awaiting patient consent' END AS full_name,
                       CASE WHEN fm.consent_status = 'GRANTED' THEN p.date_of_birth ELSE NULL END AS date_of_birth,
                       p.gender,
                       p.madeasi_health_id,
                       fm.relationship,
                       CASE WHEN fm.consent_status = 'GRANTED' THEN COALESCE(u.phone, p.contact_phone) ELSE NULL END AS contact_phone,
                       fm.link_method,
                       fm.consent_status,
                       p.identity_verified,
                       p.has_account,
                       fm.share_medical_history,
                       fm.is_guardian,
                       EXISTS (
                           SELECT 1 FROM appointments a
                           WHERE a.patient_id = p.id AND a.checked_in_by_user_id IS NOT NULL
                       ) AS checked_in_before,
                       (
                           SELECT COUNT(*) FROM appointments a
                           WHERE a.patient_id = p.id
                             AND a.appointment_date >= ?
                             AND a.status IN ('CONFIRMED', 'BOOKED', 'CHECKED_IN', 'WAITING', 'CALLED', 'IN_CONSULTATION', 'EMERGENCY_LEAVE')
                       ) AS upcoming_count,
                       fm.created_at
                FROM family_members fm
                JOIN patients p ON p.id = fm.patient_id
                LEFT JOIN users u ON u.id = p.user_id
                WHERE fm.id = ? AND fm.owner_user_id = ?
                """, (rs, i) -> {
            LocalDate dob = rs.getObject("date_of_birth", LocalDate.class);
            Integer age = dob == null ? null : Period.between(dob, today).getYears();
            return new FamilyMemberSummary(
                    rs.getLong("link_id"),
                    rs.getLong("patient_id"),
                    rs.getString("full_name"),
                    dob,
                    age,
                    Gender.valueOf(rs.getString("gender")),
                    rs.getString("madeasi_health_id"),
                    rs.getString("relationship"),
                    rs.getString("contact_phone"),
                    rs.getString("link_method"),
                    rs.getString("consent_status"),
                    rs.getBoolean("identity_verified"),
                    rs.getBoolean("has_account"),
                    rs.getBoolean("share_medical_history"),
                    rs.getBoolean("is_guardian"),
                    rs.getBoolean("checked_in_before"),
                    rs.getLong("upcoming_count"),
                    rs.getObject("created_at", OffsetDateTime.class)
            );
        }, today, linkId, userId);
        if (list.isEmpty()) {
            throw new ResourceNotFoundException("Family member", "id", linkId);
        }
        return list.getFirst();
    }
}
