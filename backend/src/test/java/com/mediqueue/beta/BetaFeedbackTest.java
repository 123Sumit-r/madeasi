package com.mediqueue.beta;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.mediqueue.exception.DuplicateResourceException;
import com.mediqueue.exception.InvalidOperationException;
import jakarta.validation.Validation;
import java.util.List;
import java.util.Collections;
import org.junit.jupiter.api.Test;

class BetaFeedbackTest {
    private final BetaFeedbackRepository repo = mock(BetaFeedbackRepository.class);
    private final BetaFeedbackService service = new BetaFeedbackService(repo);

    private FeedbackRequest form(String text) {
        return new FeedbackRequest(null,BetaFeedback.Category.UI_UX,5,4,3,2,1,text,null);
    }

    @Test void rejectsIncompleteOrInvalidRatingsAndOversizedText() {
        try (var factory = Validation.buildDefaultValidatorFactory()) {
            var v = factory.getValidator();
            assertThat(v.validate(form("OK"))).isEmpty();
            assertThat(v.validate(new FeedbackRequest("a@b",null,0,6,null,-1,7,"x".repeat(1001),null))).hasSize(8);
        }
    }

    @Test void rejectsMarkupAndContactDetailsBeforeWriting() {
        for (String text : List.of("<script>", "https://example.test", "mail@example.test", "1234 5678")) {
            assertThatThrownBy(() -> service.submit("tester", form(text))).isInstanceOf(InvalidOperationException.class);
        }
        verifyNoInteractions(repo);
    }

    @Test void serializesSubmissionsAndUsesAuthenticatedAuthor() {
        var request=form(" Start ");
        when(repo.lockAuthor("tester")).thenReturn(41L);
        when(repo.insert(41L,request)).thenReturn(2L);
        assertThat(service.submit("tester",request)).isEqualTo(2);
        assertThat(request.description()).isEqualTo("Start");
        var order=inOrder(repo);
        order.verify(repo).lockAuthor("tester");
        order.verify(repo).recent(41L);
        order.verify(repo).insert(41L,request);
    }

    @Test void stopsDuplicateAndFloodedSubmissions() {
        var row = new BetaFeedback(1,41,"",BetaFeedback.Category.UI_UX,5,4,3,2,1,"start","",
                BetaFeedback.Status.NEW,null,null);
        when(repo.lockAuthor("tester")).thenReturn(41L);
        when(repo.recent(41L)).thenReturn(List.of(row)).thenReturn(Collections.nCopies(5,row));
        assertThatThrownBy(() -> service.submit("tester",form("Start"))).isInstanceOf(DuplicateResourceException.class);
        assertThatThrownBy(() -> service.submit("tester",form("Another"))).isInstanceOf(BetaFeedbackService.LimitReached.class);
        verify(repo,never()).insert(anyLong(),any());
    }
}
