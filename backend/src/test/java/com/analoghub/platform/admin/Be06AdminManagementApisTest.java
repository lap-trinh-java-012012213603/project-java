package com.analoghub.platform.admin;

import com.analoghub.platform.admin.audit.AdminAuditLogAspect;
import com.analoghub.platform.admin.controller.AdminDashboardController;
import com.analoghub.platform.admin.controller.AdminMarketplaceController;
import com.analoghub.platform.admin.controller.AdminPlatformConfigController;
import com.analoghub.platform.admin.controller.AdminUserController;
import com.analoghub.platform.admin.domain.Dispute;
import com.analoghub.platform.admin.repository.AuditLogRepository;
import com.analoghub.platform.admin.repository.DisputeRepository;
import com.analoghub.platform.admin.service.AdminAuditLogService;
import com.analoghub.platform.common.dto.PageResponse;
import com.analoghub.platform.common.exception.GlobalExceptionHandler;
import com.analoghub.platform.filmlab.facade.FilmLabFacade;
import com.analoghub.platform.iam.dto.AccountStatus;
import com.analoghub.platform.iam.dto.AuthProvider;
import com.analoghub.platform.iam.dto.RoleApplicationDto;
import com.analoghub.platform.iam.dto.RoleApplicationStatus;
import com.analoghub.platform.iam.dto.RoleCode;
import com.analoghub.platform.iam.dto.UserSummaryDto;
import com.analoghub.platform.iam.facade.IamFacade;
import com.analoghub.platform.marketplace.dto.MarketplaceListingDto;
import com.analoghub.platform.marketplace.facade.MarketplaceFacade;
import com.analoghub.platform.payment.dto.LedgerReconciliationReportDto;
import com.analoghub.platform.payment.facade.PaymentFacade;
import com.analoghub.platform.platformconfig.dto.FeeConfigDto;
import com.analoghub.platform.platformconfig.dto.FeeScope;
import com.analoghub.platform.platformconfig.dto.ServiceCategoryDto;
import com.analoghub.platform.platformconfig.dto.ServiceCategoryGroup;
import com.analoghub.platform.platformconfig.dto.UpdateFeeConfigCommand;
import com.analoghub.platform.platformconfig.dto.UpdateServiceCategoryCommand;
import com.analoghub.platform.platformconfig.facade.PlatformConfigFacade;
import com.analoghub.platform.security.AuthenticatedUser;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.aop.aspectj.annotation.AspectJProxyFactory;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import tools.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class Be06AdminManagementApisTest {

    @Mock
    private PlatformConfigFacade platformConfigFacade;

    @Mock
    private IamFacade iamFacade;

    @Mock
    private MarketplaceFacade marketplaceFacade;

    @Mock
    private PaymentFacade paymentFacade;

    @Mock
    private FilmLabFacade filmLabFacade;

    @Mock
    private DisputeRepository disputeRepository;

    @Mock
    private AuditLogRepository auditLogRepository;

    private final List<com.analoghub.platform.admin.domain.AuditLog> recordedAuditLogs = new ArrayList<>();
    private MockMvc mockMvc;
    private UUID adminUserId;

    @BeforeEach
    void setUp() {
        recordedAuditLogs.clear();
        adminUserId = UUID.randomUUID();

        AuthenticatedUser adminPrincipal = AuthenticatedUser.builder()
                .userId(adminUserId)
                .jti(UUID.randomUUID().toString())
                .roles(Set.of("ADMIN"))
                .labIds(Set.of())
                .build();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(adminPrincipal, "token", adminPrincipal.getAuthorities())
        );

        lenient().when(auditLogRepository.save(any())).thenAnswer(inv -> {
            com.analoghub.platform.admin.domain.AuditLog log = inv.getArgument(0);
            if (log.getId() == null) {
                log.setId(UUID.randomUUID());
            }
            recordedAuditLogs.add(log);
            return log;
        });

        AdminAuditLogService auditLogService = new AdminAuditLogService(auditLogRepository, iamFacade);
        AdminAuditLogAspect auditLogAspect = new AdminAuditLogAspect(auditLogService, new ObjectMapper());

        AdminPlatformConfigController configController = proxyWithAudit(
                new AdminPlatformConfigController(platformConfigFacade),
                auditLogAspect
        );
        AdminUserController userController = proxyWithAudit(
                new AdminUserController(iamFacade),
                auditLogAspect
        );
        AdminMarketplaceController marketplaceController = proxyWithAudit(
                new AdminMarketplaceController(marketplaceFacade),
                auditLogAspect
        );
        AdminDashboardController dashboardController = new AdminDashboardController(
                paymentFacade,
                filmLabFacade,
                iamFacade,
                disputeRepository
        );

        mockMvc = MockMvcBuilders.standaloneSetup(
                        configController,
                        userController,
                        marketplaceController,
                        dashboardController
                )
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("All 4 new Admin controllers enforce @PreAuthorize(\"hasRole('ADMIN')\")")
    void allNewAdminControllersEnforceAdminPreAuthorize() {
        for (Class<?> clazz : List.of(
                AdminPlatformConfigController.class,
                AdminUserController.class,
                AdminMarketplaceController.class,
                AdminDashboardController.class
        )) {
            PreAuthorize annotation = clazz.getAnnotation(PreAuthorize.class);
            assertThat(annotation).isNotNull();
            assertThat(annotation.value()).isEqualTo("hasRole('ADMIN')");
        }
    }

    @Test
    @DisplayName("AdminPlatformConfigController validates 0-30% commission rate, updates category, and records AuditLog")
    void adminPlatformConfigControllerShouldValidateFeesUpdateCategoryAndAudit() throws Exception {
        FeeConfigDto existingRule = new FeeConfigDto(
                UUID.randomUUID(),
                FeeScope.LAB_ORDER,
                new BigDecimal("0.0800"),
                BigDecimal.ZERO,
                new BigDecimal("5000"),
                new BigDecimal("150000"),
                true,
                Instant.now()
        );
        when(platformConfigFacade.getFeeConfig(FeeScope.LAB_ORDER)).thenReturn(existingRule);
        when(platformConfigFacade.updateFeeConfig(any(UpdateFeeConfigCommand.class), eq(adminUserId)))
                .thenAnswer(inv -> {
                    UpdateFeeConfigCommand cmd = inv.getArgument(0);
                    return new FeeConfigDto(
                            existingRule.id(),
                            cmd.feeScope(),
                            cmd.commissionRate(),
                            cmd.fixedFeeVnd(),
                            cmd.minFeeVnd(),
                            cmd.maxFeeVnd(),
                            true,
                            Instant.now()
                    );
                });

        // 1. Reject commission > 30% (e.g. 35%) -> 400 VALIDATION_ERROR and NO audit log written
        mockMvc.perform(put("/api/v1/admin/platform-configs/fee-rules/LAB_ORDER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"commissionRate\": 0.3500, \"reasonNote\": \"Test vượt trần\"}"))
                .andExpect(status().isBadRequest());
        assertThat(recordedAuditLogs).isEmpty();

        // 2. Valid 12% commission -> 200 OK + audit log recorded
        mockMvc.perform(put("/api/v1/admin/platform-configs/fee-rules/LAB_ORDER")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"commissionRate\": 0.1200, \"reasonNote\": \"Điều chỉnh phí quý 4\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.commissionRate").value(0.12));

        // 3. Patch service category -> 200 OK + audit log recorded
        when(platformConfigFacade.updateServiceCategory(any(UpdateServiceCategoryCommand.class), eq(adminUserId)))
                .thenReturn(new ServiceCategoryDto(
                        UUID.randomUUID(),
                        "PRINT_DARKROOM_10X15",
                        "In ảnh buồng tối 10x15",
                        ServiceCategoryGroup.PRINTING,
                        "Phóng ảnh giấy bạc",
                        3,
                        true
                ));

        mockMvc.perform(patch("/api/v1/admin/platform-configs/service-categories/PRINT_DARKROOM_10X15")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"isActive\": true, \"name\": \"In ảnh buồng tối 10x15\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.code").value("PRINT_DARKROOM_10X15"));

        assertThat(recordedAuditLogs).hasSize(2);
        assertThat(recordedAuditLogs)
                .extracting("actionType")
                .containsExactly("UPDATE_FEE_CONFIG", "UPDATE_SERVICE_CATEGORY");
    }

    @Test
    @DisplayName("AdminUserController & AdminMarketplaceController & AdminDashboardController execute and write audit logs")
    void adminUserMarketplaceAndDashboardShouldWorkAndAuditMutations() throws Exception {
        UUID targetUserId = UUID.randomUUID();
        UserSummaryDto suspendedUser = new UserSummaryDto(
                targetUserId,
                "seller@analoghub.vn",
                "0909123123",
                "Trần Văn Phim",
                null,
                AccountStatus.SUSPENDED,
                AuthProvider.LOCAL,
                Set.of(RoleCode.CUSTOMER, RoleCode.EXPERT),
                Map.of(),
                Instant.now()
        );

        when(iamFacade.searchUsersForAdmin(eq("seller"), any(), any(), eq(0), eq(20)))
                .thenReturn(PageResponse.from(List.of(suspendedUser), 0, 20, 1, 1));
        when(iamFacade.getRequiredUserById(targetUserId)).thenReturn(suspendedUser);
        when(iamFacade.replaceUserRoles(eq(targetUserId), any(), eq(adminUserId), any()))
                .thenReturn(suspendedUser);

        mockMvc.perform(get("/api/v1/admin/users").param("keyword", "seller"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.item[0].email").value("seller@analoghub.vn"));

        mockMvc.perform(patch("/api/v1/admin/users/" + targetUserId + "/status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetStatus\": \"SUSPENDED\", \"reasonNote\": \"Vi phạm quy tắc đăng bán nhiều lần\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accountStatus").value("SUSPENDED"));
        verify(iamFacade).updateAccountStatus(
                targetUserId,
                AccountStatus.SUSPENDED,
                adminUserId,
                "Vi phạm quy tắc đăng bán nhiều lần"
        );

        mockMvc.perform(put("/api/v1/admin/users/" + targetUserId + "/roles")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"roles\": [\"CUSTOMER\", \"EXPERT\"], \"reason\": \"Cấp quyền Chuyên gia\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.userId").value(targetUserId.toString()));

        UUID listingId = UUID.randomUUID();
        MarketplaceListingDto hiddenListing = new MarketplaceListingDto(
                listingId,
                targetUserId,
                "nikon-fm2n-black",
                "Nikon FM2n Black",
                "Body đẹp",
                "CAMERA_BODY",
                "Nikon",
                "FM2n",
                "MINT",
                new BigDecimal("8500000"),
                true,
                false,
                "79",
                "760",
                "HIDDEN_BY_ADMIN"
        );
        when(marketplaceFacade.updateListingStatusByAdmin(listingId, "HIDDEN_BY_ADMIN", "Tin đăng sai thông số màn trập"))
                .thenReturn(hiddenListing);

        mockMvc.perform(patch("/api/v1/admin/marketplace/listings/" + listingId + "/status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\": \"HIDDEN_BY_ADMIN\", \"reason\": \"Tin đăng sai thông số màn trập\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("HIDDEN_BY_ADMIN"));

        // Dashboard summary KPIs
        when(paymentFacade.calculateSucceededGmvBetween(any(), any()))
                .thenReturn(new BigDecimal("125000000.00"))
                .thenReturn(new BigDecimal("100000000.00"));
        when(filmLabFacade.getLabsByStatus("ACTIVE")).thenReturn(List.of(
                new FilmLabFacade.ProvisionedLabInfo(UUID.randomUUID(), UUID.randomUUID(), "saigon-lab", "Saigon Lab", "ACTIVE")
        ));
        when(filmLabFacade.getLabsByStatus("PENDING_APPROVAL")).thenReturn(List.of());
        when(iamFacade.getRoleApplicationsByStatus(RoleApplicationStatus.PENDING)).thenReturn(List.of(
                new RoleApplicationDto(UUID.randomUUID(), targetUserId, RoleCode.LAB_OWNER, Map.of(), RoleApplicationStatus.PENDING, null, null, null, Instant.now())
        ));
        when(paymentFacade.reconcileLedger()).thenReturn(new LedgerReconciliationReportDto(
                true,
                new BigDecimal("200000000.00"),
                new BigDecimal("200000000.00"),
                BigDecimal.ZERO,
                20,
                10,
                List.of(),
                new BigDecimal("45000000.00"),
                new BigDecimal("3600000.00"),
                new BigDecimal("151400000.00"),
                BigDecimal.ZERO,
                0,
                BigDecimal.ZERO,
                Instant.now()
        ));
        when(disputeRepository.findAllByOrderByCreatedAtDesc()).thenReturn(List.of(
                Dispute.builder().id(UUID.randomUUID()).orderId(UUID.randomUUID()).reporterId(targetUserId).reason("Scan lỗi").status("UNDER_ADMIN_REVIEW").build()
        ));

        mockMvc.perform(get("/api/v1/admin/dashboard/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.monthlyGmvVnd").value(125000000.00))
                .andExpect(jsonPath("$.data.activeLabsCount").value(1))
                .andExpect(jsonPath("$.data.escrowHeldVnd").value(45000000.00))
                .andExpect(jsonPath("$.data.urgentPendingCount").value(2));

        assertThat(recordedAuditLogs)
                .extracting("actionType")
                .containsExactly(
                        "UPDATE_USER_ACCOUNT_STATUS",
                        "UPDATE_USER_ROLES",
                        "UPDATE_MARKETPLACE_LISTING_STATUS"
                );
    }

    private static <T> T proxyWithAudit(T target, AdminAuditLogAspect aspect) {
        AspectJProxyFactory factory = new AspectJProxyFactory(target);
        factory.setProxyTargetClass(true);
        factory.addAspect(aspect);
        return factory.getProxy();
    }
}
