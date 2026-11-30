package com.analoghub.platform.booking.listener;

import com.analoghub.platform.booking.domain.LabOrder;
import com.analoghub.platform.booking.event.LabOrderCompletedEvent;
import com.analoghub.platform.booking.repository.LabOrderRepository;
import com.analoghub.platform.delivery.dto.CreateDeliveryTaskRequest;
import com.analoghub.platform.delivery.facade.DeliveryFacade;
import com.analoghub.platform.filmlab.facade.FilmLabFacade;
import com.analoghub.platform.labworkflow.event.BlankRollDetectedEvent;
import com.analoghub.platform.labworkflow.event.FilmRollStatusChangedEvent;
import com.analoghub.platform.labworkflow.facade.LabWorkflowFacade;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class BookingRollWorkflowListener {

    private final LabOrderRepository labOrderRepository;
    private final LabWorkflowFacade labWorkflowFacade;
    private final DeliveryFacade deliveryFacade;
    private final FilmLabFacade filmLabFacade;
    private final ApplicationEventPublisher eventPublisher;

    @EventListener
    @Transactional
    public void onFilmRollStatusChanged(FilmRollStatusChangedEvent event) {
        if (event == null || event.orderId() == null) {
            return;
        }
        if ("COMPLETED".equals(event.toStatus()) || "BLANK_ROLL_DETECTED".equals(event.toStatus())) {
            tryCompleteOrderIfAllRollsDone(event.orderId());
        }
    }

    @EventListener
    @Transactional
    public void onBlankRollDetected(BlankRollDetectedEvent event) {
        if (event == null || event.orderId() == null) {
            return;
        }
        tryCompleteOrderIfAllRollsDone(event.orderId());
    }

    private void tryCompleteOrderIfAllRollsDone(UUID orderId) {
        LabOrder order = labOrderRepository.findById(orderId).orElse(null);
        if (order == null) {
            return;
        }

        // Idempotent guard: tránh xử lý lặp nếu đơn đã hoàn tất hoặc đã hủy
        if ("SCAN_DELIVERED".equals(order.getStatus())
                || "COMPLETED".equals(order.getStatus())
                || "CANCELLED".equals(order.getStatus())) {
            return;
        }

        if (!labWorkflowFacade.areAllRollsCompletedForOrder(orderId)) {
            return;
        }

        order.setStatus("SCAN_DELIVERED");
        labOrderRepository.save(order);

        boolean returnNegative = isReturnNegativeRequested(order);
        if (returnNegative) {
            try {
                CreateDeliveryTaskRequest deliveryRequest = new CreateDeliveryTaskRequest(
                        "LAB_ORDER",
                        order.getId(),
                        "RETURN_TO_CUSTOMER",
                        null,
                        null,
                        null,
                        Instant.now().plus(Duration.ofHours(24))
                );
                UUID taskId = deliveryFacade.createDeliveryTask(deliveryRequest);
                log.info("Đã tạo vận đơn trả âm bản (taskId={}) cho đơn hàng {}.", taskId, order.getOrderCode());
            } catch (Exception ex) {
                log.warn("Không thể tạo vận đơn trả âm bản cho đơn hàng {}: {}", order.getOrderCode(), ex.getMessage());
            }
        }

        filmLabFacade.recordOrderMetrics(order.getLabId(), order.getTotalRolls(), order.getTotalAmountVnd());

        eventPublisher.publishEvent(new LabOrderCompletedEvent(
                order.getId(),
                order.getOrderCode(),
                order.getLabId(),
                order.getCustomerId(),
                order.getTotalRolls(),
                order.getTotalAmountVnd(),
                returnNegative,
                Instant.now()
        ));

        log.info("Đơn hàng {} đã hoàn tất 100% cuộn film -> SCAN_DELIVERED (returnNegative={}).",
                order.getOrderCode(), returnNegative);
    }

    private boolean isReturnNegativeRequested(LabOrder order) {
        String fulfillmentOut = order.getFulfillmentOut();
        String policy = order.getNegativeHandlingPolicy();
        boolean outRequiresDelivery = fulfillmentOut != null
                && !"DIGITAL_ONLY".equalsIgnoreCase(fulfillmentOut)
                && !"STORE_PICKUP".equalsIgnoreCase(fulfillmentOut);
        boolean policyRequiresReturn = "RETURN_TO_CUSTOMER".equalsIgnoreCase(policy)
                || "RETURN_DELIVERY".equalsIgnoreCase(policy);
        return outRequiresDelivery || policyRequiresReturn;
    }
}