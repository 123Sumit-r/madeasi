package com.mediqueue.service;

import java.time.LocalDate;
import java.time.LocalTime;

/** Paid reservations must be consumed atomically under the doctor lock.
 * A verifier rejects unverified/expired holds and checks free exemptions server-side.
 * Callback adapters resolve replayed provider events to their original visit before booking.
 * Expiry releases only unpaid holds. Queue history supplies cancellation, move and no-show events.
 */
public interface BookingGate {
    void requireConfirmation(long patient,long hospital,long doctor,LocalDate date,LocalTime slot,Long followUp);
    void checkMove(com.mediqueue.entity.Appointment appointment,LocalDate date,LocalTime slot);
    void available(long patient,long doctor,LocalDate date,LocalTime slot);
}
