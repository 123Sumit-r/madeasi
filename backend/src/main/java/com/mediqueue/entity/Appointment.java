package com.mediqueue.entity;

import com.mediqueue.entity.enums.AppointmentStatus;
import com.mediqueue.entity.enums.AppointmentType;
import com.mediqueue.entity.enums.BookingSource;
import com.mediqueue.entity.enums.PatientVisitType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;

@Entity
@Table(
    name = "appointments",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uq_daily_doctor_token",
            columnNames = {"hospital_id", "doctor_id", "appointment_date", "token_number"}
        )
    }
)
public class Appointment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "doctor_id", nullable = false)
    private Doctor doctor;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "hospital_id", nullable = false)
    private Hospital hospital;

    @Column(name = "appointment_date", nullable = false)
    private LocalDate appointmentDate;

    @Column(name = "slot_time")
    private LocalTime slotTime;

    @Column(name = "token_number")
    private Integer tokenNumber;

    @Column(name="booked_by_user_id")
    private Long bookedByUserId;
    public Long getBookedByUserId() { return bookedByUserId; }
    public void setBookedByUserId(Long id) { bookedByUserId=id; }

    @Column(name="hold_no_show_slot",nullable=false)
    private boolean holdNoShowSlot;
    public boolean isHoldNoShowSlot() { return holdNoShowSlot; }
    public void setHoldNoShowSlot(boolean hold) { holdNoShowSlot=hold; }

    @Column(name = "queue_token", length = 20)
    private String queueToken;

    @Enumerated(EnumType.STRING)
    @Column(name = "booking_source", nullable = false, length = 20)
    private BookingSource bookingSource = BookingSource.ONLINE;

    @Enumerated(EnumType.STRING)
    @Column(name = "visit_type", nullable = false, length = 30)
    private PatientVisitType visitType = PatientVisitType.EXISTING_PATIENT;

    @Column(name = "checked_in_by_user_id")
    private Long checkedInByUserId;

    @Column(name = "called_at")
    private OffsetDateTime calledAt;

    @Column(name = "consultation_started_at")
    private OffsetDateTime consultationStartedAt;

    @Column(name = "consultation_completed_at")
    private OffsetDateTime consultationCompletedAt;

    @Column(name = "visit_completed_at")
    private OffsetDateTime visitCompletedAt;

    @Column(name = "visit_completed_by_user_id")
    private Long visitCompletedByUserId;

    @Column(name = "is_late_arrival", nullable = false)
    private Boolean isLateArrival = Boolean.FALSE;

    @Column(name = "late_adjustment_note", length = 500)
    private String lateAdjustmentNote;

    @Column(name = "priority_authorized_by", length = 150)
    private String priorityAuthorizedBy;

    @Column(name = "priority_reason", length = 500)
    private String priorityReason;

    @Column(name = "family_relationship", length = 40)
    private String familyRelationship;

    @Column(name = "follow_up_id")
    private Long followUpId;

    @Enumerated(EnumType.STRING)
    @Column(name = "appointment_type", nullable = false, length = 30)
    private AppointmentType appointmentType = AppointmentType.REGULAR_OPD;

    @Column(name = "is_emergency_priority", nullable = false)
    private Boolean isEmergencyPriority = Boolean.FALSE;

    @Column(name = "priority_level", nullable = false)
    private Short priorityLevel = 3;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 30)
    private AppointmentStatus status = AppointmentStatus.WAITING;

    @Column(name = "chief_complaint", columnDefinition = "TEXT")
    private String chiefComplaint;

    @Column(name = "estimated_wait_mins")
    private Integer estimatedWaitMins;

    @Column(name = "checked_in_at")
    private OffsetDateTime checkedInAt;

    @Column(name = "completed_at")
    private OffsetDateTime completedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    public Appointment() {
    }

    @PrePersist
    protected void onCreate() {
        OffsetDateTime now = OffsetDateTime.now();
        if (this.createdAt == null) {
            this.createdAt = now;
        }
        this.updatedAt = now;
        if (this.appointmentType == null) {
            this.appointmentType = AppointmentType.REGULAR_OPD;
        }
        if (this.isEmergencyPriority == null) {
            this.isEmergencyPriority = Boolean.FALSE;
        }
        if (this.priorityLevel == null) {
            this.priorityLevel = 3;
        }
        if (this.status == null) {
            this.status = AppointmentStatus.WAITING;
        }
        if (this.bookingSource == null) {
            this.bookingSource = BookingSource.ONLINE;
        }
        if (this.visitType == null) {
            this.visitType = PatientVisitType.EXISTING_PATIENT;
        }
        if (this.isLateArrival == null) {
            this.isLateArrival = Boolean.FALSE;
        }
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = OffsetDateTime.now();
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Patient getPatient() {
        return patient;
    }

    public void setPatient(Patient patient) {
        this.patient = patient;
    }

    public Doctor getDoctor() {
        return doctor;
    }

    public void setDoctor(Doctor doctor) {
        this.doctor = doctor;
    }

    public Hospital getHospital() {
        return hospital;
    }

    public void setHospital(Hospital hospital) {
        this.hospital = hospital;
    }

    public LocalDate getAppointmentDate() {
        return appointmentDate;
    }

    public void setAppointmentDate(LocalDate appointmentDate) {
        this.appointmentDate = appointmentDate;
    }

    public LocalTime getSlotTime() {
        return slotTime;
    }

    public void setSlotTime(LocalTime slotTime) {
        this.slotTime = slotTime;
    }

    public Integer getTokenNumber() {
        return tokenNumber;
    }

    public void setTokenNumber(Integer tokenNumber) {
        this.tokenNumber = tokenNumber;
    }

    public AppointmentType getAppointmentType() {
        return appointmentType;
    }

    public void setAppointmentType(AppointmentType appointmentType) {
        this.appointmentType = appointmentType;
    }

    public Boolean getIsEmergencyPriority() {
        return isEmergencyPriority;
    }

    public void setIsEmergencyPriority(Boolean isEmergencyPriority) {
        this.isEmergencyPriority = isEmergencyPriority;
    }

    public Short getPriorityLevel() {
        return priorityLevel;
    }

    public void setPriorityLevel(Short priorityLevel) {
        this.priorityLevel = priorityLevel;
    }

    public AppointmentStatus getStatus() {
        return status;
    }

    public void setStatus(AppointmentStatus status) {
        this.status = status;
    }

    public String getChiefComplaint() {
        return chiefComplaint;
    }

    public void setChiefComplaint(String chiefComplaint) {
        this.chiefComplaint = chiefComplaint;
    }

    public Integer getEstimatedWaitMins() {
        return estimatedWaitMins;
    }

    public void setEstimatedWaitMins(Integer estimatedWaitMins) {
        this.estimatedWaitMins = estimatedWaitMins;
    }

    public OffsetDateTime getCheckedInAt() {
        return checkedInAt;
    }

    public void setCheckedInAt(OffsetDateTime checkedInAt) {
        this.checkedInAt = checkedInAt;
    }

    public OffsetDateTime getCompletedAt() {
        return completedAt;
    }

    public void setCompletedAt(OffsetDateTime completedAt) {
        this.completedAt = completedAt;
    }

    public OffsetDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(OffsetDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public OffsetDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(OffsetDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    public String getQueueToken() {
        return queueToken;
    }

    public void setQueueToken(String queueToken) {
        this.queueToken = queueToken;
    }

    public BookingSource getBookingSource() {
        return bookingSource;
    }

    public void setBookingSource(BookingSource bookingSource) {
        this.bookingSource = bookingSource;
    }

    public PatientVisitType getVisitType() {
        return visitType;
    }

    public void setVisitType(PatientVisitType visitType) {
        this.visitType = visitType;
    }

    public Long getCheckedInByUserId() {
        return checkedInByUserId;
    }

    public void setCheckedInByUserId(Long checkedInByUserId) {
        this.checkedInByUserId = checkedInByUserId;
    }

    public OffsetDateTime getCalledAt() {
        return calledAt;
    }

    public void setCalledAt(OffsetDateTime calledAt) {
        this.calledAt = calledAt;
    }

    public OffsetDateTime getConsultationStartedAt() {
        return consultationStartedAt;
    }

    public void setConsultationStartedAt(OffsetDateTime consultationStartedAt) {
        this.consultationStartedAt = consultationStartedAt;
    }

    public OffsetDateTime getConsultationCompletedAt() {
        return consultationCompletedAt;
    }

    public void setConsultationCompletedAt(OffsetDateTime consultationCompletedAt) {
        this.consultationCompletedAt = consultationCompletedAt;
    }

    public OffsetDateTime getVisitCompletedAt() {
        return visitCompletedAt;
    }

    public void setVisitCompletedAt(OffsetDateTime visitCompletedAt) {
        this.visitCompletedAt = visitCompletedAt;
    }

    public Long getVisitCompletedByUserId() {
        return visitCompletedByUserId;
    }

    public void setVisitCompletedByUserId(Long visitCompletedByUserId) {
        this.visitCompletedByUserId = visitCompletedByUserId;
    }

    public Boolean getIsLateArrival() {
        return isLateArrival;
    }

    public void setIsLateArrival(Boolean isLateArrival) {
        this.isLateArrival = isLateArrival;
    }

    public String getLateAdjustmentNote() {
        return lateAdjustmentNote;
    }

    public void setLateAdjustmentNote(String lateAdjustmentNote) {
        this.lateAdjustmentNote = lateAdjustmentNote;
    }

    public String getPriorityAuthorizedBy() {
        return priorityAuthorizedBy;
    }

    public void setPriorityAuthorizedBy(String priorityAuthorizedBy) {
        this.priorityAuthorizedBy = priorityAuthorizedBy;
    }

    public String getPriorityReason() {
        return priorityReason;
    }

    public void setPriorityReason(String priorityReason) {
        this.priorityReason = priorityReason;
    }

    public String getFamilyRelationship() {
        return familyRelationship;
    }

    public void setFamilyRelationship(String familyRelationship) {
        this.familyRelationship = familyRelationship;
    }

    public Long getFollowUpId() {
        return followUpId;
    }

    public void setFollowUpId(Long followUpId) {
        this.followUpId = followUpId;
    }
}
