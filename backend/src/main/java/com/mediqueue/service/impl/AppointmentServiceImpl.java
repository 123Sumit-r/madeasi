package com.mediqueue.service.impl;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.enums.AppointmentStatus;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.DoctorRepository;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.service.AppointmentService;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class AppointmentServiceImpl implements AppointmentService {

    private static final List<AppointmentStatus> ACTIVE_QUEUE_STATUSES =
            List.of(AppointmentStatus.BOOKED, AppointmentStatus.WAITING, AppointmentStatus.IN_CONSULTATION);

    private final AppointmentRepository appointmentRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final HospitalRepository hospitalRepository;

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

        Integer tokenNumber = appointment.getTokenNumber();
        if (tokenNumber == null) {
            tokenNumber = appointmentRepository
                    .findTopByHospitalIdAndDoctorIdAndAppointmentDateOrderByTokenNumberDesc(
                            hospitalId, doctorId, appointment.getAppointmentDate())
                    .map(existing -> existing.getTokenNumber() + 1)
                    .orElse(1);
            appointment.setTokenNumber(tokenNumber);
        } else if (tokenNumber <= 0) {
            throw new InvalidOperationException("Token number must be greater than zero");
        } else if (appointmentRepository.existsByHospitalIdAndDoctorIdAndAppointmentDateAndTokenNumber(
                hospitalId, doctorId, appointment.getAppointmentDate(), tokenNumber)) {
            throw new DuplicateResourceException("Appointment", "tokenNumber", tokenNumber);
        }

        if (Boolean.TRUE.equals(appointment.getIsEmergencyPriority())
                && appointment.getPriorityLevel() == null) {
            appointment.setPriorityLevel((short) 1);
        }

        appointment.setPatient(patient);
        appointment.setDoctor(doctor);
        appointment.setHospital(hospital);
        return appointmentRepository.save(appointment);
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

    @Override
    @Transactional
    public Appointment updateAppointmentStatus(Long id, AppointmentStatus status) {
        if (status == null) {
            throw new InvalidOperationException("Appointment status is required");
        }
        Appointment appointment = getAppointmentById(id);
        appointment.setStatus(status);
        if (status == AppointmentStatus.IN_CONSULTATION && appointment.getCheckedInAt() == null) {
            appointment.setCheckedInAt(OffsetDateTime.now());
        } else if (status == AppointmentStatus.COMPLETED && appointment.getCompletedAt() == null) {
            appointment.setCompletedAt(OffsetDateTime.now());
        }
        return appointmentRepository.save(appointment);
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
        Appointment appointment = getAppointmentById(id);
        appointment.setIsEmergencyPriority(emergencyPriority);
        if (priorityLevel != null) {
            appointment.setPriorityLevel(priorityLevel);
        } else if (emergencyPriority) {
            appointment.setPriorityLevel((short) 1);
        }
        return appointmentRepository.save(appointment);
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
}
