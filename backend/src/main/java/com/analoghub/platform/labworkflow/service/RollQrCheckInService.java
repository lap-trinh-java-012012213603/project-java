package com.analoghub.platform.labworkflow.service;

import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.exception.ResourceNotFoundException;
import com.analoghub.platform.common.spi.LabOrderCodeLookup;
import com.analoghub.platform.filmlab.facade.FilmLabFacade;
import com.analoghub.platform.labworkflow.domain.FilmRoll;
import com.analoghub.platform.labworkflow.domain.FilmRollStatusLog;
import com.analoghub.platform.labworkflow.dto.FilmRollResponse;
import com.analoghub.platform.labworkflow.dto.QrCheckInRequest;
import com.analoghub.platform.labworkflow.event.FilmRollStatusChangedEvent;
import com.analoghub.platform.labworkflow.repository.FilmRollRepository;
import com.analoghub.platform.labworkflow.repository.FilmRollStatusLogRepository;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

@Service
public class RollQrCheckInService {

    private static final String ORDER_QR_PREFIX = "ANALOGHUB:LAB_ORDER:";

    private final FilmRollRepository filmRollRepository;
    private final FilmRollStatusLogRepository statusLogRepository;
    private final FilmLabFacade filmLabFacade;
    private final ApplicationEventPublisher eventPublisher;
    private final @Nullable LabOrderCodeLookup labOrderCodeLookup;

    public RollQrCheckInService(
            FilmRollRepository filmRollRepository,
            FilmRollStatusLogRepository statusLogRepository,
            FilmLabFacade filmLabFacade,
            ApplicationEventPublisher eventPublisher
    ) {
        this(filmRollRepository, statusLogRepository, filmLabFacade, eventPublisher, null);
    }

    @Autowired
    public RollQrCheckInService(
            FilmRollRepository filmRollRepository,
            FilmRollStatusLogRepository statusLogRepository,
            FilmLabFacade filmLabFacade,
            ApplicationEventPublisher eventPublisher,
            @Nullable LabOrderCodeLookup labOrderCodeLookup
    ) {
        this.filmRollRepository = filmRollRepository;
        this.statusLogRepository = statusLogRepository;
        this.filmLabFacade = filmLabFacade;
        this.eventPublisher = eventPublisher;
        this.labOrderCodeLookup = labOrderCodeLookup;
    }

    @Transactional
    public FilmRollResponse checkInRollByQr(UUID labId, UUID operatorUserId, QrCheckInRequest request) {
        String rawInput = request.qrTokenOrRollCode().trim();
        String normalizedCode = stripOrderQrPrefix(rawInput);
        String hashedInput = sha256Hex(rawInput);

        FilmRoll roll = filmRollRepository.findByQrCheckinTokenHash(rawInput)
                .or(() -> filmRollRepository.findByQrCheckinTokenHash(hashedInput))
                .or(() -> filmRollRepository.findByRollCode(normalizedCode))
                .or(() -> filmRollRepository.findByRollCode(rawInput))
                .or(() -> resolveRollByOrderCode(labId, normalizedCode))
                .orElseThrow(() -> ResourceNotFoundException.roll(rawInput));

        if (!roll.getLabId().equals(labId)) {
            throw new BusinessException(ErrorCode.ACCESS_DENIED, "Cuộn film này không thuộc Lab của bạn");
        }
        if (!"AWAITING_CHECKIN".equals(roll.getStatus())) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Cuộn film đã được check-in hoặc đang ở trạng thái: " + roll.getStatus());
        }

        int turnaroundHours = filmLabFacade.getEstimatedTurnaroundHours(labId, roll.getProcessType());
        OffsetDateTime now = OffsetDateTime.now();
        OffsetDateTime slaDeadline = now.plusHours(turnaroundHours);

        String oldStatus = roll.getStatus();
        roll.setStatus("CHECKED_IN");
        roll.setCheckedInAt(now);
        roll.setSlaDeadlineAt(slaDeadline);
        FilmRoll saved = filmRollRepository.save(roll);

        FilmRollStatusLog statusLog = new FilmRollStatusLog();
        statusLog.setFilmRollId(saved.getId());
        statusLog.setLabId(labId);
        statusLog.setFromStatus(oldStatus);
        statusLog.setToStatus("CHECKED_IN");
        statusLog.setChangedByUserId(operatorUserId);
        statusLog.setNote(request.note() != null ? request.note() : "Quét mã QR Check-in thành công");
        statusLogRepository.save(statusLog);

        eventPublisher.publishEvent(new FilmRollStatusChangedEvent(
                saved.getId(),
                saved.getOrderId(),
                saved.getLabId(),
                saved.getCustomerId(),
                saved.getRollCode(),
                oldStatus,
                "CHECKED_IN",
                saved.getSlaDeadlineAt(),
                now
        ));

        return new FilmRollResponse(
                saved.getId(),
                saved.getOrderId(),
                saved.getOrderItemId(),
                saved.getLabId(),
                saved.getCustomerId(),
                saved.getRollCode(),
                saved.getFilmFormat(),
                saved.getProcessType(),
                saved.getScanResolution(),
                saved.getPushPullStops(),
                saved.getStatus(),
                Boolean.TRUE.equals(saved.getIsBlankRoll()),
                saved.getCheckedInAt(),
                saved.getSlaDeadlineAt(),
                Boolean.TRUE.equals(saved.getSlaBreachNotified()),
                saved.getCompletedAt()
        );
    }

    private Optional<FilmRoll> resolveRollByOrderCode(UUID labId, String normalizedCode) {
        if (labOrderCodeLookup == null || normalizedCode.isBlank()) {
            return Optional.empty();
        }
        Optional<UUID> orderIdOpt = labOrderCodeLookup.findOrderIdByLabIdAndOrderCode(labId, normalizedCode);
        if (orderIdOpt.isEmpty()) {
            return Optional.empty();
        }
        List<FilmRoll> orderRolls = filmRollRepository.findByOrderId(orderIdOpt.get()).stream()
                .filter(r -> labId.equals(r.getLabId()))
                .toList();
        if (orderRolls.isEmpty()) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_ERROR,
                    "Đơn hàng " + normalizedCode + " chưa thanh toán hoặc chưa có cuộn film chờ check-in"
            );
        }
        return Optional.of(orderRolls.stream()
                .filter(r -> "AWAITING_CHECKIN".equals(r.getStatus()))
                .findFirst()
                .orElseGet(orderRolls::getFirst));
    }

    private static String stripOrderQrPrefix(String rawInput) {
        if (rawInput.toUpperCase(Locale.ROOT).startsWith(ORDER_QR_PREFIX)) {
            return rawInput.substring(ORDER_QR_PREFIX.length()).trim();
        }
        return rawInput;
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(input.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            return input;
        }
    }
}