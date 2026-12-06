package com.mediqueue.dto;

import java.util.List;
import java.util.function.Function;
import org.springframework.data.domain.Page;

public record PagedResponse<T>(
        List<T> content,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean last
) {
    public static <E, D> PagedResponse<D> from(Page<E> entityPage, Function<E, D> mapper) {
        List<D> mapped = entityPage.getContent().stream().map(mapper).toList();
        return new PagedResponse<>(
                mapped,
                entityPage.getNumber(),
                entityPage.getSize(),
                entityPage.getTotalElements(),
                entityPage.getTotalPages(),
                entityPage.isLast()
        );
    }
}
