package com.analoghub.platform.common.ratelimit;

import com.analoghub.platform.common.config.RateLimitConfig.ProxyManagerHolder;
import com.analoghub.platform.common.exception.RateLimitExceededException;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import io.github.bucket4j.BucketConfiguration;
import io.github.bucket4j.ConfigurationBuilder;
import io.github.bucket4j.ConsumptionProbe;
import io.github.bucket4j.distributed.proxy.ProxyManager;
import io.github.bucket4j.local.LocalBucketBuilder;
import jakarta.servlet.http.HttpServletRequest;
import lombok.extern.slf4j.Slf4j;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.Duration;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

@Slf4j
@Aspect
@Component
public class RateLimitAspect {

    private final @Nullable ProxyManager<String> proxyManager;
    private final ConcurrentMap<String, Bucket> fallbackLocalBuckets = new ConcurrentHashMap<>();
    private final AtomicBoolean localFallbackWarned = new AtomicBoolean(false);

    @Value("${app.ai.rate-limit.requests-per-minute:10}")
    private long defaultRequestsPerMinute = 10L;

    @Value("${app.ai.rate-limit.requests-per-day:50}")
    private long defaultRequestsPerDay = 50L;

    public RateLimitAspect() {
        this((ProxyManager<String>) null);
    }

    public RateLimitAspect(@Nullable ProxyManager<String> proxyManager) {
        this.proxyManager = proxyManager;
    }

    @Autowired
    public RateLimitAspect(@Nullable ProxyManagerHolder holder) {
        this(holder != null ? holder.proxyManager() : null);
    }

    @Around("@annotation(rateLimit)")
    public Object enforceRateLimit(ProceedingJoinPoint joinPoint, RateLimit rateLimit) throws Throwable {
        long capacity = rateLimit.capacity() > 0 ? rateLimit.capacity() : defaultRequestsPerMinute;
        long windowSeconds = Math.max(1L, rateLimit.windowSeconds());
        String subjectKey = resolveSubjectKey(rateLimit.scope());
        String bucketKey = String.format("rl:%s:%s:%d:%d:%b",
                rateLimit.keyPrefix(), subjectKey, capacity, windowSeconds, rateLimit.enforceDailyQuota());

        ConsumptionProbe probe = tryConsume(bucketKey, capacity, windowSeconds, rateLimit.enforceDailyQuota());
        if (!probe.isConsumed()) {
            long retryAfterSeconds = Math.max(1L, TimeUnit.NANOSECONDS.toSeconds(probe.getNanosToWaitForRefill()));
            log.warn("[RateLimit] Limit exceeded for key={} retryAfter={}s", bucketKey, retryAfterSeconds);
            throw new RateLimitExceededException(retryAfterSeconds);
        }

        return joinPoint.proceed();
    }

    private ConsumptionProbe tryConsume(String bucketKey, long capacity, long windowSeconds, boolean enforceDailyQuota) {
        if (proxyManager != null) {
            try {
                BucketConfiguration configuration = buildBucketConfiguration(capacity, windowSeconds, enforceDailyQuota);
                Bucket distributedBucket = proxyManager.builder().build(bucketKey, () -> configuration);
                return distributedBucket.tryConsumeAndReturnRemaining(1);
            } catch (Exception ex) {
                log.warn("[RateLimit] Redis ProxyManager failed for key={} ({}). Falling back to local bucket.",
                        bucketKey, ex.getMessage());
            }
        } else if (localFallbackWarned.compareAndSet(false, true)) {
            log.warn("[RateLimit] Redis ProxyManager is not configured; using local in-memory bucket fallback.");
        }

        Bucket localBucket = fallbackLocalBuckets.computeIfAbsent(
                bucketKey,
                k -> createLocalBucket(capacity, windowSeconds, enforceDailyQuota)
        );
        return localBucket.tryConsumeAndReturnRemaining(1);
    }

    private BucketConfiguration buildBucketConfiguration(long capacity, long windowSeconds, boolean enforceDailyQuota) {
        ConfigurationBuilder builder = BucketConfiguration.builder()
                .addLimit(Bandwidth.builder()
                        .capacity(capacity)
                        .refillGreedy(capacity, Duration.ofSeconds(windowSeconds))
                        .build());

        if (enforceDailyQuota && defaultRequestsPerDay > 0) {
            builder.addLimit(Bandwidth.builder()
                    .capacity(defaultRequestsPerDay)
                    .refillGreedy(defaultRequestsPerDay, Duration.ofDays(1))
                    .build());
        }
        return builder.build();
    }

    private Bucket createLocalBucket(long capacity, long windowSeconds, boolean enforceDailyQuota) {
        LocalBucketBuilder builder = Bucket.builder()
                .addLimit(Bandwidth.builder()
                        .capacity(capacity)
                        .refillGreedy(capacity, Duration.ofSeconds(windowSeconds))
                        .build());

        if (enforceDailyQuota && defaultRequestsPerDay > 0) {
            builder.addLimit(Bandwidth.builder()
                    .capacity(defaultRequestsPerDay)
                    .refillGreedy(defaultRequestsPerDay, Duration.ofDays(1))
                    .build());
        }

        return builder.build();
    }

    private String resolveSubjectKey(RateLimitScope scope) {
        if (scope == RateLimitScope.GLOBAL) {
            return "global";
        }
        if (scope == RateLimitScope.USER) {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth != null && auth.isAuthenticated() && !(auth instanceof AnonymousAuthenticationToken)) {
                return "user:" + auth.getName();
            }
        }
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            HttpServletRequest request = attrs.getRequest();
            String forwarded = request.getHeader("X-Forwarded-For");
            if (forwarded != null && !forwarded.isBlank()) {
                return "ip:" + forwarded.split(",")[0].trim();
            }
            return "ip:" + request.getRemoteAddr();
        }
        return "anonymous";
    }
}
