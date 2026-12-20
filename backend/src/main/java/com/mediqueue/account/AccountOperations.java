package com.mediqueue.account;

import jakarta.annotation.PreDestroy;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@Profile("accounts")
@EnableScheduling
class AccountOperations {
    private final JdbcTemplate jdbc;
    private final Map<String,ArrayDeque<Long>> windows=new HashMap<>();
    private final ThreadPoolExecutor worker=new ThreadPoolExecutor(2,2,0,TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(100),Thread.ofPlatform().name("account-delivery-",0).factory());
    AccountOperations(JdbcTemplate jdbc) { this.jdbc=jdbc; }
    boolean allow(String kind,String value,int maximum) {
        return allow(kind,value,maximum,900000);
    }
    synchronized boolean allow(String kind,String value,int maximum,long interval) {
        long now=System.currentTimeMillis();
        String key=kind+ActionTokens.digest(value);
        if (windows.size()>=5000 && !windows.containsKey(key)) return false;
        var times=windows.computeIfAbsent(key,k->new ArrayDeque<>());
        while (!times.isEmpty() && times.peekFirst()<=now-interval) times.removeFirst();
        if (times.size()>=maximum) return false;
        times.addLast(now);
        return true;
    }
    @Scheduled(fixedDelay=60000)
    synchronized void prune() {
        long cutoff=System.currentTimeMillis()-900000;
        windows.values().removeIf(q->q.isEmpty()||q.peekLast()<=cutoff);
    }
    void audit(Long id,String event) {
        jdbc.update("insert into account_events(user_id,event) values (?,?)",id,event);
    }
    void dispatch(Runnable work) {
        try {
            worker.execute(()->{
                try { work.run(); }
                catch (RuntimeException failure) { audit(null,"DELIVERY_WORK_FAILED"); }
            });
        } catch (RejectedExecutionException busy) { audit(null,"DELIVERY_QUEUE_FULL"); }
    }
    @PreDestroy void shutdown() { worker.shutdownNow(); }
}
