package com.analoghub.platform.common.health;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.health.autoconfigure.contributor.ConditionalOnEnabledHealthIndicator;
import org.springframework.boot.health.contributor.AbstractHealthIndicator;
import org.springframework.boot.health.contributor.Health;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Spring Boot Actuator {@link AbstractHealthIndicator} monitoring automated PostgreSQL + MinIO backup freshness.
 * Reads {@code meta/last-backup.json} from the configured backup bucket (cached for 15 minutes by default):
 * reports {@code UP} when the latest successful backup is &lt; 36 hours old, and {@code DOWN} otherwise.
 * Disabled by default in {@code dev}, enabled in {@code prod}.
 */
@Slf4j
@Component("backup")
@ConditionalOnEnabledHealthIndicator("backup")
public class BackupHealthIndicator extends AbstractHealthIndicator {

    public static final String DEFAULT_BACKUP_BUCKET = "analoghub-backups";
    public static final String DEFAULT_STATUS_KEY = "meta/last-backup.json";
    public static final long DEFAULT_MAX_AGE_HOURS = 36L;
    public static final long DEFAULT_CACHE_MINUTES = 15L;

    private record CachedEvaluation(
            Instant evaluatedAt,
            boolean healthy,
            Map<String, Object> details
    ) {}

    private final S3Client s3Client;
    private final ObjectMapper objectMapper;
    private final String backupBucketName;
    private final String statusObjectKey;
    private final long maxAgeHours;
    private final Duration cacheTtl;
    private final Clock clock;

    private volatile CachedEvaluation cachedEvaluation;

    @Autowired
    public BackupHealthIndicator(
            S3Client s3Client,
            ObjectMapper objectMapper,
            @Value("${app.backup.bucket-name:" + DEFAULT_BACKUP_BUCKET + "}") String backupBucketName,
            @Value("${app.backup.status-key:" + DEFAULT_STATUS_KEY + "}") String statusObjectKey,
            @Value("${app.backup.max-age-hours:" + DEFAULT_MAX_AGE_HOURS + "}") long maxAgeHours,
            @Value("${app.backup.health-cache-minutes:" + DEFAULT_CACHE_MINUTES + "}") long cacheMinutes
    ) {
        this(s3Client, objectMapper, backupBucketName, statusObjectKey, maxAgeHours, cacheMinutes, Clock.systemUTC());
    }

    public BackupHealthIndicator(
            S3Client s3Client,
            ObjectMapper objectMapper,
            String backupBucketName,
            String statusObjectKey,
            long maxAgeHours,
            long cacheMinutes,
            Clock clock
    ) {
        super("Automated backup health check failed");
        this.s3Client = s3Client;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
        this.backupBucketName = StringUtils.hasText(backupBucketName) ? backupBucketName.trim() : DEFAULT_BACKUP_BUCKET;
        this.statusObjectKey = StringUtils.hasText(statusObjectKey) ? statusObjectKey.trim() : DEFAULT_STATUS_KEY;
        this.maxAgeHours = maxAgeHours > 0 ? maxAgeHours : DEFAULT_MAX_AGE_HOURS;
        this.cacheTtl = Duration.ofMinutes(Math.max(0L, cacheMinutes));
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    @Override
    protected void doHealthCheck(Health.Builder builder) {
        Instant now = clock.instant();
        CachedEvaluation current = this.cachedEvaluation;
        if (current != null && !cacheTtl.isZero()
                && Duration.between(current.evaluatedAt(), now).compareTo(cacheTtl) < 0) {
            applyEvaluation(builder, current);
            return;
        }

        CachedEvaluation fresh = evaluateFromStorage(now);
        this.cachedEvaluation = fresh;
        applyEvaluation(builder, fresh);
    }

    private CachedEvaluation evaluateFromStorage(Instant now) {
        Map<String, Object> details = new LinkedHashMap<>();
        details.put("bucket", backupBucketName);
        details.put("statusKey", statusObjectKey);
        details.put("maxAgeHours", maxAgeHours);

        try {
            ResponseBytes<GetObjectResponse> bytes = s3Client.getObjectAsBytes(
                    GetObjectRequest.builder()
                            .bucket(backupBucketName)
                            .key(statusObjectKey)
                            .build()
            );
            String json = bytes.asString(StandardCharsets.UTF_8);
            JsonNode root = objectMapper.readTree(json);

            String status = root.path("status").asText("UNKNOWN");
            String timestampRaw = root.path("timestamp").asText("");
            String dumpFile = root.path("dumpFile").asText("");
            long dumpSizeBytes = root.path("dumpSizeBytes").asLong(0L);
            String sha256 = root.path("sha256").asText("");

            details.put("lastBackupStatus", status);
            if (StringUtils.hasText(dumpFile)) {
                details.put("dumpFile", dumpFile);
            }
            if (dumpSizeBytes > 0) {
                details.put("dumpSizeBytes", dumpSizeBytes);
            }
            if (StringUtils.hasText(sha256)) {
                details.put("sha256", sha256);
            }

            if (!"SUCCESS".equalsIgnoreCase(status)) {
                details.put("reason", "Latest backup reported non-SUCCESS status: " + status);
                return new CachedEvaluation(now, false, details);
            }

            if (!StringUtils.hasText(timestampRaw)) {
                details.put("reason", "Missing timestamp field in last-backup.json");
                return new CachedEvaluation(now, false, details);
            }

            Instant backupTime = Instant.parse(timestampRaw.trim());
            long ageHours = Math.max(0L, Duration.between(backupTime, now).toHours());
            details.put("lastBackupAt", backupTime.toString());
            details.put("ageHours", ageHours);

            if (ageHours >= maxAgeHours) {
                details.put("reason", String.format("Backup is stale (%dh >= %dh threshold)", ageHours, maxAgeHours));
                return new CachedEvaluation(now, false, details);
            }

            return new CachedEvaluation(now, true, details);
        } catch (NoSuchKeyException ex) {
            details.put("reason", "Backup status metadata not found in storage (" + statusObjectKey + ")");
            return new CachedEvaluation(now, false, details);
        } catch (Exception ex) {
            log.warn("[BackupHealthIndicator] Failed to read backup metadata from {}/{}: {}",
                    backupBucketName, statusObjectKey, ex.getMessage());
            details.put("reason", "Failed to read backup metadata: " + ex.getMessage());
            return new CachedEvaluation(now, false, details);
        }
    }

    private static void applyEvaluation(Health.Builder builder, CachedEvaluation evaluation) {
        if (evaluation.healthy()) {
            builder.up().withDetails(evaluation.details());
        } else {
            builder.down().withDetails(evaluation.details());
        }
    }
}
