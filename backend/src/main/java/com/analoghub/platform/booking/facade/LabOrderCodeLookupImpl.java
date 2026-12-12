package com.analoghub.platform.booking.facade;

import com.analoghub.platform.booking.domain.LabOrder;
import com.analoghub.platform.booking.repository.LabOrderRepository;
import com.analoghub.platform.common.spi.LabOrderCodeLookup;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class LabOrderCodeLookupImpl implements LabOrderCodeLookup {

    private final LabOrderRepository labOrderRepository;

    @Override
    @Transactional(readOnly = true)
    public Optional<UUID> findOrderIdByLabIdAndOrderCode(UUID labId, String orderCode) {
        if (labId == null || orderCode == null || orderCode.isBlank()) {
            return Optional.empty();
        }
        return labOrderRepository.findByLabIdAndOrderCodeIgnoreCase(labId, orderCode.trim())
                .map(LabOrder::getId);
    }
}
