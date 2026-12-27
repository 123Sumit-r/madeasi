package com.mediqueue.service;

import jakarta.validation.constraints.*;
import java.util.List;

public record QueueSettings(
        @Min(5) @Max(240) Integer defaultMinutes,
        @Min(0) @Max(360) Integer arrivalBuffer,
        @Min(0) @Max(240) Integer checkInGrace,
        Boolean allowSkip,
        Reinsertion reinsertion,
        WalkIns walkIns,
        @Size(max=6) List<@NotNull @Min(0) @Max(500) Integer> ahead,
        @Size(max=6) List<@NotNull @Min(1) @Max(720) Integer> minutes,
        @Min(1) @Max(720) Integer significantDelay,
        @Min(0) @Max(120) Integer reminderLead,
        Boolean email) {
    public enum Reinsertion { ORIGINAL_SLOT, AFTER_WAITING }
    public enum WalkIns { AVAILABLE_SLOTS, ONLINE_FIRST, CLOSED }
    public static final QueueSettings UNSET = new QueueSettings(null,null,null,null,null,null,null,null,null,null,null);

    static Integer reached(List<Integer> thresholds, int value) {
        return thresholds==null ? null : thresholds.stream().filter(n -> value<=n).min(Integer::compare).orElse(null);
    }
}
