package com.mediqueue.service.impl;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.Feedback;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.DoctorRepository;
import com.mediqueue.repository.FeedbackRepository;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.service.FeedbackService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class FeedbackServiceImpl implements FeedbackService {

    private final FeedbackRepository feedbackRepository;
    private final PatientRepository patientRepository;
    private final HospitalRepository hospitalRepository;
    private final DoctorRepository doctorRepository;
    private final AppointmentRepository appointmentRepository;

    public FeedbackServiceImpl(
            FeedbackRepository feedbackRepository,
            PatientRepository patientRepository,
            HospitalRepository hospitalRepository,
            DoctorRepository doctorRepository,
            AppointmentRepository appointmentRepository) {
        this.feedbackRepository = feedbackRepository;
        this.patientRepository = patientRepository;
        this.hospitalRepository = hospitalRepository;
        this.doctorRepository = doctorRepository;
        this.appointmentRepository = appointmentRepository;
    }

    @Override
    @Transactional
    public Feedback submitFeedback(
            Feedback feedback,
            Long patientId,
            Long hospitalId,
            Long doctorId,
            Long appointmentId) {
        if (feedback == null || patientId == null || hospitalId == null) {
            throw new InvalidOperationException("Feedback details, patientId, and hospitalId are required");
        }
        if (feedback.getRating() == null || feedback.getRating() < 1 || feedback.getRating() > 5) {
            throw new InvalidOperationException("Rating must be between 1 and 5");
        }
        if (feedback.getWaitTimeRating() != null
                && (feedback.getWaitTimeRating() < 1 || feedback.getWaitTimeRating() > 5)) {
            throw new InvalidOperationException("Wait time rating must be between 1 and 5");
        }

        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Patient", "id", patientId));
        Hospital hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new ResourceNotFoundException("Hospital", "id", hospitalId));

        if (doctorId != null) {
            Doctor doctor = doctorRepository.findById(doctorId)
                    .orElseThrow(() -> new ResourceNotFoundException("Doctor", "id", doctorId));
            feedback.setDoctor(doctor);
        }
        if (appointmentId != null) {
            if (feedbackRepository.existsByAppointmentId(appointmentId)) {
                throw new DuplicateResourceException("Feedback", "appointmentId", appointmentId);
            }
            Appointment appointment = appointmentRepository.findById(appointmentId)
                    .orElseThrow(() -> new ResourceNotFoundException("Appointment", "id", appointmentId));
            feedback.setAppointment(appointment);
        }

        feedback.setPatient(patient);
        feedback.setHospital(hospital);
        return feedbackRepository.save(feedback);
    }

    @Override
    public Feedback getFeedbackById(Long id) {
        return feedbackRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Feedback", "id", id));
    }

    @Override
    public Feedback getFeedbackByAppointmentId(Long appointmentId) {
        return feedbackRepository.findByAppointmentId(appointmentId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Feedback", "appointmentId", appointmentId));
    }

    @Override
    public Page<Feedback> getHospitalFeedback(Long hospitalId, Pageable pageable) {
        return feedbackRepository.findByHospitalIdOrderByCreatedAtDesc(hospitalId, pageable);
    }

    @Override
    public Page<Feedback> getDoctorFeedback(Long doctorId, Pageable pageable) {
        return feedbackRepository.findByDoctorIdOrderByCreatedAtDesc(doctorId, pageable);
    }

    @Override
    public Page<Feedback> getPatientFeedback(Long patientId, Pageable pageable) {
        return feedbackRepository.findByPatientIdOrderByCreatedAtDesc(patientId, pageable);
    }
}
