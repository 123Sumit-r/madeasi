package com.mediqueue.service;

import com.mediqueue.dto.DoctorSchedule;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class QueueBoardTest {
    @Test void futurePlansArePrivateAndBecomeLiveOnTheClinicDate() {
        var db=org.mockito.Mockito.mock(org.springframework.jdbc.core.JdbcTemplate.class);
        var board=new QueueBoard(db,null,null,null);
        var visit=new com.mediqueue.entity.Appointment();
        visit.setId(57L);
        visit.setAppointmentDate(DAY);
        visit.setStatus(com.mediqueue.entity.enums.AppointmentStatus.CONFIRMED);
        visit.setQueueToken("T-057");
        assertTrue(board.personal(List.of(visit),DAY.minusDays(1)).isEmpty());
        assertTrue(board.scheduled(List.of(visit),DAY).isEmpty());
        visit.setStatus(com.mediqueue.entity.enums.AppointmentStatus.EMERGENCY_LEAVE);
        assertTrue(board.scheduled(List.of(visit),DAY.minusDays(1)).isEmpty());
        org.mockito.Mockito.verifyNoInteractions(db);
    }

    @Test void midnightInKolkataEnablesTheSameBookingBeforeOpening() {
        var row=row(57,"CONFIRMED",0);
        var midnight=DAY.atStartOfDay(DoctorSchedule.ZONE).toOffsetDateTime();
        var before=QueueBoard.project(List.of(row),POLICY,DAY,HOURS,false,15,midnight.minusSeconds(1));
        assertNull(before.views().get(57L).estimated());
        var after=QueueBoard.project(List.of(row),POLICY,DAY,HOURS,false,15,midnight);
        var v=after.views().get(57L);
        assertEquals("VIRTUAL_WAITING",v.state());
        assertEquals(DAY.atTime(10,0),v.estimated());
        assertEquals(DAY.atTime(9,30),v.leaveBy());
        assertEquals("T-57",after.rows().getFirst().token());
        assertFalse(v.eligible());
    }

    private static final OffsetDateTime NOW=OffsetDateTime.parse("2026-12-26T10:00:00+05:30");
    private static final LocalDate DAY=NOW.toLocalDate();
    private static final DoctorSchedule.Hours HOURS=new DoctorSchedule.Hours(LocalTime.of(9,0),
            LocalTime.of(17,0),15,List.of(new DoctorSchedule.Pause(LocalTime.NOON,LocalTime.of(13,0))));
    private static final QueueSettings POLICY=new QueueSettings(null,20,5,true,null,null,
            List.of(10,5,2),List.of(30,15),5,5,false);

    private static QueueBoard.Row row(int id,String status,int offset) {
        boolean present=!status.equals("CONFIRMED");
        return new QueueBoard.Row(id,"T-"+id,status,NOW.plusMinutes(offset).toLocalTime(),present,present,
                false,status.equals("IN_CONSULTATION")?NOW.minusMinutes(6):null,10,NOW.minusHours(1));
    }
    private static QueueBoard.View last(QueueBoard.Row... rows) {
        return QueueBoard.project(List.of(rows),POLICY,DAY,HOURS,false,15,NOW).views().get(rows[rows.length-1].id());
    }

    @Test void distinguishFirstCallFromGapsWithoutChangingTheForecast() {
        var waiting=row(2,"CONFIRMED",15);
        var before=last(row(1,"CANCELLED",0),waiting);
        assertFalse(before.consultationsStarted());
        assertNull(before.serving());
        assertTrue(last(row(1,"CALLED",0),waiting).consultationsStarted());
        for(var status:List.of("CONSULTATION_COMPLETED","VISIT_COMPLETED","COMPLETED")) {
            var gap=last(row(1,status,0),waiting);
            assertTrue(gap.consultationsStarted());
            assertNull(gap.serving());
            assertEquals(before.waitMin(),gap.waitMin());
            assertEquals(before.waitMax(),gap.waitMax());
            assertEquals(before.ahead(),gap.ahead());
        }
    }

    @Test void elapsedTimeAndVerifiedPatientsDriveWaitIndependentOfTokenGaps() {
        var v=last(row(80,"IN_CONSULTATION",-15),row(62,"WAITING",0),row(13,"CONFIRMED",15));
        assertEquals("T-80",v.serving());
        assertEquals(1,v.ahead());
        assertEquals(24,v.waitMin());
        assertTrue(v.approaching() && v.delayed());
        assertEquals(NOW.plusMinutes(4).toLocalDateTime(),v.arriveBy());
        assertEquals(NOW.minusMinutes(6).toLocalDateTime(),v.leaveBy());
    }

    @Test void virtualCannotBlockVerified() {
        var v=last(row(99,"CONFIRMED",0),row(1,"WAITING",15));
        assertEquals(0,v.ahead());
        assertTrue(v.eligible());
        assertNull(v.arriveBy());
        assertFalse(last(row(99,"CONFIRMED",0)).eligible());
    }

    @Test void expectedArrivalOnlyExtendsTheRemoteForecast() {
        var current=row(8,"IN_CONSULTATION",-5);
        var absent=row(9,"CONFIRMED",0);
        var present=last(current,absent,row(10,"WAITING",5));
        assertEquals(9,present.waitMin());
        assertEquals(0,present.ahead());
        var remote=last(current,absent,row(10,"CONFIRMED",5));
        assertEquals(24,remote.waitMin());
        assertEquals(1,remote.ahead());
    }

    @Test void timestampAloneNeverActivatesToken() {
        var legacy=new QueueBoard.Row(4,"T-004","WAITING",NOW.toLocalTime(),true,false,false,null,null,NOW);
        assertFalse(last(legacy).eligible());
        assertEquals(0,last(legacy,row(5,"WAITING",0)).ahead());
        assertEquals(0,last(legacy,row(5,"WAITING",0)).waitMin());
    }

    @Test void emergencyInterruptionPushesForecastAndPreventsCalling() {
        var hours=new DoctorSchedule.Hours(HOURS.start(),HOURS.end(),15,
                List.of(new DoctorSchedule.Pause(NOW.toLocalTime(),NOW.plusMinutes(37).toLocalTime())));
        var v=QueueBoard.project(List.of(row(1,"WAITING",0)),POLICY,DAY,hours,false,15,NOW).views().get(1L);
        assertFalse(v.eligible());
        assertEquals(37,v.waitMin());
        assertTrue(v.delayed());
    }

    @Test void skipsAndClosedVisitsHaveNoWeight() {
        var skipped=new QueueBoard.Row(1,"T-1","CONFIRMED",LocalTime.NOON,false,false,true,null,null,NOW);
        assertNull(last(skipped).waitMin());
        var v=last(skipped,row(2,"CANCELLED",0),row(3,"NO_SHOW",1),row(4,"COMPLETED",2),
                row(5,"CONFIRMED",-6),row(6,"WAITING",0));
        assertEquals(0,v.waitMin());
        assertEquals(0,v.ahead());
    }

    @Test void pauseSuppressesAssignmentAndTravel() {
        var v=QueueBoard.project(List.of(row(1,"WAITING",0)),POLICY,DAY,HOURS,true,15,NOW).views().get(1L);
        assertFalse(v.eligible());
        assertNull(v.waitMin());
        assertNull(v.estimated());
        assertEquals("Queue paused",v.availability());
    }

    @Test void breakMovesSlotAndBlocksCallDuringBreak() {
        assertEquals(DAY.atTime(13,0),last(row(1,"CONFIRMED",110)).estimated());
        var v=QueueBoard.project(List.of(row(1,"WAITING",0)),POLICY,DAY,HOURS,false,15,NOW.plusHours(2)).views().get(1L);
        assertFalse(v.eligible());
        assertEquals(60,v.waitMin());
    }

    @Test void unavailableAndTomorrowNeverShowCountdown() {
        var rows=List.of(row(1,"CONFIRMED",30));
        assertNull(QueueBoard.project(rows,POLICY,DAY,null,false,15,NOW).views().get(1L).waitMin());
        assertNull(QueueBoard.project(rows,POLICY,DAY.plusDays(1),HOURS,false,15,NOW).views().get(1L).ahead());
        assertNull(last(row(1,"CONFIRMED",415)).estimated());
    }

    @Test void requireReliableDurationSamplesAndClampOutliers() {
        assertEquals(15,QueueBoard.duration(15,List.of(2,3,3,4)));
        assertEquals(17,QueueBoard.duration(15,List.of(45,19,18,10,110)));
        assertEquals(23,QueueBoard.duration(15,List.of(150,150,150,150,150)));
    }

    @Test void onlyClosestConfiguredThresholdApplies() {
        assertNull(QueueSettings.reached(null,0));
        assertNull(QueueSettings.reached(POLICY.ahead(),12));
        assertEquals(2,QueueSettings.reached(POLICY.ahead(),1));
        assertEquals(30,QueueSettings.reached(POLICY.minutes(),16));
    }

    @Test void morningBookingShowsElevenOClockAndTravelBeforeSessionOpens() {
        var visit=row(15,"CONFIRMED",60);
        var early=QueueBoard.project(List.of(visit),QueueSettings.UNSET,DAY,HOURS,false,15,NOW.minusHours(2)).views().get(15L);
        assertEquals("Before clinic hours",early.availability());
        assertEquals(180,early.waitMin());
        assertEquals(DAY.atTime(11,0).atZone(DoctorSchedule.ZONE).toInstant(),early.estimateInstant());
        assertNull(early.leaveBy());
        assertFalse(early.eligible());
        var planned=QueueBoard.project(List.of(visit),POLICY,DAY,HOURS,false,15,NOW.minusHours(2)).views().get(15L);
        assertEquals(DAY.atTime(10,40),planned.arriveBy());
        assertEquals(DAY.atTime(10,30),planned.leaveBy());
        assertEquals(visit.token(),"T-15");
    }

    @Test void hardReportingDeadlineOverridesALateForecastAndDeparture() {
        var policy=new HospitalOperationsService.OperationalPolicyDto(1L,5,12,false,true,POLICY,null);
        assertEquals(5,QueueBoard.reportLimit(policy));
        var rows=List.of(row(1,"IN_CONSULTATION",-10),row(2,"WAITING",-2),row(3,"WAITING",-1),row(4,"CONFIRMED",0));
        var late=QueueBoard.project(rows,POLICY,DAY,HOURS,false,15,NOW,QueueBoard.reportLimit(policy)).views().get(4L);
        assertTrue(late.delayed());
        assertEquals(NOW.plusMinutes(5).toLocalDateTime(),late.arriveBy());
        assertEquals(NOW.minusMinutes(5).toLocalDateTime(),late.leaveBy());
        assertEquals("ARRIVAL",late.guidance());
        assertNull(QueueBoard.reportLimit(new HospitalOperationsService.OperationalPolicyDto(1L,5,null,true,true,POLICY,null)));
    }

    @Test void unconfiguredThresholdsAndMissingTravelNeverPromiseAnAlertOrDeparture() {
        var visit=new QueueBoard.Row(7,"T-007","CONFIRMED",LocalTime.of(10,10),false,false,false,null,null,NOW);
        var early=QueueBoard.project(List.of(visit),QueueSettings.UNSET,DAY,HOURS,false,15,NOW).views().get(7L);
        assertFalse(early.approachAlerts());
        assertNull(early.leaveBy());
        assertEquals("RECEPTION",last(visit).guidance());
        assertNull(last(visit).leaveBy());
    }

    @Test void unsetPoliciesDoNotInventArrivalOrReminders() {
        var v=QueueBoard.project(List.of(row(1,"CONFIRMED",0)),QueueSettings.UNSET,DAY,HOURS,false,15,NOW).views().get(1L);
        assertFalse(v.approaching());
        assertNull(v.arriveBy());
        assertNull(v.leaveBy());
    }
}
