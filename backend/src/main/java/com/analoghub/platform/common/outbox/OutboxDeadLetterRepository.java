package com.analoghub.platform.common.outbox;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface OutboxDeadLetterRepository extends JpaRepository<OutboxDeadLetter, UUID> {

    Optional<OutboxDeadLetter> findByPublicationId(UUID publicationId);

    Page<OutboxDeadLetter> findByStatusOrderByCreatedAtDesc(String status, Pageable pageable);

    Page<OutboxDeadLetter> findAllByOrderByCreatedAtDesc(Pageable pageable);
}
