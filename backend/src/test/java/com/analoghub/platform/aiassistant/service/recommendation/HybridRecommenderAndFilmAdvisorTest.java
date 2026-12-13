package com.analoghub.platform.aiassistant.service.recommendation;

import com.analoghub.platform.aiassistant.client.AiModelRouter;
import com.analoghub.platform.aiassistant.client.OllamaModelAdapter;
import com.analoghub.platform.aiassistant.config.AiProperties;
import com.analoghub.platform.aiassistant.domain.LabEmbedding;
import com.analoghub.platform.aiassistant.domain.ListingEmbedding;
import com.analoghub.platform.aiassistant.domain.UserLabInteraction;
import com.analoghub.platform.aiassistant.domain.entity.AiUsageLog;
import com.analoghub.platform.aiassistant.dto.FilmStockAdvisorRequest;
import com.analoghub.platform.aiassistant.dto.FilmStockAdvisorRequest.FilmFormatType;
import com.analoghub.platform.aiassistant.dto.FilmStockAdvisorRequest.LightingCondition;
import com.analoghub.platform.aiassistant.dto.FilmStockAdvisorRequest.PreferredColorTone;
import com.analoghub.platform.aiassistant.dto.FilmStockAdvisorResponse;
import com.analoghub.platform.aiassistant.dto.LabRecommendationResponse;
import com.analoghub.platform.aiassistant.dto.LabRecommendationResponse.RecommendedLabItemDto;
import com.analoghub.platform.aiassistant.listener.LabAndListingEmbeddingListener;
import com.analoghub.platform.aiassistant.listener.UserLabInteractionListener;
import com.analoghub.platform.aiassistant.repository.AiUsageLogRepository;
import com.analoghub.platform.aiassistant.repository.LabEmbeddingRepository;
import com.analoghub.platform.aiassistant.repository.ListingEmbeddingRepository;
import com.analoghub.platform.aiassistant.repository.UserLabInteractionRepository;
import com.analoghub.platform.aiassistant.service.governance.AiCostEstimator;
import com.analoghub.platform.aiassistant.service.governance.AiUsageLogger;
import com.analoghub.platform.aiassistant.service.recommendation.HybridLabRecommender.LabRecommendationQuery;
import com.analoghub.platform.booking.event.LabOrderCreatedEvent;
import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.community.domain.CommunityReaction;
import com.analoghub.platform.community.domain.DiscussionPost;
import com.analoghub.platform.community.domain.DiscussionPostType;
import com.analoghub.platform.community.domain.ModerationStatus;
import com.analoghub.platform.community.domain.ReactionTargetType;
import com.analoghub.platform.community.domain.ReactionType;
import com.analoghub.platform.community.facade.CommunityFacade;
import com.analoghub.platform.community.facade.CommunityFacadeImpl;
import com.analoghub.platform.community.repository.CommunityReactionRepository;
import com.analoghub.platform.community.repository.DiscussionPostRepository;
import com.analoghub.platform.community.repository.ExpertArticleRepository;
import com.analoghub.platform.filmlab.event.LabViewedEvent;
import com.analoghub.platform.iam.facade.IamFacade;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class HybridRecommenderAndFilmAdvisorTest {

    private final List<UserLabInteraction> interactionStore = new ArrayList<>();
    private final List<DiscussionPost> discussionStore = new ArrayList<>();
    private final List<CommunityReaction> reactionStore = new ArrayList<>();

    private InteractionLogger interactionLogger;
    private UserLabInteractionListener interactionListener;
    private HybridLabRecommender hybridLabRecommender;
    private FilmStockAdvisor filmStockAdvisor;
    private IamFacade iamFacade;

    @BeforeEach
    void setUp() {
        interactionStore.clear();
        discussionStore.clear();
        reactionStore.clear();

        AiProperties aiProperties = new AiProperties();
        aiProperties.getOllama().setEnabled(false);

        ObjectMapper objectMapper = new ObjectMapper();
        OllamaModelAdapter ollamaAdapter = new OllamaModelAdapter(aiProperties, objectMapper);

        AiUsageLogRepository usageLogRepository = createUsageLogRepositoryStub();
        AiCostEstimator costEstimator = new AiCostEstimator();
        AiUsageLogger usageLogger = new AiUsageLogger(usageLogRepository, costEstimator);

        AiModelRouter aiModelRouter = new AiModelRouter(
                aiProperties,
                usageLogger,
                List.of(ollamaAdapter),
                List.of(ollamaAdapter),
                List.of(ollamaAdapter)
        );

        UserLabInteractionRepository interactionRepository = createInteractionRepositoryStub();
        LabEmbeddingRepository labEmbeddingRepository = createLabEmbeddingRepositoryStub();
        ListingEmbeddingRepository listingEmbeddingRepository = createListingEmbeddingRepositoryStub();

        interactionLogger = new InteractionLogger(interactionRepository);
        interactionListener = new UserLabInteractionListener(interactionLogger);

        LabAndListingEmbeddingListener embeddingListener = new LabAndListingEmbeddingListener(
                labEmbeddingRepository,
                listingEmbeddingRepository,
                aiModelRouter
        );

        DiscussionPostRepository discussionRepo = mock(DiscussionPostRepository.class);
        ExpertArticleRepository articleRepo = mock(ExpertArticleRepository.class);
        CommunityReactionRepository reactionRepo = mock(CommunityReactionRepository.class);
        iamFacade = mock(IamFacade.class);

        when(discussionRepo.findAll()).thenAnswer(inv -> new ArrayList<>(discussionStore));
        when(articleRepo.findAll()).thenReturn(List.of());
        when(reactionRepo.findAll()).thenAnswer(inv -> new ArrayList<>(reactionStore));

        CommunityFacade communityFacade = new CommunityFacadeImpl(discussionRepo, articleRepo, reactionRepo, iamFacade);

        hybridLabRecommender = new HybridLabRecommender(
                interactionRepository,
                interactionLogger,
                labEmbeddingRepository,
                embeddingListener,
                aiModelRouter,
                communityFacade,
                iamFacade
        );

        filmStockAdvisor = new FilmStockAdvisor(
                aiModelRouter,
                aiProperties
        );
    }

    @Test
    void interactionLoggerComputesTimeDecayAndDebouncesRepeatedViews() {
        UUID userId = UUID.randomUUID();
        UUID labId = UUID.fromString("0195d100-aaaa-7000-8000-000000000001");
        Instant now = Instant.now();

        Optional<UserLabInteraction> firstView = interactionLogger.logViewDetail(userId, labId, now);
        Optional<UserLabInteraction> secondViewWithin5Min = interactionLogger.logViewDetail(userId, labId, now.plusSeconds(120));
        assertThat(firstView).isPresent();
        assertThat(secondViewWithin5Min).isEmpty();

        UUID anotherLabId = UUID.fromString("0195d100-bbbb-7000-8000-000000000002");
        interactionListener.onLabViewed(new LabViewedEvent(anotherLabId, userId.toString()));
        interactionListener.onLabOrderCreated(new LabOrderCreatedEvent(
                UUID.randomUUID(),
                "ORD-1001",
                userId,
                labId,
                2,
                BigDecimal.valueOf(140000),
                OffsetDateTime.now().plusMinutes(15)
        ));

        UserLabInteraction oldInteraction = UserLabInteraction.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .labId(labId)
                .interactionType(InteractionLogger.TYPE_COMPLETE_ORDER)
                .interactionScore(BigDecimal.valueOf(6.00))
                .createdAt(now.minus(23, ChronoUnit.DAYS))
                .build();

        double decayedScore = interactionLogger.computeRawTimeDecayedAffinity(List.of(oldInteraction), now);
        assertThat(decayedScore).isBetween(2.90, 3.10);
    }

    @Test
    void coldStartUserSwitchesToFiveSignalWeightsAndIncludesCommunityEndorsementReasoning() {
        UUID newUserId = UUID.randomUUID();
        UUID peerUserId = UUID.randomUUID();
        when(iamFacade.getUserStylePreferences(newUserId)).thenReturn(Map.of("tone", "pastel", "scanner", "FRONTIER_SP3000"));
        when(iamFacade.getUserStylePreferences(peerUserId)).thenReturn(Map.of("tone", "pastel", "scanner", "FRONTIER_SP3000"));

        DiscussionPost post = DiscussionPost.builder()
                .authorUserId(peerUserId)
                .postType(DiscussionPostType.PHOTO_SHOWCASE)
                .title("Review trải nghiệm tráng scan C-41 tại CropLab Sài Gòn màu pastel Frontier")
                .bodyMarkdown("CropLab Sài Gòn scan Frontier SP-3000 màu xanh rất êm và trả ảnh trong ngày.")
                .moderationStatus(ModerationStatus.APPROVED)
                .build();
        post.setId(UUID.randomUUID());
        discussionStore.add(post);

        reactionStore.add(CommunityReaction.builder()
                .id(UUID.randomUUID())
                .targetType(ReactionTargetType.DISCUSSION_POST)
                .targetId(post.getId())
                .userId(peerUserId)
                .reactionType(ReactionType.BOOKMARK)
                .createdAt(Instant.now())
                .build());
        reactionStore.add(CommunityReaction.builder()
                .id(UUID.randomUUID())
                .targetType(ReactionTargetType.DISCUSSION_POST)
                .targetId(post.getId())
                .userId(peerUserId)
                .reactionType(ReactionType.HELPFUL)
                .createdAt(Instant.now())
                .build());

        assertThatThrownBy(() -> hybridLabRecommender.recommendLabs(LabRecommendationQuery.builder()
                .userId(newUserId)
                .lat(10.7769)
                .lon(null)
                .build())).isInstanceOf(BusinessException.class);

        LabRecommendationResponse response = hybridLabRecommender.recommendLabs(LabRecommendationQuery.builder()
                .userId(newUserId)
                .lat(10.7769)
                .lon(106.7009)
                .processType("C41")
                .filmFormat("FMT_135")
                .limit(5)
                .build());

        assertThat(response.coldStartMode()).isTrue();
        assertThat(response.weightsApplied().wCf()).isEqualTo(0.00);
        assertThat(response.weightsApplied().wCb()).isEqualTo(0.35);
        assertThat(response.weightsApplied().wGeo()).isEqualTo(0.25);
        assertThat(response.weightsApplied().wSla()).isEqualTo(0.20);
        assertThat(response.weightsApplied().wCommunity()).isEqualTo(0.20);
        assertThat(response.recommendations()).isNotEmpty();

        RecommendedLabItemDto cropLab = response.recommendations().stream()
                .filter(item -> "croplab-hcm".equals(item.slug()))
                .findFirst()
                .orElseThrow();
        assertThat(cropLab.scoreBreakdown().communityScore()).isGreaterThan(0.60);
        assertThat(cropLab.explanationVi()).contains("cộng đồng").contains("SLA");
    }

    @Test
    void experiencedUserAppliesStandardFiveComponentWeights() {
        UUID userId = UUID.randomUUID();
        UUID saigonLabId = UUID.fromString("0195d100-aaaa-7000-8000-000000000001");

        interactionLogger.logViewDetail(userId, saigonLabId);
        interactionLogger.logStartBooking(userId, saigonLabId);
        interactionLogger.logCompleteOrder(userId, saigonLabId);
        interactionLogger.logReview(userId, saigonLabId, 5);

        LabRecommendationResponse response = hybridLabRecommender.recommendLabs(LabRecommendationQuery.builder()
                .userId(userId)
                .lat(10.7850)
                .lon(106.6900)
                .limit(3)
                .build());

        assertThat(response.coldStartMode()).isFalse();
        assertThat(response.weightsApplied().wCf()).isEqualTo(0.30);
        assertThat(response.weightsApplied().wCb()).isEqualTo(0.25);
        assertThat(response.weightsApplied().wGeo()).isEqualTo(0.20);
        assertThat(response.weightsApplied().wSla()).isEqualTo(0.15);
        assertThat(response.weightsApplied().wCommunity()).isEqualTo(0.10);

        RecommendedLabItemDto first = response.recommendations().getFirst();
        assertThat(first.labId()).isEqualTo(saigonLabId);
        assertThat(first.scoreBreakdown().cfScore()).isGreaterThan(0.70);
        assertThat(first.scoreBreakdown().communityScore()).isGreaterThan(0.45);
        assertThat(first.explanationVi()).contains("NORITSU_HS1800").contains("đặt tráng lặp lại");
    }

    @Test
    void filmStockAdvisorRecommendsGroundedCatalogFilmsForNightNeonAndGoldenHour() {
        UUID userId = UUID.randomUUID();

        FilmStockAdvisorResponse nightResponse = filmStockAdvisor.adviseFilmStocks(
                userId,
                FilmStockAdvisorRequest.builder()
                        .shootingScenario("Chụp đường phố ban đêm dưới ánh đèn neon và biển hiệu vàng với ống kính f/2.8")
                        .lightingCondition(LightingCondition.NIGHT_NEON)
                        .filmFormat(FilmFormatType.FMT_135)
                        .preferredColorTone(PreferredColorTone.CINEMATIC_TUNGSTEN)
                        .maxBudgetPerRollVnd(BigDecimal.valueOf(500000))
                        .cameraMaxShutterSpeed("1/500")
                        .build()
        );

        assertThat(nightResponse.recommendedFilmStocks()).hasSize(3);
        assertThat(nightResponse.recommendedFilmStocks().getFirst().code()).isEqualTo("CINESTILL_800T");
        assertThat(nightResponse.recommendedFilmStocks())
                .allMatch(item -> item.iso() >= 400);

        FilmStockAdvisorResponse goldenHourResponse = filmStockAdvisor.adviseFilmStocks(
                userId,
                FilmStockAdvisorRequest.builder()
                        .shootingScenario("Chụp chân dung áo dài ngoại cảnh ở Huế vào buổi chiều nắng nhẹ xen lẫn bóng râm")
                        .lightingCondition(LightingCondition.GOLDEN_HOUR)
                        .filmFormat(FilmFormatType.FMT_135)
                        .preferredColorTone(PreferredColorTone.WARM_PASTEL)
                        .maxBudgetPerRollVnd(BigDecimal.valueOf(450000))
                        .cameraMaxShutterSpeed("1/1000")
                        .build()
        );

        assertThat(goldenHourResponse.recommendedFilmStocks()).isNotEmpty();
        assertThat(goldenHourResponse.recommendedFilmStocks().getFirst().code()).isEqualTo("KODAK_PORTRA_400");
        assertThat(goldenHourResponse.recommendedFilmStocks().getFirst().recommendedEiRating()).isEqualTo(200);
        assertThat(goldenHourResponse.recommendedFilmStocks().getFirst().preferredScannerPairing()).contains("Noritsu");
    }

    @SuppressWarnings("unchecked")
    private UserLabInteractionRepository createInteractionRepositoryStub() {
        return (UserLabInteractionRepository) Proxy.newProxyInstance(
                UserLabInteractionRepository.class.getClassLoader(),
                new Class<?>[]{UserLabInteractionRepository.class},
                (proxy, method, args) -> {
                    String name = method.getName();
                    if ("save".equals(name)) {
                        UserLabInteraction e = (UserLabInteraction) args[0];
                        if (e.getId() == null) {
                            e.setId(UUID.randomUUID());
                        }
                        interactionStore.add(e);
                        return e;
                    }
                    if ("findByUserIdOrderByCreatedAtDesc".equals(name)) {
                        UUID userId = (UUID) args[0];
                        return interactionStore.stream()
                                .filter(i -> userId.equals(i.getUserId()))
                                .sorted(Comparator.comparing(UserLabInteraction::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                                .toList();
                    }
                    if ("countByUserId".equals(name)) {
                        UUID userId = (UUID) args[0];
                        return interactionStore.stream()
                                .filter(i -> userId.equals(i.getUserId()))
                                .count();
                    }
                    if ("findAll".equals(name)) {
                        return new ArrayList<>(interactionStore);
                    }
                    return null;
                }
        );
    }

    @SuppressWarnings("unchecked")
    private LabEmbeddingRepository createLabEmbeddingRepositoryStub() {
        return (LabEmbeddingRepository) Proxy.newProxyInstance(
                LabEmbeddingRepository.class.getClassLoader(),
                new Class<?>[]{LabEmbeddingRepository.class},
                (proxy, method, args) -> {
                    if ("findAll".equals(method.getName())) {
                        return List.<LabEmbedding>of();
                    }
                    return Optional.empty();
                }
        );
    }

    @SuppressWarnings("unchecked")
    private ListingEmbeddingRepository createListingEmbeddingRepositoryStub() {
        return (ListingEmbeddingRepository) Proxy.newProxyInstance(
                ListingEmbeddingRepository.class.getClassLoader(),
                new Class<?>[]{ListingEmbeddingRepository.class},
                (proxy, method, args) -> {
                    if ("findAll".equals(method.getName())) {
                        return List.<ListingEmbedding>of();
                    }
                    return Optional.empty();
                }
        );
    }

    @SuppressWarnings("unchecked")
    private AiUsageLogRepository createUsageLogRepositoryStub() {
        return (AiUsageLogRepository) Proxy.newProxyInstance(
                AiUsageLogRepository.class.getClassLoader(),
                new Class<?>[]{AiUsageLogRepository.class},
                (proxy, method, args) -> {
                    if ("save".equals(method.getName())) {
                        AiUsageLog entry = (AiUsageLog) args[0];
                        if (entry.getId() == null) {
                            entry.setId(UUID.randomUUID());
                        }
                        return entry;
                    }
                    return null;
                }
        );
    }
}
