package com.analoghub.platform.payment.repository;

import com.analoghub.platform.payment.domain.LedgerEntryDirection;
import com.analoghub.platform.payment.domain.LedgerEntryType;
import com.analoghub.platform.payment.domain.WalletLedgerEntry;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Repository
public interface WalletLedgerEntryRepository extends JpaRepository<WalletLedgerEntry, UUID>, JpaSpecificationExecutor<WalletLedgerEntry> {

    List<WalletLedgerEntry> findByJournalGroupIdOrderByCreatedAtAsc(UUID journalGroupId);

    Page<WalletLedgerEntry> findByWalletIdOrderByCreatedAtDesc(UUID walletId, Pageable pageable);

    // Dynamic Specification avoids PostgreSQL 42P18 errors when optional Instant/enum filters are null.
    default Page<WalletLedgerEntry> searchWalletLedger(
            UUID walletId,
            LedgerEntryDirection entryDirection,
            LedgerEntryType entryType,
            Instant fromTime,
            Instant toTime,
            Pageable pageable
    ) {
        Specification<WalletLedgerEntry> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(cb.equal(root.get("walletId"), walletId));
            if (entryDirection != null) {
                predicates.add(cb.equal(root.get("entryDirection"), entryDirection));
            }
            if (entryType != null) {
                predicates.add(cb.equal(root.get("entryType"), entryType));
            }
            if (fromTime != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), fromTime));
            }
            if (toTime != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), toTime));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
        Sort defaultSort = Sort.by(Sort.Direction.DESC, "createdAt");
        Pageable effectivePageable = (pageable == null || pageable.isUnpaged())
                ? Pageable.unpaged(defaultSort)
                : (pageable.getSort().isSorted()
                        ? pageable
                        : PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), defaultSort));
        return findAll(spec, effectivePageable);
    }
}
