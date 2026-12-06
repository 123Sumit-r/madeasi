package com.mediqueue.service;

import com.mediqueue.entity.Feedback;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

public interface FeedbackService {

    Feedback submitFeedback(
            Feedback feedback,
            Long patientId,
            Long hospitalId,
            Long doctorId,
            Long appointmentId
    );

    Feedback getFeedbackById(Long id);

    Feedback getFeedbackByAppointmentId(Long appointmentId);

    Page<Feedback> getHospitalFeedback(Long hospitalId, Pageable pageable);

    Page<Feedback> getDoctorFeedback(Long doctorId, Pageable pageable);

    Page<Feedback> getPatientFeedback(Long patientId, Pageable pageable);
}
