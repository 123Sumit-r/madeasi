package com.mediqueue.dto;

import com.mediqueue.exception.InvalidOperationException;
import jakarta.validation.Validation;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class ClinicalNoteTest {
    private final LocalDate today=LocalDate.of(2026,12,22);

    private ClinicalNote note(String diagnosis,Integer systolic,Integer diastolic,LocalDate followUp) {
        return new ClinicalNote("Synthetic complaint",null,null,systolic,diastolic,null,null,null,null,
                diagnosis,"Synthetic plan",null,null,followUp,"Synthetic patient note","Synthetic private note",null);
    }

    @Test void incompleteDraftCannotBeFinalized() {
        var draft=note(null,null,null,null);
        draft.validate(false,today);
        assertThatThrownBy(()->draft.validate(true,today)).isInstanceOf(InvalidOperationException.class);
        note("Synthetic diagnosis",null,null,null).validate(true,today);
    }

    @Test void invalidPressurePairsAndPastFollowUpAreRejected() {
        for(var invalid:java.util.List.of(note("Test",100,null,null),note("Test",60,80,null),
                note("Test",100,70,today.minusDays(1)))) {
            assertThatThrownBy(()->invalid.validate(false,today)).isInstanceOf(InvalidOperationException.class);
        }
    }

    @Test void patientSummaryAndStringRepresentationExcludePrivateContent() {
        var record=note("Synthetic diagnosis",120,80,today);
        assertThat(record.summary()).containsEntry("patientNotes","Synthetic patient note")
                .doesNotContainKey("privateNotes").doesNotContainValue("Synthetic private note");
        assertThat(record.vitals()).containsOnlyKeys("systolic","diastolic");
        assertThat(record.toString()).doesNotContain("Synthetic");
    }

    @Test void validationRejectsMarkupControlCharactersAndInvalidMeasurements() {
        try(var factory=Validation.buildDefaultValidatorFactory()) {
            var validator=factory.getValidator();
            assertThat(validator.validate(note("Test\nline 2",120,70,today))).isEmpty();
            assertThat(validator.validate(note("<b>test</b>",null,null,null))).isNotEmpty();
            assertThat(validator.validate(note("Test\u0001",null,null,null))).isNotEmpty();
            assertThat(validator.validate(note("Test",700,50,null))).isNotEmpty();
        }
    }
}
