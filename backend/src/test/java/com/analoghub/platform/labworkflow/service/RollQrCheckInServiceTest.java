package com.analoghub.platform.labworkflow.service;

import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.spi.LabOrderCodeLookup;
import com.analoghub.platform.filmlab.facade.FilmLabFacade;
import com.analoghub.platform.labworkflow.domain.FilmRoll;
import com.analoghub.platform.labworkflow.dto.FilmRollResponse;
import com.analoghub.platform.labworkflow.dto.QrCheckInRequest;
import com.analoghub.platform.labworkflow.event.FilmRollStatusChangedEvent;
import com.analoghub.platform.labworkflow.repository.FilmRollRepository;
import com.analoghub.platform.labworkflow.repository.FilmRollStatusLogRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RollQrCheckInServiceTest {

    @Mock
    private FilmRollRepository filmRollRepository;
    @Mock
    private FilmRollStatusLogRepository statusLogRepository;
    @Mock
    private FilmLabFacade filmLabFacade;
    @Mock
    private ApplicationEventPublisher eventPublisher;
    @Mock
    private LabOrderCodeLookup labOrderCodeLookup;

    private RollQrCheckInService service;

    @BeforeEach
    void setUp() {
        service = new RollQrCheckInService(
                filmRollRepository,
                statusLogRepository,
                filmLabFacade,
                eventPublisher,
                labOrderCodeLookup
        );
    }

    private FilmRoll createRoll(UUID labId, UUID orderId, String rollCode, String status) {
        FilmRoll roll = new FilmRoll();
        roll.setId(UUID.randomUUID());
        roll.setOrderId(orderId);
        roll.setOrderItemId(UUID.randomUUID());
        roll.setLabId(labId);
        roll.setCustomerId(UUID.randomUUID());
        roll.setRollCode(rollCode);
        roll.setQrCheckinTokenHash("hash-" + rollCode);
        roll.setFilmFormat("FMT_135");
        roll.setProcessType("C41");
        roll.setScanResolution("HIGH_4000");
        roll.setPushPullStops(0);
        roll.setStatus(status);
        return roll;
    }

    @Test
    void checkInRollByQr_acceptsQrPrefixAndPlainOrderCode() {
        UUID labId = UUID.fromString("b0000001-0000-4000-8000-000000000002");
        UUID orderId = UUID.fromString("0bf0147d-eca2-4758-9536-c277ed1a9550");
        UUID operatorId = UUID.randomUUID();
        FilmRoll roll = createRoll(labId, orderId, "ROLL-0BF0147D-01", "AWAITING_CHECKIN");

        when(filmRollRepository.findByQrCheckinTokenHash(any())).thenReturn(Optional.empty());
        when(filmRollRepository.findByRollCode(any())).thenReturn(Optional.empty());
        when(labOrderCodeLookup.findOrderIdByLabIdAndOrderCode(labId, "ORD-1797093695132-5A2B"))
                .thenReturn(Optional.of(orderId));
        when(filmRollRepository.findByOrderId(orderId)).thenReturn(List.of(roll));
        when(filmLabFacade.getEstimatedTurnaroundHours(labId, "C41")).thenReturn(24);
        when(filmRollRepository.save(any(FilmRoll.class))).thenAnswer(inv -> inv.getArgument(0));

        FilmRollResponse res = service.checkInRollByQr(
                labId,
                operatorId,
                new QrCheckInRequest("ANALOGHUB:LAB_ORDER:ORD-1797093695132-5A2B", null)
        );

        assertThat(res.rollCode()).isEqualTo("ROLL-0BF0147D-01");
        assertThat(res.status()).isEqualTo("CHECKED_IN");
        assertThat(res.checkedInAt()).isNotNull();
        assertThat(res.slaDeadlineAt()).isNotNull();

        ArgumentCaptor<FilmRollStatusChangedEvent> eventCaptor = ArgumentCaptor.forClass(FilmRollStatusChangedEvent.class);
        verify(eventPublisher).publishEvent(eventCaptor.capture());
        assertThat(eventCaptor.getValue().toStatus()).isEqualTo("CHECKED_IN");
    }

    @Test
    void checkInRollByQr_supportsDirectRollCode() {
        UUID labId = UUID.fromString("b0000001-0000-4000-8000-000000000002");
        UUID orderId = UUID.randomUUID();
        FilmRoll roll = createRoll(labId, orderId, "ROLL-0BF0147D-01", "AWAITING_CHECKIN");

        when(filmRollRepository.findByQrCheckinTokenHash(any())).thenReturn(Optional.empty());
        when(filmRollRepository.findByRollCode("ROLL-0BF0147D-01")).thenReturn(Optional.of(roll));
        when(filmLabFacade.getEstimatedTurnaroundHours(labId, "C41")).thenReturn(16);
        when(filmRollRepository.save(any(FilmRoll.class))).thenAnswer(inv -> inv.getArgument(0));

        FilmRollResponse res = service.checkInRollByQr(
                labId,
                UUID.randomUUID(),
                new QrCheckInRequest("ROLL-0BF0147D-01", "Khách gửi tại quầy")
        );

        assertThat(res.status()).isEqualTo("CHECKED_IN");
        assertThat(res.rollCode()).isEqualTo("ROLL-0BF0147D-01");
    }

    @Test
    void checkInRollByQr_throwsValidationErrorWhenOrderHasNoRolls() {
        UUID labId = UUID.fromString("b0000001-0000-4000-8000-000000000002");
        UUID orderId = UUID.randomUUID();

        when(filmRollRepository.findByQrCheckinTokenHash(any())).thenReturn(Optional.empty());
        when(filmRollRepository.findByRollCode(any())).thenReturn(Optional.empty());
        when(labOrderCodeLookup.findOrderIdByLabIdAndOrderCode(labId, "ORD-UNPAID-01"))
                .thenReturn(Optional.of(orderId));
        when(filmRollRepository.findByOrderId(orderId)).thenReturn(List.of());

        assertThatThrownBy(() -> service.checkInRollByQr(
                labId,
                UUID.randomUUID(),
                new QrCheckInRequest("ORD-UNPAID-01", null)
        ))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.VALIDATION_ERROR);
    }
}
