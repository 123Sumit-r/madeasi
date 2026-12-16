-- Non-destructive migration for existing PostgreSQL databases:
-- Ensures active doctor slots cannot be double-booked concurrently while cancelled slots are released.
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_doctor_appointment_slot
    ON appointments(hospital_id, doctor_id, appointment_date, slot_time)
    WHERE slot_time IS NOT NULL AND status <> 'CANCELLED';
