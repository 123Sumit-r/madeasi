package com.mediqueue.service;

import com.mediqueue.dto.PrescriptionPlan;
import com.mediqueue.dto.PrescriptionPlan.Medicine;
import com.mediqueue.exception.InvalidOperationException;
import jakarta.validation.Validation;
import java.time.*;
import java.util.*;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class PrescriptionTest {
    private final LocalDate today=LocalDate.of(2026,12,23);
    private Medicine medicine(String name,int days) {
        return new Medicine(name,"Test strength","Test form","Test dose","Test frequency",
                "Test A","Test B","Test C",days,"days","Not applicable","Synthetic notes");
    }
    private PrescriptionPlan plan(List<Medicine> medicines) {
        return new PrescriptionPlan(medicines,"Synthetic assessment",null,today,null,null,null,null,null);
    }
    @Test void cannotIssueIncompleteRowsOrAnEmptyPrescription(){
        for(var rx:List.of(plan(List.of()),plan(List.of(medicine("",3)))))
            assertThatThrownBy(()->rx.forIssue(today)).isInstanceOf(InvalidOperationException.class);
        assertThatCode(()->plan(List.of(medicine("Synthetic A",3))).forIssue(today)).doesNotThrowAnyException();
    }
    @Test void nestedValidationRejectsInvalidContentAndExcessRows(){
        try(var factory=Validation.buildDefaultValidatorFactory()) {
            var validator=factory.getValidator();
            for(var rx:List.of(plan(List.of(medicine("Synthetic",0))),plan(List.of(medicine("<bad>",1))),
                    plan(Collections.nCopies(31,medicine("Synthetic",3)))))
                assertThat(validator.validate(rx)).isNotEmpty();
        }
    }
    @Test void prescriptionPdfIsPaginatedAndClearlyRetired() throws Exception {
        var identity=new Prescriptions.Context(10,today,"Synthetic Patient","MID-TEST",30,"Synthetic Doctor",
                "Test qualification","Test specialty","TEST-1234","Synthetic Clinic","Sample address");
        var version=new Prescriptions.Version(8,1,"SUPERSEDED",OffsetDateTime.now(),OffsetDateTime.now(),
                "Synthetic correction",new Prescriptions.Document(identity,
                plan(Collections.nCopies(30,medicine("Synthetic item",3)))));
        try(var doc=Loader.loadPDF(PrescriptionPdf.render(version))) {
            assertThat(doc.getNumberOfPages()).isGreaterThan(1);
            for(var page:doc.getPages())assertThat(page.getMediaBox().getHeight()).isCloseTo(PDRectangle.A4.getHeight(),within(0.1f));
            var text=new PDFTextStripper().getText(doc);
            assertThat(text).contains("SUPERSEDED","MID-TEST","30. Synthetic item","TEST-1234","Synthetic correction",
                    "not a legally certified electronic signature");
            assertThat(doc.getDocumentCatalog().getAcroForm()).isNull();
        }
    }
}
