package com.analoghub.platform.filmlab;

import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.exception.GlobalExceptionHandler;
import com.analoghub.platform.common.spi.LabOrderStatsLookup;
import com.analoghub.platform.common.storage.StorageService;
import com.analoghub.platform.filmlab.controller.LabOwnerController;
import com.analoghub.platform.filmlab.controller.LabReviewController;
import com.analoghub.platform.filmlab.domain.Lab;
import com.analoghub.platform.filmlab.domain.LabCapacityRule;
import com.analoghub.platform.filmlab.domain.LabDailyAnalytics;
import com.analoghub.platform.filmlab.domain.LabReview;
import com.analoghub.platform.filmlab.domain.ServicePackage;
import com.analoghub.platform.filmlab.event.LabReviewPostedEvent;
import com.analoghub.platform.filmlab.repository.LabCapacityRuleRepository;
import com.analoghub.platform.filmlab.repository.LabDailyAnalyticsRepository;
import com.analoghub.platform.filmlab.repository.LabRepository;
import com.analoghub.platform.filmlab.repository.LabReviewRepository;
import com.analoghub.platform.filmlab.repository.ServicePackageRepository;
import com.analoghub.platform.filmlab.service.LabAnalyticsService;
import com.analoghub.platform.filmlab.service.LabOwnerManagementService;
import com.analoghub.platform.filmlab.service.LabReviewService;
import com.analoghub.platform.iam.dto.AccountStatus;
import com.analoghub.platform.iam.dto.AuthProvider;
import com.analoghub.platform.iam.dto.RoleCode;
import com.analoghub.platform.iam.dto.UserSummaryDto;
import com.analoghub.platform.iam.facade.IamFacade;
import com.analoghub.platform.security.AuthenticatedUser;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class LabReviewOwnerAnalyticsTest {

    @Mock
    private LabReviewRepository labReviewRepository;
    @Mock
    private LabRepository labRepository;
    @Mock
    private ServicePackageRepository servicePackageRepository;
    @Mock
    private LabCapacityRuleRepository capacityRuleRepository;
    @Mock
    private LabDailyAnalyticsRepository dailyAnalyticsRepository;
    @Mock
    private LabOrderStatsLookup labOrderStatsLookup;
    @Mock
    private IamFacade iamFacade;
    @Mock
    private StorageService storageService;
    @Mock
    private ApplicationEventPublisher eventPublisher;

    private LabReviewService labReviewService;
    private LabOwnerManagementService labOwnerManagementService;
    private LabAnalyticsService labAnalyticsService;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.clearContext();
        labReviewService = new LabReviewService(
                labReviewRepository,
                labRepository,
                eventPublisher,
                labOrderStatsLookup,
                iamFacade,
                storageService
        );
        labOwnerManagementService = new LabOwnerManagementService(
                labRepository,
                servicePackageRepository,
                capacityRuleRepository,
                labOrderStatsLookup,
                iamFacade,
                storageService
        );
        labAnalyticsService = new LabAnalyticsService(
                capacityRuleRepository,
                dailyAnalyticsRepository,
                labOrderStatsLookup
        );

        LabReviewController reviewController = new LabReviewController(labReviewService);
        LabOwnerController ownerController = new LabOwnerController(labOwnerManagementService, labAnalyticsService);
        mockMvc = MockMvcBuilders.standaloneSetup(reviewController, ownerController)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("BE-03: GET /api/v1/labs/{labId}/reviews returns 5->1 star distribution, rating filter and pagination")
    void listLabReviews_shouldReturnDistributionAndFilteredPage() throws Exception {
        UUID labId = UUID.randomUUID();
        UUID user1 = UUID.randomUUID();
        UUID user2 = UUID.randomUUID();

        Lab lab = Lab.builder().id(labId).name("Saigon Lab").avgRating(new BigDecimal("4.50")).reviewCount(2).build();
        when(labRepository.findById(labId)).thenReturn(Optional.of(lab));

        LabReview r1 = LabReview.builder()
                .id(UUID.randomUUID()).labId(labId).customerId(user1).orderId(UUID.randomUUID())
                .rating((short) 5).comment("Scan cực nét https://cdn.analoghub.vn/sample.jpg")
                .moderationStatus("PUBLISHED").createdAt(Instant.now()).build();
        LabReview r2 = LabReview.builder()
                .id(UUID.randomUUID()).labId(labId).customerId(user2).orderId(UUID.randomUUID())
                .rating((short) 4).comment("Giao nhanh, màu đẹp")
                .moderationStatus("PUBLISHED").createdAt(Instant.now().minusSeconds(60)).build();

        when(labReviewRepository.findByLabIdAndModerationStatusOrderByCreatedAtDesc(labId, "PUBLISHED"))
                .thenReturn(List.of(r1, r2));
        when(iamFacade.findUsersByIds(any())).thenReturn(Map.of(
                user1, new UserSummaryDto(user1, "a@test.vn", "0901", "Nguyễn A", null, AccountStatus.ACTIVE, AuthProvider.LOCAL, Set.of(RoleCode.CUSTOMER), Map.of(), Instant.now())
        ));

        mockMvc.perform(get("/api/v1/labs/{labId}/reviews", labId)
                        .param("rating", "5")
                        .param("hasPhotos", "true")
                        .param("page", "0")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.totalReviews").value(2))
                .andExpect(jsonPath("$.data.ratingDistribution.5").value(1))
                .andExpect(jsonPath("$.data.ratingDistribution.4").value(1))
                .andExpect(jsonPath("$.data.ratingDistribution.1").value(0))
                .andExpect(jsonPath("$.data.reviews.item.length()").value(1))
                .andExpect(jsonPath("$.data.reviews.item[0].customerName").value("Nguyễn A"))
                .andExpect(jsonPath("$.data.reviews.item[0].hasPhotos").value(true));
    }

    @Test
    @DisplayName("BE-03: POST /api/v1/labs/{labId}/reviews enforces order ownership & COMPLETED status, updates rating and publishes event")
    void postLabReview_shouldValidateOrderAndUpdateLabRating() throws Exception {
        UUID labId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        UUID otherUserId = UUID.randomUUID();
        UUID completedOrderId = UUID.randomUUID();
        UUID pendingOrderId = UUID.randomUUID();

        Lab lab = Lab.builder().id(labId).name("Saigon Lab").avgRating(new BigDecimal("4.00")).reviewCount(1).build();
        when(labRepository.findById(labId)).thenReturn(Optional.of(lab));

        // 1. Order not completed -> 400
        authenticate(customerId, Set.of("CUSTOMER"), Set.of());
        when(labOrderStatsLookup.findOrderForReview(pendingOrderId)).thenReturn(
                Optional.of(new LabOrderStatsLookup.OrderReviewEligibility(pendingOrderId, labId, customerId, "IN_LAB_PROCESSING"))
        );
        mockMvc.perform(post("/api/v1/labs/{labId}/reviews", labId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format("{\"orderId\":\"%s\",\"rating\":5,\"comment\":\"Great\"}", pendingOrderId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(ErrorCode.VALIDATION_ERROR.getCode()));

        // 2. Order belongs to another user -> 403
        when(labOrderStatsLookup.findOrderForReview(completedOrderId)).thenReturn(
                Optional.of(new LabOrderStatsLookup.OrderReviewEligibility(completedOrderId, labId, otherUserId, "COMPLETED"))
        );
        mockMvc.perform(post("/api/v1/labs/{labId}/reviews", labId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format("{\"orderId\":\"%s\",\"rating\":5,\"comment\":\"Spoof\"}", completedOrderId)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(ErrorCode.ACCESS_DENIED.getCode()));

        // 3. Valid completed order belonging to customer -> 201 Created
        when(labOrderStatsLookup.findOrderForReview(completedOrderId)).thenReturn(
                Optional.of(new LabOrderStatsLookup.OrderReviewEligibility(completedOrderId, labId, customerId, "COMPLETED"))
        );
        when(labReviewRepository.existsByOrderId(completedOrderId)).thenReturn(false);
        when(labReviewRepository.save(any(LabReview.class))).thenAnswer(inv -> {
            LabReview rev = inv.getArgument(0);
            rev.setId(UUID.randomUUID());
            rev.setCreatedAt(Instant.now());
            return rev;
        });

        mockMvc.perform(post("/api/v1/labs/{labId}/reviews", labId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format("{\"orderId\":\"%s\",\"rating\":5,\"comment\":\"Rất hài lòng!\"}", completedOrderId)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.rating").value(5));

        assertThat(lab.getReviewCount()).isEqualTo(2);
        assertThat(lab.getAvgRating()).isEqualByComparingTo("4.50");
        ArgumentCaptor<LabReviewPostedEvent> eventCaptor = ArgumentCaptor.forClass(LabReviewPostedEvent.class);
        verify(eventPublisher).publishEvent(eventCaptor.capture());
        assertThat(eventCaptor.getValue().getOrderId()).isEqualTo(completedOrderId);
    }

    @Test
    @DisplayName("BE-03: LabOwnerController supports package list/update/status toggle, customer summaries and analytics report")
    void labOwnerEndpoints_shouldManagePackagesCustomersAndAnalytics() throws Exception {
        UUID labId = UUID.randomUUID();
        UUID packageId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();

        ServicePackage hiddenPkg = ServicePackage.builder()
                .id(packageId).labId(labId).categoryCode("DEV_SCAN").name("C41 Standard")
                .filmFormat("FMT_135").processType("C41").scanResolution("STD_2000")
                .unitPriceVnd(new BigDecimal("85000")).estimatedHours(24).isActive(false).build();

        when(labRepository.existsById(labId)).thenReturn(true);
        when(servicePackageRepository.findByLabIdAndDeletedAtIsNullOrderByCreatedAtDesc(labId))
                .thenReturn(List.of(hiddenPkg));
        when(servicePackageRepository.findByIdAndLabIdAndDeletedAtIsNull(packageId, labId))
                .thenReturn(Optional.of(hiddenPkg));
        when(servicePackageRepository.save(any(ServicePackage.class))).thenAnswer(inv -> inv.getArgument(0));

        // 1. GET /packages includes inactive packages
        mockMvc.perform(get("/api/v1/labs/{labId}/owner/packages", labId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].name").value("C41 Standard"))
                .andExpect(jsonPath("$.data[0].active").value(false));

        // 2. PUT /packages/{packageId}
        mockMvc.perform(put("/api/v1/labs/{labId}/owner/packages/{packageId}", labId, packageId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"C41 Pro\",\"devFeeVnd\":50000,\"scanFeeVnd\":50000,\"estimatedHours\":18}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.name").value("C41 Pro"))
                .andExpect(jsonPath("$.data.unitPriceVnd").value(100000));

        // 3. PATCH /packages/{packageId}/status
        mockMvc.perform(patch("/api/v1/labs/{labId}/owner/packages/{packageId}/status", labId, packageId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"active\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.active").value(true));

        // 4. GET /customers
        Instant lastOrder = Instant.now();
        when(labOrderStatsLookup.findLabCustomerSummaries(labId)).thenReturn(List.of(
                new LabOrderStatsLookup.LabCustomerSummary(customerId, 4, 9, new BigDecimal("720000"), lastOrder)
        ));
        when(iamFacade.findUsersByIds(eq(Set.of(customerId)))).thenReturn(Map.of(
                customerId, new UserSummaryDto(customerId, "khach@analog.vn", "0909111222", "Trần Khách", null, AccountStatus.ACTIVE, AuthProvider.LOCAL, Set.of(RoleCode.CUSTOMER), Map.of(), Instant.now())
        ));
        mockMvc.perform(get("/api/v1/labs/{labId}/owner/customers", labId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data[0].fullName").value("Trần Khách"))
                .andExpect(jsonPath("$.data[0].totalOrders").value(4))
                .andExpect(jsonPath("$.data[0].totalRolls").value(9))
                .andExpect(jsonPath("$.data[0].totalSpentVnd").value(720000));

        // 5. GET /analytics?days=7
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        when(capacityRuleRepository.findByLabId(labId)).thenReturn(List.of(
                LabCapacityRule.builder().labId(labId).processType("C41").maxDailyRolls(40).currentQueuedRolls(10).build()
        ));
        when(dailyAnalyticsRepository.findByLabIdAndMetricDateBetweenOrderByMetricDateAsc(eq(labId), any(), any()))
                .thenReturn(List.of(
                        LabDailyAnalytics.builder().labId(labId).metricDate(today).ordersReceived(3).ordersCompleted(2)
                                .rollsProcessed(8).grossRevenueVnd(new BigDecimal("640000")).netRevenueVnd(new BigDecimal("576000")).build()
                ));
        when(labOrderStatsLookup.findLabDailyOrderMetrics(eq(labId), any(), any()))
                .thenReturn(List.of(
                        new LabOrderStatsLookup.LabDailyOrderMetric(today, 3, 2, 10, 8, 2, new BigDecimal("640000"))
                ));

        mockMvc.perform(get("/api/v1/labs/{labId}/owner/analytics", labId).param("days", "7"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.days").value(7))
                .andExpect(jsonPath("$.data.maxDailyRolls").value(40))
                .andExpect(jsonPath("$.data.capacityUtilizationRate").value(25.0))
                .andExpect(jsonPath("$.data.slaOnTimeRate").value(100.0))
                .andExpect(jsonPath("$.data.totalRollsProcessed").value(8))
                .andExpect(jsonPath("$.data.totalGrossRevenueVnd").value(640000))
                .andExpect(jsonPath("$.data.dailySeries.length()").value(7));

        // 6. recordDailyMetrics persists updated count & revenue
        when(dailyAnalyticsRepository.findByLabIdAndMetricDate(eq(labId), any())).thenReturn(Optional.empty());
        labAnalyticsService.recordDailyMetrics(labId, 3, new BigDecimal("255000"));
        ArgumentCaptor<LabDailyAnalytics> savedCaptor = ArgumentCaptor.forClass(LabDailyAnalytics.class);
        verify(dailyAnalyticsRepository).save(savedCaptor.capture());
        assertThat(savedCaptor.getValue().getRollsProcessed()).isEqualTo(3);
        assertThat(savedCaptor.getValue().getGrossRevenueVnd()).isEqualByComparingTo("255000");
    }

    private void authenticate(UUID userId, Set<String> roles, Set<UUID> labIds) {
        AuthenticatedUser principal = AuthenticatedUser.builder()
                .userId(userId)
                .jti(UUID.randomUUID().toString())
                .roles(roles)
                .labIds(labIds)
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(900))
                .build();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())
        );
    }
}
