package com.mediqueue.account;

import com.mediqueue.exception.InvalidOperationException;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.util.Locale;
import java.util.Set;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

@Component
public final class PasswordPolicy {
    private final int minimum;

    public PasswordPolicy(Environment env) {
        int floor = env.matchesProfiles("local & !beta & !prod & !production") ? 8 : 15;
        minimum = env.getProperty("accounts.password-minimum", Integer.class, floor);
        if (minimum < floor || minimum > 72) throw new IllegalArgumentException("Invalid password minimum");
    }

    // Offline denylist of common and breached passwords, including numeric suffix variants.
    private static final Set<String> BLOCKED = Set.of(
        "admin", "passw0rd", "pssw0rd", "pssword", "passwordone", "pasword", "passwort",
        "p4ssword", "p4ssw0rd", "pa55word", "pa55w0rd", "passwd",
        "passwords", "passcode", "qwertyui", "qwertyuiopasdfgh",
        "asdfghjk", "asdfghjkl", "asdf", "zxcvbnm", "qwe", "qwertyabc",
        "abc", "abcd", "abcdefgh", "abcdef", "abcabc", "abc123abc", "1q2w3e4r",
        "1q2w3e4r5t", "1qaz2wsx", "1qaz2wsx3edc", "q1w2e3r4", "q1w2e3r4t5", "abcd1234", "1234abcd", "123456a", "123456abc", "123456789a",
        "1qazxsw2", "qazwsx", "qazwsxedc", "qwe123",
        "asdfgh", "asdfghj", "qwert", "qwertyu", "qweasdzxc", "qazxsw", "zxcvbn",
        "monkey", "sunshine", "baseball", "football", "basketball", "princess", "superman",
        "dragon", "computer", "master", "michael", "jessica", "charlie", "chocolate",
        "trustno", "whatever", "internet", "starwars", "pokemon", "samsung", "freedom",
        "liverpool", "linkedin", "adobe", "shadow", "default", "secret", "test", "testing",
        "india", "indian", "bangalore", "newdelhi", "hello", "helloworld",
        "12345678", "123456789", "1234567890", "123123123", "11223344", "12344321",
        "password", "passwordpassword", "mypassword", "thisisapassword", "changeme",
        "letmein", "iloveyou", "administrator", "welcome", "correcthorsebatterystaple",
        "madeasi", "mediqueue", "madeasipassword", "mediqueuepassword",
        "welcometomadeasi", "welcometomediqueue", "qwerty", "qwertyuiop",
        "qwertyuiopasdfghjkl", "qwertyuiopasdfghjklzxcvbnm", "abcdefghijklmnopqrstuvwxyz");

    public int minimumLength() { return minimum; }

    public void validate(String password) {
        if (password == null || password.isBlank() || password.length()>72 ||
                password.codePointCount(0,password.length())<minimum ||
                password.getBytes(StandardCharsets.UTF_8).length>72 ||
                !StandardCharsets.UTF_8.newEncoder().canEncode(password) || password.indexOf('\0')>=0) {
            throw new InvalidOperationException("Use at least " + minimum + " characters and at most 72 UTF-8 bytes.");
        }
        if (isCommon(password)) {
            throw new InvalidOperationException("Choose a less common password or passphrase.");
        }
    }

    private static boolean isCommon(String password) {
        // Compare a temporary copy only. The encoder must receive the exact original input.
        String compact = Normalizer.normalize(password, Normalizer.Form.NFKC)
                .toLowerCase(Locale.ROOT).replaceAll("(?U)[\\s\\p{Cf}_!#@.\\-]", "");
        if (compact.length() < 2 || compact.matches("(?s)(.+?)\\1+")) {
            return true;
        }
        String words = compact.replaceAll("[\\p{P}\\p{S}]", "");
        if (BLOCKED.contains(words) || BLOCKED.contains(words.replaceFirst("\\p{Nd}+$", ""))) {
            return true;
        }
        return words.matches("[0-9]{8,}") &&
                ("0123456789".repeat(9).contains(words) || "9876543210".repeat(9).contains(words));
    }
}
