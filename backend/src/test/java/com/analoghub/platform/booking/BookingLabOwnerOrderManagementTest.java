package com.analoghub.platform.booking;

import com.analoghub.platform.booking.controller.BookingLabOwnerController;
import com.analoghub.platform.booking.domain.LabOrder;
import com.analoghub.platform.booking.repository.LabOrderItemRepository;
import com.analoghub.platform.booking.repository.LabOrderRepository;
import com.analoghub.platform.booking.service.LabOrderService;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.exception.GlobalExceptionHandler;
import com.analoghub.platform.filmlab.facade.FilmLabFacade;
import com.analoghub.platform.payment.facade.PaymentFacade;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class BookingLabOwnerOrderManagementTest {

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

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        LabOrderService labOrderService = new LabOrderService(
                labOrderRepository,
                labOrderItemRepository,
                filmLabFacade,
                eventPublisher,
                paymentFacade
        );
        BookingLabOwnerController controller = new BookingLabOwnerController(labOrderService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("BE-03: GET /api/v1/my-labs/{labId}/orders supports status & orderCode filters with pagination")
    void listLabOrders_shouldReturnFilteredPage() throws Exception {
        UUID labId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();
        LabOrder order = LabOrder.builder()
                .id(orderId)
                .orderCode("ORD-2026-8899")
                .labId(labId)
                .customerId(UUID.randomUUID())
                .status("PAID_WAITING_FILM")
                .totalRolls(2)
                .subtotalVnd(new BigDecimal("180000"))
                .totalAmountVnd(new BigDecimal("180000"))
                .createdAt(Instant.now())
                .build();

        when(labOrderRepository.searchLabOrders(eq(labId), eq("PAID_WAITING_FILM"), eq("8899"), any(PageRequest.class)))
                .thenReturn(new PageImpl<>(List.of(order), PageRequest.of(0, 10), 1));
        when(labOrderItemRepository.findByOrderId(orderId)).thenReturn(List.of());

        mockMvc.perform(get("/api/v1/my-labs/{labId}/orders", labId)
                        .param("status", "paid_waiting_film")
                        .param("orderCode", "8899")
                        .param("page", "0")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.item[0].orderCode").value("ORD-2026-8899"))
                .andExpect(jsonPath("$.data.item[0].status").value("PAID_WAITING_FILM"));
    }

    @Test
    @DisplayName("BE-03: POST /api/v1/my-labs/{labId}/orders/{orderId}/confirm transitions PAID_WAITING_FILM -> IN_LAB_PROCESSING and rejects invalid states")
    void confirmOrder_shouldTransitionAndEnforceGuards() throws Exception {
        UUID labId = UUID.randomUUID();
        UUID otherLabId = UUID.randomUUID();
        UUID orderId = UUID.randomUUID();

        LabOrder paidOrder = LabOrder.builder()
                .id(orderId)
                .orderCode("ORD-CONFIRM-01")
                .labId(labId)
                .customerId(UUID.randomUUID())
                .status("PAID_WAITING_FILM")
                .totalRolls(1)
                .subtotalVnd(new BigDecimal("90000"))
                .totalAmountVnd(new BigDecimal("90000"))
                .createdAt(Instant.now())
                .build();

        when(labOrderRepository.findById(orderId)).thenReturn(Optional.of(paidOrder));
        when(labOrderRepository.save(any(LabOrder.class))).thenAnswer(inv -> inv.getArgument(0));
        when(labOrderItemRepository.findByOrderId(orderId)).thenReturn(List.of());

        // 1. Foreign lab -> 403
        mockMvc.perform(post("/api/v1/my-labs/{labId}/orders/{orderId}/confirm", otherLabId, orderId))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value(ErrorCode.ACCESS_DENIED.getCode()));

        // 2. Valid confirm -> 200 OK & IN_LAB_PROCESSING
        mockMvc.perform(post("/api/v1/my-labs/{labId}/orders/{orderId}/confirm", labId, orderId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("IN_LAB_PROCESSING"));

        // 3. Re-confirming already IN_LAB_PROCESSING order -> 400
        mockMvc.perform(post("/api/v1/my-labs/{labId}/orders/{orderId}/confirm", labId, orderId))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value(ErrorCode.VALIDATION_ERROR.getCode()));
    }
}
