package com.mediqueue.email;

import java.util.UUID;
import static org.springframework.web.util.HtmlUtils.htmlEscape;

/** Shared layout for brief notices that direct the recipient back to the application. */
public final class EmailTemplates {
    private EmailTemplates() {}

    public static EmailMessage notice(String to, String subject, String message, String action, String link) {
        String notice = "Never share this message or its link. If you did not request a link, ignore it. "
                + "Report any unexpected account changes to the coordinator. Academic demonstration only.";
        String html = """
                <!doctype html><html lang="en"><head><meta charset="utf-8">
                <meta name="viewport" content="width=device-width, initial-scale=1"></head>
                <body style="background:#f1f5f9;font:16px/1.6 Arial;color:#123b70;overflow-wrap:anywhere">
                <main style="max-width:510px;margin:auto;background:white;padding:28px;border-top:5px solid #08786e">
                <b style="letter-spacing:2px;color:#08786e">MADEASI</b><h1 style="font-size:24px">%s</h1>
                <p>%s</p><p><a style="display:inline-block;background:#123b70;color:white;padding:12px 18px;border-radius:8px"
                href="%s">%s</a></p><p style="font-size:13px;color:#475569">%s</p></main></body></html>
                """.formatted(htmlEscape(subject), htmlEscape(message), htmlEscape(link), htmlEscape(action), notice);
        String text = "MADEASI\n\n" + message + "\n\n" + action + ": " + link + "\n\n" + notice;
        return new EmailMessage(UUID.randomUUID(), to, "MADEASI | " + subject, text, html);
    }
}
