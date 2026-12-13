package com.analoghub.platform.payment.repository;

import com.analoghub.platform.payment.domain.LedgerEntryDirection;
import com.analoghub.platform.payment.domain.LedgerEntryType;
import com.analoghub.platform.payment.domain.WalletLedgerEntry;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Path;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;

import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.CALLS_REAL_METHODS;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class WalletLedgerEntryRepositorySearchTest {

    @Test
    @DisplayName("searchWalletLedger omits null filters and defaults sort to createdAt DESC")
    @SuppressWarnings("unchecked")
    void shouldOmitNullFiltersAndDefaultSortToCreatedAtDesc() {
        WalletLedgerEntryRepository repository = mock(WalletLedgerEntryRepository.class, CALLS_REAL_METHODS);
        doReturn(Page.empty()).when(repository).findAll(any(Specification.class), any(Pageable.class));

        UUID walletId = UUID.randomUUID();
        repository.searchWalletLedger(walletId, null, null, null, null, PageRequest.of(0, 20));

        ArgumentCaptor<Specification<WalletLedgerEntry>> specCaptor = ArgumentCaptor.forClass(Specification.class);
        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(repository).findAll(specCaptor.capture(), pageableCaptor.capture());

        Pageable effectivePageable = pageableCaptor.getValue();
        assertThat(effectivePageable.getPageNumber()).isZero();
        assertThat(effectivePageable.getPageSize()).isEqualTo(20);
        assertThat(effectivePageable.getSort()).isEqualTo(Sort.by(Sort.Direction.DESC, "createdAt"));

        Root<WalletLedgerEntry> root = mock(Root.class);
        CriteriaQuery<?> query = mock(CriteriaQuery.class);
        CriteriaBuilder cb = mock(CriteriaBuilder.class);
        Path<Object> walletIdPath = mock(Path.class);
        Predicate walletPredicate = mock(Predicate.class);
        Predicate combinedPredicate = mock(Predicate.class);

        when(root.get("walletId")).thenReturn(walletIdPath);
        when(cb.equal(walletIdPath, walletId)).thenReturn(walletPredicate);
        when(cb.and(any(Predicate[].class))).thenReturn(combinedPredicate);

        Predicate result = specCaptor.getValue().toPredicate(root, query, cb);
        assertThat(result).isSameAs(combinedPredicate);

        verify(cb).equal(walletIdPath, walletId);
        verify(root, never()).get("entryDirection");
        verify(root, never()).get("entryType");
        verify(root, never()).get("createdAt");
        verify(cb, never()).greaterThanOrEqualTo(any(Path.class), any(Instant.class));
        verify(cb, never()).lessThanOrEqualTo(any(Path.class), any(Instant.class));
        verify(cb).and(walletPredicate);
    }

    @Test
    @DisplayName("searchWalletLedger preserves caller sort and adds all populated predicates")
    @SuppressWarnings("unchecked")
    void shouldPreserveCallerSortAndApplyAllPopulatedPredicates() {
        WalletLedgerEntryRepository repository = mock(WalletLedgerEntryRepository.class, CALLS_REAL_METHODS);
        doReturn(Page.empty()).when(repository).findAll(any(Specification.class), any(Pageable.class));

        UUID walletId = UUID.randomUUID();
        Instant fromTime = Instant.parse("2026-01-01T00:00:00Z");
        Instant toTime = Instant.parse("2026-12-31T23:59:59Z");
        Pageable callerPageable = PageRequest.of(1, 10, Sort.by(Sort.Direction.ASC, "createdAt"));

        repository.searchWalletLedger(
                walletId,
                LedgerEntryDirection.DEBIT,
                LedgerEntryType.PAYOUT_LOCK,
                fromTime,
                toTime,
                callerPageable
        );

        ArgumentCaptor<Specification<WalletLedgerEntry>> specCaptor = ArgumentCaptor.forClass(Specification.class);
        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(repository).findAll(specCaptor.capture(), pageableCaptor.capture());

        assertThat(pageableCaptor.getValue()).isSameAs(callerPageable);

        Root<WalletLedgerEntry> root = mock(Root.class);
        CriteriaQuery<?> query = mock(CriteriaQuery.class);
        CriteriaBuilder cb = mock(CriteriaBuilder.class);
        Path<Object> walletIdPath = mock(Path.class);
        Path<Object> directionPath = mock(Path.class);
        Path<Object> typePath = mock(Path.class);
        Path<Instant> createdAtPath = mock(Path.class);

        Predicate pWallet = mock(Predicate.class);
        Predicate pDirection = mock(Predicate.class);
        Predicate pType = mock(Predicate.class);
        Predicate pFrom = mock(Predicate.class);
        Predicate pTo = mock(Predicate.class);
        Predicate combinedPredicate = mock(Predicate.class);

        when(root.get("walletId")).thenReturn(walletIdPath);
        when(root.get("entryDirection")).thenReturn(directionPath);
        when(root.get("entryType")).thenReturn(typePath);
        doReturn(createdAtPath).when(root).get("createdAt");

        when(cb.equal(walletIdPath, walletId)).thenReturn(pWallet);
        when(cb.equal(directionPath, LedgerEntryDirection.DEBIT)).thenReturn(pDirection);
        when(cb.equal(typePath, LedgerEntryType.PAYOUT_LOCK)).thenReturn(pType);
        when(cb.greaterThanOrEqualTo(createdAtPath, fromTime)).thenReturn(pFrom);
        when(cb.lessThanOrEqualTo(createdAtPath, toTime)).thenReturn(pTo);
        when(cb.and(any(Predicate[].class))).thenReturn(combinedPredicate);

        Predicate result = specCaptor.getValue().toPredicate(root, query, cb);
        assertThat(result).isSameAs(combinedPredicate);

        verify(cb).equal(walletIdPath, walletId);
        verify(cb).equal(directionPath, LedgerEntryDirection.DEBIT);
        verify(cb).equal(typePath, LedgerEntryType.PAYOUT_LOCK);
        verify(cb).greaterThanOrEqualTo(eq(createdAtPath), eq(fromTime));
        verify(cb).lessThanOrEqualTo(eq(createdAtPath), eq(toTime));
        verify(cb).and(pWallet, pDirection, pType, pFrom, pTo);
    }
}
