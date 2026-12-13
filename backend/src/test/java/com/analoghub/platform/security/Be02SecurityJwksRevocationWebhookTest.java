package com.analoghub.platform.security;

import com.analoghub.platform.common.exception.AuthException;
import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.delivery.repository.DeliveryTaskRepository;
import com.analoghub.platform.delivery.repository.DeliveryTrackingLogRepository;
import com.analoghub.platform.delivery.repository.DeliveryWebhookLogRepository;
import com.analoghub.platform.delivery.service.DeliveryEventPublisher;
import com.analoghub.platform.delivery.service.HmacSignatureVerifier;
import com.analoghub.platform.delivery.service.LogisticsWebhookService;
import com.analoghub.platform.iam.service.GoogleIdTokenVerifier;
import com.analoghub.platform.platformconfig.facade.PlatformConfigFacade;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.http.HttpHeaders;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import tools.jackson.databind.ObjectMapper;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.interfaces.RSAPublicKey;
import java.time.Clock;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class Be02SecurityJwksRevocationWebhookTest {

    private static final String TEST_JWT_SECRET = "AnalogHubSuperSecretKeyForJwtSigning2026CapstoneProject999!";
    private static final String CLIENT_ID = "analoghub-client.apps.googleusercontent.com";

    @Mock
    private StringRedisTemplate stringRedisTemplate;

    @Mock
    private ValueOperations<String, String> valueOperations;

    @Mock
    private FilterChain filterChain;

    private ObjectMapper objectMapper;
    private JwtTokenProvider jwtTokenProvider;
    private TokenBlacklistRedis tokenBlacklistRedis;
    private JwtAuthenticationFilter jwtAuthenticationFilter;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.clearContext();
        objectMapper = new ObjectMapper();

        JwtProperties jwtProperties = new JwtProperties();
        jwtProperties.setSecret(TEST_JWT_SECRET);
        jwtProperties.setAccessExpirationMs(900_000L);
        jwtProperties.setRefreshExpirationMs(604_800_000L);

        jwtTokenProvider = new JwtTokenProvider(jwtProperties);
        jwtTokenProvider.init();

        tokenBlacklistRedis = new TokenBlacklistRedis(stringRedisTemplate);
        jwtAuthenticationFilter = new JwtAuthenticationFilter(jwtTokenProvider, tokenBlacklistRedis);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("GoogleIdTokenVerifier verifies RS256 JWKS signature, caches keys, and rejects forged signatures with 401")
    void googleIdTokenVerifierShouldVerifyJwksAndRejectForgedSignature() throws Exception {
        KeyPairGenerator kpg = KeyPairGenerator.getInstance("RSA");
        kpg.initialize(2048);
        KeyPair legitimateKeyPair = kpg.generateKeyPair();
        KeyPair attackerKeyPair = kpg.generateKeyPair();

        String jwksJson = buildJwksJson("google-kid-2026", (RSAPublicKey) legitimateKeyPair.getPublic());
        AtomicInteger fetchCount = new AtomicInteger(0);

        GoogleIdTokenVerifier verifier = new GoogleIdTokenVerifier(
                objectMapper,
                CLIENT_ID,
                () -> {
                    fetchCount.incrementAndGet();
                    return jwksJson;
                },
                Clock.systemUTC()
        );

        long exp = Instant.now().plusSeconds(3600).getEpochSecond();
        String payloadJson = String.format(
                "{\"iss\":\"https://accounts.google.com\",\"sub\":\"google-sub-001\",\"aud\":\"%s\",\"email\":\"khai@analoghub.vn\",\"email_verified\":true,\"name\":\"Tô Nguyễn Khải\",\"exp\":%d}",
                CLIENT_ID,
                exp
        );

        // 1. Legitimate RSA-signed token -> accepted, JWKS cached across calls
        String validToken = signRs256Jwt("google-kid-2026", payloadJson, legitimateKeyPair.getPrivate());
        GoogleIdTokenVerifier.GoogleUserPayload user1 = verifier.verify(validToken);
        GoogleIdTokenVerifier.GoogleUserPayload user2 = verifier.verify(validToken);
        assertThat(user1.email()).isEqualTo("khai@analoghub.vn");
        assertThat(user2.sub()).isEqualTo("google-sub-001");
        assertThat(fetchCount.get()).isEqualTo(1);

        // 2. Forged signature signed by attacker RSA key with identical valid payload -> rejected 401
        String forgedToken = signRs256Jwt("google-kid-2026", payloadJson, attackerKeyPair.getPrivate());
        assertThatThrownBy(() -> verifier.verify(forgedToken))
                .isInstanceOf(AuthException.class)
                .extracting(ex -> ((AuthException) ex).getErrorCode())
                .isEqualTo(ErrorCode.OAUTH2_AUTHENTICATION_FAILED);

        // 3. Tampered payload with original signature -> rejected 401
        String[] validParts = validToken.split("\\.");
        String tamperedPayload = payloadJson.replace("khai@analoghub.vn", "admin@analoghub.vn");
        String tamperedToken = validParts[0] + "."
                + Base64.getUrlEncoder().withoutPadding().encodeToString(tamperedPayload.getBytes(StandardCharsets.UTF_8))
                + "." + validParts[2];
        assertThatThrownBy(() -> verifier.verify(tamperedToken))
                .isInstanceOf(AuthException.class)
                .extracting(ex -> ((AuthException) ex).getErrorCode())
                .isEqualTo(ErrorCode.OAUTH2_AUTHENTICATION_FAILED);
    }

    @Test
    @DisplayName("JwtAuthenticationFilter rejects JWT issued prior to Redis auth:user_revoked_after:{userId}")
    void jwtFilterShouldRejectTokensIssuedBeforeUserRevokedAfter() throws Exception {
        UUID userId = UUID.randomUUID();
        String jti = UUID.randomUUID().toString();
        String token = jwtTokenProvider.generateAccessToken(userId, jti, List.of("CUSTOMER"), List.of());

        when(stringRedisTemplate.hasKey("auth:blacklist:" + jti)).thenReturn(false);
        when(stringRedisTemplate.opsForValue()).thenReturn(valueOperations);
        // Set revokedAfter 10 seconds after token issuance
        long revokedAfterEpochMs = Instant.now().plusSeconds(10).toEpochMilli();
        when(valueOperations.get("auth:user_revoked_after:" + userId))
                .thenReturn(String.valueOf(revokedAfterEpochMs));

        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/users/me");
        request.addHeader(HttpHeaders.AUTHORIZATION, "Bearer " + token);
        MockHttpServletResponse response = new MockHttpServletResponse();

        jwtAuthenticationFilter.doFilter(request, response, filterChain);

        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
    }

    @Test
    @DisplayName("LogisticsWebhookService fails fast on prod startup when webhook secrets are missing or use dev defaults")
    void logisticsWebhookServiceShouldFailFastInProdWhenSecretsMissingOrDefault() {
        PlatformConfigFacade configFacade = mock(PlatformConfigFacade.class);
        when(configFacade.getString("ahamove.webhook_secret")).thenReturn(Optional.empty());
        when(configFacade.getString("lalamove.webhook_secret")).thenReturn(Optional.empty());

        MockEnvironment prodEnv = new MockEnvironment();
        prodEnv.setActiveProfiles("prod");

        // 1. Missing secrets in prod -> startup ApplicationRunner fails fast
        LogisticsWebhookService missingSecretsService = new LogisticsWebhookService(
                mock(DeliveryTaskRepository.class),
                mock(DeliveryTrackingLogRepository.class),
                mock(DeliveryWebhookLogRepository.class),
                new HmacSignatureVerifier(),
                mock(DeliveryEventPublisher.class),
                configFacade,
                objectMapper,
                prodEnv,
                "",
                "",
                "",
                false
        );

        assertThatThrownBy(() -> missingSecretsService.run(new DefaultApplicationArguments()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Fail-fast [prod]");

        // 2. Default dev secret in prod -> rejected both at startup and runtime
        LogisticsWebhookService devSecretInProdService = new LogisticsWebhookService(
                mock(DeliveryTaskRepository.class),
                mock(DeliveryTrackingLogRepository.class),
                mock(DeliveryWebhookLogRepository.class),
                new HmacSignatureVerifier(),
                mock(DeliveryEventPublisher.class),
                configFacade,
                objectMapper,
                prodEnv,
                LogisticsWebhookService.DEFAULT_AHA_SECRET,
                LogisticsWebhookService.DEFAULT_LLM_SECRET,
                "",
                false
        );

        assertThatThrownBy(() -> devSecretInProdService.run(new DefaultApplicationArguments()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("ahamove.webhook_secret");

        assertThatThrownBy(() -> devSecretInProdService.processAhamoveWebhook("{}", "sig"))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.UNAUTHORIZED);

        // 3. Strong configured secrets in prod -> startup succeeds cleanly
        LogisticsWebhookService validProdService = new LogisticsWebhookService(
                mock(DeliveryTaskRepository.class),
                mock(DeliveryTrackingLogRepository.class),
                mock(DeliveryWebhookLogRepository.class),
                new HmacSignatureVerifier(),
                mock(DeliveryEventPublisher.class),
                configFacade,
                objectMapper,
                prodEnv,
                "prod-aha-9f8e7d6c5b4a3210secret",
                "prod-llm-1a2b3c4d5e6f7890secret",
                "",
                false
        );
        validProdService.run(new DefaultApplicationArguments());
    }

    private static String signRs256Jwt(String kid, String payloadJson, PrivateKey privateKey) throws Exception {
        String headerJson = "{\"alg\":\"RS256\",\"typ\":\"JWT\",\"kid\":\"" + kid + "\"}";
        String headerB64 = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(headerJson.getBytes(StandardCharsets.UTF_8));
        String payloadB64 = Base64.getUrlEncoder().withoutPadding()
                .encodeToString(payloadJson.getBytes(StandardCharsets.UTF_8));
        String signingInput = headerB64 + "." + payloadB64;

        Signature signature = Signature.getInstance("SHA256withRSA");
        signature.initSign(privateKey);
        signature.update(signingInput.getBytes(StandardCharsets.US_ASCII));
        String sigB64 = Base64.getUrlEncoder().withoutPadding().encodeToString(signature.sign());

        return signingInput + "." + sigB64;
    }

    private static String buildJwksJson(String kid, RSAPublicKey publicKey) {
        String n = base64UrlUnsigned(publicKey.getModulus());
        String e = base64UrlUnsigned(publicKey.getPublicExponent());
        return "{\"keys\":[{\"kty\":\"RSA\",\"alg\":\"RS256\",\"use\":\"sig\",\"kid\":\""
                + kid + "\",\"n\":\"" + n + "\",\"e\":\"" + e + "\"}]}";
    }

    private static String base64UrlUnsigned(BigInteger value) {
        byte[] bytes = value.toByteArray();
        if (bytes.length > 1 && bytes[0] == 0) {
            bytes = Arrays.copyOfRange(bytes, 1, bytes.length);
        }
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
