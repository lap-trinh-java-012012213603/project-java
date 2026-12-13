package com.analoghub.platform.admin.controller;

import com.analoghub.platform.admin.audit.AdminAudited;
import com.analoghub.platform.admin.dto.UpdateAdminListingStatusRequest;
import com.analoghub.platform.common.dto.ApiResponse;
import com.analoghub.platform.common.dto.PageResponse;
import com.analoghub.platform.common.ratelimit.RateLimit;
import com.analoghub.platform.common.ratelimit.RateLimitScope;
import com.analoghub.platform.marketplace.dto.MarketplaceListingDto;
import com.analoghub.platform.marketplace.facade.MarketplaceFacade;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@Validated
@RestController
@RequestMapping("/api/v1/admin/marketplace/listings")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminMarketplaceController {

    private final MarketplaceFacade marketplaceFacade;

    @GetMapping
    @RateLimit(keyPrefix = "adm:mkt:list", capacity = 60, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<PageResponse<MarketplaceListingDto>>> listListings(
            @RequestParam(value = "keyword", required = false) String keyword,
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "sellerUserId", required = false) UUID sellerUserId,
            @RequestParam(value = "page", defaultValue = "0") @Min(0) int page,
            @RequestParam(value = "size", defaultValue = "20") @Min(1) @Max(100) int size
    ) {
        PageResponse<MarketplaceListingDto> data = marketplaceFacade.searchListingsForAdmin(
                keyword, status, sellerUserId, page, size
        );
        return ResponseEntity.ok(ApiResponse.success("Lấy danh sách tin đăng Chợ C2C thành công.", data));
    }

    @PatchMapping("/{id}/status")
    @AdminAudited(
            actionType = "UPDATE_MARKETPLACE_LISTING_STATUS",
            targetEntity = "MARKETPLACE_LISTING",
            targetIdParam = "listingId"
    )
    @RateLimit(keyPrefix = "adm:mkt:status", capacity = 30, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<MarketplaceListingDto>> updateListingStatus(
            @PathVariable("id") UUID listingId,
            @Valid @RequestBody UpdateAdminListingStatusRequest request
    ) {
        MarketplaceListingDto updated = marketplaceFacade.updateListingStatusByAdmin(
                listingId,
                request.status(),
                request.reason()
        );
        return ResponseEntity.ok(ApiResponse.success(
                "Đã cập nhật trạng thái tin đăng sang " + updated.status() + ".",
                updated
        ));
    }
}
