package com.mediqueue.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.mediqueue.entity.Appointment;
import com.mediqueue.entity.Doctor;
import com.mediqueue.entity.Hospital;
import com.mediqueue.entity.Patient;
import com.mediqueue.entity.enums.AppointmentStatus;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import com.mediqueue.repository.AppointmentRepository;
import com.mediqueue.repository.DoctorRepository;
import com.mediqueue.repository.HospitalRepository;
import com.mediqueue.repository.PatientRepository;
import com.mediqueue.service.impl.AppointmentServiceImpl;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

@ExtendWith(MockitoExtension.class)
class AppointmentWorkflowTest {

    @Mock private AppointmentRepository appointmentRepository;
    @Mock private PatientRepository patientRepository;
    @Mock private DoctorRepository doctorRepository;
    @Mock private HospitalRepository hospitalRepository;

    private AppointmentServiceImpl service;
    private Patient patient;
    private Hospital hospital;
    private Doctor doctor;

    @BeforeEach
    void setUp() {
        service = new AppointmentServiceImpl(
                appointmentRepository, patientRepository, doctorRepository, hospitalRepository);
        hospital = new Hospital();
        hospital.setId(2L);
        doctor = new Doctor();
        doctor.setId(7L);
        doctor.setHospital(hospital);
        doctor.setIsAvailable(true);
        patient = new Patient();
        patient.setId(3L);
    }

    @Test
    void availableSlotsExcludeActiveBookingsAndAllowCancelledSlotReuse() {
        LocalDate tomorrow = LocalDate.now().plusDays(1);
        Appointment active = new Appointment();
        active.setSlotTime(LocalTime.of(9, 0));
        active.setStatus(AppointmentStatus.BOOKED);

        Appointment cancelled = new Appointment();
        cancelled.setSlotTime(LocalTime.of(9, 30));
        cancelled.setStatus(AppointmentStatus.CANCELLED);

        when(doctorRepository.findById(7L)).thenReturn(Optional.of(doctor));
        when(appointmentRepository.findByHospitalIdAndDoctorIdAndAppointmentDateOrderBySlotTimeAsc(
                2L, 7L, tomorrow)).thenReturn(List.of(active, cancelled));

        List<LocalTime> slots = service.getAvailableSlots(2L, 7L, tomorrow);
        assertThat(slots).doesNotContain(LocalTime.of(9, 0));
        assertThat(slots).contains(LocalTime.of(9, 30), LocalTime.of(10, 0));
    }

    @Test
    void createAppointmentRejectsActiveDuplicateAndAllowsRebookingCancelledSlot() {
        LocalDate tomorrow = LocalDate.now().plusDays(1);
        when(patientRepository.findById(3L)).thenReturn(Optional.of(patient));
        when(doctorRepository.findById(7L)).thenReturn(Optional.of(doctor));
        when(hospitalRepository.findById(2L)).thenReturn(Optional.of(hospital));
        when(appointmentRepository.findTopByHospitalIdAndDoctorIdAndAppointmentDateOrderByTokenNumberDesc(
                2L, 7L, tomorrow)).thenReturn(Optional.empty());
        when(appointmentRepository.existsByHospitalIdAndDoctorIdAndAppointmentDateAndSlotTimeAndStatusNot(
                2L, 7L, tomorrow, LocalTime.of(10, 0), AppointmentStatus.CANCELLED)).thenReturn(true);

        Appointment conflict = new Appointment();
        conflict.setAppointmentDate(tomorrow);
        conflict.setSlotTime(LocalTime.of(10, 0));

        assertThatThrownBy(() -> service.createAppointment(conflict, 3L, 7L, 2L))
                .isInstanceOf(DuplicateResourceException.class);

        when(appointmentRepository.existsByHospitalIdAndDoctorIdAndAppointmentDateAndSlotTimeAndStatusNot(
                2L, 7L, tomorrow, LocalTime.of(10, 30), AppointmentStatus.CANCELLED)).thenReturn(false);
        when(appointmentRepository.save(any(Appointment.class))).thenAnswer(inv -> inv.getArgument(0));

        Appointment valid = new Appointment();
        valid.setAppointmentDate(tomorrow);
        valid.setSlotTime(LocalTime.of(10, 30));

        Appointment saved = service.createAppointment(valid, 3L, 7L, 2L);
        assertThat(saved.getTokenNumber()).isEqualTo(1);
        assertThat(saved.getSlotTime()).isEqualTo(LocalTime.of(10, 30));
    }

    @Test
    void closedAppointmentsCannotReenterTheQueue() {
        Appointment closed = new Appointment();
        when(appointmentRepository.findById(55L)).thenReturn(Optional.of(closed));
        for (AppointmentStatus status : List.of(
                AppointmentStatus.CANCELLED, AppointmentStatus.COMPLETED, AppointmentStatus.NO_SHOW)) {
            closed.setStatus(status);
            assertThatThrownBy(() -> service.updateAppointmentStatus(55L, AppointmentStatus.IN_CONSULTATION))
                    .isInstanceOf(InvalidOperationException.class);
            assertThatThrownBy(() -> service.rescheduleAppointment(
                    55L, LocalDate.now().plusDays(1), LocalTime.NOON))
                    .isInstanceOf(InvalidOperationException.class);
            assertThat(closed.getStatus()).isEqualTo(status);
        }
    }

    @Test
    void fractionalSecondsCannotCreateASecondBookingWithinTheSameSlot() {
        LocalDate day = LocalDate.now().plusDays(1);
        LocalTime offGrid = LocalTime.of(10, 0, 0, 500_000_000);
        when(patientRepository.findById(3L)).thenReturn(Optional.of(patient));
        when(doctorRepository.findById(7L)).thenReturn(Optional.of(doctor));
        when(hospitalRepository.findById(2L)).thenReturn(Optional.of(hospital));

        Appointment request = new Appointment();
        request.setAppointmentDate(day);
        request.setSlotTime(offGrid);
        assertThatThrownBy(() -> service.createAppointment(request, 3L, 7L, 2L))
                .isInstanceOf(InvalidOperationException.class).hasMessageContaining("30-minute slot");

        Appointment existing = new Appointment();
        existing.setDoctor(doctor);
        existing.setHospital(hospital);
        existing.setStatus(AppointmentStatus.WAITING);
        existing.setAppointmentDate(day);
        existing.setSlotTime(LocalTime.NOON);
        when(appointmentRepository.findById(55L)).thenReturn(Optional.of(existing));
        assertThatThrownBy(() -> service.rescheduleAppointment(55L, day, offGrid))
                .isInstanceOf(InvalidOperationException.class).hasMessageContaining("30-minute slot");
        assertThat(existing.getSlotTime()).isEqualTo(LocalTime.NOON);
    }

    @Test
    void cancelAndRescheduleEnforceLifecycleRulesAndReallocateTokenOnDateChange() {
        LocalDate day1 = LocalDate.now().plusDays(1);
        LocalDate day2 = LocalDate.now().plusDays(2);

        Appointment existing = new Appointment();
        existing.setId(55L);
        existing.setPatient(patient);
        existing.setDoctor(doctor);
        existing.setHospital(hospital);
        existing.setAppointmentDate(day1);
        existing.setSlotTime(LocalTime.of(11, 0));
        existing.setTokenNumber(1);
        existing.setStatus(AppointmentStatus.BOOKED);

        Appointment existingTokenOnDay2 = new Appointment();
        existingTokenOnDay2.setTokenNumber(4);

        when(appointmentRepository.findById(55L)).thenReturn(Optional.of(existing));
        when(appointmentRepository.existsByHospitalIdAndDoctorIdAndAppointmentDateAndSlotTimeAndStatusNotAndIdNot(
                2L, 7L, day2, LocalTime.of(14, 0), AppointmentStatus.CANCELLED, 55L)).thenReturn(false);
        when(appointmentRepository.findTopByHospitalIdAndDoctorIdAndAppointmentDateOrderByTokenNumberDesc(
                2L, 7L, day2)).thenReturn(Optional.of(existingTokenOnDay2));
        when(appointmentRepository.save(any(Appointment.class))).thenAnswer(inv -> inv.getArgument(0));

        Appointment rescheduled = service.rescheduleAppointment(55L, day2, LocalTime.of(14, 0));
        assertThat(rescheduled.getAppointmentDate()).isEqualTo(day2);
        assertThat(rescheduled.getSlotTime()).isEqualTo(LocalTime.of(14, 0));
        assertThat(rescheduled.getTokenNumber()).isEqualTo(5);
        assertThat(rescheduled.getStatus()).isEqualTo(AppointmentStatus.BOOKED);

        Appointment cancelled = service.cancelAppointment(55L);
        assertThat(cancelled.getStatus()).isEqualTo(AppointmentStatus.CANCELLED);

        existing.setStatus(AppointmentStatus.COMPLETED);
        assertThatThrownBy(() -> service.cancelAppointment(55L))
                .isInstanceOf(InvalidOperationException.class);
        assertThatThrownBy(() -> service.rescheduleAppointment(55L, day2, LocalTime.of(15, 0)))
                .isInstanceOf(InvalidOperationException.class);
    }
}
