package com.mediqueue.service;

import static org.junit.jupiter.api.Assertions.*;
import static com.mediqueue.service.HospitalApplications.Status.*;
import com.mediqueue.exception.InvalidOperationException;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import javax.imageio.ImageIO;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.interactive.action.PDActionJavaScript;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

class HospitalApplicationsTest {
    @Test void onlyExplicitReviewerTransitions() {
        int allowed=0;
        for (var from:values()) for (var to:values()) if (from.allows(to)) allowed++;
        assertEquals(6,allowed);
        assertTrue(PENDING_VERIFICATION.allows(UNDER_REVIEW));
        assertTrue(UNDER_REVIEW.allows(APPROVED));
        assertTrue(UNDER_REVIEW.allows(CHANGES_REQUESTED));
        assertTrue(UNDER_REVIEW.allows(REJECTED));
        assertTrue(APPROVED.allows(SUSPENDED));
        assertTrue(SUSPENDED.allows(APPROVED));
    }

    private HospitalDocument parse(String name,String type,byte[] data) {
        return HospitalDocument.validate(new MockMultipartFile("licence",name,type,data));
    }

    @Test void rejectMismatchedOrOversized() {
        assertThrows(InvalidOperationException.class,()->parse("fake.pdf","application/pdf","%PDF-x".getBytes()));
        assertThrows(InvalidOperationException.class,()->parse("fake.png","image/png","<script>".getBytes()));
        assertThrows(InvalidOperationException.class,()->parse("unsafe.svg","image/svg+xml","svg".getBytes()));
        assertThrows(InvalidOperationException.class,()->parse("large.jpg","image/jpeg",new byte[5242881]));
    }

    @Test void rejectActivePdfAndAcceptStatic() throws Exception {
        try(var pdf=new PDDocument()) {
            pdf.addPage(new PDPage());
            var bytes=new ByteArrayOutputStream();
            pdf.save(bytes);
            assertEquals("application/pdf",parse("static.pdf","application/pdf",bytes.toByteArray()).type());
            pdf.getDocumentCatalog().setOpenAction(new PDActionJavaScript("void(0)"));
            bytes.reset();
            pdf.save(bytes);
            assertThrows(InvalidOperationException.class,()->parse("active.pdf","application/pdf",bytes.toByteArray()));
        }
    }

    @Test void reencodeBothImageFormats() throws Exception {
        for(String format:new String[]{"png","jpeg"}) {
            var bytes=new ByteArrayOutputStream();
            ImageIO.write(new BufferedImage(40,40,BufferedImage.TYPE_INT_RGB),format,bytes);
            bytes.write(new byte[300]);
            assertTrue(parse("synthetic."+format,"image/"+format,bytes.toByteArray()).bytes().length<bytes.size());
            assertThrows(InvalidOperationException.class,()->parse("fake.pdf","application/pdf",bytes.toByteArray()));
        }
    }
}
