package com.mediqueue.controller;

import com.mediqueue.exception.InvalidOperationException;
import java.awt.Color;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Base64;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;

final class ProfilePhoto {
    private ProfilePhoto() {}

    // Inspect dimensions before decoding and store only freshly rendered pixels, never metadata or filenames.
    static byte[] jpeg(String data) {
        try {
            String format = data.startsWith("data:image/jpeg;base64,") ? "JPEG" :
                    data.startsWith("data:image/png;base64,") ? "PNG" : null;
            if (format == null) throw new IOException();
            byte[] bytes = Base64.getDecoder().decode(data.substring(data.indexOf(',') + 1));
            if (bytes.length > 1048576) throw new IOException();
            try (var input = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
                var reader = ImageIO.getImageReadersByFormatName(format).next();
                try {
                    reader.setInput(input, true, true);
                    int w = reader.getWidth(0), h = reader.getHeight(0);
                    if (w < 1 || h < 1 || w > 4096 || h > 4096 || (long) w * h > 12000000) throw new IOException();
                    var params = reader.getDefaultReadParam();
                    int sample = Math.max(1, Math.max(w, h) / 768);
                    params.setSourceSubsampling(sample, sample, 0, 0);
                    var source = reader.read(0, params);
                    double scale = Math.min(1, 512.0 / Math.max(w, h));
                    var image = new BufferedImage(Math.max(1, (int)(w * scale)), Math.max(1, (int)(h * scale)),
                            BufferedImage.TYPE_INT_RGB);
                    var g = image.createGraphics();
                    try {
                        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
                        g.drawImage(source, 0, 0, image.getWidth(), image.getHeight(), Color.WHITE, null);
                    } finally {
                        g.dispose();
                    }
                    var bytesOut = new ByteArrayOutputStream();
                    try (var output = new MemoryCacheImageOutputStream(bytesOut)) {
                        if (!ImageIO.write(image, "JPEG", output)) throw new IOException();
                    }
                    return bytesOut.toByteArray();
                } finally {
                    reader.dispose();
                }
            }
        } catch (IOException | RuntimeException invalid) {
            throw new InvalidOperationException("Choose a valid JPEG or PNG up to 1 MB, 4096 pixels per side and 12 megapixels.");
        }
    }
}
