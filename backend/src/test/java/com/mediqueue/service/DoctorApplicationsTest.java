package com.mediqueue.service;

import static org.junit.jupiter.api.Assertions.*;
import com.mediqueue.controller.DoctorApplicationController.Details;
import com.mediqueue.dto.DoctorSchedule;
import com.mediqueue.dto.DoctorSchedule.*;
import com.mediqueue.exception.InvalidOperationException;
import java.time.*;
import java.util.List;
import org.junit.jupiter.api.Test;

class DoctorApplicationsTest {
    @Test void associationDecisionsAreDistinctFromProfessionalReview() {
        for (String pending:List.of("REQUESTED","PENDING_APPROVAL")) {
            assertTrue(DoctorApplications.allows(pending,"ACTIVE"));
            assertTrue(DoctorApplications.allows(pending,"REJECTED"));
            assertFalse(DoctorApplications.allows(pending,"APPROVED"));
        }
        assertFalse(DoctorApplications.allows("ACTIVE","ACTIVE"));
        assertFalse(DoctorApplications.allows("INVITED","ACTIVE"));
        assertFalse(DoctorApplications.allows("REJECTED","ACTIVE"));
        assertTrue(DoctorApplications.allows("ACTIVE","INACTIVE"));
        assertTrue(DoctorApplications.allows("INACTIVE","ACTIVE"));
    }

    private Details profile(int year,String number) {
        return new Details(number,"State Council",year,"MBBS","General Medicine","",4,
                "General practice","Hindi","Fever","Consultations",null,null);
    }

    @Test void chronologyAndRegistration() {
        int now=Year.now(DoctorSchedule.ZONE).getValue();
        DoctorApplications.validateProfessional(profile(now-5,"REG-123"));
        for (var invalid:List.of(profile(now+1,"REG-123"),profile(now,"REG-123"),
                profile(now-5,"----"),profile(now-5,"AA.AA")))
            assertThrows(InvalidOperationException.class,()->DoctorApplications.validateProfessional(invalid));
    }

    private Hours hours(int start,int end) {
        return new Hours(LocalTime.of(start,0),LocalTime.of(end,0),30,List.of());
    }

    @Test void adjacentHospitalShiftsAreAllowed() {
        assertFalse(DoctorCalendar.overlap(hours(8,11),hours(11,14)));
        assertTrue(DoctorCalendar.overlap(hours(8,11),hours(10,14)));
        assertTrue(DoctorCalendar.overlap(hours(8,18),hours(10,14)));
        assertFalse(DoctorCalendar.overlap(null,hours(10,14)));
    }

    @Test void overrideMustNotOverlapAnotherSite() {
        var recurring=DoctorSchedule.defaults();
        var extra=new DoctorSchedule(1,recurring.types(),List.of(),List.of(
                new ExceptionDay(LocalDate.now(DoctorSchedule.ZONE).plusDays(4),Kind.CUSTOM,hours(14,19))));
        assertTrue(DoctorCalendar.conflicts(recurring,extra));
        assertTrue(DoctorCalendar.conflicts(extra,recurring));
    }
}
