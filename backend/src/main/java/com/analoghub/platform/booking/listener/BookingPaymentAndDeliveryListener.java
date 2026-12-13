package com.analoghub.platform.booking.listener;

import com.analoghub.platform.booking.domain.LabOrder;
import com.analoghub.platform.booking.domain.LabOrderItem;
import com.analoghub.platform.booking.repository.LabOrderItemRepository;
import com.analoghub.platform.booking.repository.LabOrderRepository;
import com.analoghub.platform.delivery.dto.ContactAddressDto;
import com.analoghub.platform.delivery.dto.CreateDeliveryTaskRequest;
import com.analoghub.platform.delivery.event.FilmBagDeliveredToLabEvent;
import com.analoghub.platform.delivery.event.FilmBagPickedUpEvent;
import com.analoghub.platform.delivery.facade.DeliveryFacade;
import com.analoghub.platform.filmlab.facade.FilmLabFacade;
import com.analoghub.platform.iam.dto.UserAddressDto;
import com.analoghub.platform.iam.facade.IamFacade;
import com.analoghub.platform.labworkflow.event.BlankRollDetectedEvent;
import com.analoghub.platform.labworkflow.event.FilmRollStatusChangedEvent;
import com.analoghub.platform.labworkflow.facade.LabWorkflowFacade;
import com.analoghub.platform.payment.event.PaymentSucceededEvent;
import com.analoghub.platform.payment.facade.PaymentFacade;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Slf4j
@Component
public class BookingPaymentAndDeliveryListener {

    private static final double DEFAULT_HCM_LAT = 10.7769;
    private static final double DEFAULT_HCM_LON = 106.7009;

    private final LabOrderRepository labOrderRepository;
    private final LabOrderItemRepository labOrderItemRepository;
    private final LabWorkflowFacade labWorkflowFacade;
    private final PaymentFacade paymentFacade;
    private final @Nullable FilmLabFacade filmLabFacade;
    private final @Nullable DeliveryFacade deliveryFacade;
    private final @Nullable IamFacade iamFacade;

    public BookingPaymentAndDeliveryListener(
            LabOrderRepository labOrderRepository,
            LabOrderItemRepository labOrderItemRepository,
            LabWorkflowFacade labWorkflowFacade,
            PaymentFacade paymentFacade
    ) {
        this(labOrderRepository, labOrderItemRepository, labWorkflowFacade, paymentFacade, null, null, null);
    }

    public BookingPaymentAndDeliveryListener(
            LabOrderRepository labOrderRepository,
            LabOrderItemRepository labOrderItemRepository,
            LabWorkflowFacade labWorkflowFacade,
            PaymentFacade paymentFacade,
            @Nullable FilmLabFacade filmLabFacade
    ) {
        this(labOrderRepository, labOrderItemRepository, labWorkflowFacade, paymentFacade, filmLabFacade, null, null);
    }

    @Autowired
    public BookingPaymentAndDeliveryListener(
            LabOrderRepository labOrderRepository,
            LabOrderItemRepository labOrderItemRepository,
            LabWorkflowFacade labWorkflowFacade,
            PaymentFacade paymentFacade,
            @Nullable FilmLabFacade filmLabFacade,
            @Nullable DeliveryFacade deliveryFacade,
            @Nullable IamFacade iamFacade
    ) {
        this.labOrderRepository = labOrderRepository;
        this.labOrderItemRepository = labOrderItemRepository;
        this.labWorkflowFacade = labWorkflowFacade;
        this.paymentFacade = paymentFacade;
        this.filmLabFacade = filmLabFacade;
        this.deliveryFacade = deliveryFacade;
        this.iamFacade = iamFacade;
    }

    @EventListener
    @Transactional
    public void onPaymentSucceeded(PaymentSucceededEvent event) {
        if (!"LAB_ORDER".equalsIgnoreCase(String.valueOf(event.paymentPurpose()))) {
            return;
        }
        labOrderRepository.findById(event.referenceId()).ifPresent(order -> {
            if (!"PENDING_PAYMENT".equals(order.getStatus())) {
                return;
            }
            order.setStatus("PAID_WAITING_FILM");

            if ("PICKUP_DELIVERY".equalsIgnoreCase(order.getFulfillmentIn())
                    && order.getPickupDeliveryTaskId() == null
                    && deliveryFacade != null) {
                try {
                    ContactAddressDto customerAddress = resolveCustomerAddress(order);
                    ContactAddressDto labAddress = resolveLabAddress(order);
                    UUID pickupTaskId = deliveryFacade.createDeliveryTask(new CreateDeliveryTaskRequest(
                            "LAB_ORDER",
                            order.getId(),
                            "CUSTOMER_TO_LAB",
                            null,
                            customerAddress,
                            labAddress,
                            Instant.now().plus(Duration.ofHours(2))
                    ));
                    order.setPickupDeliveryTaskId(pickupTaskId);
                    log.info("Đã tạo vận đơn lấy film chiều CUSTOMER_TO_LAB (taskId={}) cho đơn hàng {}.",
                            pickupTaskId, order.getOrderCode());
                } catch (Exception ex) {
                    log.warn("Không thể tạo vận đơn lấy film cho đơn hàng {}: {}", order.getOrderCode(), ex.getMessage());
                }
            }

            labOrderRepository.save(order);

            List<LabOrderItem> items = labOrderItemRepository.findByOrderId(order.getId());
            List<LabWorkflowFacade.OrderItemRollSpec> specs = items.stream()
                    .map(i -> new LabWorkflowFacade.OrderItemRollSpec(
                            i.getId(),
                            i.getFilmFormat(),
                            i.getProcessType(),
                            i.getScanResolution(),
                            i.getPushPullStops(),
                            i.getRollQuantity()
                    ))
                    .toList();

            labWorkflowFacade.initializeRollsForOrder(order.getId(), order.getLabId(), order.getCustomerId(), specs);
            if (filmLabFacade != null) {
                try {
                    filmLabFacade.recordOrderMetrics(order.getLabId(), order.getTotalRolls(), order.getTotalAmountVnd());
                } catch (Exception ex) {
                    log.warn("Không thể ghi nhận metrics cho đơn hàng {}: {}", order.getOrderCode(), ex.getMessage());
                }
            }
            log.info("Đơn hàng {} đã chuyển sang PAID_WAITING_FILM và khởi tạo {} cuộn film.",
                    order.getOrderCode(), order.getTotalRolls());
        });
    }

    @EventListener
    @Transactional
    public void onFilmBagPickedUp(FilmBagPickedUpEvent event) {
        labOrderRepository.findById(event.orderId()).ifPresent(order -> {
            order.setStatus("IN_DELIVERY_TO_LAB");
            labOrderRepository.save(order);
        });
    }

    @EventListener
    @Transactional
    public void onFilmBagDeliveredToLab(FilmBagDeliveredToLabEvent event) {
        labOrderRepository.findById(event.orderId()).ifPresent(order -> {
            order.setStatus("IN_LAB_PROCESSING");
            labOrderRepository.save(order);
        });
    }

    @EventListener
    @Transactional
    public void onFilmRollStatusChanged(FilmRollStatusChangedEvent event) {
        labOrderRepository.findById(event.orderId()).ifPresent(order -> {
            if ("CHECKED_IN".equals(event.toStatus()) && !"IN_LAB_PROCESSING".equals(order.getStatus())) {
                order.setStatus("IN_LAB_PROCESSING");
                labOrderRepository.save(order);
            }
        });
    }

    @EventListener
    @Transactional
    public void onBlankRollDetected(BlankRollDetectedEvent event) {
        try {
            BigDecimal refundFee = BigDecimal.valueOf(30000);
            if (event.orderItemId() != null) {
                refundFee = labOrderItemRepository.findById(event.orderItemId())
                        .map(LabOrderItem::getUnitPriceSnapshotVnd)
                        .orElse(BigDecimal.valueOf(30000));
            }
            paymentFacade.partialRefundBlankRoll(
                    event.orderId(),
                    event.rollId(),
                    event.customerId(),
                    refundFee,
                    "Hoàn phí scan cuộn film trắng: " + event.rollCode()
            );
        } catch (Exception e) {
            log.warn("Lỗi hoàn phí cuộn trắng {}: {}", event.rollCode(), e.getMessage());
        }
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
