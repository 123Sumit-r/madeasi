package com.mediqueue.dto;

import com.mediqueue.entity.Feedback;
import java.time.OffsetDateTime;

public record FeedbackResponse(
        Long id,
        Long patientId,
        Long hospitalId,
        Long doctorId,
        Long appointmentId,
        Short rating,
        Short waitTimeRating,
        String comments,
        Boolean isAnonymous,
        OffsetDateTime createdAt
) {
    public static FeedbackResponse from(Feedback feedback) {
        return new FeedbackResponse(
                feedback.getId(),
                Boolean.TRUE.equals(feedback.getIsAnonymous())
                        ? null
                        : (feedback.getPatient() != null ? feedback.getPatient().getId() : null),
                feedback.getHospital() != null ? feedback.getHospital().getId() : null,
                feedback.getDoctor() != null ? feedback.getDoctor().getId() : null,
                feedback.getAppointment() != null ? feedback.getAppointment().getId() : null,
                feedback.getRating(),
                feedback.getWaitTimeRating(),
                feedback.getComments(),
                feedback.getIsAnonymous(),
                feedback.getCreatedAt()
        );
    }
}
