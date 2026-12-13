package com.analoghub.platform.booking.dto;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record LabOrderResponse(
        UUID id,
        String orderCode,
        UUID customerId,
        UUID labId,
        String status,
        String fulfillmentIn,
        String fulfillmentOut,
        String negativeHandlingPolicy,
        int totalRolls,
        BigDecimal subtotalVnd,
        BigDecimal deliveryFeeVnd,
        BigDecimal discountVnd,
        BigDecimal totalAmountVnd,
        UUID pickupDeliveryTaskId,
        UUID returnDeliveryTaskId,
        OffsetDateTime estimatedCompletionAt,
        OffsetDateTime paymentExpiresAt,
        OffsetDateTime createdAt,
        List<OrderItemDto> items
) {
    public LabOrderResponse(
            UUID id,
            String orderCode,
            UUID customerId,
            UUID labId,
            String status,
            String fulfillmentIn,
            String fulfillmentOut,
            String negativeHandlingPolicy,
            int totalRolls,
            BigDecimal subtotalVnd,
            BigDecimal deliveryFeeVnd,
            BigDecimal discountVnd,
            BigDecimal totalAmountVnd,
            OffsetDateTime estimatedCompletionAt,
            OffsetDateTime paymentExpiresAt,
            OffsetDateTime createdAt,
            List<OrderItemDto> items
    ) {
        this(
                id, orderCode, customerId, labId, status, fulfillmentIn, fulfillmentOut,
                negativeHandlingPolicy, totalRolls, subtotalVnd, deliveryFeeVnd, discountVnd,
                totalAmountVnd, null, null, estimatedCompletionAt, paymentExpiresAt, createdAt, items
        );
    }

    public record OrderItemDto(
            UUID id,
            UUID servicePackageId,
            UUID filmStockId,
            String packageNameSnapshot,
            String filmFormat,
            String processType,
            String scanResolution,
            int rollQuantity,
            BigDecimal unitPriceSnapshotVnd,
            int pushPullStops,
            String specialInstructions,
            Map<String, Object> printOptions,
            BigDecimal printFeeVnd
    ) {
        public OrderItemDto(
                UUID id,
                UUID servicePackageId,
                UUID filmStockId,
                String packageNameSnapshot,
                String filmFormat,
                String processType,
                String scanResolution,
                int rollQuantity,
                BigDecimal unitPriceSnapshotVnd,
                int pushPullStops,
                String specialInstructions
        ) {
            this(
                    id, servicePackageId, filmStockId, packageNameSnapshot, filmFormat,
                    processType, scanResolution, rollQuantity, unitPriceSnapshotVnd,
                    pushPullStops, specialInstructions, null, BigDecimal.ZERO
            );
        }
    }
}
