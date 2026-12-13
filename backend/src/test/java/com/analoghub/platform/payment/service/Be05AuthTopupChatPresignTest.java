package com.analoghub.platform.payment.service;

import com.analoghub.platform.common.exception.AuthException;
import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.storage.StorageService;
import com.analoghub.platform.common.websocket.StompNotificationPublisher;
import com.analoghub.platform.iam.domain.User;
import com.analoghub.platform.iam.dto.AccountStatus;
import com.analoghub.platform.iam.dto.AuthProvider;
import com.analoghub.platform.iam.dto.ForgotPasswordRequest;
import com.analoghub.platform.iam.dto.ForgotPasswordResponse;
import com.analoghub.platform.iam.dto.ResetPasswordRequest;
import com.analoghub.platform.iam.facade.IamFacade;
import com.analoghub.platform.iam.repository.RoleRepository;
import com.analoghub.platform.iam.repository.UserRepository;
import com.analoghub.platform.iam.repository.UserRoleRepository;
import com.analoghub.platform.iam.service.AuthService;
import com.analoghub.platform.iam.service.GoogleIdTokenVerifier;
import com.analoghub.platform.iam.service.RefreshTokenFamilyService;
import com.analoghub.platform.messaging.dto.ChatAttachmentPresignRequest;
import com.analoghub.platform.messaging.dto.ChatAttachmentPresignResponse;
import com.analoghub.platform.messaging.repository.ConversationParticipantRepository;
import com.analoghub.platform.messaging.repository.ConversationRepository;
import com.analoghub.platform.messaging.repository.MessageRepository;
import com.analoghub.platform.messaging.service.ConversationService;
import com.analoghub.platform.payment.domain.GatewayProvider;
import com.analoghub.platform.payment.domain.LedgerEntryDirection;
import com.analoghub.platform.payment.domain.LedgerEntryType;
import com.analoghub.platform.payment.domain.PaymentPurpose;
import com.analoghub.platform.payment.domain.PaymentTransaction;
import com.analoghub.platform.payment.domain.PaymentTransactionStatus;
import com.analoghub.platform.payment.domain.PaymentWebhookLog;
import com.analoghub.platform.payment.domain.Wallet;
import com.analoghub.platform.payment.domain.WalletLedgerEntry;
import com.analoghub.platform.payment.domain.WalletType;
import com.analoghub.platform.payment.dto.CheckoutResponse;
import com.analoghub.platform.payment.dto.CreateCheckoutRequest;
import com.analoghub.platform.payment.dto.VnpayIpnResponse;
import com.analoghub.platform.payment.gateway.VnpayGatewayService;
import com.analoghub.platform.payment.gateway.VnpayProperties;
import com.analoghub.platform.payment.repository.EscrowHoldRepository;
import com.analoghub.platform.payment.repository.PaymentTransactionRepository;
import com.analoghub.platform.payment.repository.PaymentWebhookLogRepository;
import com.analoghub.platform.payment.repository.WalletLedgerEntryRepository;
import com.analoghub.platform.payment.repository.WalletRepository;
import com.analoghub.platform.security.JwtTokenProvider;
import com.analoghub.platform.security.TokenBlacklistRedis;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class Be05AuthTopupChatPresignTest {

    @Test
    @DisplayName("Forgot & reset password avoids email enumeration, updates BCrypt password and revokes active sessions")
    void forgotAndResetPasswordShouldUpdateHashAndRevokeOldSessions() {
        UserRepository userRepository = mock(UserRepository.class);
        RefreshTokenFamilyService refreshTokenFamilyService = mock(RefreshTokenFamilyService.class);
        StringRedisTemplate redisTemplate = mock(StringRedisTemplate.class);
        @SuppressWarnings("unchecked")
        ValueOperations<String, String> valueOps = mock(ValueOperations.class);
        JavaMailSender mailSender = mock(JavaMailSender.class);
        @SuppressWarnings("unchecked")
        ObjectProvider<JavaMailSender> mailProvider = mock(ObjectProvider.class);
        PasswordEncoder passwordEncoder = new BCryptPasswordEncoder();
        TokenBlacklistRedis tokenBlacklistRedis = new TokenBlacklistRedis(redisTemplate);

        Map<String, String> redisStore = new HashMap<>();
        when(redisTemplate.opsForValue()).thenReturn(valueOps);
        doAnswer(inv -> {
            redisStore.put(inv.getArgument(0), inv.getArgument(1));
            return null;
        }).when(valueOps).set(anyString(), anyString(), any(Duration.class));
        when(valueOps.get(anyString())).thenAnswer(inv -> redisStore.get(inv.getArgument(0)));
        when(redisTemplate.delete(anyString())).thenAnswer(inv -> redisStore.remove(inv.getArgument(0)) != null);
        when(mailProvider.getIfAvailable()).thenReturn(mailSender);

        UUID userId = UUID.randomUUID();
        User user = User.builder()
                .email("khai.film@analoghub.vn")
                .fullName("Tô Nguyễn Khải")
                .passwordHash(passwordEncoder.encode("OldPass@2026"))
                .accountStatus(AccountStatus.ACTIVE)
                .authProvider(AuthProvider.LOCAL)
                .build();
        user.setId(userId);

        when(userRepository.findByEmailAndDeletedAtIsNull("khai.film@analoghub.vn")).thenReturn(Optional.of(user));
        when(userRepository.findByEmailAndDeletedAtIsNull("unknown@analoghub.vn")).thenReturn(Optional.empty());
        when(userRepository.findByIdForUpdate(userId)).thenReturn(Optional.of(user));
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthService authService = new AuthService(
                userRepository,
                mock(RoleRepository.class),
                mock(UserRoleRepository.class),
                refreshTokenFamilyService,
                mock(JwtTokenProvider.class),
                tokenBlacklistRedis,
                passwordEncoder,
                redisTemplate,
                mock(GoogleIdTokenVerifier.class),
                mock(ApplicationEventPublisher.class),
                mock(StorageService.class),
                mailProvider,
                "noreply@analoghub.vn"
        );

        // Non-existent email returns identical message without leaking user existence
        ForgotPasswordResponse unknownRes = authService.forgotPassword(new ForgotPasswordRequest("unknown@analoghub.vn"));
        ForgotPasswordResponse knownRes = authService.forgotPassword(new ForgotPasswordRequest("khai.film@analoghub.vn"));
        assertThat(unknownRes.message()).isEqualTo(knownRes.message());
        verify(mailSender, times(1)).send(any(SimpleMailMessage.class));

        String storedResetKey = redisStore.keySet().stream()
                .filter(k -> k.startsWith(AuthService.PASSWORD_RESET_KEY_PREFIX))
                .findFirst()
                .orElseThrow();
        String rawToken = storedResetKey.substring(AuthService.PASSWORD_RESET_KEY_PREFIX.length());

        authService.resetPassword(new ResetPasswordRequest(rawToken, "NewPass@2027", "NewPass@2027"));

        assertThat(passwordEncoder.matches("NewPass@2027", user.getPasswordHash())).isTrue();
        verify(refreshTokenFamilyService).revokeAllUserTokens(userId);
        assertThat(redisStore).containsKey("auth:user_revoked_after:" + userId);
        assertThat(redisStore).doesNotContainKey(storedResetKey);

        // Replaying the consumed reset token fails with 401
        assertThatThrownBy(() -> authService.resetPassword(
                new ResetPasswordRequest(rawToken, "AnotherPass@2028", "AnotherPass@2028")
        ))
                .isInstanceOf(AuthException.class)
                .extracting(ex -> ((AuthException) ex).getErrorCode())
                .isEqualTo(ErrorCode.UNAUTHORIZED);
    }

    @Test
    @DisplayName("WALLET_TOPUP enforces VNPAY + self payee, credits available balance with balanced double-entry ledger, and is IPN idempotent")
    void walletTopUpShouldEnforceVnpayAndPostBalancedDoubleEntryOnIpn() {
        WalletRepository walletRepository = mock(WalletRepository.class);
        WalletLedgerEntryRepository ledgerRepository = mock(WalletLedgerEntryRepository.class);
        PaymentTransactionRepository txnRepository = mock(PaymentTransactionRepository.class);
        EscrowHoldRepository escrowRepository = mock(EscrowHoldRepository.class);
        PaymentWebhookLogRepository webhookLogRepository = mock(PaymentWebhookLogRepository.class);
        IamFacade iamFacade = mock(IamFacade.class);
        ApplicationEventPublisher eventPublisher = mock(ApplicationEventPublisher.class);

        Map<UUID, Wallet> walletsById = new HashMap<>();
        Map<String, PaymentTransaction> txnsByCode = new HashMap<>();
        Map<String, PaymentWebhookLog> webhooksByKey = new HashMap<>();
        List<WalletLedgerEntry> ledgerEntries = new ArrayList<>();

        when(iamFacade.isActiveUser(any(UUID.class))).thenReturn(true);

        lenient().when(walletRepository.findByOwnerUserId(any(UUID.class))).thenAnswer(inv -> {
            UUID ownerId = inv.getArgument(0);
            return walletsById.values().stream()
                    .filter(w -> ownerId.equals(w.getOwnerUserId()))
                    .findFirst();
        });
        lenient().when(walletRepository.findByWalletType(any(WalletType.class))).thenAnswer(inv -> {
            WalletType wt = inv.getArgument(0);
            return walletsById.values().stream()
                    .filter(w -> w.getWalletType() == wt)
                    .findFirst();
        });
        lenient().when(walletRepository.save(any(Wallet.class))).thenAnswer(inv -> {
            Wallet w = inv.getArgument(0);
            if (w.getId() == null) {
                w.setId(UUID.randomUUID());
            }
            walletsById.put(w.getId(), w);
            return w;
        });
        lenient().when(walletRepository.findAllByIdInOrderByIdAscForUpdate(anyCollection())).thenAnswer(inv -> {
            CollectionIds:
            {
                @SuppressWarnings("unchecked")
                var ids = (java.util.Collection<UUID>) inv.getArgument(0);
                return ids.stream()
                        .map(walletsById::get)
                        .sorted(Comparator.comparing(w -> w.getId().toString()))
                        .toList();
            }
        });
        lenient().when(ledgerRepository.saveAll(anyCollection())).thenAnswer(inv -> {
            @SuppressWarnings("unchecked")
            var batch = (java.util.Collection<WalletLedgerEntry>) inv.getArgument(0);
            for (WalletLedgerEntry e : batch) {
                if (e.getId() == null) {
                    e.setId(UUID.randomUUID());
                }
                ledgerEntries.add(e);
            }
            return new ArrayList<>(batch);
        });

        lenient().when(txnRepository.save(any(PaymentTransaction.class))).thenAnswer(inv -> {
            PaymentTransaction t = inv.getArgument(0);
            if (t.getId() == null) {
                t.setId(UUID.randomUUID());
            }
            txnsByCode.put(t.getTxnCode(), t);
            return t;
        });
        lenient().when(txnRepository.findByTxnCodeForUpdate(anyString()))
                .thenAnswer(inv -> Optional.ofNullable(txnsByCode.get(inv.getArgument(0))));

        lenient().when(webhookLogRepository.findByEventIdempotencyKey(anyString()))
                .thenAnswer(inv -> Optional.ofNullable(webhooksByKey.get(inv.getArgument(0))));
        lenient().when(webhookLogRepository.save(any(PaymentWebhookLog.class))).thenAnswer(inv -> {
            PaymentWebhookLog log = inv.getArgument(0);
            webhooksByKey.put(log.getEventIdempotencyKey(), log);
            return log;
        });

        VnpayProperties props = new VnpayProperties();
        props.setTmnCode("ANALOG01");
        props.setHashSecret("VNPAY_TEST_SECRET_2026_ANALOGHUB_KEY");
        props.setPayUrl("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html");
        props.setReturnUrl("https://app.analoghub.vn/orders/payment-callback");
        props.setTimeoutMinutes(15);

        VnpayGatewayService vnpayGatewayService = new VnpayGatewayService(props, null);
        WalletLedgerService walletLedgerService = new WalletLedgerService(walletRepository, ledgerRepository);
        PaymentCheckoutService checkoutService = new PaymentCheckoutService(
                txnRepository,
                escrowRepository,
                webhookLogRepository,
                walletLedgerService,
                vnpayGatewayService,
                iamFacade,
                null,
                eventPublisher
        );

        UUID userId = UUID.randomUUID();
        UUID otherUserId = UUID.randomUUID();
        UUID topUpRefId = UUID.randomUUID();

        // 1. INTERNAL_WALLET forbidden for WALLET_TOPUP
        assertThatThrownBy(() -> checkoutService.createCheckoutForUser(
                userId,
                new CreateCheckoutRequest(
                        PaymentPurpose.WALLET_TOPUP,
                        topUpRefId,
                        "TOPUP-001",
                        userId,
                        new BigDecimal("500000.00"),
                        GatewayProvider.INTERNAL_WALLET,
                        null,
                        null,
                        "vn"
                ),
                "127.0.0.1"
        ))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.VALIDATION_ERROR);

        // 2. payeeUserId != currentUserId forbidden for WALLET_TOPUP
        assertThatThrownBy(() -> checkoutService.createCheckoutForUser(
                userId,
                new CreateCheckoutRequest(
                        PaymentPurpose.WALLET_TOPUP,
                        topUpRefId,
                        "TOPUP-002",
                        otherUserId,
                        new BigDecimal("500000.00"),
                        GatewayProvider.VNPAY,
                        null,
                        null,
                        "vn"
                ),
                "127.0.0.1"
        ))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.ACCESS_DENIED);

        // 3. Valid VNPAY WALLET_TOPUP checkout + IPN confirmation
        CheckoutResponse checkout = checkoutService.createCheckoutForUser(
                userId,
                new CreateCheckoutRequest(
                        PaymentPurpose.WALLET_TOPUP,
                        topUpRefId,
                        "TOPUP-003",
                        userId,
                        new BigDecimal("500000.00"),
                        GatewayProvider.VNPAY,
                        "NCB",
                        null,
                        "vn"
                ),
                "127.0.0.1"
        );
        assertThat(checkout.checkoutUrl()).contains("vnp_TxnRef=" + checkout.txnCode());

        Map<String, String> ipnParams = new TreeMap<>();
        ipnParams.put("vnp_TxnRef", checkout.txnCode());
        ipnParams.put("vnp_Amount", "50000000");
        ipnParams.put("vnp_ResponseCode", "00");
        ipnParams.put("vnp_TransactionStatus", "00");
        ipnParams.put("vnp_TransactionNo", "14556677");
        ipnParams.put("vnp_PayDate", "20261210190000");
        ipnParams.put("vnp_SecureHash", vnpayGatewayService.computeSecureHash(ipnParams));

        VnpayIpnResponse firstIpn = checkoutService.processVnpayIpn(ipnParams);
        assertThat(firstIpn.rspCode()).isEqualTo("00");

        // Duplicate IPN with different vnp_TransactionNo for same txnCode is still idempotent (no double credit)
        Map<String, String> duplicateTxnCodeIpn = new TreeMap<>(ipnParams);
        duplicateTxnCodeIpn.put("vnp_TransactionNo", "14556678");
        duplicateTxnCodeIpn.remove("vnp_SecureHash");
        duplicateTxnCodeIpn.put("vnp_SecureHash", vnpayGatewayService.computeSecureHash(duplicateTxnCodeIpn));
        VnpayIpnResponse secondIpn = checkoutService.processVnpayIpn(duplicateTxnCodeIpn);
        assertThat(secondIpn.rspCode()).isEqualTo("02");

        // Verify user available balance credited once (500,000.00 VND), no EscrowHold created, and ledger balanced
        Wallet userWallet = walletsById.values().stream()
                .filter(w -> userId.equals(w.getOwnerUserId()))
                .findFirst()
                .orElseThrow();
        assertThat(userWallet.getAvailableBalanceVnd()).isEqualByComparingTo("500000.00");
        verify(escrowRepository, never()).save(any());

        assertThat(ledgerEntries).hasSize(2);
        walletLedgerService.assertEntriesBalanced(ledgerEntries);
        assertThat(ledgerEntries)
                .filteredOn(e -> e.getEntryDirection() == LedgerEntryDirection.CREDIT)
                .singleElement()
                .satisfies(credit -> {
                    assertThat(credit.getWalletId()).isEqualTo(userWallet.getId());
                    assertThat(credit.getEntryType()).isEqualTo(LedgerEntryType.WALLET_TOPUP);
                    assertThat(credit.getAmountVnd()).isEqualByComparingTo("500000.00");
                });
    }

    @Test
    @DisplayName("Chat attachment presign allows conversation participant and rejects non-member with 403 ACCESS_DENIED")
    void chatAttachmentPresignShouldEnforceParticipantAccessAndValidateFormat() {
        ConversationRepository conversationRepository = mock(ConversationRepository.class);
        ConversationParticipantRepository participantRepository = mock(ConversationParticipantRepository.class);
        StorageService storageService = mock(StorageService.class);

        UUID conversationId = UUID.randomUUID();
        UUID memberId = UUID.randomUUID();
        UUID outsiderId = UUID.randomUUID();

        when(conversationRepository.existsById(conversationId)).thenReturn(true);
        when(participantRepository.existsByConversationIdAndUserId(conversationId, memberId)).thenReturn(true);
        when(participantRepository.existsByConversationIdAndUserId(conversationId, outsiderId)).thenReturn(false);

        String expectedKey = "private/chat/" + conversationId + "/sample.jpg";
        when(storageService.generateChatAttachmentUploadUrl(
                eq(conversationId),
                eq("nikon-fm2.jpg"),
                eq("image/jpeg"),
                eq(2_048_000L)
        )).thenReturn(new StorageService.PresignedUploadResult(
                expectedKey,
                "https://minio.local/presigned-put",
                900L
        ));
        when(storageService.resolveReadUrl(expectedKey)).thenReturn("https://minio.local/presigned-get");

        ConversationService conversationService = new ConversationService(
                conversationRepository,
                participantRepository,
                mock(MessageRepository.class),
                mock(IamFacade.class),
                storageService,
                mock(StompNotificationPublisher.class),
                mock(ApplicationEventPublisher.class),
                mock(StringRedisTemplate.class)
        );

        // Outsider rejected with 403 ACCESS_DENIED
        assertThatThrownBy(() -> conversationService.presignChatAttachment(
                outsiderId,
                conversationId,
                new ChatAttachmentPresignRequest("nikon-fm2.jpg", "image/jpeg", 2_048_000L)
        ))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode")
                .isEqualTo(ErrorCode.ACCESS_DENIED);

        // Member succeeds and receives s3Key matching ChatMessageService's private/chat/{conversationId}/ prefix
        ChatAttachmentPresignResponse presigned = conversationService.presignChatAttachment(
                memberId,
                conversationId,
                new ChatAttachmentPresignRequest("nikon-fm2.jpg", "image/jpeg", 2_048_000L)
        );
        assertThat(presigned.s3Key()).isEqualTo(expectedKey);
        assertThat(presigned.uploadUrl()).isEqualTo("https://minio.local/presigned-put");
    }
}
