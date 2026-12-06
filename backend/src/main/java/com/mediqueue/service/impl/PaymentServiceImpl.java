package com.mediqueue.service.impl;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.Payment;
import com.mediqueue.entity.enums.PaymentStatus;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.exception.ResourceNotFoundException;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.repository.PaymentRepository;
import com.mediqueue.service.PaymentService;
import java.math.BigDecimal;
import java.time.OffsetDateTime;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class PaymentServiceImpl implements PaymentService {

    private final PaymentRepository paymentRepository;
    private final PatientRepository patientRepository;
    private final HospitalRepository hospitalRepository;
    private final AppointmentRepository appointmentRepository;

    public PaymentServiceImpl(
            PaymentRepository paymentRepository,
            PatientRepository patientRepository,
            HospitalRepository hospitalRepository,
            AppointmentRepository appointmentRepository) {
        this.paymentRepository = paymentRepository;
        this.patientRepository = patientRepository;
        this.hospitalRepository = hospitalRepository;
        this.appointmentRepository = appointmentRepository;
    }

    @Override
    @Transactional
    public Payment createPayment(
            Payment payment,
            Long patientId,
            Long hospitalId,
            Long appointmentId) {
        if (payment == null || patientId == null || hospitalId == null) {
            throw new InvalidOperationException("Payment details, patientId, and hospitalId are required");
        }
        if (payment.getPaymentReference() == null || payment.getPaymentReference().isBlank()) {
            throw new InvalidOperationException("Payment reference is required");
        }
        if (payment.getAmount() == null || payment.getAmount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new InvalidOperationException("Payment amount must be greater than zero");
        }
        if (paymentRepository.existsByPaymentReference(payment.getPaymentReference())) {
            throw new DuplicateResourceException(
                    "Payment", "paymentReference", payment.getPaymentReference());
        }

        Patient patient = patientRepository.findById(patientId)
                .orElseThrow(() -> new ResourceNotFoundException("Patient", "id", patientId));
        Hospital hospital = hospitalRepository.findById(hospitalId)
                .orElseThrow(() -> new ResourceNotFoundException("Hospital", "id", hospitalId));

        if (appointmentId != null) {
            Appointment appointment = appointmentRepository.findById(appointmentId)
                    .orElseThrow(() -> new ResourceNotFoundException("Appointment", "id", appointmentId));
            payment.setAppointment(appointment);
        }

        payment.setPatient(patient);
        payment.setHospital(hospital);
        return paymentRepository.save(payment);
    }

    @Override
    public Payment getPaymentById(Long id) {
        return paymentRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Payment", "id", id));
    }

    @Override
    public Payment getPaymentByReference(String paymentReference) {
        return paymentRepository.findByPaymentReference(paymentReference)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Payment", "paymentReference", paymentReference));
    }

    @Override
    public Payment getPaymentByGatewayOrderId(String gatewayOrderId) {
        return paymentRepository.findByGatewayOrderId(gatewayOrderId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Payment", "gatewayOrderId", gatewayOrderId));
    }

    @Override
    public Payment getPaymentByAppointmentId(Long appointmentId) {
        return paymentRepository.findByAppointmentId(appointmentId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Payment", "appointmentId", appointmentId));
    }

    @Override
    public Page<Payment> getPatientPayments(Long patientId, Pageable pageable) {
        return paymentRepository.findByPatientIdOrderByCreatedAtDesc(patientId, pageable);
    }

    @Override
    public Page<Payment> getPatientPaymentsByStatus(
            Long patientId,
            PaymentStatus status,
            Pageable pageable) {
        return paymentRepository.findByPatientIdAndStatusOrderByCreatedAtDesc(
                patientId, status, pageable);
    }

    @Override
    public Page<Payment> getHospitalPayments(Long hospitalId, Pageable pageable) {
        return paymentRepository.findByHospitalIdOrderByCreatedAtDesc(hospitalId, pageable);
    }

    @Override
    @Transactional
    public Payment updatePaymentStatus(Long id, PaymentStatus status, String gatewayPaymentId) {
        if (status == null) {
            throw new InvalidOperationException("Payment status is required");
        }
        Payment payment = getPaymentById(id);
        payment.setStatus(status);
        if (gatewayPaymentId != null && !gatewayPaymentId.isBlank()) {
            payment.setGatewayPaymentId(gatewayPaymentId);
        }
        if (status == PaymentStatus.SUCCESS && payment.getPaidAt() == null) {
            payment.setPaidAt(OffsetDateTime.now());
        }
        return paymentRepository.save(payment);
    }
}
