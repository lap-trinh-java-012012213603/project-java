package com.analoghub.platform.payment.controller;

import com.analoghub.platform.common.dto.ApiResponse;
import com.analoghub.platform.common.dto.PageResponse;
import com.analoghub.platform.common.idempotency.Idempotent;
import com.analoghub.platform.common.ratelimit.RateLimit;
import com.analoghub.platform.common.ratelimit.RateLimitScope;
import com.analoghub.platform.payment.domain.GatewayProvider;
import com.analoghub.platform.payment.domain.LedgerEntryDirection;
import com.analoghub.platform.payment.domain.LedgerEntryType;
import com.analoghub.platform.payment.domain.PaymentPurpose;
import com.analoghub.platform.payment.dto.CheckoutResponse;
import com.analoghub.platform.payment.dto.CreateCheckoutRequest;
import com.analoghub.platform.payment.dto.WalletLedgerEntryDto;
import com.analoghub.platform.payment.dto.WalletSummaryResponse;
import com.analoghub.platform.payment.dto.WalletTopUpRequest;
import com.analoghub.platform.payment.service.PaymentCheckoutService;
import com.analoghub.platform.payment.service.WalletAndPayoutService;
import com.analoghub.platform.security.SecurityContextUtils;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Locale;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/wallets")
public class WalletController {

    private final WalletAndPayoutService walletAndPayoutService;
    private final @Nullable PaymentCheckoutService paymentCheckoutService;

    public WalletController(WalletAndPayoutService walletAndPayoutService) {
        this(walletAndPayoutService, null);
    }

    @Autowired
    public WalletController(
            WalletAndPayoutService walletAndPayoutService,
            @Nullable PaymentCheckoutService paymentCheckoutService
    ) {
        this.walletAndPayoutService = walletAndPayoutService;
        this.paymentCheckoutService = paymentCheckoutService;
    }

    @GetMapping("/me")
    @PreAuthorize("isAuthenticated()")
    @RateLimit(keyPrefix = "pay:wallet-me", capacity = 60, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<WalletSummaryResponse>> getMyWallet() {
        WalletSummaryResponse data = walletAndPayoutService.getMyWallet();
        ApiResponse<WalletSummaryResponse> body = ApiResponse.<WalletSummaryResponse>builder()
                .success(true)
                .code("WALLET_RETRIEVED")
                .message("Lấy thông tin ví điện tử thành công.")
                .data(data)
                .timestamp(Instant.now())
                .build();
        return ResponseEntity.ok(body);
    }

    @GetMapping("/me/ledger")
    @PreAuthorize("isAuthenticated()")
    @RateLimit(keyPrefix = "pay:wallet-ledger", capacity = 60, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<PageResponse<WalletLedgerEntryDto>>> getMyWalletLedger(
            @RequestParam(required = false) LedgerEntryDirection entryDirection,
            @RequestParam(required = false) LedgerEntryType entryType,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        PageResponse<WalletLedgerEntryDto> data = walletAndPayoutService.getMyWalletLedger(
                entryDirection,
                entryType,
                fromDate,
                toDate,
                page,
                size
        );
        ApiResponse<PageResponse<WalletLedgerEntryDto>> body =
                ApiResponse.<PageResponse<WalletLedgerEntryDto>>builder()
                        .success(true)
                        .code("WALLET_LEDGER_RETRIEVED")
                        .message("Lấy lịch sử bút toán sổ cái thành công.")
                        .data(data)
                        .timestamp(Instant.now())
                        .build();
        return ResponseEntity.ok(body);
    }

    @PostMapping("/me/topup")
    @PreAuthorize("isAuthenticated()")
    @Idempotent(required = false, expirationHours = 24)
    @RateLimit(keyPrefix = "pay:wallet-topup", capacity = 10, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<CheckoutResponse>> createWalletTopUpCheckout(
            @Valid @RequestBody WalletTopUpRequest request,
            HttpServletRequest servletRequest
    ) {
        if (paymentCheckoutService == null) {
            throw new IllegalStateException("PaymentCheckoutService is not available");
        }
        UUID currentUserId = SecurityContextUtils.getRequiredCurrentUserId();
        UUID topUpReferenceId = UUID.randomUUID();
        String referenceCode = "TOPUP-" + topUpReferenceId.toString().substring(0, 8).toUpperCase(Locale.ROOT);
        CreateCheckoutRequest checkoutRequest = new CreateCheckoutRequest(
                PaymentPurpose.WALLET_TOPUP,
                topUpReferenceId,
                referenceCode,
                currentUserId,
                request.amountVnd(),
                GatewayProvider.VNPAY,
                request.bankCode(),
                request.returnUrlOverride(),
                request.locale()
        );
        CheckoutResponse data = paymentCheckoutService.createCheckoutForUser(
                currentUserId,
                checkoutRequest,
                extractClientIp(servletRequest)
        );
        ApiResponse<CheckoutResponse> body = ApiResponse.<CheckoutResponse>builder()
                .success(true)
                .code("WALLET_TOPUP_INITIATED")
                .message("Khởi tạo giao dịch nạp tiền vào Ví AnalogHub thành công.")
                .data(data)
                .timestamp(Instant.now())
                .build();
        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    private static String extractClientIp(HttpServletRequest request) {
        if (request == null) {
            return "127.0.0.1";
        }
        String xff = request.getHeader("X-Forwarded-For");
        if (xff != null && !xff.isBlank()) {
            return xff.split(",")[0].trim();
        }
        String remoteAddr = request.getRemoteAddr();
        return (remoteAddr != null && !remoteAddr.isBlank()) ? remoteAddr : "127.0.0.1";
    }
}
