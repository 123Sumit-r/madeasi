package com.mediqueue.service;

import com.mediqueue.exception.InvalidOperationException;
import java.io.*;
import java.nio.file.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.apache.pdfbox.pdmodel.*;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType0Font;
import static com.mediqueue.dto.DoctorSchedule.ZONE;

final class LabPdf {
    private static String stamp(Object value) {
        return value instanceof java.sql.Timestamp time ? time.toInstant().atZone(ZONE)
                .format(DateTimeFormatter.ofPattern("dd MMM uuuu, HH:mm 'IST'",Locale.ENGLISH)) : "—";
    }

    static byte[] render(Map<String,Object> r) {
        var lines=new ArrayList<String>();
        lines.add(r.get("hospital")+"  /  "+r.get("lab"));
        lines.add(r.get("name")+"  •  "+r.get("code")+"  •  Version "+r.get("version"));
        lines.add("Patient   "+r.get("patient")+"  /  "+r.get("health_id"));
        lines.add("Requested by   "+r.get("doctor")+"   "+stamp(r.get("ordered_at")));
        lines.add("Sample / procedure   "+stamp(r.get(r.get("collected_at")==null?"started_at":"collected_at")));
        lines.add("Completed   "+stamp(r.get("completed_at")));
        lines.add("Observations");
        for (var o:(Laboratory.Observation[])r.get("observations"))
            lines.add(o.parameter()+"    "+o.value()+" "+Objects.toString(o.unit(),"")
                    +(o.reference()==null || o.reference().isBlank()?"":"    Reference  "+o.reference()));
        lines.add("Remarks   "+Objects.toString(r.get("remarks"),"—"));
        lines.add("Prepared by   "+r.get("prepared_by"));
        lines.add("Verified by   "+r.get("verified_by")+"   "+stamp(r.get("verified_at")));
        lines.add("Released   "+stamp(r.get("released_at")));
        lines.add("Supporting files   "+((List<?>)r.get("files")).size()+"   •   See Lab Reports for attachments.");
        try(var pdf=new PDDocument();var out=new ByteArrayOutputStream()) {
            Path path=Path.of(System.getenv().getOrDefault("WINDIR","C:/Windows"),"Fonts","arial.ttf");
            if (!Files.isRegularFile(path)) path=Path.of("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf");
            var font=PDType0Font.load(pdf,path.toFile());
            var rows=new ArrayDeque<String>();
            for (String line:lines) for (String part:line.lines().toList()) {
                String text=part.replaceAll("\\p{Cc}"," ");
                while (!text.isEmpty()) {
                    int end=Math.min(82,text.length());
                    while (end>0 && font.getStringWidth(text.substring(0,end))>45000) end--;
                    if (end==0) throw new IOException();
                    rows.add(text.substring(0,end));
                    text=text.substring(end);
                }
            }
            while (!rows.isEmpty()) {
                var page=new PDPage(PDRectangle.A4);
                pdf.addPage(page);
                try(var content=new PDPageContentStream(pdf,page)) {
                    content.beginText();
                    content.setNonStrokingColor(new java.awt.Color(18,59,112));
                    content.setFont(font,17);
                    content.newLineAtOffset(42,785);
                    content.showText("MADEASI    /    Verified laboratory report");
                    content.setFont(font,11);
                    content.setLeading(20);
                    content.newLine();
                    for(int i=0;i<34 && !rows.isEmpty();i++) {
                        content.newLine();
                        content.showText(rows.remove());
                    }
                    content.endText();
                }
            }
            pdf.save(out);
            return out.toByteArray();
        } catch(IOException | IllegalArgumentException e) {
            throw new InvalidOperationException("Unable to render PDF with the installed fonts.");
        }
    }
}
