package com.analoghub.platform.messaging.service;

import com.analoghub.platform.common.storage.StorageService;
import com.analoghub.platform.common.websocket.StompNotificationPublisher;
import com.analoghub.platform.iam.facade.IamFacade;
import com.analoghub.platform.messaging.domain.ChatMessageType;
import com.analoghub.platform.messaging.domain.Conversation;
import com.analoghub.platform.messaging.domain.ConversationContextType;
import com.analoghub.platform.messaging.domain.ConversationParticipant;
import com.analoghub.platform.messaging.domain.Message;
import com.analoghub.platform.messaging.dto.ChatMessageResponse;
import com.analoghub.platform.messaging.dto.OfferCardMessageRequest;
import com.analoghub.platform.messaging.repository.ConversationParticipantRepository;
import com.analoghub.platform.messaging.repository.ConversationRepository;
import com.analoghub.platform.messaging.repository.MessageRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ChatMessageOfferCardTest {

    private ConversationRepository conversationRepository;
    private ConversationParticipantRepository participantRepository;
    private MessageRepository messageRepository;
    private ConversationService conversationService;
    private IamFacade iamFacade;
    private ChatMessageService chatMessageService;

    @BeforeEach
    void setUp() {
        conversationRepository = mock(ConversationRepository.class);
        participantRepository = mock(ConversationParticipantRepository.class);
        messageRepository = mock(MessageRepository.class);
        conversationService = mock(ConversationService.class);
        iamFacade = mock(IamFacade.class);

        chatMessageService = new ChatMessageService(
                conversationRepository,
                participantRepository,
                messageRepository,
                conversationService,
                iamFacade,
                mock(StorageService.class),
                mock(StompNotificationPublisher.class),
                mock(SimpMessagingTemplate.class),
                mock(ApplicationEventPublisher.class),
                mock(StringRedisTemplate.class)
        );
    }

    @Test
    void updatesExistingOfferCardInPlaceInsteadOfInsertingDuplicateOnCancel() {
        UUID convId = UUID.randomUUID();
        UUID listingId = UUID.randomUUID();
        UUID offerId = UUID.randomUUID();
        UUID buyerId = UUID.randomUUID();
        UUID sellerId = UUID.randomUUID();
        UUID messageId = UUID.randomUUID();

        Conversation conversation = Conversation.builder()
                .contextType(ConversationContextType.MARKET_LISTING)
                .contextReferenceId(listingId)
                .lastMessageAt(Instant.now())
                .build();
        conversation.setId(convId);

        when(conversationRepository.findByContextAndParticipantPair(any(), any(), any(), any()))
                .thenReturn(Optional.of(conversation));
        when(conversationRepository.findById(convId)).thenReturn(Optional.of(conversation));
        when(conversationRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        when(participantRepository.findByConversationIdAndUserId(convId, sellerId))
                .thenReturn(Optional.of(ConversationParticipant.builder()
                        .conversationId(convId)
                        .userId(sellerId)
                        .unreadCount(0)
                        .build()));
        when(iamFacade.findUserById(buyerId)).thenReturn(Optional.empty());

        when(messageRepository.save(any(Message.class))).thenAnswer(inv -> {
            Message m = inv.getArgument(0);
            if (m.getId() == null) {
                m.setId(messageId);
            }
            if (m.getCreatedAt() == null) {
                m.setCreatedAt(Instant.now());
            }
            return m;
        });
        when(conversationService.toChatMessageResponse(any(Message.class))).thenAnswer(inv -> {
            Message m = inv.getArgument(0);
            return new ChatMessageResponse(
                    m.getId(),
                    m.getConversationId(),
                    m.getSenderUserId(),
                    m.getMessageType().name(),
                    m.getContent(),
                    m.getMetadataPayload(),
                    m.getCreatedAt()
            );
        });

        // 1. Initial offer creates a new OFFER_CARD message
        when(messageRepository.findOfferCardMessage(convId, offerId.toString())).thenReturn(Optional.empty());
        UUID createdId = chatMessageService.sendOfferCardMessage(new OfferCardMessageRequest(
                listingId,
                offerId,
                buyerId,
                sellerId,
                "PRICE",
                new BigDecimal("11250000.00"),
                "giam ti di a zai",
                "PENDING"
        ));
        assertEquals(messageId, createdId);

        Message savedInitial = Message.builder()
                .id(messageId)
                .conversationId(convId)
                .senderUserId(buyerId)
                .messageType(ChatMessageType.OFFER_CARD)
                .content("[Thẻ thương lượng] Đề nghị mức giá 11250000đ (PENDING)")
                .metadataPayload(Map.of(
                        "offerId", offerId,
                        "listingId", listingId,
                        "offerType", "PRICE",
                        "offeredPriceVnd", new BigDecimal("11250000.00"),
                        "swapItemDescription", "giam ti di a zai",
                        "offerStatus", "PENDING"
                ))
                .createdAt(Instant.now())
                .build();

        // 2. Cancelling/withdrawing updates the existing message in place (no duplicate row)
        when(messageRepository.findOfferCardMessage(convId, offerId.toString())).thenReturn(Optional.of(savedInitial));
        UUID updatedId = chatMessageService.sendOfferCardMessage(new OfferCardMessageRequest(
                listingId,
                offerId,
                buyerId,
                sellerId,
                "PRICE",
                new BigDecimal("11250000.00"),
                null,
                "CANCELLED"
        ));

        assertEquals(messageId, updatedId);
        assertEquals(buyerId, savedInitial.getSenderUserId());
        assertEquals("CANCELLED", savedInitial.getMetadataPayload().get("offerStatus"));
        assertEquals("giam ti di a zai", savedInitial.getMetadataPayload().get("swapItemDescription"));
        assertEquals("[Thẻ thương lượng] Đề nghị mức giá 11250000đ (CANCELLED)", savedInitial.getContent());
        verify(messageRepository, times(2)).save(any(Message.class));
    }
}
