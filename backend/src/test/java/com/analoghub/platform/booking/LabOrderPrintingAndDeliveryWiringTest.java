package com.analoghub.platform.booking;

import com.analoghub.platform.booking.domain.LabOrder;
import com.analoghub.platform.booking.domain.LabOrderItem;
import com.analoghub.platform.booking.dto.CreateLabOrderRequest;
import com.analoghub.platform.booking.dto.LabOrderResponse;
import com.analoghub.platform.booking.listener.BookingPaymentAndDeliveryListener;
import com.analoghub.platform.booking.listener.BookingRollWorkflowListener;
import com.analoghub.platform.booking.repository.LabOrderItemRepository;
import com.analoghub.platform.booking.repository.LabOrderRepository;
import com.analoghub.platform.booking.service.LabOrderService;
import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.delivery.dto.CreateDeliveryTaskRequest;
import com.analoghub.platform.delivery.facade.DeliveryFacade;
import com.analoghub.platform.filmlab.facade.FilmLabFacade;
import com.analoghub.platform.iam.dto.UserAddressDto;
import com.analoghub.platform.iam.facade.IamFacade;
import com.analoghub.platform.labworkflow.event.FilmRollStatusChangedEvent;
import com.analoghub.platform.labworkflow.facade.LabWorkflowFacade;
import com.analoghub.platform.payment.event.PaymentSucceededEvent;
import com.analoghub.platform.payment.facade.PaymentFacade;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.core.io.ClassPathResource;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class LabOrderPrintingAndDeliveryWiringTest {

    @Mock
    private LabOrderRepository labOrderRepository;
    @Mock
    private LabOrderItemRepository labOrderItemRepository;
    @Mock
    private FilmLabFacade filmLabFacade;
    @Mock
    private ApplicationEventPublisher eventPublisher;
    @Mock
    private PaymentFacade paymentFacade;
    @Mock
    private LabWorkflowFacade labWorkflowFacade;
    @Mock
    private DeliveryFacade deliveryFacade;
    @Mock
    private IamFacade iamFacade;

    private LabOrderService labOrderService;

    @BeforeEach
    void setUp() {
        labOrderService = new LabOrderService(
                labOrderRepository,
                labOrderItemRepository,
                filmLabFacade,
                eventPublisher,
                paymentFacade
        );
    }

    @Test
    @DisplayName("BE-04: createOrder calculates transparent photo printing surcharge into subtotalVnd and returns printOptions/printFeeVnd")
    void createOrder_shouldCalculatePhotoPrintingFeeAndReturnInResponse() {
        UUID customerId = UUID.randomUUID();
        UUID labId = UUID.randomUUID();
        UUID packageId = UUID.randomUUID();

        when(filmLabFacade.getServicePackageInfo(packageId)).thenReturn(
                new FilmLabFacade.ServicePackageInfo(
                        packageId, labId, "C41 + High Scan", "FMT_135", "C41", "HIGH_4000", BigDecimal.valueOf(90_000)
                )
        );
        when(filmLabFacade.getEstimatedTurnaroundHours(labId, "C41")).thenReturn(24);
        when(labOrderRepository.save(any(LabOrder.class))).thenAnswer(inv -> {
            LabOrder order = inv.getArgument(0);
            if (order.getId() == null) {
                order.setId(UUID.randomUUID());
            }
            order.setCreatedAt(Instant.now());
            return order;
        });
        when(labOrderItemRepository.saveAll(any())).thenAnswer(inv -> {
            List<LabOrderItem> items = inv.getArgument(0);
            for (LabOrderItem item : items) {
                item.setId(UUID.randomUUID());
            }
            return items;
        });

        // 2 rolls * 90,000 = 180,000 dev+scan
        // Print 13x18 (180,000) + MATTE (15,000) = 195,000 per copy per roll * 2 copies * 2 rolls = 780,000
        // Subtotal = 960,000; Delivery = 30,000 (PICKUP_DELIVERY); Total = 990,000
        CreateLabOrderRequest request = new CreateLabOrderRequest(
                labId,
                "PICKUP_DELIVERY",
                "RETURN_DELIVERY_NEGATIVE",
                "HOLD_30_DAYS",
                List.of(new CreateLabOrderRequest.OrderItemRequest(
                        packageId,
                        null,
                        2,
                        0,
                        "In viền trắng",
                        new CreateLabOrderRequest.PrintOptionsRequest(true, "13x18", "MATTE", 2)
                ))
        );

        LabOrderResponse response = labOrderService.createOrder(customerId, request);

        assertThat(response.subtotalVnd()).isEqualByComparingTo("960000");
        assertThat(response.deliveryFeeVnd()).isEqualByComparingTo("30000");
        assertThat(response.totalAmountVnd()).isEqualByComparingTo("990000");
        assertThat(response.items()).hasSize(1);
        assertThat(response.items().get(0).printFeeVnd()).isEqualByComparingTo("780000");
        assertThat(response.items().get(0).printOptions())
                .containsEntry("enabled", true)
                .containsEntry("paperSize", "13x18")
                .containsEntry("finish", "MATTE")
                .containsEntry("copies", 2);

        // Invalid paper size -> 400 VALIDATION_ERROR
        CreateLabOrderRequest invalidRequest = new CreateLabOrderRequest(
                labId,
                "SELF_DROP_OFF",
                "DIGITAL_ONLY",
                "HOLD_30_DAYS",
                List.of(new CreateLabOrderRequest.OrderItemRequest(
                        packageId,
                        null,
                        1,
                        0,
                        null,
                        new CreateLabOrderRequest.PrintOptionsRequest(true, "A0", "GLOSSY", 1)
                ))
        );
        assertThatThrownBy(() -> labOrderService.createOrder(customerId, invalidRequest))
                .isInstanceOf(BusinessException.class)
                .extracting(ex -> ((BusinessException) ex).getErrorCode())
                .isEqualTo(ErrorCode.VALIDATION_ERROR);
    }

    @Test
    @DisplayName("BE-04: PaymentSucceeded triggers pickup DeliveryTask (CUSTOMER_TO_LAB) and all-rolls-completed triggers return DeliveryTask (LAB_TO_CUSTOMER)")
    void paymentAndRollCompletion_shouldWireBothDeliveryDirectionsAndExposeTaskIds() {
        UUID orderId = UUID.randomUUID();
        UUID labId = UUID.randomUUID();
        UUID customerId = UUID.randomUUID();
        UUID pickupTaskId = UUID.randomUUID();
        UUID returnTaskId = UUID.randomUUID();

        LabOrder order = LabOrder.builder()
                .id(orderId)
                .orderCode("ORD-DELIVERY-01")
                .labId(labId)
                .customerId(customerId)
                .status("PENDING_PAYMENT")
                .fulfillmentIn("PICKUP_DELIVERY")
                .fulfillmentOut("RETURN_DELIVERY_NEGATIVE")
                .negativeHandlingPolicy("HOLD_30_DAYS")
                .totalRolls(1)
                .subtotalVnd(BigDecimal.valueOf(90_000))
                .deliveryFeeVnd(BigDecimal.valueOf(30_000))
                .totalAmountVnd(BigDecimal.valueOf(120_000))
                .createdAt(Instant.now())
                .build();

        when(labOrderRepository.findById(orderId)).thenReturn(Optional.of(order));
        when(labOrderRepository.save(any(LabOrder.class))).thenAnswer(inv -> inv.getArgument(0));
        when(labOrderItemRepository.findByOrderId(orderId)).thenReturn(List.of());
        when(iamFacade.findDefaultAddress(customerId)).thenReturn(Optional.of(
                new UserAddressDto(
                        UUID.randomUUID(), customerId, "Nguyễn Quốc Huy", "0901234567",
                        "123 Nguyễn Huệ, Q1", "001", "760", "79",
                        10.7740, 106.7030, true, Instant.now(), Instant.now()
                )
        ));
        when(filmLabFacade.findLabLocation(labId)).thenReturn(Optional.of(
                new FilmLabFacade.LabLocationInfo(labId, "Saigon Film Lab", "0908889999", "45 Lê Lợi, Q1", 10.7731, 106.7010)
        ));

        // 1. Payment succeeded -> creates CUSTOMER_TO_LAB pickup task
        when(deliveryFacade.createDeliveryTask(any(CreateDeliveryTaskRequest.class))).thenReturn(pickupTaskId);
        BookingPaymentAndDeliveryListener paymentListener = new BookingPaymentAndDeliveryListener(
                labOrderRepository, labOrderItemRepository, labWorkflowFacade, paymentFacade,
                filmLabFacade, deliveryFacade, iamFacade
        );
        paymentListener.onPaymentSucceeded(new PaymentSucceededEvent(
                UUID.randomUUID(), "LAB_ORDER", orderId, customerId, BigDecimal.valueOf(120_000)
        ));

        ArgumentCaptor<CreateDeliveryTaskRequest> pickupCaptor = ArgumentCaptor.forClass(CreateDeliveryTaskRequest.class);
        verify(deliveryFacade).createDeliveryTask(pickupCaptor.capture());
        assertThat(pickupCaptor.getValue().direction()).isEqualTo("CUSTOMER_TO_LAB");
        assertThat(pickupCaptor.getValue().pickupAddress().contactName()).isEqualTo("Nguyễn Quốc Huy");
        assertThat(pickupCaptor.getValue().dropoffAddress().contactName()).isEqualTo("Saigon Film Lab");
        assertThat(order.getPickupDeliveryTaskId()).isEqualTo(pickupTaskId);

        // 2. All rolls completed -> creates LAB_TO_CUSTOMER return task
        when(labWorkflowFacade.areAllRollsCompletedForOrder(orderId)).thenReturn(true);
        when(deliveryFacade.createDeliveryTask(any(CreateDeliveryTaskRequest.class))).thenReturn(returnTaskId);
        BookingRollWorkflowListener workflowListener = new BookingRollWorkflowListener(
                labOrderRepository, labWorkflowFacade, deliveryFacade, filmLabFacade, eventPublisher, iamFacade
        );
        workflowListener.onFilmRollStatusChanged(new FilmRollStatusChangedEvent(
                UUID.randomUUID(), orderId, labId, customerId, "R-01", "SCANNING", "COMPLETED",
                OffsetDateTime.now().plusHours(24), OffsetDateTime.now()
        ));

        assertThat(order.getReturnDeliveryTaskId()).isEqualTo(returnTaskId);

        // 3. GET order detail exposes both delivery task IDs
        LabOrderResponse detail = labOrderService.getOrderById(orderId);
        assertThat(detail.pickupDeliveryTaskId()).isEqualTo(pickupTaskId);
        assertThat(detail.returnDeliveryTaskId()).isEqualTo(returnTaskId);
    }

    @Test
    @DisplayName("BE-04: Flyway V7 migration script defines print_options, print_fee_vnd, pickup_delivery_task_id, return_delivery_task_id")
    void flywayV7Migration_shouldMatchJpaColumns() throws Exception {
        ClassPathResource migration = new ClassPathResource("db/migration/V7__add_lab_order_print_options.sql");
        assertThat(migration.exists()).isTrue();
        String sql = migration.getContentAsString(StandardCharsets.UTF_8);
        assertThat(sql)
                .contains("bkg_lab_order_items")
                .contains("print_options")
                .contains("print_fee_vnd")
                .contains("bkg_lab_orders")
                .contains("pickup_delivery_task_id")
                .contains("return_delivery_task_id");
    }
}
