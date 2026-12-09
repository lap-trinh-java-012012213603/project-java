package com.analoghub.platform.iam;

import com.analoghub.platform.common.security.LabMembershipLookup;
import com.analoghub.platform.common.storage.StorageService;
import com.analoghub.platform.iam.domain.RefreshToken;
import com.analoghub.platform.iam.domain.Role;
import com.analoghub.platform.iam.domain.User;
import com.analoghub.platform.iam.domain.UserRole;
import com.analoghub.platform.iam.dto.AuthProvider;
import com.analoghub.platform.iam.dto.AuthTokenResponse;
import com.analoghub.platform.iam.dto.GoogleOAuth2LoginRequest;
import com.analoghub.platform.iam.dto.LoginRequest;
import com.analoghub.platform.iam.dto.RefreshTokenRequest;
import com.analoghub.platform.iam.dto.RegisterUserRequest;
import com.analoghub.platform.iam.dto.RoleCode;
import com.analoghub.platform.iam.repository.RefreshTokenRepository;
import com.analoghub.platform.iam.repository.RoleRepository;
import com.analoghub.platform.iam.repository.UserRepository;
import com.analoghub.platform.iam.repository.UserRoleRepository;
import com.analoghub.platform.iam.service.AuthService;
import com.analoghub.platform.iam.service.GoogleIdTokenVerifier;
import com.analoghub.platform.iam.service.RefreshTokenFamilyService;
import com.analoghub.platform.security.AuthenticatedUser;
import com.analoghub.platform.security.JwtProperties;
import com.analoghub.platform.security.JwtTokenProvider;
import com.analoghub.platform.security.TokenBlacklistRedis;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceLabIdsJwtTest {

    private static final String TEST_JWT_SECRET = "AnalogHubSuperSecretKeyForJwtSigning2026CapstoneProject999!";

    @Mock
    private UserRepository userRepository;
    @Mock
    private RoleRepository roleRepository;
    @Mock
    private UserRoleRepository userRoleRepository;
    @Mock
    private RefreshTokenRepository refreshTokenRepository;
    @Mock
    private StringRedisTemplate stringRedisTemplate;
    @Mock
    private ValueOperations<String, String> valueOperations;
    @Mock
    private ApplicationEventPublisher eventPublisher;
    @Mock
    private GoogleIdTokenVerifier googleIdTokenVerifier;
    @Mock
    private StorageService storageService;
    @Mock
    private LabMembershipLookup labMembershipLookup;

    private final Map<UUID, User> userStore = new ConcurrentHashMap<>();
    private final Map<RoleCode, Role> roleStore = new ConcurrentHashMap<>();
    private final List<UserRole> userRoleStore = new ArrayList<>();
    private final Map<UUID, RefreshToken> refreshTokenStore = new ConcurrentHashMap<>();

    private JwtTokenProvider jwtTokenProvider;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        userStore.clear();
        roleStore.clear();
        userRoleStore.clear();
        refreshTokenStore.clear();

        PasswordEncoder passwordEncoder = new BCryptPasswordEncoder(4);
        JwtProperties jwtProperties = new JwtProperties();
        jwtProperties.setSecret(TEST_JWT_SECRET);
        jwtProperties.setAccessExpirationMs(900_000L);
        jwtProperties.setRefreshExpirationMs(2_592_000_000L);

        jwtTokenProvider = new JwtTokenProvider(jwtProperties);
        jwtTokenProvider.init();

        for (RoleCode code : RoleCode.values()) {
            Role role = Role.builder().code(code).name(code.name()).build();
            role.setId(UUID.randomUUID());
            roleStore.put(code, role);
        }

        lenient().when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        lenient().when(roleRepository.findByCode(any(RoleCode.class)))
                .thenAnswer(inv -> Optional.ofNullable(roleStore.get(inv.getArgument(0))));

        lenient().when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            if (u.getId() == null) {
                u.setId(UUID.randomUUID());
            }
            if (u.getCreatedAt() == null) {
                u.setCreatedAt(Instant.now());
            }
            userStore.put(u.getId(), u);
            return u;
        });
        lenient().when(userRepository.existsByEmailAndDeletedAtIsNull(anyString())).thenReturn(false);
        lenient().when(userRepository.existsByPhoneNumberAndDeletedAtIsNull(anyString())).thenReturn(false);
        lenient().when(userRepository.findByEmailAndDeletedAtIsNull(anyString())).thenAnswer(inv -> {
            String email = inv.getArgument(0);
            return userStore.values().stream()
                    .filter(u -> u.getDeletedAt() == null && email.equalsIgnoreCase(u.getEmail()))
                    .findFirst();
        });
        lenient().when(userRepository.findByAuthProviderAndProviderIdAndDeletedAtIsNull(any(AuthProvider.class), anyString()))
                .thenAnswer(inv -> {
                    AuthProvider provider = inv.getArgument(0);
                    String providerId = inv.getArgument(1);
                    return userStore.values().stream()
                            .filter(u -> u.getDeletedAt() == null
                                    && u.getAuthProvider() == provider
                                    && providerId.equals(u.getProviderId()))
                            .findFirst();
                });
        lenient().when(userRepository.findByIdAndDeletedAtIsNull(any(UUID.class))).thenAnswer(inv -> {
            UUID id = inv.getArgument(0);
            return Optional.ofNullable(userStore.get(id)).filter(u -> u.getDeletedAt() == null);
        });

        lenient().when(userRoleRepository.save(any(UserRole.class))).thenAnswer(inv -> {
            UserRole ur = inv.getArgument(0);
            if (ur.getId() == null) {
                ur.setId(UUID.randomUUID());
            }
            userRoleStore.add(ur);
            return ur;
        });
        lenient().when(userRoleRepository.findRoleCodesByUserId(any(UUID.class))).thenAnswer(inv -> {
            UUID userId = inv.getArgument(0);
            Set<RoleCode> codes = new java.util.LinkedHashSet<>();
            for (UserRole ur : userRoleStore) {
                if (userId.equals(ur.getUserId())) {
                    roleStore.values().stream()
                            .filter(r -> r.getId().equals(ur.getRoleId()))
                            .map(Role::getCode)
                            .forEach(codes::add);
                }
            }
            return codes;
        });

        lenient().when(refreshTokenRepository.save(any(RefreshToken.class))).thenAnswer(inv -> {
            RefreshToken rt = inv.getArgument(0);
            if (rt.getId() == null) {
                rt.setId(UUID.randomUUID());
            }
            refreshTokenStore.put(rt.getId(), rt);
            return rt;
        });
        lenient().when(refreshTokenRepository.saveAndFlush(any(RefreshToken.class)))
                .thenAnswer(inv -> refreshTokenRepository.save(inv.getArgument(0)));
        lenient().when(refreshTokenRepository.findByTokenHashForUpdate(anyString())).thenAnswer(inv -> {
            String hash = inv.getArgument(0);
            return refreshTokenStore.values().stream()
                    .filter(rt -> hash.equals(rt.getTokenHash()))
                    .findFirst();
        });

        TokenBlacklistRedis tokenBlacklistRedis = new TokenBlacklistRedis(stringRedisTemplate);
        RefreshTokenFamilyService refreshTokenFamilyService = new RefreshTokenFamilyService(
                refreshTokenRepository,
                jwtProperties,
                stringRedisTemplate
        );

        authService = new AuthService(
                userRepository,
                roleRepository,
                userRoleRepository,
                refreshTokenFamilyService,
                jwtTokenProvider,
                tokenBlacklistRedis,
                passwordEncoder,
                stringRedisTemplate,
                googleIdTokenVerifier,
                eventPublisher,
                storageService,
                labMembershipLookup
        );
    }

    @Test
    @DisplayName("BE-01: register, login, Google OAuth2, and refreshToken must populate labIds in JWT and labMemberships in response")
    void allFourAuthFlows_shouldPopulateLabIdsInJwtAndLabMembershipsInResponse() {
        UUID lab1Id = UUID.randomUUID();
        UUID lab2Id = UUID.randomUUID();
        List<LabMembershipLookup.LabMembershipSummary> summaries = List.of(
                new LabMembershipLookup.LabMembershipSummary(lab1Id, "Saigon Analog Lab", "saigon-analog-lab", "OWNER"),
                new LabMembershipLookup.LabMembershipSummary(lab2Id, "Hanoi Film Lab", "hanoi-film-lab", "STAFF")
        );

        when(labMembershipLookup.findLabMembershipsByMemberUserId(any(UUID.class))).thenReturn(summaries);
        when(labMembershipLookup.findLabIdsByMemberUserId(any(UUID.class))).thenReturn(List.of(lab1Id, lab2Id));

        // 1. Register flow
        AuthTokenResponse registered = authService.register(
                new RegisterUserRequest(
                        "owner@analoghub.vn",
                        "0901234567",
                        "Analog@2026!Secure",
                        "Chủ Lab Phim",
                        null
                ),
                "Chrome"
        );
        UUID userId = registered.user().id();
        AuthenticatedUser registeredPrincipal = jwtTokenProvider.parseAuthenticatedUser(registered.accessToken());
        assertThat(registeredPrincipal.getLabIds()).containsExactlyInAnyOrder(lab1Id, lab2Id);
        assertThat(registered.user().labMemberships()).hasSize(2);
        assertThat(registered.user().labMemberships().get(0))
                .containsEntry("labId", lab1Id)
                .containsEntry("labName", "Saigon Analog Lab")
                .containsEntry("memberRole", "OWNER");

        // Grant LAB_OWNER role to verify subsequent flows
        UserRole ownerUserRole = UserRole.builder()
                .userId(userId)
                .roleId(roleStore.get(RoleCode.LAB_OWNER).getId())
                .grantedAt(Instant.now())
                .build();
        ownerUserRole.setId(UUID.randomUUID());
        userRoleStore.add(ownerUserRole);

        // 2. Password login flow
        AuthTokenResponse loggedIn = authService.login(
                new LoginRequest("owner@analoghub.vn", "Analog@2026!Secure", "Chrome"),
                "Chrome"
        );
        AuthenticatedUser loginPrincipal = jwtTokenProvider.parseAuthenticatedUser(loggedIn.accessToken());
        assertThat(loginPrincipal.isLabOwner()).isTrue();
        assertThat(loginPrincipal.getLabIds()).containsExactlyInAnyOrder(lab1Id, lab2Id);
        assertThat(loggedIn.user().labMemberships()).hasSize(2);

        // 3. Google OAuth2 login flow
        when(googleIdTokenVerifier.verify("valid-google-token")).thenReturn(
                new GoogleIdTokenVerifier.GoogleUserPayload(
                        "google-sub-owner",
                        "owner@analoghub.vn",
                        true,
                        "Chủ Lab Phim",
                        "https://lh3.googleusercontent.com/a/owner"
                )
        );
        AuthTokenResponse googleLoggedIn = authService.loginWithGoogle(
                new GoogleOAuth2LoginRequest("valid-google-token", "Safari"),
                "Safari"
        );
        AuthenticatedUser googlePrincipal = jwtTokenProvider.parseAuthenticatedUser(googleLoggedIn.accessToken());
        assertThat(googlePrincipal.isLabOwner()).isTrue();
        assertThat(googlePrincipal.getLabIds()).containsExactlyInAnyOrder(lab1Id, lab2Id);
        assertThat(googleLoggedIn.user().labMemberships()).hasSize(2);

        // 4. Refresh token flow
        AuthTokenResponse refreshed = authService.refreshToken(
                new RefreshTokenRequest(loggedIn.refreshToken()),
                "Chrome"
        );
        AuthenticatedUser refreshedPrincipal = jwtTokenProvider.parseAuthenticatedUser(refreshed.accessToken());
        assertThat(refreshedPrincipal.isLabOwner()).isTrue();
        assertThat(refreshedPrincipal.getLabIds()).containsExactlyInAnyOrder(lab1Id, lab2Id);
    }
}
