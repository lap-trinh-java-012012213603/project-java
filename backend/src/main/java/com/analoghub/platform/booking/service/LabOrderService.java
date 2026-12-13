package com.analoghub.platform.booking.service;

import com.analoghub.platform.booking.domain.LabOrder;
import com.analoghub.platform.booking.domain.LabOrderItem;
import com.analoghub.platform.booking.dto.CreateLabOrderRequest;
import com.analoghub.platform.booking.dto.LabOrderResponse;
import com.analoghub.platform.booking.event.BookingCreatedEvent;
import com.analoghub.platform.booking.event.LabOrderCreatedEvent;
import com.analoghub.platform.booking.repository.LabOrderItemRepository;
import com.analoghub.platform.booking.repository.LabOrderRepository;
import com.analoghub.platform.common.dto.PageResponse;
import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.exception.OrderException;
import com.analoghub.platform.common.exception.ResourceNotFoundException;
import com.analoghub.platform.filmlab.facade.FilmLabFacade;
import com.analoghub.platform.payment.facade.PaymentFacade;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class LabOrderService {

    public static final BigDecimal PRINT_BASE_10X15_VND = BigDecimal.valueOf(120_000);
    public static final BigDecimal PRINT_BASE_13X18_VND = BigDecimal.valueOf(180_000);
    public static final BigDecimal PRINT_FINISH_MATTE_SURCHARGE_VND = BigDecimal.valueOf(15_000);

    private final LabOrderRepository labOrderRepository;
    private final LabOrderItemRepository labOrderItemRepository;
    private final FilmLabFacade filmLabFacade;
    private final ApplicationEventPublisher eventPublisher;
    private final PaymentFacade paymentFacade;

    @Transactional
    public LabOrderResponse createOrder(UUID customerId, CreateLabOrderRequest request) {
        if (request.items() == null || request.items().isEmpty()) {
            throw OrderException.emptyRolls();
        }

        int totalRolls = 0;
        BigDecimal subtotalVnd = BigDecimal.ZERO;
        int maxTurnaroundHours = 24;

        String orderCode = "ORD-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().substring(0, 4).toUpperCase();
        Instant now = Instant.now();
        Instant paymentExpiresAt = now.plusSeconds(15 * 60);

        LabOrder order = new LabOrder();
        order.setOrderCode(orderCode);
        order.setCustomerId(customerId);
        order.setLabId(request.labId());
        order.setStatus("PENDING_PAYMENT");
        order.setFulfillmentIn(request.fulfillmentIn());
        order.setFulfillmentOut(request.fulfillmentOut());
        order.setNegativeHandlingPolicy(
                request.negativeHandlingPolicy() != null ? request.negativeHandlingPolicy() : "HOLD_30_DAYS"
        );
        order.setPaymentExpiresAt(paymentExpiresAt);

        List<LabOrderItem> itemsToSave = new ArrayList<>();

        for (CreateLabOrderRequest.OrderItemRequest itemReq : request.items()) {
            FilmLabFacade.ServicePackageInfo pkg = filmLabFacade.getServicePackageInfo(itemReq.servicePackageId());

            if (!pkg.labId().equals(request.labId())) {
                throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Gói dịch vụ không thuộc Lab đã chọn");
            }

            filmLabFacade.reserveCapacity(request.labId(), pkg.processType(), itemReq.rollQuantity());

            int estHours = filmLabFacade.getEstimatedTurnaroundHours(request.labId(), pkg.processType());
            maxTurnaroundHours = Math.max(maxTurnaroundHours, estHours);

            totalRolls += itemReq.rollQuantity();
            BigDecimal baseLineTotal = pkg.unitPriceVnd().multiply(BigDecimal.valueOf(itemReq.rollQuantity()));
            ResolvedPrintOptions resolvedPrint = resolvePrintOptions(itemReq.printOptions(), itemReq.rollQuantity());
            BigDecimal lineTotal = baseLineTotal.add(resolvedPrint.printFeeVnd());
            subtotalVnd = subtotalVnd.add(lineTotal);

            LabOrderItem orderItem = new LabOrderItem();
            orderItem.setServicePackageId(pkg.id());
            orderItem.setFilmStockId(itemReq.filmStockId());
            orderItem.setPackageNameSnapshot(pkg.name());
            orderItem.setFilmFormat(pkg.filmFormat());
            orderItem.setProcessType(pkg.processType());
            orderItem.setScanResolution(pkg.scanResolution() != null ? pkg.scanResolution() : "NONE");
            orderItem.setRollQuantity(itemReq.rollQuantity());
            orderItem.setUnitPriceSnapshotVnd(pkg.unitPriceVnd());
            orderItem.setPushPullStops(itemReq.pushPullStops());
            orderItem.setSpecialInstructions(itemReq.specialInstructions());
            orderItem.setPrintOptions(resolvedPrint.normalizedOptions());
            orderItem.setPrintFeeVnd(resolvedPrint.printFeeVnd());
            itemsToSave.add(orderItem);
        }

        BigDecimal deliveryFee = "PICKUP_DELIVERY".equals(request.fulfillmentIn())
                || "RETURN_DELIVERY_NEGATIVE".equals(request.fulfillmentOut())
                ? BigDecimal.valueOf(30000) : BigDecimal.ZERO;

        order.setTotalRolls(totalRolls);
        order.setSubtotalVnd(subtotalVnd);
        order.setDeliveryFeeVnd(deliveryFee);
        order.setDiscountVnd(BigDecimal.ZERO);
        order.setTotalAmountVnd(subtotalVnd.add(deliveryFee));
        order.setEstimatedCompletionAt(now.plusSeconds(maxTurnaroundHours * 3600L));

        LabOrder savedOrder = labOrderRepository.save(order);

        for (LabOrderItem item : itemsToSave) {
            item.setOrderId(savedOrder.getId());
        }
        List<LabOrderItem> savedItems = labOrderItemRepository.saveAll(itemsToSave);

        eventPublisher.publishEvent(new LabOrderCreatedEvent(
                savedOrder.getId(),
                savedOrder.getOrderCode(),
                savedOrder.getCustomerId(),
                savedOrder.getLabId(),
                savedOrder.getTotalRolls(),
                savedOrder.getTotalAmountVnd(),
                now.atOffset(ZoneOffset.UTC)
        ));
        eventPublisher.publishEvent(new BookingCreatedEvent(
                savedOrder.getId(),
                savedOrder.getLabId()
        ));

        return mapToResponse(savedOrder, savedItems);
    }

    @Transactional
    public LabOrderResponse cancelOrderByCustomer(UUID customerId, UUID orderId, String reason) {
        LabOrder order = labOrderRepository.findById(orderId)
                .orElseThrow(() -> ResourceNotFoundException.order(orderId));

        if (!order.getCustomerId().equals(customerId)) {
            throw new BusinessException(ErrorCode.ACCESS_DENIED, "Bạn không có quyền thao tác trên đơn hàng này");
        }
        if (!"PENDING_PAYMENT".equals(order.getStatus()) && !"PAID_WAITING_FILM".equals(order.getStatus())) {
            throw OrderException.cannotCancel(order.getStatus());
        }

        boolean wasPaid = "PAID_WAITING_FILM".equals(order.getStatus());
        order.setStatus("CANCELLED");
        LabOrder saved = labOrderRepository.save(order);

        List<LabOrderItem> items = labOrderItemRepository.findByOrderId(orderId);
        items.forEach(item -> filmLabFacade.releaseCapacity(order.getLabId(), item.getProcessType(), item.getRollQuantity()));

        if (wasPaid) {
            paymentFacade.refundEscrow(orderId, "LAB_ORDER", reason != null ? reason : "CUSTOMER_CANCEL");
        }
        return mapToResponse(saved, items);
    }

    @Transactional
    public LabOrderResponse rejectOrderByLab(UUID labId, UUID orderId, String reason) {
        LabOrder order = labOrderRepository.findById(orderId)
                .orElseThrow(() -> ResourceNotFoundException.order(orderId));

        if (!order.getLabId().equals(labId)) {
            throw new BusinessException(ErrorCode.ACCESS_DENIED, "Đơn hàng không thuộc quyền quản lý của Lab");
        }
        if (!"PENDING_PAYMENT".equals(order.getStatus()) && !"PAID_WAITING_FILM".equals(order.getStatus())) {
            throw new BusinessException(ErrorCode.ORDER_CANNOT_BE_CANCELLED, "Không thể từ chối đơn hàng ở trạng thái hiện tại");
        }

        boolean wasPaid = "PAID_WAITING_FILM".equals(order.getStatus());
        order.setStatus("CANCELLED");
        LabOrder saved = labOrderRepository.save(order);

        List<LabOrderItem> items = labOrderItemRepository.findByOrderId(orderId);
        items.forEach(item -> filmLabFacade.releaseCapacity(order.getLabId(), item.getProcessType(), item.getRollQuantity()));

        if (wasPaid) {
            paymentFacade.refundEscrow(orderId, "LAB_ORDER", reason != null ? reason : "LAB_REJECT");
        }
        return mapToResponse(saved, items);
    }

    @Transactional(readOnly = true)
    public PageResponse<LabOrderResponse> getOrdersByLab(
            UUID labId,
            String status,
            String orderCode,
            int page,
            int size
    ) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        String normalizedStatus = (status != null && !status.isBlank()) ? status.trim().toUpperCase() : null;
        String normalizedCode = (orderCode != null && !orderCode.isBlank()) ? orderCode.trim() : null;

        Page<LabOrder> resultPage = labOrderRepository.searchLabOrders(
                labId,
                normalizedStatus,
                normalizedCode,
                PageRequest.of(safePage, safeSize)
        );
        List<LabOrderResponse> items = resultPage.getContent().stream()
                .map(order -> mapToResponse(order, labOrderItemRepository.findByOrderId(order.getId())))
                .toList();

        return PageResponse.from(
                items,
                resultPage.getNumber(),
                resultPage.getSize(),
                (int) resultPage.getTotalElements(),
                resultPage.getTotalPages()
        );
    }

    @Transactional
    public LabOrderResponse confirmOrderByLab(UUID labId, UUID orderId) {
        LabOrder order = labOrderRepository.findById(orderId)
                .orElseThrow(() -> ResourceNotFoundException.order(orderId));

        if (!order.getLabId().equals(labId)) {
            throw new BusinessException(ErrorCode.ACCESS_DENIED, "Đơn hàng không thuộc quyền quản lý của Lab");
        }

        if (!"PAID_WAITING_FILM".equals(order.getStatus()) && !"IN_DELIVERY_TO_LAB".equals(order.getStatus())) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_ERROR,
                    "Chỉ có thể xác nhận nhận xử lý đơn hàng ở trạng thái PAID_WAITING_FILM hoặc IN_DELIVERY_TO_LAB (hiện tại: " + order.getStatus() + ")"
            );
        }

        order.setStatus("IN_LAB_PROCESSING");
        LabOrder saved = labOrderRepository.save(order);
        List<LabOrderItem> items = labOrderItemRepository.findByOrderId(orderId);
        return mapToResponse(saved, items);
    }

    @Transactional(readOnly = true)
    public List<LabOrderResponse> getOrdersByCustomer(UUID customerId) {
        List<LabOrder> orders = labOrderRepository.findByCustomerIdOrderByCreatedAtDesc(customerId);
        return orders.stream()
                .map(order -> mapToResponse(order, labOrderItemRepository.findByOrderId(order.getId())))
                .toList();
    }

    @Transactional(readOnly = true)
    public LabOrderResponse getOrderById(UUID orderId) {
        LabOrder order = labOrderRepository.findById(orderId)
                .orElseThrow(() -> ResourceNotFoundException.order(orderId));
        List<LabOrderItem> items = labOrderItemRepository.findByOrderId(orderId);
        return mapToResponse(order, items);
    }

    @Transactional
    public void transitionOrderStatus(UUID orderId, String newStatus) {
        LabOrder order = labOrderRepository.findById(orderId)
                .orElseThrow(() -> ResourceNotFoundException.order(orderId));
        order.setStatus(newStatus);
        labOrderRepository.save(order);
    }

    private record ResolvedPrintOptions(
            Map<String, Object> normalizedOptions,
            BigDecimal printFeeVnd
    ) {}

    private ResolvedPrintOptions resolvePrintOptions(
            CreateLabOrderRequest.PrintOptionsRequest req,
            int rollQuantity
    ) {
        if (req == null || !req.enabled()) {
            return new ResolvedPrintOptions(null, BigDecimal.ZERO);
        }

        String paperSize = (req.paperSize() == null || req.paperSize().isBlank())
                ? "10x15"
                : req.paperSize().trim().toLowerCase(Locale.ROOT);
        BigDecimal basePerCopyPerRoll = switch (paperSize) {
            case "10x15" -> PRINT_BASE_10X15_VND;
            case "13x18" -> PRINT_BASE_13X18_VND;
            default -> throw new BusinessException(
                    ErrorCode.VALIDATION_ERROR,
                    "Khổ giấy in ảnh không hợp lệ (chỉ hỗ trợ 10x15 hoặc 13x18): " + req.paperSize()
            );
        };

        String finish = (req.finish() == null || req.finish().isBlank())
                ? "GLOSSY"
                : req.finish().trim().toUpperCase(Locale.ROOT);
        BigDecimal finishSurcharge = switch (finish) {
            case "GLOSSY" -> BigDecimal.ZERO;
            case "MATTE" -> PRINT_FINISH_MATTE_SURCHARGE_VND;
            default -> throw new BusinessException(
                    ErrorCode.VALIDATION_ERROR,
                    "Bề mặt giấy in ảnh không hợp lệ (chỉ hỗ trợ MATTE hoặc GLOSSY): " + req.finish()
            );
        };

        int copies = req.copies() != null ? req.copies() : 1;
        if (copies < 1 || copies > 20) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_ERROR,
                    "Số bản in ảnh (copies) phải nằm trong khoảng 1 đến 20"
            );
        }

        BigDecimal unitPrintPerRoll = basePerCopyPerRoll.add(finishSurcharge);
        BigDecimal totalPrintFee = unitPrintPerRoll
                .multiply(BigDecimal.valueOf(copies))
                .multiply(BigDecimal.valueOf(rollQuantity));

        Map<String, Object> normalized = new LinkedHashMap<>();
        normalized.put("enabled", true);
        normalized.put("paperSize", paperSize);
        normalized.put("finish", finish);
        normalized.put("copies", copies);
        normalized.put("unitPrintFeePerRollVnd", unitPrintPerRoll);

        return new ResolvedPrintOptions(normalized, totalPrintFee);
    }

    private LabOrderResponse mapToResponse(LabOrder order, List<LabOrderItem> items) {
        List<LabOrderResponse.OrderItemDto> itemDtos = items.stream().map(i -> new LabOrderResponse.OrderItemDto(
                i.getId(),
                i.getServicePackageId(),
                i.getFilmStockId(),
                i.getPackageNameSnapshot(),
                i.getFilmFormat(),
                i.getProcessType(),
                i.getScanResolution(),
                i.getRollQuantity(),
                i.getUnitPriceSnapshotVnd(),
                i.getPushPullStops(),
                i.getSpecialInstructions(),
                i.getPrintOptions(),
                i.getPrintFeeVnd() != null ? i.getPrintFeeVnd() : BigDecimal.ZERO
        )).toList();

        return new LabOrderResponse(
                order.getId(),
                order.getOrderCode(),
                order.getCustomerId(),
                order.getLabId(),
                order.getStatus(),
                order.getFulfillmentIn(),
                order.getFulfillmentOut(),
                order.getNegativeHandlingPolicy(),
                order.getTotalRolls(),
                order.getSubtotalVnd(),
                order.getDeliveryFeeVnd(),
                order.getDiscountVnd(),
                order.getTotalAmountVnd(),
                order.getPickupDeliveryTaskId(),
                order.getReturnDeliveryTaskId(),
                order.getEstimatedCompletionAt() != null ? order.getEstimatedCompletionAt().atOffset(ZoneOffset.UTC) : null,
                order.getPaymentExpiresAt() != null ? order.getPaymentExpiresAt().atOffset(ZoneOffset.UTC) : null,
                order.getCreatedAt() != null ? order.getCreatedAt().atOffset(ZoneOffset.UTC) : null,
                itemDtos
        );
    }
}
