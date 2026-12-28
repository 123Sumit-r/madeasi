package com.mediqueue.service;

import com.mediqueue.MediQueueBackendApplication;
import java.util.*;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.*;
import org.springframework.core.env.Environment;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Explicit test-only launcher. No outbound requests, even on an unrecognized path. */
@TestConfiguration
public class BillingFixture {
    public static void main(String[] args) {
        if(!System.getenv("DB_URL").matches("jdbc:postgresql://127.0.0.1:5432/madeasi_reception_qa_[0-9]+")
            || !"mock".equals(System.getenv("EMAIL_PROVIDER")) || !"127.0.0.1".equals(System.getenv("SERVER_ADDRESS"))
            || System.getenv("DB_URL").endsWith("/madeasi_reception_qa_29181229")
            || !"18149".equals(System.getenv("SERVER_PORT"))) throw new IllegalStateException("Isolated fixture environment required");
        SpringApplication.run(new Class<?>[]{MediQueueBackendApplication.class,BillingFixture.class},args);
    }
    @Bean @Primary
    RazorpayGateway fixtureGateway(Environment env,JsonMapper json,JdbcTemplate db) {
        String database=db.queryForObject("select current_database()",String.class);
        if(!database.matches("madeasi_reception_qa_[0-9]+") || database.equals("madeasi_reception_qa_29181229"))
            throw new IllegalStateException();
        db.execute("create table if not exists qa_provider(path text primary key, payload text not null)");
        return new RazorpayGateway(env,json) {
            @Override boolean refundsEnabled() { return true; }
            @Override JsonNode request(String path,Map<String,Object> body,UUID retry) {
                if(path.equals("orders")) {
                    if(!body.keySet().equals(Set.of("amount","currency","receipt"))) throw new AssertionError();
                    String id="order_"+UUID.randomUUID().toString().replace("-","");
                    var result=new HashMap<>(body);
                    result.put("id",id);
                    db.update("insert into qa_provider values(?,?)","orders/"+id+"/payments","{\"items\":[]}");
                    return json.valueToTree(result);
                }
                if(path.endsWith("/refund")) {
                    if(!retry.toString().equals(body.get("receipt"))) throw new AssertionError();
                    String id="rfnd_"+retry.toString().replace("-","");
                    var result=new HashMap<>(body);
                    result.put("id",id);
                    result.put("currency","INR");
                    result.put("status","pending");
                    result.put("payment_id",path.split("/")[1]);
                    db.update("insert into qa_provider values(?,?)","refunds/"+id,json.writeValueAsString(result));
                    return json.valueToTree(result);
                }
                var rows=db.queryForList("select payload from qa_provider where path=?",String.class,path);
                if(rows.isEmpty()) throw BillingService.invalid("Fixture network unavailable");
                return json.readTree(rows.getFirst());
            }
        };
    }
}
