package com.analoghub.platform.common.spi;

import java.util.Optional;
import java.util.UUID;

public interface LabOrderCodeLookup {

    Optional<UUID> findOrderIdByLabIdAndOrderCode(UUID labId, String orderCode);
}
