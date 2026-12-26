package com.mediqueue.service;

import com.mediqueue.dto.ClinicalNote;
import com.mediqueue.exception.InvalidOperationException;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import static org.junit.jupiter.api.Assertions.*;

class LaboratoryTest {
    private ClinicalNote note(List<Long> tests,List<Long> required,LocalDate deadline) {
        return new ClinicalNote("Synthetic",null,null,null,null,null,null,null,null,"Assessment","Treatment",
                null,null,null,null,null,null,false,null,null,new ClinicalNote.Diagnostics(tests,"Reason","ROUTINE",
                null,required,"Review",null,null,deadline),null);
    }

    @Test void optionalTestsDoNotRequireDateOrBlockReview() {
        var n=note(List.of(1L,2L),List.of(2L),null);
        n.validate(true,LocalDate.now());
        assertNull(n.resolveFollowUpDate(LocalDate.now()));
        assertTrue(n.diagnostics().reportBased());
    }

    @Test void unrelatedOrDuplicateTestsFail() {
        assertThrows(InvalidOperationException.class,()->note(List.of(1L),List.of(3L),null).validate(true,LocalDate.now()));
        assertThrows(InvalidOperationException.class,()->note(List.of(1L,1L),List.of(),null).validate(true,LocalDate.now()));
        assertThrows(InvalidOperationException.class,()->note(List.of(1L),List.of(1L,1L),null).validate(true,LocalDate.now()));
    }

    @Test void expiredReviewDeadlineFails() {
        assertThrows(InvalidOperationException.class,()->note(List.of(1L),List.of(1L),LocalDate.now().minusDays(1))
                .validate(true,LocalDate.now()));
    }

    @Test void onlySamplesEnterCollection() {
        assertEquals("REGISTERED",Laboratory.next("RECOMMENDED",false));
        assertEquals("SAMPLE_COLLECTED",Laboratory.next("REGISTERED",true));
        assertEquals("IN_PROGRESS",Laboratory.next("REGISTERED",false));
        assertEquals("IN_PROGRESS",Laboratory.next("SAMPLE_COLLECTED",true));
        for (var terminal:List.of("IN_PROGRESS","AWAITING_VERIFICATION","REPORT_AVAILABLE","CANCELLED"))
            assertEquals("",Laboratory.next(terminal,true));
    }

    @Test void disallowSpoofedOversizedAndUnsafeFiles() {
        for (var file:List.of(new MockMultipartFile("file","file.pdf","application/pdf","%PDF-broken".getBytes()),
                new MockMultipartFile("file","../file.png","image/png",new byte[]{1}),
                new MockMultipartFile("file","large.jpg","image/jpeg",new byte[5242881])))
            assertThrows(InvalidOperationException.class,()->HospitalDocument.validate(file));
    }
}
