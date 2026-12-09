package com.analoghub.platform.common.event;

import java.time.Instant;
import java.util.UUID;

/**
 * Shared read-only event contract in the Tier-0 {@code common} kernel implemented by
 * {@code ScanQualityAnalyzedEvent} in {@code aiassistant} so {@code labworkflow} can react to
 * Scan QC findings without introducing a cyclic dependency ({@code aiassistant -> digitalarchive -> labworkflow -> aiassistant}).
 */
public interface ScanQualityReport {

    UUID eventId();

    UUID archiveRollId();

    UUID archiveFrameId();

    UUID ownerUserId();

    UUID sourceLabId();

    int analyzedFramesCount();

    int stage2EscalatedFramesCount();

    double averageQualityScore();

    String overallQcStatus();

    boolean systematicScannerScratchDetected();

    Instant analyzedAt();
}
