package com.mediqueue.service;

import com.mediqueue.exception.InvalidOperationException;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.cos.*;
import org.springframework.web.multipart.MultipartFile;

public record HospitalDocument(String type, byte[] bytes) {
    static final int LIMIT = 5 * 1024 * 1024;
    static final Set<String> REQUIRED = Set.of("certificate","licence","authorization");
    static final Set<String> OPTIONAL = Set.of("support1","support2","support3");

    static HospitalDocument validate(MultipartFile file) {
        try {
            if (file.isEmpty() || file.getSize()>LIMIT) throw new IOException();
            String name = Objects.requireNonNull(file.getOriginalFilename()).toLowerCase(Locale.ROOT);
            if (name.contains("/") || name.contains("\\") || name.indexOf(0)>=0) throw new IOException();
            String type = file.getContentType();
            byte[] data = file.getBytes();
            if (name.endsWith(".pdf") && "application/pdf".equals(type)) {
                checkPdf(data);
                return new HospitalDocument(type,data);
            }
            boolean png = name.endsWith(".png") && "image/png".equals(type);
            if (!png && !(name.matches(".+\\.jpe?g") && "image/jpeg".equals(type))) throw new IOException();
            String format = png ? "png" : "jpeg";
            // Decode within a pixel budget and discard metadata and trailing payloads.
            try (var stream = new MemoryCacheImageInputStream(new ByteArrayInputStream(data))) {
                var reader = ImageIO.getImageReadersByFormatName(format).next();
                try {
                    reader.setInput(stream,true,true);
                    long pixels = (long) reader.getWidth(0)*reader.getHeight(0);
                    if (pixels<1 || pixels>16_000_000) throw new IOException();
                    var output = new ByteArrayOutputStream();
                    try (var target = new MemoryCacheImageOutputStream(output)) {
                        if (!ImageIO.write(reader.read(0),format,target)) throw new IOException();
                    }
                    if (output.size()>LIMIT) throw new IOException();
                    return new HospitalDocument(type, output.toByteArray());
                } finally { reader.dispose(); }
            }
        } catch (IOException | RuntimeException ex) {
            throw new InvalidOperationException("Use a static PDF (up to 30 pages), JPG or PNG (up to 16 MP), maximum 5 MB each.");
        }
    }

    private static final Set<String> BLOCKED = Set.of("JS","JavaScript","AA","OpenAction","Launch",
            "EmbeddedFiles","EmbeddedFile","Filespec","RichMedia","XFA","AcroForm","SubmitForm",
            "GoToR","ImportData","URI","Sound","Movie","3D","Rendition","FileAttachment","Action");

    private static void checkPdf(byte[] data) throws IOException {
        String source = new String(data,StandardCharsets.ISO_8859_1);
        if (!source.startsWith("%PDF-") || !source.stripTrailing().endsWith("%%EOF")
                || !source.contains("startxref")) throw new IOException();
        try (var pdf = Loader.loadPDF(data)) {
            if (pdf.isEncrypted() || pdf.getNumberOfPages()<1 || pdf.getNumberOfPages()>30) throw new IOException();
            var queue = new ArrayDeque<COSBase>();
            var seen = Collections.newSetFromMap(new IdentityHashMap<COSBase,Boolean>());
            queue.add(pdf.getDocument().getTrailer());
            while (!queue.isEmpty()) {
                if (seen.size()+queue.size()>100_000) throw new IOException();
                var item = queue.remove();
                if (!seen.add(item)) continue;
                if (item instanceof COSObject ref) {
                    if (ref.getObject()!=null) queue.add(ref.getObject());
                } else if (item instanceof COSDictionary dict) {
                    for (var key : dict.keySet()) {
                        if (BLOCKED.contains(key.getName())) throw new IOException();
                        queue.add(dict.getItem(key));
                    }
                } else if (item instanceof COSArray array) {
                    array.forEach(queue::add);
                } else if (item instanceof COSName name && BLOCKED.contains(name.getName())) throw new IOException();
            }
        }
    }
}
