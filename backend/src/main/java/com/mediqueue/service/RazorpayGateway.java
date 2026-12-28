package com.mediqueue.service;

import com.mediqueue.exception.InvalidOperationException;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.Duration;
import java.util.*;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@Service
@Profile("local & !beta")
public class RazorpayGateway {
    private final String key, secret, webhook;
    final int minutes;
    private final boolean enabled;
    private final boolean probeOnly;
    private final boolean checkoutOnly;
    final JsonMapper json;
    private final HttpClient client=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4))
        .followRedirects(HttpClient.Redirect.NEVER).build();

    public RazorpayGateway(Environment env,JsonMapper json) {
        this.json=json;
        key=env.getProperty("RAZORPAY_KEY_ID","");
        secret=env.getProperty("RAZORPAY_KEY_SECRET","");
        webhook=env.getProperty("RAZORPAY_WEBHOOK_SECRET","");
        minutes=env.getProperty("PAYMENT_RESERVATION_MINUTES",Integer.class,10);
        // A separate, loopback-only checkout process never receives the QA signing key.
        boolean original="jdbc:postgresql://127.0.0.1:5432/mediqueue_db".equals(env.getProperty("DB_URL"));
        checkoutOnly=env.getProperty("RAZORPAY_CHECKOUT_ONLY",Boolean.class,false);
        boolean configuration=checkoutOnly
            ? original && "127.0.0.1".equals(env.getProperty("SERVER_ADDRESS"))
                && "8080".equals(env.getProperty("SERVER_PORT")) && webhook.isEmpty()
            : !original && !webhook.isBlank() && !secret.equals(webhook);
        enabled=env.getProperty("RAZORPAY_ENABLED",Boolean.class,false)
            && "test".equalsIgnoreCase(env.getProperty("RAZORPAY_MODE","test"))
            && key.matches("rzp_test_[A-Za-z0-9]+") && !secret.isBlank()
            && configuration && minutes>0 && minutes<=60;
        if(original && enabled) org.slf4j.LoggerFactory.getLogger(RazorpayGateway.class)
            .info("Razorpay TEST checkout enabled, API reconciliation, webhook off, refunds off");
        // A dedicated QA receiver can check transport before the owner supplies API keys.
        // No supported event or payment operation is enabled by this switch.
        probeOnly=!checkoutOnly && env.getProperty("RAZORPAY_QA_PROBE",Boolean.class,false)
            && "test".equalsIgnoreCase(env.getProperty("RAZORPAY_MODE",""))
            && key.isEmpty() && secret.isEmpty() && !webhook.isBlank()
            && env.getProperty("DB_URL","").matches("jdbc:postgresql://127[.]0[.]0[.]1:5432/madeasi_reception_qa_[0-9]+");
    }
    boolean enabled() { return enabled; }
    // Only the offline provider fixture overrides this during refund regression tests.
    boolean refundsEnabled() { return false; }
    String checkoutKey() {
        if(!enabled()) throw new InvalidOperationException("Online payment is unavailable. No appointment has been booked.");
        return key;
    }
    static byte[] bytes(String text) { return text.getBytes(StandardCharsets.UTF_8); }
    static String digest(byte[] body) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(body)); }
        catch(GeneralSecurityException ex) { throw new IllegalStateException(); }
    }
    static boolean valid(byte[] body,String signature,String signingKey) {
        if(signature==null || !signature.matches("[a-fA-F0-9]{64}")) return false;
        try {
            Mac mac=Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(bytes(signingKey),"HmacSHA256"));
            return MessageDigest.isEqual(mac.doFinal(body),HexFormat.of().parseHex(signature));
        } catch(GeneralSecurityException ex) { throw new IllegalStateException(); }
    }
    boolean signed(String storedOrder,String payment,String signature) {
        return enabled() && valid(bytes(storedOrder+"|"+payment),signature,secret);
    }
    boolean event(byte[] body,String signature) {
        if(checkoutOnly || !(enabled() || probeOnly) || !valid(body,signature,webhook)) return false;
        return enabled() || "qa.probe".equals(json.readTree(body).path("event").asString(""));
    }
    static String id(String value,String prefix) {
        if(value==null || !value.matches(prefix+"_[a-zA-Z0-9]{1,70}"))
            throw new InvalidOperationException("Invalid payment reference.");
        return value;
    }
    static long amount(JsonNode obj,String name) {
        var value=obj.path(name);
        return value.isIntegralNumber() && value.canConvertToLong()?value.longValue():-1;
    }

    JsonNode request(String path,Map<String,Object> body,UUID retry) {
        checkoutKey();
        if(body!=null && !"orders".equals(path))
            throw new InvalidOperationException("Refund execution is disabled pending acceptance.");
        try {
            var builder=HttpRequest.newBuilder(URI.create("https://api.razorpay.com/v1/"+path))
                .timeout(Duration.ofSeconds(10)).header("Accept","application/json")
                .header("Authorization","Basic "+Base64.getEncoder().encodeToString(bytes(key+":"+secret)));
            if(retry!=null) builder.header("X-Refund-Idempotency",retry.toString());
            if(body!=null) builder.header("Content-Type","application/json")
                .POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(body)));
            var res=client.send(builder.build(),HttpResponse.BodyHandlers.ofByteArray());
            if(res.statusCode()/100==2) return json.readTree(res.body());
        } catch(InterruptedException ex) { Thread.currentThread().interrupt(); }
          catch(Exception ex) { /* Never forward provider payloads, headers or credentials. */ }
        throw new InvalidOperationException("Payment status is unavailable. Check Payment History before trying again.");
    }
    JsonNode order(UUID ref,long amount) {
        return request("orders",Map.of("amount",amount,"currency","INR","receipt",ref.toString()),null);
    }
    JsonNode payment(String pay) { return request("payments/"+id(pay,"pay"),null,null); }
    JsonNode payments(String order) { return request("orders/"+id(order,"order")+"/payments",null,null); }
    JsonNode refund(String pay,long amount,UUID ref) {
        return request("payments/"+id(pay,"pay")+"/refund",
                Map.of("amount",amount,"speed","normal","receipt",ref.toString()),ref);
    }
    JsonNode refund(String refund) { return request("refunds/"+id(refund,"rfnd"),null,null); }
}
