package com.mediqueue.repository;

import com.mediqueue.entity.Payment;
import com.mediqueue.entity.enums.PaymentStatus;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    Optional<Payment> findByPaymentReference(String paymentReference);

    boolean existsByPaymentReference(String paymentReference);

    Optional<Payment> findByGatewayOrderId(String gatewayOrderId);

    Optional<Payment> findByAppointmentId(Long appointmentId);

    Page<Payment> findByPatientIdOrderByCreatedAtDesc(Long patientId, Pageable pageable);

    Page<Payment> findByPatientIdAndStatusOrderByCreatedAtDesc(
            Long patientId,
            PaymentStatus status,
            Pageable pageable
    );

    Page<Payment> findByHospitalIdOrderByCreatedAtDesc(Long hospitalId, Pageable pageable);
}
