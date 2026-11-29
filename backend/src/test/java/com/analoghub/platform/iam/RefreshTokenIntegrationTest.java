package com.analoghub.platform.iam;

import com.analoghub.platform.common.config.JpaAuditingConfig;
import com.analoghub.platform.common.exception.AuthException;
import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.idempotency.IdempotencyAspect;
import com.analoghub.platform.common.idempotency.IdempotencyKeyEntity;
import com.analoghub.platform.common.idempotency.IdempotencyKeyRepository;
import com.analoghub.platform.common.idempotency.IdempotencyStatus;
import com.analoghub.platform.common.idempotency.IdempotencyStoreService;
import com.analoghub.platform.common.idempotency.Idempotent;
import com.analoghub.platform.iam.domain.RefreshToken;
import com.analoghub.platform.iam.domain.User;
import com.analoghub.platform.iam.repository.RefreshTokenRepository;
import com.analoghub.platform.iam.repository.UserRepository;
import com.analoghub.platform.iam.service.RefreshTokenFamilyService;
import com.analoghub.platform.iam.service.RefreshTokenFamilyService.IssuedRefreshToken;
import com.analoghub.platform.security.JwtProperties;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.SpringBootConfiguration;
import org.springframework.boot.autoconfigure.ImportAutoConfiguration;
import org.springframework.boot.autoconfigure.aop.AopAutoConfiguration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.data.jpa.autoconfigure.DataJpaRepositoriesAutoConfiguration;
import org.springframework.boot.data.redis.autoconfigure.DataRedisAutoConfiguration;
import org.springframework.boot.flyway.autoconfigure.FlywayAutoConfiguration;
import org.springframework.boot.hibernate.autoconfigure.HibernateJpaAutoConfiguration;
import org.springframework.boot.jackson.autoconfigure.JacksonAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.DataSourceTransactionManagerAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.JdbcTemplateAutoConfiguration;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.transaction.autoconfigure.TransactionAutoConfiguration;
import org.springframework.context.annotation.EnableAspectJAutoProxy;
import org.springframework.context.annotation.Import;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.stereotype.Component;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(
        classes = RefreshTokenIntegrationTest.TestConfig.class,
        webEnvironment = SpringBootTest.WebEnvironment.NONE,
        properties = "spring.config.location=classpath:/application-testcontainers.yml"
)
class RefreshTokenIntegrationTest {

    @Container
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer(
            DockerImageName.parse("pgvector/pgvector:pg16").asCompatibleSubstituteFor("postgres")
    );

    @Container
    static final GenericContainer<?> REDIS = new GenericContainer<>(
            DockerImageName.parse("redis:7-alpine")
    ).withExposedPorts(6379);

    @DynamicPropertySource
    static void registerContainerProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.data.redis.host", REDIS::getHost);
        registry.add("spring.data.redis.port", () -> REDIS.getMappedPort(6379));
    }

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RefreshTokenRepository refreshTokenRepository;

    @Autowired
    private RefreshTokenFamilyService refreshTokenFamilyService;

    @Autowired
    private IdempotencyKeyRepository idempotencyKeyRepository;

    @Autowired
    private StringRedisTemplate stringRedisTemplate;

    @Autowired
    private IdempotentProbeService probeService;

    @Test
    void refreshTokenRotationAndReuseDetectionRevokesEntireFamilyAndWritesRedisMarker() {
        User user = userRepository.saveAndFlush(User.builder()
                .email("tc-refresh-" + UUID.randomUUID() + "@analoghub.vn")
                .fullName("Testcontainers IAM User")
                .build());

        IssuedRefreshToken token1 = refreshTokenFamilyService.createNewTokenFamily(user.getId(), "Chrome Desktop");
        UUID familyId = token1.tokenEntity().getTokenFamilyId();

        assertThat(token1.rawRefreshToken()).startsWith("rft_");
        assertThat(token1.tokenEntity().getTokenHash()).isNotEqualTo(token1.rawRefreshToken());
        assertThat(refreshTokenRepository.findByTokenHash(token1.rawRefreshToken())).isEmpty();

        IssuedRefreshToken token2 = refreshTokenFamilyService.validateAndRotate(token1.rawRefreshToken(), "Chrome Desktop");
        IssuedRefreshToken token3 = refreshTokenFamilyService.validateAndRotate(token2.rawRefreshToken(), "Chrome Desktop");

        assertThat(token2.tokenEntity().getTokenFamilyId()).isEqualTo(familyId);
        assertThat(token3.tokenEntity().getTokenFamilyId()).isEqualTo(familyId);
        assertThat(refreshTokenRepository.findById(token1.tokenEntity().getId()).orElseThrow().isRevoked()).isTrue();
        assertThat(refreshTokenRepository.findById(token2.tokenEntity().getId()).orElseThrow().isRevoked()).isTrue();
        assertThat(refreshTokenRepository.findById(token3.tokenEntity().getId()).orElseThrow().isRevoked()).isFalse();

        // Replay already-revoked token1 -> must trigger family-wide revocation and Redis marker
        assertThatThrownBy(() -> refreshTokenFamilyService.validateAndRotate(token1.rawRefreshToken(), "Attacker Browser"))
                .isInstanceOf(AuthException.class)
                .extracting(ex -> ((AuthException) ex).getErrorCode())
                .isEqualTo(ErrorCode.REFRESH_TOKEN_EXPIRED);

        List<RefreshToken> remainingActive = refreshTokenRepository.findAllByTokenFamilyIdAndRevokedAtIsNull(familyId);
        assertThat(remainingActive).isEmpty();
        assertThat(refreshTokenRepository.findById(token3.tokenEntity().getId()).orElseThrow().isRevoked()).isTrue();

        String redisRevokedAfter = stringRedisTemplate.opsForValue()
                .get(RefreshTokenFamilyService.USER_REVOKED_AFTER_KEY_PREFIX + user.getId());
        assertThat(redisRevokedAfter).isNotBlank();
        assertThat(Long.parseLong(redisRevokedAfter)).isPositive();

        assertThatThrownBy(() -> refreshTokenFamilyService.validateAndRotate(token3.rawRefreshToken(), "Victim Browser"))
                .isInstanceOf(AuthException.class)
                .extracting(ex -> ((AuthException) ex).getErrorCode())
                .isEqualTo(ErrorCode.REFRESH_TOKEN_EXPIRED);
    }

    @Test
    void tenConcurrentRequestsWithSameIdempotencyKeyExecuteExactlyOnceAcrossRedisAndPostgres() throws Exception {
        probeService.resetCounter();
        String idempotencyKey = "order-idemp-" + UUID.randomUUID();
        ProbeRequest requestPayload = new ProbeRequest("SAIGON-LAB", 180_000L);

        int threads = 10;
        CountDownLatch readyLatch = new CountDownLatch(threads);
        CountDownLatch startLatch = new CountDownLatch(1);
        List<Future<Object>> futures = new ArrayList<>(threads);

        try (ExecutorService executor = Executors.newFixedThreadPool(threads)) {
            for (int i = 0; i < threads; i++) {
                Callable<Object> task = () -> {
                    MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/v1/bookings/orders");
                    request.addHeader("Idempotency-Key", idempotencyKey);
                    RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
                    try {
                        readyLatch.countDown();
                        assertThat(startLatch.await(10, TimeUnit.SECONDS)).isTrue();
                        return probeService.createOrder(requestPayload);
                    } catch (BusinessException ex) {
                        return ex;
                    } finally {
                        RequestContextHolder.resetRequestAttributes();
                    }
                };
                futures.add(executor.submit(task));
            }

            assertThat(readyLatch.await(10, TimeUnit.SECONDS)).isTrue();
            startLatch.countDown();

            int successCount = 0;
            int inProgressCount = 0;
            String winnerOrderId = null;

            for (Future<Object> future : futures) {
                Object outcome = future.get(30, TimeUnit.SECONDS);
                if (outcome instanceof ResponseEntity<?> response) {
                    assertThat(response.getStatusCode().value()).isEqualTo(201);
                    ProbeResponse body = (ProbeResponse) response.getBody();
                    assertThat(body).isNotNull();
                    assertThat(body.executionSeq()).isEqualTo(1);
                    assertThat(body.amountVnd()).isEqualTo(180_000L);
                    if (winnerOrderId == null) {
                        winnerOrderId = body.orderId();
                    } else {
                        assertThat(body.orderId()).isEqualTo(winnerOrderId);
                    }
                    successCount++;
                } else if (outcome instanceof BusinessException be) {
                    assertThat(be.getErrorCode()).isEqualTo(ErrorCode.IDEMPOTENCY_REQUEST_IN_PROGRESS);
                    inProgressCount++;
                } else {
                    throw new AssertionError("Unexpected thread outcome: " + outcome);
                }
            }

            assertThat(successCount).isGreaterThanOrEqualTo(1);
            assertThat(successCount + inProgressCount).isEqualTo(threads);
            assertThat(probeService.getExecutionCount()).isEqualTo(1);
            assertThat(stringRedisTemplate.hasKey("idemp:lock:" + idempotencyKey)).isFalse();

            Optional<IdempotencyKeyEntity> storedOpt = idempotencyKeyRepository.findById(idempotencyKey);
            assertThat(storedOpt).isPresent();
            assertThat(storedOpt.get().getStatus()).isEqualTo(IdempotencyStatus.COMPLETED);
            assertThat(storedOpt.get().getResponseStatus()).isEqualTo(201);

            // Replay 11th request with identical payload -> served from PostgreSQL sys_idempotency_keys cache
            MockHttpServletRequest replayRequest = new MockHttpServletRequest("POST", "/api/v1/bookings/orders");
            replayRequest.addHeader("Idempotency-Key", idempotencyKey);
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(replayRequest));
            try {
                ResponseEntity<ProbeResponse> replayed = probeService.createOrder(requestPayload);
                assertThat(replayed.getStatusCode().value()).isEqualTo(201);
                assertThat(replayed.getBody()).isNotNull();
                assertThat(replayed.getBody().orderId()).isEqualTo(winnerOrderId);
                assertThat(replayed.getBody().executionSeq()).isEqualTo(1);
                assertThat(probeService.getExecutionCount()).isEqualTo(1);
            } finally {
                RequestContextHolder.resetRequestAttributes();
            }

            // 12th request reusing same key with different payload -> rejected with IDEMPOTENCY_KEY_PAYLOAD_MISMATCH
            MockHttpServletRequest mismatchRequest = new MockHttpServletRequest("POST", "/api/v1/bookings/orders");
            mismatchRequest.addHeader("Idempotency-Key", idempotencyKey);
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(mismatchRequest));
            try {
                assertThatThrownBy(() -> probeService.createOrder(new ProbeRequest("SAIGON-LAB", 999_000L)))
                        .isInstanceOf(BusinessException.class)
                        .extracting(ex -> ((BusinessException) ex).getErrorCode())
                        .isEqualTo(ErrorCode.IDEMPOTENCY_KEY_PAYLOAD_MISMATCH);
            } finally {
                RequestContextHolder.resetRequestAttributes();
            }
        }
    }

    public record ProbeRequest(String labCode, long amountVnd) {
    }

    public record ProbeResponse(String orderId, int executionSeq, long amountVnd) {
    }

    @Component
    static class IdempotentProbeService {

        private final AtomicInteger executionCounter = new AtomicInteger(0);

        @Idempotent(headerName = "Idempotency-Key", lockTtlSeconds = 60, expirationHours = 24)
        public ResponseEntity<ProbeResponse> createOrder(ProbeRequest request) {
            int seq = executionCounter.incrementAndGet();
            try {
                Thread.sleep(120L);
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
            }
            return ResponseEntity.status(201).body(new ProbeResponse(
                    "ORD-" + UUID.randomUUID(),
                    seq,
                    request.amountVnd()
            ));
        }

        int getExecutionCount() {
            return executionCounter.get();
        }

        void resetCounter() {
            executionCounter.set(0);
        }
    }

    @SpringBootConfiguration
    @EnableAspectJAutoProxy(proxyTargetClass = true)
    @EnableConfigurationProperties(JwtProperties.class)
    @EntityScan(basePackages = {
            "com.analoghub.platform.common.idempotency",
            "com.analoghub.platform.iam.domain"
    })
    @EnableJpaRepositories(basePackages = {
            "com.analoghub.platform.common.idempotency",
            "com.analoghub.platform.iam.repository"
    })
    @ImportAutoConfiguration({
            DataSourceAutoConfiguration.class,
            DataSourceTransactionManagerAutoConfiguration.class,
            JdbcTemplateAutoConfiguration.class,
            FlywayAutoConfiguration.class,
            HibernateJpaAutoConfiguration.class,
            DataJpaRepositoriesAutoConfiguration.class,
            TransactionAutoConfiguration.class,
            DataRedisAutoConfiguration.class,
            JacksonAutoConfiguration.class,
            AopAutoConfiguration.class
    })
    @Import({
            JpaAuditingConfig.class,
            IdempotencyStoreService.class,
            IdempotencyAspect.class,
            RefreshTokenFamilyService.class,
            IdempotentProbeService.class
    })
    static class TestConfig {
    }
}
