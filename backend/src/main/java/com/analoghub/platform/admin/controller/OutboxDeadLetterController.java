package com.analoghub.platform.admin.controller;

import com.analoghub.platform.admin.audit.AdminAudited;
import com.analoghub.platform.common.dto.ApiResponse;
import com.analoghub.platform.common.dto.PageResponse;
import com.analoghub.platform.common.outbox.OutboxDeadLetterDto;
import com.analoghub.platform.common.outbox.OutboxDeadLetterService;
import com.analoghub.platform.common.ratelimit.RateLimit;
import com.analoghub.platform.common.ratelimit.RateLimitScope;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@Validated
@RestController
@RequestMapping("/api/v1/admin/outbox/dead-letters")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class OutboxDeadLetterController {

    private final OutboxDeadLetterService outboxDeadLetterService;

    @GetMapping
    @RateLimit(keyPrefix = "adm:outbox:dlq:list", capacity = 60, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<PageResponse<OutboxDeadLetterDto>>> listDeadLetters(
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "page", defaultValue = "0") @Min(0) int page,
            @RequestParam(value = "size", defaultValue = "20") @Min(1) @Max(100) int size
    ) {
        PageResponse<OutboxDeadLetterDto> data = outboxDeadLetterService.listDeadLetters(status, page, size);
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách sự kiện Outbox lỗi (DLQ) thành công.", data));
    }

    @PostMapping("/{id}/replay")
    @AdminAudited(actionType = "REPLAY_OUTBOX_DEAD_LETTER", targetEntity = "OUTBOX_DEAD_LETTER", targetIdParam = "deadLetterId")
    @RateLimit(keyPrefix = "adm:outbox:dlq:replay", capacity = 30, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<OutboxDeadLetterDto>> replayDeadLetter(
            @PathVariable("id") UUID deadLetterId
    ) {
        OutboxDeadLetterDto replayed = outboxDeadLetterService.replayDeadLetter(deadLetterId);
        return ResponseEntity.ok(ApiResponse.success("Đã kích hoạt phát lại sự kiện Outbox thành công.", replayed));
    }
}
