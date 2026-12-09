package com.analoghub.platform.digitalarchive;

import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.exception.GlobalExceptionHandler;
import com.analoghub.platform.common.storage.StorageProperties;
import com.analoghub.platform.common.storage.StorageService;
import com.analoghub.platform.digitalarchive.controller.DigitalArchiveController;
import com.analoghub.platform.digitalarchive.domain.ArchiveRoll;
import com.analoghub.platform.digitalarchive.repository.ArchiveFrameRepository;
import com.analoghub.platform.digitalarchive.repository.ArchiveRollRepository;
import com.analoghub.platform.digitalarchive.service.ContactSheetGeneratorService;
import com.analoghub.platform.digitalarchive.service.DigitalArchiveService;
import com.analoghub.platform.security.AuthenticatedUser;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.PutObjectRequest;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class DigitalArchiveSecurityMockMvcTest {

    static {
        System.setProperty("java.awt.headless", "true");
    }

    @Mock
    private DigitalArchiveService archiveService;
    @Mock
    private ArchiveRollRepository archiveRollRepository;
    @Mock
    private ArchiveFrameRepository archiveFrameRepository;
    @Mock
    private StorageService storageService;
    @Mock
    private S3Client s3Client;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.clearContext();
        StorageProperties storageProperties = new StorageProperties();
        storageProperties.setBucketName("analoghub-media");

        ContactSheetGeneratorService contactSheetGeneratorService = new ContactSheetGeneratorService(
                archiveRollRepository,
                archiveFrameRepository,
                storageService,
                s3Client,
                storageProperties
        );

        DigitalArchiveController controller = new DigitalArchiveController(archiveService, contactSheetGeneratorService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("BE-01: Forged X-User-Id header on /api/v1/archive/** must be completely ignored in favor of SecurityContext AuthenticatedUser")
    void forgedXUserIdHeader_shouldBeCompletelyIgnored() throws Exception {
        UUID authenticatedUserId = UUID.randomUUID();
        UUID victimUserId = UUID.randomUUID();
        UUID rollId = UUID.randomUUID();

        authenticate(authenticatedUserId);

        when(archiveService.listUserRolls(authenticatedUserId)).thenReturn(List.of());
        when(archiveService.listUserAlbums(authenticatedUserId)).thenReturn(List.of());

        mockMvc.perform(get("/api/v1/archive/rolls")
                        .header("X-User-Id", victimUserId.toString()))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/archive/albums")
                        .header("X-User-Id", victimUserId.toString()))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/v1/archive/rolls/{rollId}/download-links", rollId)
                        .header("X-User-Id", victimUserId.toString()))
                .andExpect(status().isOk());

        verify(archiveService).listUserRolls(authenticatedUserId);
        verify(archiveService, never()).listUserRolls(victimUserId);
        verify(archiveService).listUserAlbums(authenticatedUserId);
        verify(archiveService, never()).listUserAlbums(victimUserId);
        verify(archiveService).getRollBatchDownloadLinks(authenticatedUserId, rollId);
        verify(archiveService, never()).getRollBatchDownloadLinks(victimUserId, rollId);
    }

    @Test
    @DisplayName("BE-01: Unauthenticated request to /api/v1/archive/** must fail 401 even when X-User-Id header is supplied")
    void unauthenticatedRequestWithXUserIdHeader_shouldReturn401() throws Exception {
        mockMvc.perform(get("/api/v1/archive/rolls")
                        .header("X-User-Id", UUID.randomUUID().toString()))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value(ErrorCode.UNAUTHORIZED.getCode()));
    }

    @Test
    @DisplayName("BE-01: POST /api/v1/archive/rolls/{rollId}/contact-sheet must return 403 when roll belongs to another user and 200 for owner")
    void regenerateContactSheet_shouldEnforceRollOwnership() throws Exception {
        UUID ownerUserId = UUID.randomUUID();
        UUID attackerUserId = UUID.randomUUID();
        UUID rollId = UUID.randomUUID();
        UUID labId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        UUID sourceRollId = UUID.randomUUID();

        ArchiveRoll roll = new ArchiveRoll();
        roll.setId(rollId);
        roll.setOwnerUserId(ownerUserId);
        roll.setSourceLabId(labId);
        roll.setSourceOrderId(orderId);
        roll.setSourceFilmRollId(sourceRollId);
        roll.setRollTitle("Kodak Portra 400");
        roll.setProcessType("C41");

        when(archiveRollRepository.findByIdAndDeletedAtIsNull(rollId)).thenReturn(Optional.of(roll));

        // 1. Attacker attempts to regenerate victim's contact sheet (even forging X-User-Id) -> 403 Forbidden
        authenticate(attackerUserId);
        mockMvc.perform(post("/api/v1/archive/rolls/{rollId}/contact-sheet", rollId)
                        .header("X-User-Id", ownerUserId.toString())
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(ErrorCode.ACCESS_DENIED.getCode()));

        verify(archiveRollRepository, never()).save(any());
        verify(s3Client, never()).putObject(any(PutObjectRequest.class), any(RequestBody.class));

        // 2. Legitimate owner regenerates their own contact sheet -> 200 OK
        authenticate(ownerUserId);
        when(archiveFrameRepository.findByArchiveRollIdOrderByFrameNumberAsc(rollId)).thenReturn(List.of());
        when(archiveRollRepository.save(eq(roll))).thenReturn(roll);

        String expectedKey = String.format("private/tenants/%s/orders/%s/rolls/%s/contact_sheet.jpg",
                labId, orderId, sourceRollId);

        mockMvc.perform(post("/api/v1/archive/rolls/{rollId}/contact-sheet", rollId)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.contactSheetS3Key").value(expectedKey));

        verify(archiveRollRepository).save(roll);
    }

    private void authenticate(UUID userId) {
        AuthenticatedUser principal = AuthenticatedUser.builder()
                .userId(userId)
                .jti(UUID.randomUUID().toString())
                .roles(Set.of("CUSTOMER"))
                .labIds(Set.of())
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(900))
                .build();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())
        );
    }
}
