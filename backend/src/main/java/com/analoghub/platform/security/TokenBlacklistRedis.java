package com.analoghub.platform.security;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * Redis-backed JWT Access Token blacklist store ({@code auth:blacklist:{jti}})
 * and user-wide revocation watermark ({@code auth:user_revoked_after:{userId}}).
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class TokenBlacklistRedis {

    public static final String BLACKLIST_KEY_PREFIX = "auth:blacklist:";
    public static final String USER_REVOKED_AFTER_KEY_PREFIX = "auth:user_revoked_after:";
    private static final Duration DEFAULT_USER_REVOKED_AFTER_TTL = Duration.ofMinutes(15);
    private static final String DEFAULT_REVOKED_VALUE = "revoked";

    private final StringRedisTemplate stringRedisTemplate;

    public void blacklistToken(String jti, Duration remainingTtl) {
        blacklistToken(jti, remainingTtl, DEFAULT_REVOKED_VALUE);
    }

    public void blacklistToken(String jti, Instant expiresAt) {
        if (expiresAt == null) {
            return;
        }
        Duration remainingTtl = Duration.between(Instant.now(), expiresAt);
        blacklistToken(jti, remainingTtl, DEFAULT_REVOKED_VALUE);
    }

    public void blacklistToken(String jti, Duration remainingTtl, String reason) {
        if (jti == null || jti.isBlank() || remainingTtl == null || remainingTtl.isNegative() || remainingTtl.isZero()) {
            return;
        }
        String key = buildKey(jti);
        String value = (reason == null || reason.isBlank()) ? DEFAULT_REVOKED_VALUE : reason.trim();
        ValueOperations<String, String> ops = stringRedisTemplate.opsForValue();
        if (ops != null) {
            ops.set(key, value, remainingTtl);
        }
        log.debug("[TokenBlacklist] Blacklisted jti={} ttlSeconds={}", jti, remainingTtl.toSeconds());
    }

    public boolean isBlacklisted(String jti) {
        if (jti == null || jti.isBlank()) {
            return false;
        }
        String key = buildKey(jti);
        return Boolean.TRUE.equals(stringRedisTemplate.hasKey(key));
    }

    public void removeFromBlacklist(String jti) {
        if (jti == null || jti.isBlank()) {
            return;
        }
        stringRedisTemplate.delete(buildKey(jti));
    }

    /**
     * Writes {@code auth:user_revoked_after:{userId}} so any JWT issued prior to {@code revokedAt} is rejected.
     */
    public void recordUserRevokedAfter(UUID userId, Instant revokedAt) {
        recordUserRevokedAfter(userId, revokedAt, DEFAULT_USER_REVOKED_AFTER_TTL);
    }

    public void recordUserRevokedAfter(UUID userId, Instant revokedAt, Duration ttl) {
        if (userId == null || revokedAt == null || stringRedisTemplate == null) {
            return;
        }
        Duration effectiveTtl = (ttl == null || ttl.isNegative() || ttl.isZero())
                ? DEFAULT_USER_REVOKED_AFTER_TTL
                : ttl;
        try {
            ValueOperations<String, String> ops = stringRedisTemplate.opsForValue();
            if (ops != null) {
                ops.set(buildUserRevokedAfterKey(userId), String.valueOf(revokedAt.toEpochMilli()), effectiveTtl);
            }
        } catch (Exception ex) {
            log.warn("[TokenBlacklist] Failed to write user_revoked_after for userId={}: {}", userId, ex.getMessage());
        }
    }

    /**
     * Checks whether the JWT for {@code userId} with claim {@code iat = tokenIssuedAt} was issued before
     * the timestamp stored in {@code auth:user_revoked_after:{userId}}.
     */
    public boolean isTokenRevokedForUser(UUID userId, Instant tokenIssuedAt) {
        if (userId == null || stringRedisTemplate == null) {
            return false;
        }
        try {
            ValueOperations<String, String> ops = stringRedisTemplate.opsForValue();
            if (ops == null) {
                return false;
            }
            String rawValue = ops.get(buildUserRevokedAfterKey(userId));
            if (rawValue == null || rawValue.isBlank()) {
                return false;
            }
            Instant revokedAfter = parseRevokedTimestamp(rawValue.trim());
            if (revokedAfter == null) {
                return false;
            }
            if (tokenIssuedAt == null) {
                return true;
            }
            return tokenIssuedAt.isBefore(revokedAfter);
        } catch (Exception ex) {
            log.warn("[TokenBlacklist] Failed to read user_revoked_after for userId={}: {}", userId, ex.getMessage());
            return false;
        }
    }

    private static Instant parseRevokedTimestamp(String raw) {
        try {
            long numeric = Long.parseLong(raw);
            // Distinguish epoch milliseconds (>= 10^12) vs epoch seconds
            return numeric >= 1_000_000_000_000L
                    ? Instant.ofEpochMilli(numeric)
                    : Instant.ofEpochSecond(numeric);
        } catch (NumberFormatException ignored) {
            try {
                return Instant.parse(raw);
            } catch (Exception ex) {
                return null;
            }
        }
    }

    public static String buildKey(String jti) {
        return BLACKLIST_KEY_PREFIX + jti.trim();
    }

    public static String buildUserRevokedAfterKey(UUID userId) {
        return USER_REVOKED_AFTER_KEY_PREFIX + userId;
    }
}
