package com.analoghub.platform.messaging.repository;

import com.analoghub.platform.messaging.domain.Message;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface MessageRepository extends JpaRepository<Message, UUID> {

    List<Message> findByConversationIdOrderByCreatedAtDescIdDesc(UUID conversationId, Pageable pageable);

    @Query("""
            SELECT m FROM Message m
            WHERE m.conversationId = :conversationId
              AND (m.createdAt < :cursorCreatedAt OR (m.createdAt = :cursorCreatedAt AND m.id < :cursorId))
            ORDER BY m.createdAt DESC, m.id DESC
            """)
    List<Message> findMessagesBeforeCursor(
            @Param("conversationId") UUID conversationId,
            @Param("cursorCreatedAt") Instant cursorCreatedAt,
            @Param("cursorId") UUID cursorId,
            Pageable pageable
    );

    Optional<Message> findFirstByConversationIdOrderByCreatedAtDescIdDesc(UUID conversationId);

    @Query(value = """
            SELECT * FROM msg_messages
            WHERE conversation_id = :conversationId
              AND message_type = 'OFFER_CARD'
              AND metadata_payload ->> 'offerId' = :offerId
            ORDER BY created_at ASC
            LIMIT 1
            """, nativeQuery = true)
    Optional<Message> findOfferCardMessage(
            @Param("conversationId") UUID conversationId,
            @Param("offerId") String offerId
    );
}
