package com.analoghub.platform.marketplace.facade;

import com.analoghub.platform.common.dto.PageResponse;
import com.analoghub.platform.marketplace.dto.MarketplaceListingDto;
import com.analoghub.platform.marketplace.dto.MarketplaceOrderDto;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MarketplaceFacade {

    Optional<MarketplaceListingDto> getListingById(UUID listingId);

    Optional<MarketplaceOrderDto> getOrderById(UUID marketOrderId);

    void markOrderDisputed(UUID marketOrderId, UUID disputeId);

    void resolveOrderDispute(UUID marketOrderId, String resolutionOutcome);

    void hideListingByAdmin(UUID listingId, String reason);

    default PageResponse<MarketplaceListingDto> searchListingsForAdmin(
            String keyword,
            String status,
            UUID sellerUserId,
            int page,
            int size
    ) {
        return PageResponse.from(List.of(), page, size, 0, 0);
    }

    default MarketplaceListingDto updateListingStatusByAdmin(
            UUID listingId,
            String targetStatus,
            String reason
    ) {
        throw new UnsupportedOperationException("updateListingStatusByAdmin not implemented");
    }
}
