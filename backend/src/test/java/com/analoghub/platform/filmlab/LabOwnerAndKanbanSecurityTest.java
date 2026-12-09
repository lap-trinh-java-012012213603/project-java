package com.analoghub.platform.filmlab;

import com.analoghub.platform.common.exception.GlobalExceptionHandler;
import com.analoghub.platform.common.security.LabMembershipLookup;
import com.analoghub.platform.filmlab.controller.LabOwnerController;
import com.analoghub.platform.filmlab.domain.Lab;
import com.analoghub.platform.filmlab.domain.LabMember;
import com.analoghub.platform.filmlab.facade.FilmLabFacadeImpl;
import com.analoghub.platform.filmlab.repository.LabCapacityRuleRepository;
import com.analoghub.platform.filmlab.repository.LabMemberRepository;
import com.analoghub.platform.filmlab.repository.LabRepository;
import com.analoghub.platform.filmlab.repository.ServicePackageRepository;
import com.analoghub.platform.filmlab.service.LabOwnerManagementService;
import com.analoghub.platform.labworkflow.controller.LabKanbanController;
import com.analoghub.platform.labworkflow.service.BlankRollPolicyService;
import com.analoghub.platform.labworkflow.service.RollKanbanService;
import com.analoghub.platform.security.AuthenticatedUser;
import com.analoghub.platform.security.LabTenantGuard;
import com.analoghub.platform.security.SecurityExpressions;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringJUnitWebConfig(classes = LabOwnerAndKanbanSecurityTest.TestConfig.class)
class LabOwnerAndKanbanSecurityTest {

    @Configuration
    @EnableWebMvc
    @EnableMethodSecurity
    static class TestConfig {

        @Bean
        LabTenantGuard labTenantGuard() {
            return new LabTenantGuard();
        }

        @Bean("securityExpressions")
        SecurityExpressions securityExpressions(LabTenantGuard labTenantGuard) {
            return new SecurityExpressions(labTenantGuard);
        }

        @Bean
        LabOwnerManagementService labOwnerManagementService() {
            return mock(LabOwnerManagementService.class);
        }

        @Bean
        RollKanbanService rollKanbanService() {
            return mock(RollKanbanService.class);
        }

        @Bean
        BlankRollPolicyService blankRollPolicyService() {
            return mock(BlankRollPolicyService.class);
        }

        @Bean
        LabOwnerController labOwnerController(LabOwnerManagementService labOwnerManagementService) {
            return new LabOwnerController(labOwnerManagementService);
        }

        @Bean
        LabKanbanController labKanbanController(
                RollKanbanService rollKanbanService,
                BlankRollPolicyService blankRollPolicyService
        ) {
            return new LabKanbanController(rollKanbanService, blankRollPolicyService);
        }

        @Bean
        GlobalExceptionHandler globalExceptionHandler() {
            return new GlobalExceptionHandler();
        }
    }

    @Autowired
    private WebApplicationContext webApplicationContext;

    @Autowired
    private LabOwnerManagementService labOwnerManagementService;

    @Autowired
    private RollKanbanService rollKanbanService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.clearContext();
        Mockito.reset(labOwnerManagementService, rollKanbanService);
        mockMvc = MockMvcBuilders.webAppContextSetup(webApplicationContext).build();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("BE-01: LAB_OWNER belonging to lab1 can access LabOwnerController and LabKanbanController for lab1, but gets 403 for lab2")
    void labOwner_shouldAccessOwnLab_andBeBlocked403ForOtherLab() throws Exception {
        UUID ownerId = UUID.randomUUID();
        UUID lab1Id = UUID.randomUUID();
        UUID lab2Id = UUID.randomUUID();

        Lab updatedLab = Lab.builder()
                .id(lab1Id)
                .ownerUserId(ownerId)
                .name("Saigon Analog Updated")
                .slug("saigon-analog")
                .status("ACTIVE")
                .build();
        when(labOwnerManagementService.updateLabProfile(eq(lab1Id), any())).thenReturn(updatedLab);
        when(rollKanbanService.getLabKanbanRolls(lab1Id)).thenReturn(List.of());

        authenticate(ownerId, Set.of("LAB_OWNER"), Set.of(lab1Id));

        // 1. LabOwnerController for own lab -> 200 OK
        mockMvc.perform(put("/api/v1/labs/{labId}/owner/profile", lab1Id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Saigon Analog Updated\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.name").value("Saigon Analog Updated"));

        // 2. LabKanbanController for own lab -> 200 OK
        mockMvc.perform(get("/api/v1/my-labs/{labId}/rolls/kanban", lab1Id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // 3. LabOwnerController for another lab -> 403 Forbidden
        mockMvc.perform(put("/api/v1/labs/{labId}/owner/profile", lab2Id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Hijack Attempt\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("SEC_403"));

        // 4. LabKanbanController for another lab -> 403 Forbidden
        mockMvc.perform(get("/api/v1/my-labs/{labId}/rolls/kanban", lab2Id))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("SEC_403"));
    }

    @Test
    @DisplayName("BE-01: User outside lab gets 403 on LabOwnerController & LabKanbanController; LAB_STAFF can access Kanban but not LabOwnerController")
    void outsiderAndStaffPermissions_shouldBeEnforcedStrictly() throws Exception {
        UUID outsiderId = UUID.randomUUID();
        UUID staffId = UUID.randomUUID();
        UUID lab1Id = UUID.randomUUID();

        when(rollKanbanService.getLabKanbanRolls(lab1Id)).thenReturn(List.of());

        // Outsider (CUSTOMER with no labIds) -> 403 on both
        authenticate(outsiderId, Set.of("CUSTOMER"), Set.of());
        mockMvc.perform(put("/api/v1/labs/{labId}/owner/profile", lab1Id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Unauthorized\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/my-labs/{labId}/rolls/kanban", lab1Id))
                .andExpect(status().isForbidden());

        // LAB_STAFF belonging to lab1 -> 200 on Kanban, 403 on LabOwnerController
        authenticate(staffId, Set.of("LAB_STAFF"), Set.of(lab1Id));
        mockMvc.perform(get("/api/v1/my-labs/{labId}/rolls/kanban", lab1Id))
                .andExpect(status().isOk());
        mockMvc.perform(put("/api/v1/labs/{labId}/owner/profile", lab1Id)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Staff Cannot Edit Profile\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("BE-01: FilmLabFacadeImpl.findLabIdsByMemberUserId resolves active memberships and owned labs excluding deleted labs")
    void filmLabFacade_shouldResolveActiveLabMembershipsAndOwnedLabs() {
        LabCapacityRuleRepository capacityRuleRepo = mock(LabCapacityRuleRepository.class);
        ServicePackageRepository servicePackageRepo = mock(ServicePackageRepository.class);
        LabRepository labRepo = mock(LabRepository.class);
        LabMemberRepository labMemberRepo = mock(LabMemberRepository.class);

        FilmLabFacadeImpl facade = new FilmLabFacadeImpl(
                capacityRuleRepo,
                servicePackageRepo,
                labRepo,
                labMemberRepo,
                null,
                null
        );

        UUID userId = UUID.randomUUID();
        UUID ownedLabId = UUID.randomUUID();
        UUID staffLabId = UUID.randomUUID();
        UUID deletedLabId = UUID.randomUUID();

        when(labMemberRepo.findByUserIdAndIsActiveTrue(userId)).thenReturn(List.of(
                LabMember.builder().labId(staffLabId).userId(userId).memberRole("STAFF").isActive(true).build(),
                LabMember.builder().labId(deletedLabId).userId(userId).memberRole("STAFF").isActive(true).build()
        ));
        Lab ownedLab = Lab.builder().id(ownedLabId).ownerUserId(userId).name("Owned Lab").slug("owned-lab").status("ACTIVE").build();
        Lab staffLab = Lab.builder().id(staffLabId).ownerUserId(UUID.randomUUID()).name("Staff Lab").slug("staff-lab").status("ACTIVE").build();
        Lab deletedLab = Lab.builder().id(deletedLabId).ownerUserId(UUID.randomUUID()).name("Deleted Lab").slug("deleted-lab").status("SUSPENDED").deletedAt(Instant.now()).build();

        when(labRepo.findByOwnerUserIdAndDeletedAtIsNull(userId)).thenReturn(List.of(ownedLab));
        when(labRepo.findAllById(any())).thenReturn(List.of(staffLab, deletedLab));

        List<UUID> labIds = facade.findLabIdsByMemberUserId(userId);
        List<LabMembershipLookup.LabMembershipSummary> memberships = facade.findLabMembershipsByMemberUserId(userId);

        assertThat(labIds).containsExactlyInAnyOrder(staffLabId, ownedLabId);
        assertThat(memberships).extracting(LabMembershipLookup.LabMembershipSummary::labSlug)
                .containsExactlyInAnyOrder("staff-lab", "owned-lab");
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
