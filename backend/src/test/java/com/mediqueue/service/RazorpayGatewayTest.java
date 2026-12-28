package com.mediqueue.service;

import java.util.*;
import java.nio.charset.StandardCharsets;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import tools.jackson.databind.json.JsonMapper;
import static org.junit.jupiter.api.Assertions.*;

class RazorpayGatewayTest {
    private final String key=UUID.randomUUID().toString(),hook=UUID.randomUUID().toString();
    private final MockEnvironment env=new MockEnvironment().withProperty("RAZORPAY_KEY_ID","rzp_test_"+UUID.randomUUID().toString().replace("-",""))
        .withProperty("RAZORPAY_ENABLED","true").withProperty("RAZORPAY_KEY_SECRET",key)
        .withProperty("RAZORPAY_WEBHOOK_SECRET",hook);
    private final JsonMapper json=JsonMapper.builder().build();
    private RazorpayGateway client() { return new RazorpayGateway(env,json); }

    @Test void originalCheckoutDoesNotTrustQaWebhooks() throws Exception {
        env.setProperty("DB_URL","jdbc:postgresql://127.0.0.1:5432/mediqueue_db");
        env.setProperty("SERVER_ADDRESS","127.0.0.1");
        env.setProperty("SERVER_PORT","8080");
        assertFalse(client().enabled());
        env.setProperty("RAZORPAY_CHECKOUT_ONLY","true");
        assertFalse(client().enabled());
        env.setProperty("RAZORPAY_WEBHOOK_SECRET","");
        var api=client();
        assertTrue(api.enabled());
        assertTrue(api.signed("order_valid","pay_valid",sign("order_valid|pay_valid",key)));
        assertFalse(api.event(RazorpayGateway.bytes("{}"),sign("{}",hook)));
        env.setProperty("SERVER_ADDRESS","0.0.0.0");
        assertFalse(client().enabled());
        env.setProperty("SERVER_ADDRESS","127.0.0.1");
        env.setProperty("DB_URL","jdbc:postgresql://127.0.0.1:5432/madeasi_reception_qa_29");
        assertFalse(client().enabled());
    }

    @Test void genuineRefundBlockedBeforeAnyReadOrWrite() {
        var api=client();
        assertFalse(api.refundsEnabled());
        var approvals=new BillingReconciliation(new BillingService(
            null,null,null,api,null,null,null,null,null,null,null));
        var actor=new BillingAccess.Actor(1L,"SYSTEM_ADMIN","finance@example.test",null);
        assertThrows(org.springframework.security.access.AccessDeniedException.class,
            ()->approvals.approve(actor,UUID.randomUUID(),null));
        assertThrows(com.mediqueue.exception.InvalidOperationException.class,
            ()->api.refund("pay_example",50000,UUID.randomUUID()));
    }

    @Test void refusesLiveOrIncompleteConfiguration() {
        assertTrue(client().enabled());
        assertEquals(10,client().minutes);
        env.setProperty("RAZORPAY_MODE","live");
        assertFalse(client().enabled());
        env.setProperty("RAZORPAY_MODE","test");
        env.setProperty("RAZORPAY_WEBHOOK_SECRET",key);
        assertFalse(client().enabled());
        env.setProperty("RAZORPAY_WEBHOOK_SECRET",hook);
        env.setProperty("RAZORPAY_KEY_ID","rzp_live_"+System.nanoTime());
        assertFalse(client().enabled());
        assertThrows(RuntimeException.class,()->client().order(UUID.randomUUID(),50000));
        assertFalse(new RazorpayGateway(new MockEnvironment(),json).enabled());
    }
    private String sign(String data,String secret) throws Exception {
        Mac hmac=Mac.getInstance("HmacSHA256");
        hmac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8),"HmacSHA256"));
        return HexFormat.of().formatHex(hmac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
    }
    @Test void signedCheckoutAndRawBodyAreDistinct() throws Exception {
        var api=client();
        String proof=sign("order_a|pay_b",key);
        assertTrue(api.signed("order_a","pay_b",proof));
        assertFalse(api.signed("order_c","pay_b",proof));
        assertFalse(api.signed("order_a","pay_b","invalid"));
        assertFalse(api.event(RazorpayGateway.bytes("order_a|pay_b"),proof));
        String raw="{ \"event\":\"payment.captured\" }\n";
        String signature=sign(raw,hook);
        assertTrue(api.event(RazorpayGateway.bytes(raw),signature));
        assertFalse(api.event(RazorpayGateway.bytes(raw.strip()),signature));
    }
    @Test void isolatedProbeCannotEnablePaymentsOrProcessFinancialEvents() throws Exception {
        var config=new MockEnvironment().withProperty("RAZORPAY_QA_PROBE","true")
            .withProperty("RAZORPAY_WEBHOOK_SECRET",hook).withProperty("RAZORPAY_MODE","test");
        String probe="{\"event\":\"qa.probe\"}",financial="{\"event\":\"payment.captured\"}";
        assertFalse(new RazorpayGateway(config,json).event(RazorpayGateway.bytes(probe),sign(probe,hook)));
        config.setProperty("DB_URL","jdbc:postgresql://127.0.0.1:5432/madeasi_reception_qa_29");
        var api=new RazorpayGateway(config,json);
        assertFalse(api.enabled());
        assertThrows(RuntimeException.class,api::checkoutKey);
        assertTrue(api.event(RazorpayGateway.bytes(probe),sign(probe,hook)));
        assertFalse(api.event(RazorpayGateway.bytes(probe),sign(probe,key)));
        assertFalse(api.event(RazorpayGateway.bytes(financial),sign(financial,hook)));
    }
    @Test void noFractionalOrStringPaise() {
        for(var text:List.of("12.5","\"12\"","null","9223372036854775808"))
            assertEquals(-1,RazorpayGateway.amount(json.readTree("{\"amount\":"+text+"}"),"amount"));
    }
}
