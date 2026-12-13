package com.analoghub.platform.common.ratelimit;

import com.analoghub.platform.common.dto.ApiResponse;
import com.analoghub.platform.common.exception.GlobalExceptionHandler;
import com.analoghub.platform.common.exception.RateLimitExceededException;
import com.analoghub.platform.digitalarchive.controller.DigitalArchiveController;
import com.analoghub.platform.filmlab.controller.FilmLabPublicController;
import com.analoghub.platform.filmlab.controller.LabOwnerController;
import com.analoghub.platform.filmlab.dto.LabDetailResponse;
import com.analoghub.platform.filmlab.service.FilmLabPublicService;
import com.analoghub.platform.labworkflow.controller.ScanBatchUploadController;
import com.analoghub.platform.labworkflow.dto.InitiateScanBatchResponse;
import com.analoghub.platform.labworkflow.service.ScanBatchUploadService;
import io.github.bucket4j.BucketConfiguration;
import io.github.bucket4j.ConsumptionProbe;
import io.github.bucket4j.distributed.BucketProxy;
import io.github.bucket4j.distributed.proxy.ProxyManager;
import io.github.bucket4j.distributed.proxy.RemoteBucketBuilder;
import org.aspectj.lang.ProceedingJoinPoint;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.lang.reflect.Method;
import java.lang.reflect.ParameterizedType;
import java.lang.reflect.Type;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class RateLimitAspectAndEnvelopeTest {

    @Mock
    private ProxyManager<String> proxyManager;
    @Mock
    private RemoteBucketBuilder<String> remoteBucketBuilder;
    @Mock
    private BucketProxy bucketProxy;
    @Mock
    private ProceedingJoinPoint joinPoint;

    @RateLimit(keyPrefix = "test-api", capacity = 2, windowSeconds = 60, scope = RateLimitScope.GLOBAL)
    void rateLimitedSampleMethod() {
    }

    @Test
    @DisplayName("BE-07: RateLimitAspect uses distributed Redis ProxyManager and throws 429 RateLimitExceededException with Retry-After")
    @SuppressWarnings("unchecked")
    void rateLimitAspect_withProxyManager_shouldEnforceLimitAndReturn429WithRetryAfter() throws Throwable {
        RateLimit annotation = RateLimitAspectAndEnvelopeTest.class
                .getDeclaredMethod("rateLimitedSampleMethod")
                .getAnnotation(RateLimit.class);

        when(proxyManager.builder()).thenReturn(remoteBucketBuilder);
        when(remoteBucketBuilder.build(anyString(), any(Supplier.class))).thenReturn(bucketProxy);
        when(bucketProxy.tryConsumeAndReturnRemaining(1))
                .thenReturn(ConsumptionProbe.consumed(1, 0))
                .thenReturn(ConsumptionProbe.rejected(0, TimeUnit.SECONDS.toNanos(42), TimeUnit.SECONDS.toNanos(42)));
        when(joinPoint.proceed()).thenReturn("OK");

        RateLimitAspect aspect = new RateLimitAspect(proxyManager);

        // 1st call consumed
        assertThat(aspect.enforceRateLimit(joinPoint, annotation)).isEqualTo("OK");

        // 2nd call rejected -> RateLimitExceededException with Retry-After=42
        assertThatThrownBy(() -> aspect.enforceRateLimit(joinPoint, annotation))
                .isInstanceOf(RateLimitExceededException.class)
                .satisfies(ex -> assertThat(((RateLimitExceededException) ex).getRetryAfterSeconds()).isEqualTo(42L));

        // Verify GlobalExceptionHandler maps RateLimitExceededException to HTTP 429 + Retry-After header
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new DummyRateLimitedController())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
        mvc.perform(get("/test/rate-limit"))
                .andExpect(status().isTooManyRequests())
                .andExpect(header().string(HttpHeaders.RETRY_AFTER, "42"))
                .andExpect(jsonPath("$.code").value("AI_429"));
    }

    @Test
    @DisplayName("BE-07: RateLimitAspect falls back safely to local bucket when Redis ProxyManager fails or is null")
    void rateLimitAspect_whenRedisUnavailable_shouldFallbackToLocalBucket() throws Throwable {
        RateLimit annotation = RateLimitAspectAndEnvelopeTest.class
                .getDeclaredMethod("rateLimitedSampleMethod")
                .getAnnotation(RateLimit.class);

        when(proxyManager.builder()).thenThrow(new RuntimeException("Redis connection refused"));
        when(joinPoint.proceed()).thenReturn("FALLBACK_OK");

        RateLimitAspect aspect = new RateLimitAspect(proxyManager);

        // capacity=2 -> 1st and 2nd succeed, 3rd throws 429
        assertThat(aspect.enforceRateLimit(joinPoint, annotation)).isEqualTo("FALLBACK_OK");
        assertThat(aspect.enforceRateLimit(joinPoint, annotation)).isEqualTo("FALLBACK_OK");
        assertThatThrownBy(() -> aspect.enforceRateLimit(joinPoint, annotation))
                .isInstanceOf(RateLimitExceededException.class);
    }

    @Test
    @DisplayName("BE-07: DigitalArchiveController, FilmLabPublicController, LabOwnerController and ScanBatchUploadController return unified ApiResponse<T>")
    void allFourControllers_shouldReturnUnifiedApiResponseEnvelope() throws Exception {
        for (Class<?> controllerClass : List.of(
                DigitalArchiveController.class,
                FilmLabPublicController.class,
                LabOwnerController.class,
                ScanBatchUploadController.class
        )) {
            for (Method method : controllerClass.getDeclaredMethods()) {
                if (method.getReturnType().equals(ResponseEntity.class)) {
                    Type genericReturnType = method.getGenericReturnType();
                    assertThat(genericReturnType).isInstanceOf(ParameterizedType.class);
                    Type inner = ((ParameterizedType) genericReturnType).getActualTypeArguments()[0];
                    assertThat(inner)
                            .as("%s.%s must wrap response in ApiResponse<T>", controllerClass.getSimpleName(), method.getName())
                            .isInstanceOf(ParameterizedType.class);
                    assertThat(((ParameterizedType) inner).getRawType()).isEqualTo(ApiResponse.class);
                }
            }
        }

        // MockMvc check for FilmLabPublicController and ScanBatchUploadController
        FilmLabPublicService publicService = mock(FilmLabPublicService.class);
        ScanBatchUploadService scanBatchService = mock(ScanBatchUploadService.class);

        when(publicService.getLabDetails(anyString(), anyString())).thenReturn(LabDetailResponse.builder().build());

        MockMvc mvc = MockMvcBuilders.standaloneSetup(
                        new FilmLabPublicController(publicService),
                        new ScanBatchUploadController(scanBatchService)
                )
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();

        mvc.perform(get("/api/v1/labs/saigon-lab"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data").exists());

        mvc.perform(post("/api/v1/labs/{labId}/rolls/{rollId}/scan-batches/{batchId}/confirm",
                        UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID())
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @RestController
    static class DummyRateLimitedController {
        @GetMapping("/test/rate-limit")
        public ResponseEntity<ApiResponse<String>> triggerLimit() {
            throw new RateLimitExceededException(42L);
        }
    }
}
