package com.mediqueue.beta;

import com.mediqueue.exception.*;
import java.util.regex.Pattern;
import org.springframework.context.annotation.Profile;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("beta")
@EnableScheduling
public class BetaFeedbackService {
    private static final Pattern UNSAFE = Pattern.compile("(?i)[<>@\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f]|https?://|www\\.|(?:\\d[ .()-]?){8}");
    private final BetaFeedbackRepository repo;
    public BetaFeedbackService(BetaFeedbackRepository repo) { this.repo=repo; }

    @Transactional
    public long submit(String email, FeedbackRequest r) {
        if (UNSAFE.matcher(r.alias()+" "+r.description()+" "+r.suggestion()).find()) {
            throw new InvalidOperationException("Remove markup, links and contact information.");
        }
        // Serialize the limit and duplicate checks across concurrent sessions.
        long author = repo.lockAuthor(email);
        var recent = repo.recent(author);
        if (recent.size() >= 5) throw new LimitReached();
        if (recent.stream().anyMatch(f -> f.category()==r.category() && f.overall()==r.overall()
                && f.design()==r.design() && f.usability()==r.usability() && f.performance()==r.performance()
                && f.mobile()==r.mobile() && f.description().equalsIgnoreCase(r.description())
                && f.suggestion().equalsIgnoreCase(r.suggestion()))) {
            throw new DuplicateResourceException("Feedback already received.");
        }
        return repo.insert(author,r);
    }

    @Transactional(readOnly=true, isolation=org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
    public FeedbackResponse.Inbox inbox(int page) {
        if (page < 0 || page > 100000) throw new InvalidOperationException("Invalid page.");
        return repo.inbox(page);
    }

    public void change(long id, BetaFeedback.Status status) {
        if (!repo.change(id,status)) throw new ResourceNotFoundException("Feedback","id",id);
    }

    @Scheduled(fixedDelay=3600000)
    public void purgeExpired() { repo.purge(); }

    static class LimitReached extends RuntimeException {}
}
