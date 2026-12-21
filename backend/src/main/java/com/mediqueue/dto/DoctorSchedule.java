package com.mediqueue.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.mediqueue.entity.enums.AppointmentType;
import com.mediqueue.exception.InvalidOperationException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.*;
import java.util.*;
import java.util.stream.IntStream;

public record DoctorSchedule(
        @PositiveOrZero int revision,
        @NotEmpty List<@NotNull AppointmentType> types,
        @NotNull @Size(max = 7) List<@NotNull @Valid Weekday> week,
        @NotNull @Size(max = 366) List<@NotNull @Valid ExceptionDay> dates) {

    public static final ZoneId ZONE = ZoneId.of("Asia/Kolkata");
    public record Weekday(@Min(1) @Max(7) int day, @NotNull @Valid Hours hours) {}
    public enum Kind { HOLIDAY, LEAVE, CUSTOM }
    public record ExceptionDay(@NotNull LocalDate date, @NotNull Kind kind, @Valid Hours hours) {}
    public record Pause(@NotNull LocalTime start, @NotNull LocalTime end) {}
    public record Hours(@NotNull LocalTime start, @NotNull LocalTime end,
                        @Min(5) @Max(240) int minutes,
                        @NotNull @Size(max = 16) List<@NotNull @Valid Pause> breaks) {

        private static void checkTime(LocalTime time) {
            if (time.getSecond() != 0 || time.getNano() != 0)
                throw new InvalidOperationException("Use whole minutes for hours and breaks.");
        }

        void validate() {
            checkTime(start);
            checkTime(end);
            if (Duration.between(start, end).toMinutes() < minutes)
                throw new InvalidOperationException("Working hours must fit at least one full visit.");
            LocalTime previous = start;
            for (Pause pause : breaks.stream().sorted(Comparator.comparing(Pause::start)).toList()) {
                checkTime(pause.start);
                checkTime(pause.end);
                if (pause.start.isBefore(previous) || !pause.end.isAfter(pause.start) || pause.end.isAfter(end))
                    throw new InvalidOperationException("Breaks must be within working hours and cannot overlap.");
                previous = pause.end;
            }
        }

        public boolean accepts(LocalTime time) {
            long offset = Duration.between(start, time).toSeconds();
            return time.getNano() == 0 && offset >= 0 && offset % (minutes * 60) == 0
                    && Duration.between(time, end).toMinutes() >= minutes
                    && breaks.stream().noneMatch(p -> time.isBefore(p.end) && time.plusMinutes(minutes).isAfter(p.start));
        }

        public List<LocalTime> slots() {
            return IntStream.range(0, (int) Duration.between(start, end).toMinutes() / minutes)
                    .mapToObj(i -> start.plusMinutes((long) i * minutes)).toList();
        }
    }

    @JsonAnySetter public void reject(String name, Object value) {
        throw new IllegalArgumentException("Unexpected schedule field");
    }

    public static DoctorSchedule defaults() {
        var hours = new Hours(LocalTime.of(9, 0), LocalTime.of(17, 0), 30, List.of());
        return new DoctorSchedule(0, List.of(AppointmentType.values()),
                IntStream.rangeClosed(1, 7).mapToObj(day -> new Weekday(day, hours)).toList(), List.of());
    }

    public void validate() {
        if (new HashSet<>(types).size() != types.size())
            throw new InvalidOperationException("Choose each visit type only once.");
        var days = new HashSet<Integer>();
        for (var row : week) {
            if (!days.add(row.day)) throw new InvalidOperationException("Working days cannot overlap.");
            row.hours.validate();
        }
        var overrides = new HashSet<LocalDate>();
        for (var row : dates) {
            if (!overrides.add(row.date))
                throw new InvalidOperationException("Only one override is allowed on " + row.date);
            if ((row.kind == Kind.CUSTOM) != (row.hours != null))
                throw new InvalidOperationException("Only custom dates need working hours.");
            if (row.hours != null) row.hours.validate();
        }
    }

    public ExceptionDay override(LocalDate date) {
        return dates.stream().filter(row -> row.date.equals(date)).findFirst().orElse(null);
    }

    public Hours hours(LocalDate date) {
        var override = override(date);
        if (override != null) return override.hours;
        return week.stream().filter(row -> row.day == date.getDayOfWeek().getValue())
                .map(Weekday::hours).findFirst().orElse(null);
    }
}
