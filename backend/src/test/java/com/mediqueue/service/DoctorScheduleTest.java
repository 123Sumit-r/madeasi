package com.mediqueue.service;

import com.mediqueue.dto.DoctorSchedule;
import com.mediqueue.dto.DoctorSchedule.*;
import com.mediqueue.exception.InvalidOperationException;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.*;

class DoctorScheduleTest {
    private final LocalDate monday = LocalDate.of(2030, 1, 7);
    private final DoctorSchedule defaults = DoctorSchedule.defaults();
    private final LocalTime start = LocalTime.of(9, 0);
    private final Pause lunch = new Pause(LocalTime.of(9, 19), LocalTime.of(9, 40));
    private final Hours hours = new Hours(start, start.plusMinutes(75), 20, List.of(lunch));

    @Test void emergencyPeriodBlocksWholeIntersectingVisitsButNotAdjacentOnes() {
        var period = new DoctorCalendar.Closure(monday, start.plusMinutes(10), start.plusHours(1));
        assertThat(period.overlaps(start, 30)).isTrue();
        assertThat(period.overlaps(start.minusMinutes(20), 30)).isFalse();
        assertThat(period.overlaps(start.plusHours(1), 30)).isFalse();
        var effective = DoctorCalendar.effective(defaults, List.of(period));
        assertThat(DoctorCalendar.nextVisit(effective, Map.of(), monday.atStartOfDay()))
                .isEqualTo(monday.atTime(10, 0));
        assertThat(defaults.hours(monday).accepts(start)).isTrue();
    }

    @Test void fullDayClosureOverridesCustomHoursWithoutChangingTheOriginal() {
        var plan = new DoctorSchedule(0, defaults.types(), List.of(),
                List.of(new ExceptionDay(monday, Kind.CUSTOM, hours)));
        var effective = DoctorCalendar.effective(plan, List.of(new DoctorCalendar.Closure(monday, null, null)));
        assertThat(effective.hours(monday)).isNull();
        assertThat(DoctorCalendar.nextVisit(effective, Map.of(), monday.atStartOfDay())).isNull();
        assertThat(DoctorCalendar.effective(plan, List.of()).hours(monday)).isEqualTo(hours);
    }

    @Test void emergencyLeaveRejectsHalfSpecifiedAndExpiredIntervals() {
        for (LocalTime end : new LocalTime[]{null, start.minusHours(1), start, start.plusMinutes(5)}) {
            var request = new EmergencyLeaveService.Request(monday, start, end, "private text", null);
            assertThatThrownBy(() -> request.period(monday.atTime(10, 0))).isInstanceOf(InvalidOperationException.class);
            assertThat(request.toString()).doesNotContain("private text");
        }
    }

    @Test void patientStatusExcludesBreaksAndElapsedTimes() {
        var plan = new DoctorSchedule(0, defaults.types(), List.of(new Weekday(1, hours)), List.of(
                new ExceptionDay(monday.plusDays(1), Kind.LEAVE, null),
                new ExceptionDay(monday.plusDays(2), Kind.HOLIDAY, null)));
        var now = monday.atTime(start);
        var open = DoctorCalendar.patientDay(true, plan, monday, Set.of(), now);
        assertThat(open.status()).isEqualTo("Available");
        assertThat(open.available()).containsExactly(lunch.end());
        assertThat(DoctorCalendar.patientDay(true, plan, monday, Set.of(lunch.end()), now).status()).isEqualTo("Fully Booked");
        assertThat(DoctorCalendar.patientDay(true, plan, monday, Set.of(lunch.end()), now.plusHours(1)).status()).isEqualTo("Unavailable");
        assertThat(DoctorCalendar.patientDay(false, plan, monday, Set.of(), now).available()).isEmpty();
        assertThat(DoctorCalendar.patientDay(true, plan, monday.plusDays(1), Set.of(), now).status()).isEqualTo("On Leave");
        assertThat(DoctorCalendar.patientDay(true, plan, monday.plusDays(2), Set.of(), now).status()).isEqualTo("Holiday");
    }

    @Test void nextVisitSkipsFullAndClosedWeeksAndFindsCustomOnlyDates() {
        var plan = new DoctorSchedule(0, defaults.types(), List.of(new Weekday(1, hours)),
                List.of(new ExceptionDay(monday.plusWeeks(1), Kind.LEAVE, null)));
        assertThat(DoctorCalendar.nextVisit(plan, Map.of(monday, Set.of(lunch.end())), monday.atStartOfDay()))
                .isEqualTo(monday.plusWeeks(2).atTime(lunch.end()));
        var custom = new DoctorSchedule(0, defaults.types(), List.of(),
                List.of(new ExceptionDay(monday.plusYears(1), Kind.CUSTOM, hours)));
        assertThat(DoctorCalendar.nextVisit(custom, Map.of(), monday.atStartOfDay()))
                .isEqualTo(monday.plusYears(1).atTime(lunch.end()));
        assertThat(DoctorCalendar.nextVisit(custom, Map.of(), monday.plusYears(2).atStartOfDay())).isNull();
    }

    @Test void breakBlocksAllIntersectingSlotsAndDropsPartialTail() {
        assertThat(hours.slots()).containsExactly(start, start.plusMinutes(20), lunch.end());
        assertThat(hours.slots().stream().filter(hours::accepts)).containsExactly(lunch.end());
        assertThat(hours.accepts(lunch.end().plusNanos(1))).isFalse();
        assertThat(hours.accepts(start.plusMinutes(60))).isFalse();
    }

    @Test void exceptionsReplaceWeeklyHoursAndAllowOpeningAnOffDay() {
        var plan = new DoctorSchedule(0, defaults.types(), List.of(new Weekday(1, hours)),
                List.of(new ExceptionDay(monday, Kind.HOLIDAY, null),
                        new ExceptionDay(monday.plusDays(1), Kind.CUSTOM, hours)));
        plan.validate();
        assertThat(plan.hours(monday)).isNull();
        assertThat(plan.hours(monday.plusDays(1))).isEqualTo(hours);
        assertThat(plan.hours(monday.plusDays(2))).isNull();
        assertThat(plan.hours(monday.plusWeeks(1))).isEqualTo(hours);
        assertThat(defaults.hours(monday).slots()).hasSize(16);
    }

    @Test void overlappingOrInvalidHoursCannotBeSaved() {
        var closed = new ExceptionDay(monday, Kind.LEAVE, null);
        var duplicate = new Weekday(2, hours);
        for (var plan : List.of(
                new DoctorSchedule(0, defaults.types(), List.of(), List.of(closed, closed)),
                new DoctorSchedule(0, defaults.types(), List.of(duplicate, duplicate), List.of()),
                new DoctorSchedule(0, defaults.types(), List.of(new Weekday(1,
                        new Hours(start, LocalTime.NOON, 30, List.of(lunch, lunch)))), List.of()),
                new DoctorSchedule(0, defaults.types(), List.of(new Weekday(1,
                        new Hours(LocalTime.NOON, start, 30, List.of()))), List.of()))) {
            assertThatThrownBy(plan::validate).isInstanceOf(InvalidOperationException.class);
        }
    }
}
