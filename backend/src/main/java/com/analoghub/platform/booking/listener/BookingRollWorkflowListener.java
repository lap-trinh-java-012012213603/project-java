package com.analoghub.platform.booking.listener;

import com.analoghub.platform.booking.domain.LabOrder;
import com.analoghub.platform.booking.event.LabOrderCompletedEvent;
import com.analoghub.platform.booking.repository.LabOrderRepository;
import com.analoghub.platform.delivery.dto.ContactAddressDto;
import com.analoghub.platform.delivery.dto.CreateDeliveryTaskRequest;
import com.analoghub.platform.delivery.facade.DeliveryFacade;
import com.analoghub.platform.filmlab.facade.FilmLabFacade;
import com.analoghub.platform.iam.dto.UserAddressDto;
import com.analoghub.platform.iam.facade.IamFacade;
import com.analoghub.platform.labworkflow.event.BlankRollDetectedEvent;
import com.analoghub.platform.labworkflow.event.FilmRollStatusChangedEvent;
import com.analoghub.platform.labworkflow.facade.LabWorkflowFacade;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

@Slf4j
@Component
public class BookingRollWorkflowListener {

    private static final double DEFAULT_HCM_LAT = 10.7769;
    private static final double DEFAULT_HCM_LON = 106.7009;

    private final LabOrderRepository labOrderRepository;
    private final LabWorkflowFacade labWorkflowFacade;
    private final DeliveryFacade deliveryFacade;
    private final FilmLabFacade filmLabFacade;
    private final ApplicationEventPublisher eventPublisher;
    private final @Nullable IamFacade iamFacade;

    public BookingRollWorkflowListener(
            LabOrderRepository labOrderRepository,
            LabWorkflowFacade labWorkflowFacade,
            DeliveryFacade deliveryFacade,
            FilmLabFacade filmLabFacade,
            ApplicationEventPublisher eventPublisher
    ) {
        this(labOrderRepository, labWorkflowFacade, deliveryFacade, filmLabFacade, eventPublisher, null);
    }

    @Autowired
    public BookingRollWorkflowListener(
            LabOrderRepository labOrderRepository,
            LabWorkflowFacade labWorkflowFacade,
            DeliveryFacade deliveryFacade,
            FilmLabFacade filmLabFacade,
            ApplicationEventPublisher eventPublisher,
            @Nullable IamFacade iamFacade
    ) {
        this.labOrderRepository = labOrderRepository;
        this.labWorkflowFacade = labWorkflowFacade;
        this.deliveryFacade = deliveryFacade;
        this.filmLabFacade = filmLabFacade;
        this.eventPublisher = eventPublisher;
        this.iamFacade = iamFacade;
    }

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

        boolean returnNegative = isReturnNegativeRequested(order);
        if (returnNegative && order.getReturnDeliveryTaskId() == null) {
            try {
                ContactAddressDto labAddress = resolveLabAddress(order);
                ContactAddressDto customerAddress = resolveCustomerAddress(order);
                CreateDeliveryTaskRequest deliveryRequest = new CreateDeliveryTaskRequest(
                        "LAB_ORDER",
                        order.getId(),
                        "LAB_TO_CUSTOMER",
                        null,
                        labAddress,
                        customerAddress,
                        Instant.now().plus(Duration.ofHours(24))
                );
                UUID taskId = deliveryFacade.createDeliveryTask(deliveryRequest);
                order.setReturnDeliveryTaskId(taskId);
                log.info("Đã tạo vận đơn trả âm bản chiều LAB_TO_CUSTOMER (taskId={}) cho đơn hàng {}.",
                        taskId, order.getOrderCode());
            } catch (Exception ex) {
                log.warn("Không thể tạo vận đơn trả âm bản cho đơn hàng {}: {}", order.getOrderCode(), ex.getMessage());
            }
        }

        labOrderRepository.save(order);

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
        boolean outRequiresDelivery = "RETURN_DELIVERY_NEGATIVE".equalsIgnoreCase(fulfillmentOut)
                || (fulfillmentOut != null
                        && !"DIGITAL_ONLY".equalsIgnoreCase(fulfillmentOut)
                        && !"STORE_PICKUP".equalsIgnoreCase(fulfillmentOut)
                        && !"SELF_PICKUP_NEGATIVE".equalsIgnoreCase(fulfillmentOut));
        boolean policyRequiresReturn = "RETURN_TO_CUSTOMER".equalsIgnoreCase(policy)
                || "RETURN_DELIVERY".equalsIgnoreCase(policy);
        return outRequiresDelivery || policyRequiresReturn;
    }

    private ContactAddressDto resolveCustomerAddress(LabOrder order) {
        if (iamFacade != null && order.getCustomerId() != null) {
            UserAddressDto addr = iamFacade.findDefaultAddress(order.getCustomerId()).orElse(null);
            if (addr != null) {
                return new ContactAddressDto(
                        addr.recipientName() != null ? addr.recipientName() : "Khách hàng AnalogHub",
                        addr.recipientPhone() != null ? addr.recipientPhone() : "0900000000",
                        addr.fullAddress() != null ? addr.fullAddress() : "Địa chỉ khách hàng",
                        addr.latitude() != null ? addr.latitude().doubleValue() : DEFAULT_HCM_LAT,
                        addr.longitude() != null ? addr.longitude().doubleValue() : DEFAULT_HCM_LON
                );
            }
        }
        return new ContactAddressDto("Khách hàng AnalogHub", "0900000000", "TP. Hồ Chí Minh", DEFAULT_HCM_LAT, DEFAULT_HCM_LON);
    }

    private ContactAddressDto resolveLabAddress(LabOrder order) {
        if (filmLabFacade != null && order.getLabId() != null) {
            FilmLabFacade.LabLocationInfo lab = filmLabFacade.findLabLocation(order.getLabId()).orElse(null);
            if (lab != null) {
                return new ContactAddressDto(
                        lab.name() != null ? lab.name() : "AnalogHub Film Lab",
                        lab.phone() != null ? lab.phone() : "0900000000",
                        lab.fullAddress() != null ? lab.fullAddress() : "Địa chỉ Film Lab",
                        lab.latitude() != null ? lab.latitude() : DEFAULT_HCM_LAT,
                        lab.longitude() != null ? lab.longitude() : DEFAULT_HCM_LON
                );
            }
        }
        return new ContactAddressDto("AnalogHub Film Lab", "0900000000", "TP. Hồ Chí Minh", DEFAULT_HCM_LAT, DEFAULT_HCM_LON);
    }
}
