package com.mediqueue.security;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.DiagnosticReport;
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.Feedback;
import com.mediqueue.entity.HealthRecord;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.HospitalService;
import com.mediqueue.entity.Notification;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.PatientConsent;
import com.mediqueue.entity.Payment;
import com.mediqueue.entity.User;
import com.mediqueue.entity.enums.AppointmentStatus;
import com.mediqueue.entity.enums.ConsentStatus;
import com.mediqueue.repository.AiTriageLogRepository;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.DiagnosticReportRepository;
import com.mediqueue.repository.DoctorRepository;
import com.mediqueue.repository.FeedbackRepository;
import com.mediqueue.repository.HealthRecordRepository;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.HospitalServiceRepository;
import com.mediqueue.repository.NotificationRepository;
import com.mediqueue.repository.PatientConsentRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.repository.PaymentRepository;
import com.mediqueue.repository.UserRepository;
import com.mediqueue.entity.enums.ConsentScope;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Centralized role and resource-ownership authorization helper for SpEL @PreAuthorize checks.
 */
@Component("authz")
@Transactional(readOnly = true)
public class AccessControlService {

    @org.springframework.beans.factory.annotation.Autowired(required=false)
    private DoctorScope doctorScope;

    private Optional<Doctor> currentDoctor(Long user) {
        return doctorScope==null ? doctorRepository.findByUserId(user) : doctorScope.selected(user);
    }

    private final UserRepository userRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final HospitalRepository hospitalRepository;
    private final AppointmentRepository appointmentRepository;
    private final HealthRecordRepository healthRecordRepository;
    private final PaymentRepository paymentRepository;
    private final DiagnosticReportRepository diagnosticReportRepository;
    private final FeedbackRepository feedbackRepository;
    private final NotificationRepository notificationRepository;
    private final HospitalServiceRepository hospitalServiceRepository;
    private final AiTriageLogRepository aiTriageLogRepository;
    private final PatientConsentRepository patientConsentRepository;

    public AccessControlService(
            UserRepository userRepository,
            PatientRepository patientRepository,
            DoctorRepository doctorRepository,
            HospitalRepository hospitalRepository,
            AppointmentRepository appointmentRepository,
            HealthRecordRepository healthRecordRepository,
            PaymentRepository paymentRepository,
            DiagnosticReportRepository diagnosticReportRepository,
            FeedbackRepository feedbackRepository,
            NotificationRepository notificationRepository,
            HospitalServiceRepository hospitalServiceRepository,
            AiTriageLogRepository aiTriageLogRepository,
            PatientConsentRepository patientConsentRepository) {
        this.userRepository = userRepository;
        this.patientRepository = patientRepository;
        this.doctorRepository = doctorRepository;
        this.hospitalRepository = hospitalRepository;
        this.appointmentRepository = appointmentRepository;
        this.healthRecordRepository = healthRecordRepository;
        this.paymentRepository = paymentRepository;
        this.diagnosticReportRepository = diagnosticReportRepository;
        this.feedbackRepository = feedbackRepository;
        this.notificationRepository = notificationRepository;
        this.hospitalServiceRepository = hospitalServiceRepository;
        this.aiTriageLogRepository = aiTriageLogRepository;
        this.patientConsentRepository = patientConsentRepository;
    }

    public boolean isSystemAdmin(Authentication auth) {
        return hasRole(auth, "ROLE_SYSTEM_ADMIN");
    }

    public boolean isUserSelf(Authentication auth, Long userId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        String email = emailOf(auth);
        if (email == null || userId == null) {
            return false;
        }
        return userRepository.findById(userId)
                .map(user -> matchesEmail(user, email))
                .orElse(false);
    }

    public boolean isUserPhoneOwner(Authentication auth, String phone) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        String email = emailOf(auth);
        if (email == null || phone == null) {
            return false;
        }
        return userRepository.findByPhone(phone)
                .map(user -> matchesEmail(user, email))
                .orElse(false);
    }

    public boolean isPatientOwner(Authentication auth, Long patientId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        String email = emailOf(auth);
        if (email == null || patientId == null) {
            return false;
        }
        return patientRepository.findById(patientId)
                .map(patient -> matchesEmail(patient.getUser(), email))
                .orElse(false);
    }

    public boolean canAccessPatient(Authentication auth, Long patientId) {
        return patientAccess(auth, patientId, ConsentScope.FULL_HISTORY, true);
    }

    public boolean canReadHistory(Authentication auth, Long patientId, String scope) {
        return patientAccess(auth, patientId, ConsentScope.valueOf(scope), false);
    }

    private boolean patientAccess(Authentication auth, Long patientId, ConsentScope scope, boolean summary) {
        if (isPatientOwner(auth, patientId)) {
            return true;
        }
        String email = emailOf(auth);
        if (email == null || patientId == null) {
            return false;
        }
        Optional<User> currentUser = userRepository.findByEmailIgnoreCase(email);
        if (currentUser.isEmpty()) {
            return false;
        }
        Long userId = currentUser.get().getId();
        Optional<Doctor> doctor = currentDoctor(userId);
        if (doctor.isPresent() && doctor.get().getHospital() != null) {
            return hasConsent(patientId, doctor.get().getHospital().getId(), auth, scope)
                    || (summary && appointmentRepository.existsByPatientIdAndDoctorIdAndStatusIn(
                    patientId, doctor.get().getId(), List.of(
                            AppointmentStatus.CONFIRMED, AppointmentStatus.BOOKED,
                            AppointmentStatus.CHECKED_IN, AppointmentStatus.WAITING,
                            AppointmentStatus.CALLED, AppointmentStatus.IN_CONSULTATION,
                            AppointmentStatus.CONSULTATION_COMPLETED)));
        }
        return hospitalRepository.findByAdminUserId(userId).stream()
                .anyMatch(h -> hasConsent(patientId, h.getId(), auth, scope));
    }

    public boolean canAccessPatientByHealthId(Authentication auth, String healthId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (healthId == null) {
            return false;
        }
        return patientRepository.findByMadeasiHealthId(healthId)
                .map(p -> canAccessPatient(auth, p.getId()))
                .orElse(false);
    }

    public boolean canAccessPatientAtHospital(Authentication auth, Long patientId, Long hospitalId) {
        if (isPatientOwner(auth, patientId)) {
            return true;
        }
        if (hospitalId == null || patientId == null) {
            return false;
        }
        boolean belongsToHospital = isHospitalAdmin(auth, hospitalId)
                || isAnyDoctorAtHospital(auth, hospitalId);
        return belongsToHospital && hasConsent(patientId, hospitalId, auth, ConsentScope.RECORDS_ONLY);
    }

    public boolean isDoctorOwner(Authentication auth, Long doctorId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        String email = emailOf(auth);
        if (email == null || doctorId == null) {
            return false;
        }
        return doctorRepository.findById(doctorId)
                .map(doc -> matchesEmail(doc.getUser(), email) && (doctorScope==null || doctorScope.active(doctorId)))
                .orElse(false);
    }

    public boolean canReadDoctorQueue(Authentication auth, Long doctorId, Long hospitalId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (doctorId == null || hospitalId == null) {
            return false;
        }
        if (hasRole(auth, "ROLE_HOSPITAL_ADMIN")) {
            return isHospitalAdmin(auth, hospitalId);
        }
        return isDoctorInHospital(auth, doctorId, hospitalId);
    }

    public boolean isDoctorInHospital(Authentication auth, Long doctorId, Long hospitalId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        String email = emailOf(auth);
        return doctorId != null && hospitalId != null && email != null && hasRole(auth, "ROLE_DOCTOR")
                && (doctorScope==null || doctorScope.active(doctorId))
                && doctorRepository.existsByIdAndHospitalIdAndUserEmailIgnoreCase(doctorId, hospitalId, email);
    }

    public boolean isAnyDoctorAtHospital(Authentication auth, Long hospitalId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        String email = emailOf(auth);
        if (email == null || hospitalId == null) {
            return false;
        }
        return userRepository.findByEmailIgnoreCase(email)
                .flatMap(u -> currentDoctor(u.getId()))
                .map(doc -> doc.getHospital() != null && hospitalId.equals(doc.getHospital().getId()))
                .orElse(false);
    }

    public boolean canManageDoctor(Authentication auth, Long doctorId) {
        if (isDoctorOwner(auth, doctorId)) {
            return true;
        }
        if (doctorId == null) {
            return false;
        }
        return doctorRepository.findById(doctorId)
                .map(doc -> doc.getHospital() != null
                        && isHospitalAdmin(auth, doc.getHospital().getId()))
                .orElse(false);
    }

    public boolean isHospitalAdmin(Authentication auth, Long hospitalId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        String email = emailOf(auth);
        if (email == null || hospitalId == null) {
            return false;
        }
        return hospitalRepository.findById(hospitalId)
                .map(h -> Boolean.TRUE.equals(h.getIsActive()) && matchesEmail(h.getAdminUser(), email))
                .orElse(false);
    }

    public boolean canManageHospitalService(Authentication auth, Long serviceId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (serviceId == null) {
            return false;
        }
        return hospitalServiceRepository.findById(serviceId)
                .map(HospitalService::getHospital)
                .map(h -> isHospitalAdmin(auth, h.getId()))
                .orElse(false);
    }

    public boolean canAccessAppointment(Authentication auth, Long appointmentId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (appointmentId == null) {
            return false;
        }
        return appointmentRepository.findById(appointmentId)
                .map(appt -> canViewAppointment(auth, appt))
                .orElse(false);
    }

    public boolean canUpdateAppointmentStatus(Authentication auth, Long appointmentId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (appointmentId == null) {
            return false;
        }
        return appointmentRepository.findById(appointmentId)
                .map(appt -> (appt.getDoctor() != null
                        && isDoctorOwner(auth, appt.getDoctor().getId()))
                        || (appt.getHospital() != null
                        && isHospitalAdmin(auth, appt.getHospital().getId())))
                .orElse(false);
    }

    public boolean canAccessHealthRecord(Authentication auth, Long recordId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (recordId == null) {
            return false;
        }
        return healthRecordRepository.findById(recordId)
                .map(rec -> canViewHealthRecord(auth, rec))
                .orElse(false);
    }

    public boolean canAccessHealthRecordByCode(Authentication auth, String recordCode) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (recordCode == null) {
            return false;
        }
        return healthRecordRepository.findByRecordCode(recordCode)
                .map(rec -> canViewHealthRecord(auth, rec))
                .orElse(false);
    }

    public boolean canAccessPayment(Authentication auth, Long paymentId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (paymentId == null) {
            return false;
        }
        return paymentRepository.findById(paymentId)
                .map(pay -> canViewPayment(auth, pay))
                .orElse(false);
    }

    public boolean canAccessPaymentByReference(Authentication auth, String paymentReference) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (paymentReference == null) {
            return false;
        }
        return paymentRepository.findByPaymentReference(paymentReference)
                .map(pay -> canViewPayment(auth, pay))
                .orElse(false);
    }

    public boolean canAccessPaymentByGatewayOrder(Authentication auth, String gatewayOrderId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (gatewayOrderId == null) {
            return false;
        }
        return paymentRepository.findByGatewayOrderId(gatewayOrderId)
                .map(pay -> canViewPayment(auth, pay))
                .orElse(false);
    }

    public boolean canManagePayment(Authentication auth, Long paymentId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (paymentId == null) {
            return false;
        }
        return paymentRepository.findById(paymentId)
                .map(pay -> pay.getHospital() != null
                        && isHospitalAdmin(auth, pay.getHospital().getId()))
                .orElse(false);
    }

    public boolean canAccessDiagnosticReport(Authentication auth, Long reportId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (reportId == null) {
            return false;
        }
        return diagnosticReportRepository.findById(reportId)
                .map(rep -> canViewDiagnosticReport(auth, rep))
                .orElse(false);
    }

    public boolean canAccessDiagnosticReportByCode(Authentication auth, String reportCode) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (reportCode == null) {
            return false;
        }
        return diagnosticReportRepository.findByReportCode(reportCode)
                .map(rep -> canViewDiagnosticReport(auth, rep))
                .orElse(false);
    }

    public boolean canAccessDiagnosticReportByExternalRef(Authentication auth, String externalApiRef) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (externalApiRef == null) {
            return false;
        }
        return diagnosticReportRepository.findByExternalApiRef(externalApiRef)
                .map(rep -> canViewDiagnosticReport(auth, rep))
                .orElse(false);
    }

    public boolean canManageDiagnosticReport(Authentication auth, Long reportId) {
        if (isSystemAdmin(auth) || hasRole(auth, "ROLE_LAB_STAFF")) {
            return true;
        }
        if (reportId == null) {
            return false;
        }
        return diagnosticReportRepository.findById(reportId)
                .map(rep -> (rep.getHospital() != null
                        && isHospitalAdmin(auth, rep.getHospital().getId()))
                        || (rep.getOrderedByDoctor() != null
                        && isDoctorOwner(auth, rep.getOrderedByDoctor().getId())))
                .orElse(false);
    }

    public boolean canAccessConsent(Authentication auth, Long consentId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (consentId == null) {
            return false;
        }
        return patientConsentRepository.findById(consentId)
                .map(consent -> (consent.getPatient() != null
                        && isPatientOwner(auth, consent.getPatient().getId()))
                        || (consent.getHospital() != null
                        && isHospitalAdmin(auth, consent.getHospital().getId())))
                .orElse(false);
    }

    public boolean isConsentPatientOwner(Authentication auth, Long consentId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (consentId == null) {
            return false;
        }
        return patientConsentRepository.findById(consentId)
                .map(PatientConsent::getPatient)
                .map(p -> isPatientOwner(auth, p.getId()))
                .orElse(false);
    }

    public boolean canAccessFeedback(Authentication auth, Long feedbackId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (feedbackId == null) {
            return false;
        }
        return feedbackRepository.findById(feedbackId)
                .map(fb -> (fb.getPatient() != null
                        && isPatientOwner(auth, fb.getPatient().getId()))
                        || (fb.getHospital() != null
                        && isHospitalAdmin(auth, fb.getHospital().getId()))
                        || (fb.getDoctor() != null
                        && isDoctorOwner(auth, fb.getDoctor().getId())))
                .orElse(false);
    }

    public boolean canAccessNotification(Authentication auth, Long notificationId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        String email = emailOf(auth);
        if (email == null || notificationId == null) {
            return false;
        }
        return notificationRepository.findById(notificationId)
                .map(Notification::getUser)
                .map(u -> matchesEmail(u, email))
                .orElse(false);
    }

    public boolean canAccessAiTriage(Authentication auth, Long triageId) {
        if (isSystemAdmin(auth)) {
            return true;
        }
        if (triageId == null) {
            return false;
        }
        return aiTriageLogRepository.findById(triageId)
                .map(t -> t.getPatient() != null
                        && canReadHistory(auth, t.getPatient().getId(), "FULL_HISTORY"))
                .orElse(false);
    }

    private boolean canViewAppointment(Authentication auth, Appointment appt) {
        return (appt.getBookedByUserId()!=null && isUserSelf(auth,appt.getBookedByUserId()))
                || (appt.getPatient() != null && isPatientOwner(auth, appt.getPatient().getId()))
                || (appt.getDoctor() != null && isDoctorOwner(auth, appt.getDoctor().getId()))
                || (appt.getHospital() != null && isHospitalAdmin(auth, appt.getHospital().getId()));
    }

    private boolean canViewHealthRecord(Authentication auth, HealthRecord rec) {
        if (rec.getPatient() != null && isPatientOwner(auth, rec.getPatient().getId())) {
            return true;
        }
        if (rec.getDoctor() != null && isDoctorOwner(auth, rec.getDoctor().getId())) {
            return true;
        }
        return rec.getPatient() != null && rec.getHospital() != null
                && canAccessPatientAtHospital(auth, rec.getPatient().getId(), rec.getHospital().getId());
    }

    private boolean canViewPayment(Authentication auth, Payment pay) {
        return (pay.getPatient() != null && isPatientOwner(auth, pay.getPatient().getId()))
                || (pay.getHospital() != null && isHospitalAdmin(auth, pay.getHospital().getId()));
    }

    private boolean canViewDiagnosticReport(Authentication auth, DiagnosticReport rep) {
        if (hasRole(auth, "ROLE_LAB_STAFF")) {
            return true;
        }
        if (rep.getPatient() != null && isPatientOwner(auth, rep.getPatient().getId())) {
            return true;
        }
        if (rep.getOrderedByDoctor() != null && isDoctorOwner(auth, rep.getOrderedByDoctor().getId())) {
            return true;
        }
        return rep.getHospital() != null && isHospitalAdmin(auth, rep.getHospital().getId());
    }

    private boolean hasConsent(Long patientId, Long hospitalId, Authentication auth, ConsentScope scope) {
        OffsetDateTime now = OffsetDateTime.now();
        return patientConsentRepository.findByPatientIdAndHospitalIdAndStatus(
                patientId, hospitalId, ConsentStatus.GRANTED).stream()
                .filter(c -> c.isActiveAt(now))
                .filter(c -> c.getConsentScope() == ConsentScope.FULL_HISTORY || c.getConsentScope() == scope)
                .anyMatch(c -> c.getDoctor() == null || matchesEmail(c.getDoctor().getUser(), emailOf(auth)));
    }

    private String emailOf(Authentication auth) {
        if (auth == null || !auth.isAuthenticated()) {
            return null;
        }
        return auth.getName();
    }

    private boolean hasRole(Authentication auth, String authority) {
        return auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> authority.equals(a.getAuthority()));
    }

    private boolean matchesEmail(User user, String email) {
        return user != null && user.getEmail() != null && user.getEmail().equalsIgnoreCase(email);
    }
}
