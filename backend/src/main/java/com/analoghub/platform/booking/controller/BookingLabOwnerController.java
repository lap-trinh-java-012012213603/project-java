package com.analoghub.platform.booking.controller;

import com.analoghub.platform.booking.dto.CancelOrderRequest;
import com.analoghub.platform.booking.dto.LabOrderResponse;
import com.analoghub.platform.booking.service.LabOrderService;
import com.analoghub.platform.common.dto.ApiResponse;
import com.analoghub.platform.common.dto.PageResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/my-labs/{labId}/orders")
@PreAuthorize("@securityExpressions.isLabOwner(#labId)")
@RequiredArgsConstructor
public class BookingLabOwnerController {

    private final LabOrderService labOrderService;

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<LabOrderResponse>>> listLabOrders(
            @PathVariable UUID labId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String orderCode,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        PageResponse<LabOrderResponse> orders = labOrderService.getOrdersByLab(labId, status, orderCode, page, size);
        return ResponseEntity.ok(ApiResponse.success(orders));
    }

    @PostMapping("/{orderId}/confirm")
    public ResponseEntity<ApiResponse<LabOrderResponse>> confirmOrder(
            @PathVariable UUID labId,
            @PathVariable UUID orderId
    ) {
        LabOrderResponse response = labOrderService.confirmOrderByLab(labId, orderId);
        return ResponseEntity.ok(ApiResponse.success("Đã xác nhận tiếp nhận xử lý đơn hàng", response));
    }

    @PostMapping("/{orderId}/reject")
    public ResponseEntity<ApiResponse<LabOrderResponse>> rejectOrder(
            @PathVariable UUID labId,
            @PathVariable UUID orderId,
            @Valid @RequestBody CancelOrderRequest request
    ) {
        LabOrderResponse response = labOrderService.rejectOrderByLab(labId, orderId, request.reason());
        return ResponseEntity.ok(ApiResponse.success("Đã từ chối đơn hàng và hoàn trả công suất", response));
    }
}
