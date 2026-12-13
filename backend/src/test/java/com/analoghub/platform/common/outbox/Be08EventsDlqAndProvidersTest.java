package com.analoghub.platform.common.outbox;

import com.analoghub.platform.admin.controller.OutboxDeadLetterController;
import com.analoghub.platform.booking.domain.LabOrder;
import com.analoghub.platform.booking.dto.CreateLabOrderRequest;
import com.analoghub.platform.booking.event.BookingCreatedEvent;
import com.analoghub.platform.booking.repository.LabOrderItemRepository;
import com.analoghub.platform.booking.repository.LabOrderRepository;
import com.analoghub.platform.booking.service.LabOrderService;
import com.analoghub.platform.common.scheduler.OutboxRetryScheduler;
import com.analoghub.platform.common.websocket.StompNotificationPublisher;
import com.analoghub.platform.community.event.ArticleApprovedForRagEvent;
import com.analoghub.platform.delivery.domain.DeliveryDirection;
import com.analoghub.platform.delivery.domain.DeliveryTask;
import com.analoghub.platform.delivery.domain.DeliveryTaskStatus;
import com.analoghub.platform.delivery.domain.LogisticsProviderType;
import com.analoghub.platform.delivery.provider.AhamoveLogisticsProvider;
import com.analoghub.platform.delivery.provider.LalamoveLogisticsProvider;
import com.analoghub.platform.delivery.provider.ProviderDispatchResult;
import com.analoghub.platform.filmlab.facade.FilmLabFacade;
import com.analoghub.platform.iam.dto.RoleCode;
import com.analoghub.platform.iam.facade.IamFacade;
import com.analoghub.platform.labworkflow.domain.FilmRoll;
import com.analoghub.platform.labworkflow.dto.UpdateRollStatusRequest;
import com.analoghub.platform.labworkflow.event.LabWorkflowEvent;
import com.analoghub.platform.labworkflow.repository.FilmRollRepository;
import com.analoghub.platform.labworkflow.repository.FilmRollStatusLogRepository;
import com.analoghub.platform.labworkflow.service.RollKanbanService;
import com.analoghub.platform.notification.channel.FcmPushNotificationChannel;
import com.analoghub.platform.notification.domain.DevicePlatform;
import com.analoghub.platform.notification.domain.DeviceToken;
import com.analoghub.platform.notification.dto.SendNotificationRequest;
import com.analoghub.platform.notification.facade.NotificationFacade;
import com.analoghub.platform.notification.listener.SystemEventNotificationListener;
import com.analoghub.platform.notification.repository.DeviceTokenRepository;
import com.analoghub.platform.payment.event.PaymentSucceededEvent;
import com.analoghub.platform.payment.facade.PaymentFacade;
import com.analoghub.platform.platformconfig.facade.PlatformConfigFacade;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.modulith.events.EventPublication;
import org.springframework.modulith.events.IncompleteEventPublications;
import org.springframework.modulith.events.ResubmissionOptions;
import org.springframework.stereotype.Component;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.ObjectMapper;

import java.io.OutputStream;
import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Predicate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class Be08EventsDlqAndProvidersTest {

    private HttpServer mockServer;
    private Path tempCredentialsFile;

    @AfterEach
    void tearDown() throws Exception {
        if (mockServer != null) {
            mockServer.stop(0);
            mockServer = null;
        }
        if (tempCredentialsFile != null) {
            Files.deleteIfExists(tempCredentialsFile);
            tempCredentialsFile = null;
        }
    }

    @Test
    @DisplayName("BE-08.1: Duplicate/dead classes are deleted and PaymentSucceededEvent has exactly 1 listener in marketplace and 1 in notification")
    void shouldHaveSingleListenerPerModuleForPaymentSucceededAndNoInMemoryDedupSet() throws Exception {
        assertThatThrownBy(() -> Class.forName("com.analoghub.platform.notification.listener.CoreNotificationEventListener"))
                .isInstanceOf(ClassNotFoundException.class);
        assertThatThrownBy(() -> Class.forName("com.analoghub.platform.marketplace.listener.MarketplaceOrderPaymentListener"))
                .isInstanceOf(ClassNotFoundException.class);
        assertThatThrownBy(() -> Class.forName("com.analoghub.platform.digitalarchive.event.DigitalArchiveEvent"))
                .isInstanceOf(ClassNotFoundException.class);

        int marketplacePaymentListeners = countModuleListeners("com.analoghub.platform.marketplace", PaymentSucceededEvent.class);
        int notificationPaymentListeners = countModuleListeners("com.analoghub.platform.notification", PaymentSucceededEvent.class);

        assertThat(marketplacePaymentListeners).isEqualTo(1);
        assertThat(notificationPaymentListeners).isEqualTo(1);

        for (Field field : SystemEventNotificationListener.class.getDeclaredFields()) {
            assertThat(Set.class.isAssignableFrom(field.getType()))
                    .as("SystemEventNotificationListener must not keep an unbounded RAM Set")
                    .isFalse();
        }

        NotificationFacade notificationFacade = mock(NotificationFacade.class);
        IamFacade iamFacade = mock(IamFacade.class);
        UUID admin1 = UUID.randomUUID();
        UUID admin2 = UUID.randomUUID();
        when(iamFacade.findActiveUserIdsByRole(RoleCode.ADMIN)).thenReturn(List.of(admin1, admin2));

        SystemEventNotificationListener listener = new SystemEventNotificationListener(notificationFacade, iamFacade);
        listener.onArticleApprovedForRag(new ArticleApprovedForRagEvent(
                UUID.randomUUID(),
                "cinestill-800t-guide",
                "Hướng dẫn tráng CineStill 800T",
                "DARKROOM",
                "# CineStill 800T"
        ));

        List<UUID> notifiedAdmins = new ArrayList<>();
        org.mockito.ArgumentCaptor<SendNotificationRequest> captor = org.mockito.ArgumentCaptor.forClass(SendNotificationRequest.class);
        verify(notificationFacade, times(2)).sendNotification(captor.capture());
        captor.getAllValues().forEach(req -> notifiedAdmins.add(req.recipientUserId()));

        assertThat(notifiedAdmins)
                .containsExactlyInAnyOrder(admin1, admin2)
                .doesNotContain(new UUID(0L, 1L));
    }

    @Test
    @DisplayName("BE-08.2: LabOrderService publishes BookingCreatedEvent and RollKanbanService publishes LabWorkflowEvent")
    void shouldPublishBookingCreatedAndLabWorkflowEvents() {
        LabOrderRepository orderRepo = mock(LabOrderRepository.class);
        LabOrderItemRepository itemRepo = mock(LabOrderItemRepository.class);
        FilmLabFacade filmLabFacade = mock(FilmLabFacade.class);
        PaymentFacade paymentFacade = mock(PaymentFacade.class);
        List<Object> publishedEvents = new ArrayList<>();
        ApplicationEventPublisher publisher = publishedEvents::add;

        UUID labId = UUID.randomUUID();
        UUID pkgId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        when(filmLabFacade.getServicePackageInfo(pkgId)).thenReturn(
                new FilmLabFacade.ServicePackageInfo(pkgId, labId, "C-41 Standard", "135", "C-41", "HIGH", new BigDecimal("120000"))
        );
        when(filmLabFacade.getEstimatedTurnaroundHours(labId, "C-41")).thenReturn(24);
        when(orderRepo.save(any(LabOrder.class))).thenAnswer(inv -> {
            LabOrder o = inv.getArgument(0);
            o.setId(UUID.randomUUID());
            return o;
        });
        when(itemRepo.saveAll(any())).thenAnswer(inv -> inv.getArgument(0));

        LabOrderService labOrderService = new LabOrderService(orderRepo, itemRepo, filmLabFacade, publisher, paymentFacade);
        labOrderService.createOrder(customerId, new CreateLabOrderRequest(
                labId,
                "SELF_DROP_OFF",
                "DIGITAL_ONLY",
                "HOLD_30_DAYS",
                List.of(new CreateLabOrderRequest.OrderItemRequest(pkgId, null, 1, (short) 0, null))
        ));

        assertThat(publishedEvents)
                .anySatisfy(ev -> {
                    assertThat(ev).isInstanceOf(BookingCreatedEvent.class);
                    BookingCreatedEvent bce = (BookingCreatedEvent) ev;
                    assertThat(bce.labId()).isEqualTo(labId);
                    assertThat(bce.bookingId()).isNotNull();
                });

        publishedEvents.clear();
        FilmRollRepository rollRepo = mock(FilmRollRepository.class);
        FilmRollStatusLogRepository logRepo = mock(FilmRollStatusLogRepository.class);
        StompNotificationPublisher stomp = mock(StompNotificationPublisher.class);

        UUID rollId = UUID.randomUUID();
        FilmRoll roll = new FilmRoll();
        roll.setId(rollId);
        roll.setOrderId(UUID.randomUUID());
        roll.setOrderItemId(UUID.randomUUID());
        roll.setLabId(labId);
        roll.setCustomerId(customerId);
        roll.setRollCode("ROLL-08");
        roll.setFilmFormat("135");
        roll.setProcessType("C-41");
        roll.setStatus("CHECKED_IN");
        roll.setCheckedInAt(OffsetDateTime.now());
        when(rollRepo.findById(rollId)).thenReturn(Optional.of(roll));
        when(rollRepo.save(any(FilmRoll.class))).thenAnswer(inv -> inv.getArgument(0));

        RollKanbanService kanbanService = new RollKanbanService(rollRepo, logRepo, filmLabFacade, publisher, stomp);
        kanbanService.transitionStatus(labId, rollId, UUID.randomUUID(), new UpdateRollStatusRequest("DEVELOPING", "Bắt đầu tráng"));

        assertThat(publishedEvents)
                .anySatisfy(ev -> {
                    assertThat(ev).isInstanceOf(LabWorkflowEvent.class);
                    LabWorkflowEvent lwe = (LabWorkflowEvent) ev;
                    assertThat(lwe.workflowId()).isEqualTo(rollId);
                    assertThat(lwe.customerId()).isEqualTo(customerId);
                    assertThat(lwe.status()).isEqualTo("DEVELOPING");
                });
    }

    @Test
    @DisplayName("BE-08.3: OutboxRetryScheduler moves events exceeding 5 retries into outbox_dead_letters and Admin controller replays them")
    void shouldRouteExhaustedOutboxEventsToDlqAndReplayViaAdminEndpoint() throws Exception {
        Map<UUID, OutboxDeadLetter> dlqStore = new HashMap<>();
        OutboxDeadLetterRepository dlqRepository = mock(OutboxDeadLetterRepository.class);

        when(dlqRepository.save(any(OutboxDeadLetter.class))).thenAnswer(inv -> {
            OutboxDeadLetter dlq = inv.getArgument(0);
            if (dlq.getId() == null) {
                dlq.setId(UUID.randomUUID());
            }
            dlqStore.put(dlq.getId(), dlq);
            return dlq;
        });
        when(dlqRepository.findById(any(UUID.class))).thenAnswer(inv -> Optional.ofNullable(dlqStore.get(inv.getArgument(0))));
        when(dlqRepository.findByPublicationId(any(UUID.class))).thenAnswer(inv -> {
            UUID pubId = inv.getArgument(0);
            return dlqStore.values().stream().filter(d -> d.getPublicationId().equals(pubId)).findFirst();
        });
        when(dlqRepository.findByStatusOrderByCreatedAtDesc(anyString(), any(Pageable.class))).thenAnswer(inv -> {
            String statusFilter = inv.getArgument(0);
            Pageable pageable = inv.getArgument(1);
            List<OutboxDeadLetter> filtered = dlqStore.values().stream()
                    .filter(d -> statusFilter.equalsIgnoreCase(d.getStatus()))
                    .toList();
            return new PageImpl<>(filtered, pageable, filtered.size());
        });

        UUID exhaustedPubId = UUID.randomUUID();
        EventPublication exhaustedPublication = new SimpleEventPublication(
                exhaustedPubId,
                new PaymentSucceededEvent(UUID.randomUUID(), "LAB_ORDER", UUID.randomUUID(), UUID.randomUUID(), new BigDecimal("250000")),
                Instant.now().minusSeconds(180),
                6
        );

        List<UUID> replayedPublicationIds = new ArrayList<>();
        IncompleteEventPublications incompletePublications = new IncompleteEventPublications() {
            @Override
            public void resubmitIncompletePublications(Predicate<EventPublication> filter) {
                if (filter.test(exhaustedPublication)) {
                    replayedPublicationIds.add(exhaustedPublication.getIdentifier());
                }
            }

            @Override
            public void resubmitIncompletePublicationsOlderThan(Duration duration) {
            }

            @Override
            public void resubmitIncompletePublications(ResubmissionOptions options) {
            }
        };

        OutboxDeadLetterService dlqService = new OutboxDeadLetterService(
                dlqRepository,
                incompletePublications,
                null,
                new ObjectMapper()
        );
        OutboxRetryScheduler scheduler = new OutboxRetryScheduler(incompletePublications, 30L, 5, dlqService);

        scheduler.retryIncompleteOutboxEvents();

        assertThat(replayedPublicationIds).isEmpty();
        assertThat(dlqStore).hasSize(1);
        OutboxDeadLetter storedDlq = dlqStore.values().iterator().next();
        assertThat(storedDlq.getPublicationId()).isEqualTo(exhaustedPubId);
        assertThat(storedDlq.getRetryCount()).isEqualTo(6);
        assertThat(storedDlq.getStatus()).isEqualTo(OutboxDeadLetter.STATUS_DEAD);

        replayedPublicationIds.clear();
        MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new OutboxDeadLetterController(dlqService)).build();

        mockMvc.perform(get("/api/v1/admin/outbox/dead-letters").param("status", "DEAD"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.item[0].publicationId").value(exhaustedPubId.toString()))
                .andExpect(jsonPath("$.data.item[0].status").value("DEAD"));

        mockMvc.perform(post("/api/v1/admin/outbox/dead-letters/{id}/replay", storedDlq.getId()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("REPLAYED"))
                .andExpect(jsonPath("$.data.replayedAt").isNotEmpty());

        assertThat(replayedPublicationIds).containsExactly(exhaustedPubId);
    }

    @Test
    @DisplayName("BE-08.4: Conditional Ahamove/Lalamove live HTTP dispatch & FCM multicast with UNREGISTERED token auto-deactivation")
    void shouldSupportConditional3plAndFcmLiveHttpWithUnregisteredTokenCleanup() throws Exception {
        AtomicInteger ahaHits = new AtomicInteger();
        AtomicInteger llmHits = new AtomicInteger();
        AtomicInteger fcmSendHits = new AtomicInteger();

        mockServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        mockServer.createContext("/v1/order/create", exchange -> {
            ahaHits.incrementAndGet();
            writeJson(exchange, 200, "{\"order_id\":\"AHA-LIVE-9001\",\"order\":{\"total_pay\":31000}}");
        });
        mockServer.createContext("/v3/orders", exchange -> {
            llmHits.incrementAndGet();
            writeJson(exchange, 200, "{\"data\":{\"orderId\":\"LLM-LIVE-7788\",\"priceBreakdown\":{\"total\":\"34000\"}}}");
        });
        mockServer.createContext("/oauth/token", exchange ->
                writeJson(exchange, 200, "{\"access_token\":\"ya29.mock-firebase-token\",\"expires_in\":3600}")
        );
        mockServer.createContext("/v1/projects/analoghub-test/messages:send", exchange -> {
            String reqBody = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            fcmSendHits.incrementAndGet();
            if (reqBody.contains("dead-unregistered-token")) {
                writeJson(exchange, 404, "{\"error\":{\"status\":\"NOT_FOUND\",\"details\":[{\"errorCode\":\"UNREGISTERED\"}]}}");
            } else {
                writeJson(exchange, 200, "{\"name\":\"projects/analoghub-test/messages/msg-1\"}");
            }
        });
        mockServer.start();
        String baseUrl = "http://127.0.0.1:" + mockServer.getAddress().getPort();

        PlatformConfigFacade configFacade = mock(PlatformConfigFacade.class);
        when(configFacade.getBooleanOrDefault(eq("delivery.live_provider_enabled"), anyBoolean()))
                .thenAnswer(inv -> inv.getArgument(1));
        when(configFacade.getStringOrDefault(anyString(), anyString()))
                .thenAnswer(inv -> inv.getArgument(1));

        DeliveryTask sampleTask = DeliveryTask.builder()
                .referenceType("LAB_ORDER")
                .referenceId(UUID.randomUUID())
                .direction(DeliveryDirection.PICKUP_TO_LAB)
                .provider(LogisticsProviderType.AHAMOVE)
                .pickupContactAddress(Map.of("address", "Q1, TP.HCM"))
                .dropoffContactAddress(Map.of("address", "Q3, TP.HCM"))
                .shippingFeeVnd(new BigDecimal("25000.00"))
                .status(DeliveryTaskStatus.CREATED)
                .build();

        AhamoveLogisticsProvider devAha = new AhamoveLogisticsProvider(configFacade);
        ProviderDispatchResult simAha = devAha.dispatch(sampleTask);
        assertThat(simAha.externalTrackingId()).contains("-AHA-");
        assertThat(ahaHits.get()).isZero();

        AhamoveLogisticsProvider liveAha = new AhamoveLogisticsProvider(
                configFacade, true, baseUrl, "aha-test-key", RestClient.create(), new ObjectMapper()
        );
        ProviderDispatchResult realAha = liveAha.dispatch(sampleTask);
        assertThat(realAha.externalTrackingId()).isEqualTo("AHA-LIVE-9001");
        assertThat(realAha.estimatedFeeVnd()).isEqualByComparingTo("31000.00");
        assertThat(ahaHits.get()).isEqualTo(1);

        LalamoveLogisticsProvider liveLlm = new LalamoveLogisticsProvider(
                configFacade, true, baseUrl, "llm-key", "llm-secret", RestClient.create(), new ObjectMapper()
        );
        ProviderDispatchResult realLlm = liveLlm.dispatch(sampleTask);
        assertThat(realLlm.externalTrackingId()).isEqualTo("LLM-LIVE-7788");
        assertThat(realLlm.estimatedFeeVnd()).isEqualByComparingTo("34000.00");
        assertThat(llmHits.get()).isEqualTo(1);

        DeviceTokenRepository tokenRepo = mock(DeviceTokenRepository.class);
        UUID userId = UUID.randomUUID();
        DeviceToken staleToken = DeviceToken.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .deviceToken("dead-unregistered-token")
                .platform(DevicePlatform.ANDROID)
                .isActive(true)
                .build();
        when(tokenRepo.findByDeviceToken("dead-unregistered-token")).thenReturn(Optional.of(staleToken));

        FcmPushNotificationChannel unconfiguredFcm = new FcmPushNotificationChannel(
                tokenRepo, new ObjectMapper(), "", baseUrl + "/oauth/token", baseUrl, RestClient.create(), false
        );
        unconfiguredFcm.sendPushToDevices(userId, List.of("valid-token"), "Test", "Dev safe", Map.of());
        assertThat(fcmSendHits.get()).isZero();

        KeyPairGenerator kpg = KeyPairGenerator.getInstance("RSA");
        kpg.initialize(2048);
        KeyPair kp = kpg.generateKeyPair();
        String pemKey = "-----BEGIN PRIVATE KEY-----\n"
                + Base64.getEncoder().encodeToString(kp.getPrivate().getEncoded())
                + "\n-----END PRIVATE KEY-----";

        tempCredentialsFile = Files.createTempFile("firebase-sa-", ".json");
        Files.writeString(tempCredentialsFile, new ObjectMapper().writeValueAsString(Map.of(
                "project_id", "analoghub-test",
                "client_email", "firebase-adminsdk@analoghub-test.iam.gserviceaccount.com",
                "private_key", pemKey,
                "token_uri", baseUrl + "/oauth/token"
        )));

        FcmPushNotificationChannel liveFcm = new FcmPushNotificationChannel(
                tokenRepo,
                new ObjectMapper(),
                tempCredentialsFile.toString(),
                baseUrl + "/oauth/token",
                baseUrl,
                RestClient.create(),
                false
        );
        liveFcm.sendPushToDevices(
                userId,
                List.of("valid-live-token", "dead-unregistered-token"),
                "Ảnh scan đã sẵn sàng",
                "Cuộn Kodak Gold 200 của bạn đã hoàn tất",
                Map.of("orderId", UUID.randomUUID())
        );

        assertThat(fcmSendHits.get()).isEqualTo(2);
        assertThat(staleToken.isActive()).isFalse();
        verify(tokenRepo, times(1)).saveAndFlush(staleToken);
    }

    private static int countModuleListeners(String basePackage, Class<?> eventClass) throws ClassNotFoundException {
        ClassPathScanningCandidateComponentProvider scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(Component.class));
        int count = 0;
        for (BeanDefinition bd : scanner.findCandidateComponents(basePackage)) {
            Class<?> clazz = Class.forName(bd.getBeanClassName());
            for (Method method : clazz.getDeclaredMethods()) {
                if (method.isAnnotationPresent(ApplicationModuleListener.class)
                        && method.getParameterCount() == 1
                        && method.getParameterTypes()[0].equals(eventClass)) {
                    count++;
                }
            }
        }
        return count;
    }

    private static void writeJson(com.sun.net.httpserver.HttpExchange exchange, int status, String json) throws java.io.IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private record SimpleEventPublication(
            UUID identifier,
            Object event,
            Instant publicationDate,
            int completionAttempts
    ) implements EventPublication {
        @Override
        public UUID getIdentifier() {
            return identifier;
        }

        @Override
        public Object getEvent() {
            return event;
        }

        @Override
        public Instant getPublicationDate() {
            return publicationDate;
        }

        @Override
        public Optional<Instant> getCompletionDate() {
            return Optional.empty();
        }

        @Override
        public Status getStatus() {
            return Status.FAILED;
        }

        @Override
        public Instant getLastResubmissionDate() {
            return publicationDate;
        }

        @Override
        public int getCompletionAttempts() {
            return completionAttempts;
        }
    }
}
