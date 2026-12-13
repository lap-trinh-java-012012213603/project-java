package com.analoghub.platform.common.health;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.Status;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.GetObjectRequest;
import software.amazon.awssdk.services.s3.model.GetObjectResponse;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BackupHealthIndicatorTest {

    @Mock
    private S3Client s3Client;

    private final ObjectMapper objectMapper = new ObjectMapper();

    @Test
    @DisplayName("BE-11: BackupHealthIndicator reports UP when latest backup is < 36h old and caches result for 15 minutes")
    void health_whenFreshSuccessfulBackup_shouldReportUpAndUseCache() {
        Instant now = Instant.parse("2026-12-09T10:00:00Z");
        Clock fixedClock = Clock.fixed(now, ZoneOffset.UTC);

        String json = """
                {
                  "timestamp": "2026-12-09T02:00:00Z",
                  "status": "SUCCESS",
                  "database": "analoghub",
                  "dumpFile": "postgres/2026-12-09/analoghub-2026-12-09_020000.dump",
                  "dumpSizeBytes": 4194304,
                  "sha256": "abc123def456"
                }
                """;
        ResponseBytes<GetObjectResponse> responseBytes = ResponseBytes.fromByteArray(
                GetObjectResponse.builder().build(),
                json.getBytes(StandardCharsets.UTF_8)
        );
        when(s3Client.getObjectAsBytes(any(GetObjectRequest.class))).thenReturn(responseBytes);

        BackupHealthIndicator indicator = new BackupHealthIndicator(
                s3Client, objectMapper, "analoghub-backups", "meta/last-backup.json", 36L, 15L, fixedClock
        );

        Health first = indicator.health();
        Health second = indicator.health();

        assertThat(first.getStatus()).isEqualTo(Status.UP);
        assertThat(first.getDetails())
                .containsEntry("lastBackupStatus", "SUCCESS")
                .containsEntry("ageHours", 8L)
                .containsEntry("sha256", "abc123def456");
        assertThat(second.getStatus()).isEqualTo(Status.UP);

        // Cached within 15-minute window -> S3 called exactly once
        verify(s3Client, times(1)).getObjectAsBytes(any(GetObjectRequest.class));
    }

    @Test
    @DisplayName("BE-11: BackupHealthIndicator reports DOWN when backup is older than 36h, FAILED, or missing")
    void health_whenStaleFailedOrMissing_shouldReportDown() {
        Instant now = Instant.parse("2026-12-09T10:00:00Z");
        Clock fixedClock = Clock.fixed(now, ZoneOffset.UTC);

        // 1. Stale (> 36h)
        String staleJson = """
                {
                  "timestamp": "2026-12-07T10:00:00Z",
                  "status": "SUCCESS",
                  "dumpFile": "postgres/2026-12-07/analoghub.dump"
                }
                """;
        when(s3Client.getObjectAsBytes(any(GetObjectRequest.class))).thenReturn(
                ResponseBytes.fromByteArray(GetObjectResponse.builder().build(), staleJson.getBytes(StandardCharsets.UTF_8))
        );
        BackupHealthIndicator staleIndicator = new BackupHealthIndicator(
                s3Client, objectMapper, "analoghub-backups", "meta/last-backup.json", 36L, 0L, fixedClock
        );
        Health staleHealth = staleIndicator.health();
        assertThat(staleHealth.getStatus()).isEqualTo(Status.DOWN);
        assertThat(staleHealth.getDetails().get("reason").toString()).contains("stale");

        // 2. Failed status
        String failedJson = """
                {
                  "timestamp": "2026-12-09T09:00:00Z",
                  "status": "FAILED"
                }
                """;
        when(s3Client.getObjectAsBytes(any(GetObjectRequest.class))).thenReturn(
                ResponseBytes.fromByteArray(GetObjectResponse.builder().build(), failedJson.getBytes(StandardCharsets.UTF_8))
        );
        Health failedHealth = staleIndicator.health();
        assertThat(failedHealth.getStatus()).isEqualTo(Status.DOWN);
        assertThat(failedHealth.getDetails().get("reason").toString()).contains("FAILED");

        // 3. Missing last-backup.json
        when(s3Client.getObjectAsBytes(any(GetObjectRequest.class)))
                .thenThrow(NoSuchKeyException.builder().message("not found").build());
        Health missingHealth = staleIndicator.health();
        assertThat(missingHealth.getStatus()).isEqualTo(Status.DOWN);
        assertThat(missingHealth.getDetails().get("reason").toString()).contains("not found");
    }

    @Test
    @DisplayName("BE-11: All backup/recovery scripts and deployment runbook exist in repository")
    void opsScriptsAndRunbook_shouldExist() {
        Path repoRoot = Path.of("..").toAbsolutePath().normalize();
        assertThat(Files.exists(repoRoot.resolve("scripts/ops/backup-all.sh"))).isTrue();
        assertThat(Files.exists(repoRoot.resolve("scripts/ops/restore-postgres.sh"))).isTrue();
        assertThat(Files.exists(repoRoot.resolve("scripts/ops/restore-postgres.ps1"))).isTrue();
        assertThat(Files.exists(repoRoot.resolve("scripts/ops/restore-minio.sh"))).isTrue();
        assertThat(Files.exists(repoRoot.resolve("scripts/ops/restore-minio.ps1"))).isTrue();
        assertThat(Files.exists(repoRoot.resolve("docs/deployment/04-backup-and-recovery.md"))).isTrue();
    }
}
