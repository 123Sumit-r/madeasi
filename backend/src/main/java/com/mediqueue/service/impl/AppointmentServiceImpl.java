package com.mediqueue.service.impl;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.enums.AppointmentStatus;
import com.mediqueue.entity.enums.BookingSource;
import com.mediqueue.entity.enums.PatientVisitType;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.DoctorRepository;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.service.AppointmentService;
import com.mediqueue.service.DoctorCalendar;
import com.mediqueue.dto.DoctorSchedule;
import org.springframework.beans.factory.annotation.Autowired;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class AppointmentServiceImpl implements AppointmentService {

    private static final LocalTime FIRST_SLOT = LocalTime.of(9, 0);
    private static final LocalTime LAST_SLOT = LocalTime.of(16, 30);
    private static final int SLOT_INTERVAL_MINUTES = 30;

    private static final List<AppointmentStatus> ACTIVE_QUEUE_STATUSES =
            List.of(
                    AppointmentStatus.CONFIRMED,
                    AppointmentStatus.BOOKED,
                    AppointmentStatus.CHECKED_IN,
                    AppointmentStatus.WAITING,
                    AppointmentStatus.CALLED,
                    AppointmentStatus.IN_CONSULTATION,
                    AppointmentStatus.CONSULTATION_COMPLETED);

    private final AppointmentRepository appointmentRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final HospitalRepository hospitalRepository;
    @Autowired(required = false)
    private DoctorCalendar calendar;
    @Autowired(required = false)
    private com.mediqueue.service.LiveUpdates live;

    @Autowired(required=false)
    private com.mediqueue.service.NotificationService notifications;
    @Autowired(required=false)
    private com.mediqueue.service.FollowUpService followUps;

    // The local calendar requires server-verified payment or an explicit exemption.
    @Autowired(required=false)
    private com.mediqueue.service.BookingGate gate;

    private Appointment save(Appointment visit, LocalDate previous, boolean availability) {
        boolean created=visit.getId()==null;
        var saved = appointmentRepository.save(visit);
        if (live!=null && notifications!=null && (created || previous!=null || visit.getStatus()==AppointmentStatus.CANCELLED)) {
            var recipient=visit.getDoctor().getUser().getId();
            var notice=new com.mediqueue.entity.Notification();
            notice.setNotificationType("DOCTOR_VISIT");
            notice.setChannel(com.mediqueue.entity.enums.NotificationChannel.IN_APP);
            notice.setStatus(com.mediqueue.entity.enums.NotificationStatus.DELIVERED);
            notice.setRecipientAddress("user:"+recipient);
            notice.setSubject("Appointment update");
            notice.setMessageBody("Appointment #"+saved.getId()+(created?" booked":previous!=null?" rescheduled":" cancelled")
                    +" for "+visit.getAppointmentDate()+" at "+visit.getHospital().getName());
            notifications.createNotification(notice,recipient,saved.getId());
        }
        if (live != null) live.appointment(saved, previous, availability);
        return saved;
    }

    public AppointmentServiceImpl(
            AppointmentRepository appointmentRepository,
            PatientRepository patientRepository,
            DoctorRepository doctorRepository,
            HospitalRepository hospitalRepository) {
        this.appointmentRepository = appointmentRepository;
        this.patientRepository = patientRepository;
        this.doctorRepository = doctorRepository;
        this.hospitalRepository = hospitalRepository;
    }

    @Override
    @Transactional
    public Appointment createAppointment(
            Appointment appointment,
            Long patientId,
            Long doctorId,
            Long hospitalId) {
        if (appointment == null || patientId == null || doctorId == null || hospitalId == null) {
            throw new InvalidOperationException(
                    "Appointment details, patientId, doctorId, and hospitalId are required");
        }
        if (appointment.getAppointmentDate() == null) {
            throw new InvalidOperationException("Appointment date is required");
        }

        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Patient", "id", patientId));
        Doctor doctor = doctorRepository.findById(doctorId)
                .orElseThrow(() -> new ResourceNotFoundException("Doctor", "id", doctorId));
        Hospital hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new ResourceNotFoundException("Hospital", "id", hospitalId));

        validateAppointmentTarget(doctor, hospitalId, appointment.getAppointmentDate(), appointment.getSlotTime());
        if (calendar != null) {
            calendar.checkBooking(doctorId, hospitalId, appointment, appointment.getAppointmentDate(), appointment.getSlotTime());
        }

        if (appointment.getVisitType() == null) {
            appointment.setVisitType(PatientVisitType.EXISTING_PATIENT);
        }

        if (calendar!=null) {
            if(appointment.getId()!=null) throw new InvalidOperationException("Use the existing appointment.");
            appointment.setTokenNumber(null);
            appointment.setQueueToken(null);
            if(appointment.getBookingSource()==BookingSource.ONLINE) {
                appointment.setStatus(AppointmentStatus.CONFIRMED);
                appointment.setPriorityLevel((short)3);
                appointment.setIsEmergencyPriority(false);
                appointment.setEstimatedWaitMins(null);
            }
        } else {
            Integer tokenNumber = appointment.getTokenNumber();
            if (tokenNumber == null) {
                tokenNumber = appointmentRepository
                        .findTopByHospitalIdAndDoctorIdAndAppointmentDateOrderByTokenNumberDesc(
                                hospitalId, doctorId, appointment.getAppointmentDate())
                        .map(existing -> existing.getTokenNumber() == null ? 1 : existing.getTokenNumber() + 1)
                        .orElse(1);
                appointment.setTokenNumber(tokenNumber);
            } else if (tokenNumber <= 0) {
                throw new InvalidOperationException("Token number must be greater than zero");
            } else if (appointmentRepository.existsByHospitalIdAndDoctorIdAndAppointmentDateAndTokenNumber(
                    hospitalId, doctorId, appointment.getAppointmentDate(), tokenNumber)) {
                throw new DuplicateResourceException("Appointment", "tokenNumber", tokenNumber);
            }
            if (appointment.getQueueToken() == null && appointment.getTokenNumber() != null
                    && appointment.getBookingSource() == BookingSource.WALK_IN) {
                appointment.setQueueToken(String.format("T-%03d", appointment.getTokenNumber()));
            }
        }

        if (appointment.getSlotTime() != null
                && appointmentRepository.existsByHospitalIdAndDoctorIdAndAppointmentDateAndSlotTimeAndStatusNot(
                hospitalId, doctorId, appointment.getAppointmentDate(),
                appointment.getSlotTime(), AppointmentStatus.CANCELLED)) {
            throw new DuplicateResourceException("Appointment", "slotTime", appointment.getSlotTime());
        }
        if (appointment.getSlotTime() != null
                && appointmentRepository.existsActivePatientSlot(
                patientId, appointment.getAppointmentDate(), appointment.getSlotTime())) {
            throw new DuplicateResourceException("Patient already has an appointment at this date and time");
        }

        // The calendar lock is still held. Conflicting retries need no token lookup.
        if (calendar!=null) {
            if (gate!=null && appointment.getBookingSource()==BookingSource.ONLINE)
                gate.requireConfirmation(patientId,hospitalId,doctorId,appointment.getAppointmentDate(),
                        appointment.getSlotTime(),appointment.getFollowUpId());
            else if(gate!=null) gate.available(patientId,doctorId,appointment.getAppointmentDate(),appointment.getSlotTime());
            calendar.issueToken(appointment,hospitalId,doctorId,appointment.getAppointmentDate());
        }

        if (Boolean.TRUE.equals(appointment.getIsEmergencyPriority())
                && (appointment.getPriorityLevel() == null || appointment.getPriorityLevel() >= 3)) {
            appointment.setPriorityLevel((short) 1);
        }

        if (appointment.getFollowUpId() != null) {
            appointment.setVisitType(PatientVisitType.FOLLOW_UP);
        }
        appointment.setPatient(patient);
        appointment.setDoctor(doctor);
        appointment.setHospital(hospital);
        Appointment saved = save(appointment, null, true);
        if (saved.getFollowUpId() != null && followUps != null) {
            Long actorId = saved.getBookedByUserId() != null
                    ? saved.getBookedByUserId()
                    : (patient.getUser() != null ? patient.getUser().getId() : null);
            followUps.linkBooking(saved.getFollowUpId(), saved, actorId);
        }
        return saved;
    }

    @Override
    public Appointment getAppointmentById(Long id) {
        return appointmentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Appointment", "id", id));
    }

    @Override
    public Page<Appointment> getPatientAppointments(Long patientId, Pageable pageable) {
        return appointmentRepository.findByPatientIdOrderByAppointmentDateDescCreatedAtDesc(
                patientId, pageable);
    }

    @Override
    public List<Appointment> getDoctorQueue(
            Long hospitalId,
            Long doctorId,
            LocalDate appointmentDate,
            boolean activeOnly) {
        if (activeOnly) {
            return appointmentRepository
                    .findByHospitalIdAndDoctorIdAndAppointmentDateAndStatusInOrderByPriorityLevelAscTokenNumberAsc(
                            hospitalId, doctorId, appointmentDate, ACTIVE_QUEUE_STATUSES);
        }
        return appointmentRepository
                .findByHospitalIdAndDoctorIdAndAppointmentDateOrderByPriorityLevelAscTokenNumberAsc(
                        hospitalId, doctorId, appointmentDate);
    }

    @Override
    public Page<Appointment> getHospitalAppointmentsByDate(
            Long hospitalId,
            LocalDate appointmentDate,
            Pageable pageable) {
        return appointmentRepository.findByHospitalIdAndAppointmentDateOrderByCreatedAtDesc(
                hospitalId, appointmentDate, pageable);
    }

    private Appointment forUpdate(Long id) {
        if (calendar != null) calendar.lockVisit(id);
        return getAppointmentById(id);
    }

    @Override
    @Transactional
    public Appointment updateAppointmentStatus(Long id, AppointmentStatus status) {
        if (status == AppointmentStatus.EMERGENCY_LEAVE) {
            throw new InvalidOperationException("Use emergency leave preview and confirmation.");
        }
        if (status == null) {
            throw new InvalidOperationException("Appointment status is required");
        }
        Appointment appointment = forUpdate(id);
        if (appointment.getStatus() == status) return appointment;
        if (calendar!=null && appointment.getStatus()==AppointmentStatus.IN_CONSULTATION &&
                status!=AppointmentStatus.CONSULTATION_COMPLETED)
            throw new InvalidOperationException("Finish the active consultation first.");
        if (!ACTIVE_QUEUE_STATUSES.contains(appointment.getStatus())) {
            throw new InvalidOperationException("A closed appointment cannot change status");
        }
        if (status == AppointmentStatus.IN_CONSULTATION && calendar != null
                && calendar.queuePaused(appointment.getDoctor().getId(), appointment.getAppointmentDate()))
            throw new InvalidOperationException("Resume the queue before starting a consultation.");
        if (calendar!=null && status==AppointmentStatus.IN_CONSULTATION) {
            if(appointment.getStatus()!=AppointmentStatus.CALLED || appointment.getCheckedInAt()==null || appointment.getCheckedInByUserId()==null) throw new InvalidOperationException("Reception must call this patient first.");
            appointment.setConsultationStartedAt(OffsetDateTime.now());
        }
        appointment.setStatus(status);
        if (status == AppointmentStatus.IN_CONSULTATION) {
            if (appointment.getCheckedInAt() == null) {
                appointment.setCheckedInAt(OffsetDateTime.now());
            }
            if (appointment.getConsultationStartedAt() == null) {
                appointment.setConsultationStartedAt(OffsetDateTime.now());
            }
        } else if (status == AppointmentStatus.CONSULTATION_COMPLETED) {
            if (appointment.getConsultationCompletedAt() == null) {
                appointment.setConsultationCompletedAt(OffsetDateTime.now());
            }

        } else if ((status == AppointmentStatus.COMPLETED || status == AppointmentStatus.VISIT_COMPLETED)
                && appointment.getCompletedAt() == null) {
            appointment.setCompletedAt(OffsetDateTime.now());
        }
        return save(appointment, null, status == AppointmentStatus.CANCELLED);
    }

    @Override
    @Transactional
    public Appointment updateAppointmentPriority(
            Long id,
            boolean emergencyPriority,
            Short priorityLevel) {
        if (priorityLevel != null && (priorityLevel < 1 || priorityLevel > 5)) {
            throw new InvalidOperationException("Priority level must be between 1 and 5");
        }
        Appointment appointment = forUpdate(id);
        if (calendar != null && !Set.of(AppointmentStatus.CONFIRMED, AppointmentStatus.BOOKED,
                AppointmentStatus.WAITING, AppointmentStatus.CHECKED_IN).contains(appointment.getStatus()))
            throw new InvalidOperationException("Only a waiting visit can change queue priority.");
        appointment.setIsEmergencyPriority(emergencyPriority);
        if (priorityLevel != null) {
            appointment.setPriorityLevel(priorityLevel);
        } else if (emergencyPriority) {
            appointment.setPriorityLevel((short) 1);
        }
        return save(appointment, null, false);
    }

    @Override
    public long countDoctorAppointmentsByStatus(
            Long hospitalId,
            Long doctorId,
            LocalDate appointmentDate,
            AppointmentStatus status) {
        return appointmentRepository.countByHospitalIdAndDoctorIdAndAppointmentDateAndStatus(
                hospitalId, doctorId, appointmentDate, status);
    }

    @Override
    public List<LocalTime> getAvailableSlots(Long hospitalId, Long doctorId, LocalDate appointmentDate) {
        Doctor doctor = doctorRepository.findById(doctorId)
                .orElseThrow(() -> new ResourceNotFoundException("Doctor", "id", doctorId));
        validateAppointmentTarget(doctor, hospitalId, appointmentDate, null);
        if (calendar != null) {
            calendar.requireListed(doctorId);
            if (!Boolean.TRUE.equals(doctor.getHospital().getIsActive())
                    || !Boolean.TRUE.equals(doctor.getUser().getIsActive())) return java.util.List.of();
            return calendar.day(doctor, calendar.read(doctorId), appointmentDate).slots().stream()
                    .filter(slot -> slot.status().equals("Available")).map(DoctorCalendar.Slot::time).toList();
        }
        var occupied = appointmentRepository
                .findByHospitalIdAndDoctorIdAndAppointmentDateOrderBySlotTimeAsc(
                        hospitalId, doctorId, appointmentDate)
                .stream()
                .filter(appointment -> appointment.getSlotTime() != null
                        && appointment.getStatus() != AppointmentStatus.CANCELLED
                        && appointment.getStatus() != AppointmentStatus.NO_SHOW
                        && appointment.getStatus() != AppointmentStatus.RESCHEDULED)
                .map(Appointment::getSlotTime)
                .collect(java.util.stream.Collectors.toSet());
        return java.util.stream.IntStream.iterate(0, i -> i + SLOT_INTERVAL_MINUTES)
                .mapToObj(FIRST_SLOT::plusMinutes)
                .takeWhile(slot -> !slot.isAfter(LAST_SLOT))
                .filter(slot -> !occupied.contains(slot))
                .toList();
    }

    @Override
    @Transactional
    public Appointment cancelAppointment(Long id) {
        Appointment appointment = forUpdate(id);
        if (appointment.getStatus() == AppointmentStatus.CANCELLED) return appointment;
        requireMovable(appointment);
        appointment.setStatus(AppointmentStatus.CANCELLED);
        Appointment saved = save(appointment, null, true);
        if (followUps != null) {
            followUps.releaseOnAppointmentCancel(saved.getId());
        }
        return saved;
    }

    @Override
    @Transactional
    public Appointment rescheduleAppointment(Long id, LocalDate appointmentDate, LocalTime slotTime) {
        if (appointmentDate == null || slotTime == null) {
            throw new InvalidOperationException("A new appointment date and slot time are required");
        }
        Appointment appointment = forUpdate(id);
        if (calendar!=null && appointment.getStatus()==AppointmentStatus.CONFIRMED
                && appointment.getQueueToken()!=null && appointmentDate.equals(appointment.getAppointmentDate())
                && slotTime.equals(appointment.getSlotTime())) return appointment;
        requireMovable(appointment);
        validateAppointmentTarget(appointment.getDoctor(), appointment.getHospital().getId(), appointmentDate, slotTime);
        if (calendar != null) calendar.checkBooking(appointment.getDoctor().getId(), appointment.getHospital().getId(),
                appointment, appointmentDate, slotTime);
        if (gate!=null) gate.checkMove(appointment,appointmentDate,slotTime);
        if (appointmentRepository.existsByHospitalIdAndDoctorIdAndAppointmentDateAndSlotTimeAndStatusNotAndIdNot(
                appointment.getHospital().getId(), appointment.getDoctor().getId(),
                appointmentDate, slotTime, AppointmentStatus.CANCELLED, appointment.getId())) {
            throw new DuplicateResourceException("Appointment", "slotTime", slotTime);
        }
        if (appointment.getPatient() != null && appointmentRepository.existsActivePatientSlotOther(
                appointment.getPatient().getId(), appointmentDate, slotTime, appointment.getId())) {
            throw new DuplicateResourceException("Patient already has an appointment at this date and time");
        }
        if (calendar!=null) {
            appointment.setTokenNumber(null);
            appointment.setQueueToken(null);
            appointment.setCheckedInAt(null);
            appointment.setCheckedInByUserId(null);
            appointment.setCalledAt(null);
            appointment.setLateAdjustmentNote(null);
            appointment.setIsLateArrival(false);
        } else if (!appointmentDate.equals(appointment.getAppointmentDate())
                && !(appointment.getBookingSource() == BookingSource.ONLINE && appointment.getTokenNumber() == null)) {
            Integer nextToken = appointmentRepository
                    .findTopByHospitalIdAndDoctorIdAndAppointmentDateOrderByTokenNumberDesc(
                            appointment.getHospital().getId(),
                            appointment.getDoctor().getId(),
                            appointmentDate)
                    .map(existing -> existing.getTokenNumber() == null ? 1 : existing.getTokenNumber() + 1)
                    .orElse(1);
            appointment.setTokenNumber(nextToken);
            if (appointment.getQueueToken() != null) {
                appointment.setQueueToken(String.format("T-%03d", nextToken));
            }
        }
        var previous = appointment.getAppointmentDate();
        appointment.setAppointmentDate(appointmentDate);
        appointment.setSlotTime(slotTime);
        if (appointment.getBookingSource() == BookingSource.ONLINE && appointment.getTokenNumber() == null) {
            appointment.setStatus(AppointmentStatus.CONFIRMED);
        } else {
            appointment.setStatus(AppointmentStatus.BOOKED);
        }
        if(calendar!=null) calendar.issueToken(appointment,appointment.getHospital().getId(),
                appointment.getDoctor().getId(),appointmentDate);
        return save(appointment, previous, true);
    }

    private void requireMovable(Appointment appointment) {
        // Apply the same arrival rule to both mutations, under the visit lock.
        if(calendar!=null && appointment.getCheckedInAt()!=null && appointment.getStatus()!=AppointmentStatus.EMERGENCY_LEAVE)
            throw new InvalidOperationException("Contact reception after arrival.");
        if (appointment.getStatus() == AppointmentStatus.EMERGENCY_LEAVE && calendar != null) {
            calendar.resolveVisit(appointment.getId());
        } else if (appointment.getStatus() != AppointmentStatus.CONFIRMED
                && appointment.getStatus() != AppointmentStatus.BOOKED
                && appointment.getStatus() != AppointmentStatus.CHECKED_IN
                && appointment.getStatus() != AppointmentStatus.WAITING) {
            throw new InvalidOperationException("Only confirmed, booked, checked-in, waiting or affected appointments can be changed");
        }
    }

    private void validateAppointmentTarget(
            Doctor doctor, Long hospitalId, LocalDate appointmentDate, LocalTime slotTime) {
        if (!doctor.getHospital().getId().equals(hospitalId)) {
            throw new InvalidOperationException("The selected doctor does not belong to the selected hospital");
        }
        if (!Boolean.TRUE.equals(doctor.getIsAvailable())) {
            throw new InvalidOperationException("The selected doctor is not accepting appointments");
        }
        if (appointmentDate.isBefore(calendar == null ? LocalDate.now() : LocalDate.now(DoctorSchedule.ZONE))) {
            throw new InvalidOperationException("Appointments cannot be scheduled in the past");
        }
        if (calendar == null && slotTime != null && (slotTime.isBefore(FIRST_SLOT) || slotTime.isAfter(LAST_SLOT)
                || slotTime.getMinute() % SLOT_INTERVAL_MINUTES != 0 || slotTime.getSecond() != 0
                || slotTime.getNano() != 0)) {
            throw new InvalidOperationException("Slot time must be a 30-minute slot between 09:00 and 16:30");
        }
    }
}
