package com.mediqueue.account;

import org.springframework.mock.env.MockEnvironment;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

import com.mediqueue.exception.InvalidOperationException;
import org.junit.jupiter.api.Test;

class PasswordPolicyTest {
    private final PasswordPolicy policy = new PasswordPolicy(new MockEnvironment());

    @Test
    void rejectsDisguisedCommonPasswords() {
        for (String candidate : new String[] {
                "Password$$$$123456789", "Ｐａｓｓｗｏｒｄ１２３４５６７８９",
                "Correct\u00a0Horse Battery Staple!", "MADEASI\u200bPassword2026",
                "MediQueue-Password!", "Welcome to MADEASI!", "ChangeMe123456789",
                "1234567890123456789", "98765432109876543210",
                "qwertyuiopasdfghjklzxcvbnm", "longpatternlongpattern"
        }) {
            assertThrows(InvalidOperationException.class, () -> policy.validate(candidate));
        }
    }

    @Test
    void allowsLongerPhrasesContainingCommonWordsAndExactUtf8Limit() {
        assertDoesNotThrow(() -> policy.validate("A password for four blue rivers"));
        assertDoesNotThrow(() -> policy.validate("⭐".repeat(23) + "sky"));
        assertDoesNotThrow(() -> policy.validate("two pears & one 🌱"));
    }

    @Test
    void rejectsInvalidUnicodeNullBytesAndOutOfRangeLengths() {
        for (String candidate : new String[] {
                "two pears & one \uD800", "blue river\0by the sea",
                "abcdefghijklm🌱", "⭐".repeat(23) + "skys"
        }) {
            assertThrows(InvalidOperationException.class, () -> policy.validate(candidate));
        }
    }

    @Test void eightOnlyForLocalDevelopment() {
        var env = new MockEnvironment();
        env.setActiveProfiles("local", "accounts");
        var local = new PasswordPolicy(env);
        assertDoesNotThrow(() -> local.validate("R3d!fern"));
        for (String input : new String[]{"R3d!fer", "12345678", "Passw0rd!", "Welcome1", "qwerty12"})
            assertThrows(InvalidOperationException.class, () -> local.validate(input));
        assertThrows(InvalidOperationException.class, () -> policy.validate("R3d!fern"));
        env.setActiveProfiles("beta", "accounts");
        env.setProperty("accounts.password-minimum", "8");
        assertThrows(IllegalArgumentException.class, () -> new PasswordPolicy(env));
    }
}
