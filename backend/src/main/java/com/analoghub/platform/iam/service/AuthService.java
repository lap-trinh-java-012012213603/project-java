package com.analoghub.platform.iam.service;

import com.analoghub.platform.common.exception.AuthException;
import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.security.LabMembershipLookup;
import com.analoghub.platform.common.storage.StorageService;
import com.analoghub.platform.iam.domain.Role;
import com.analoghub.platform.iam.domain.User;
import com.analoghub.platform.iam.domain.UserRole;
import com.analoghub.platform.iam.dto.AccountStatus;
import com.analoghub.platform.iam.dto.AuthProvider;
import com.analoghub.platform.iam.dto.AuthTokenResponse;
import com.analoghub.platform.iam.dto.AuthUserDto;
import com.analoghub.platform.iam.dto.ChangePasswordRequest;
import com.analoghub.platform.iam.dto.ChangePasswordResponse;
import com.analoghub.platform.iam.dto.ForgotPasswordRequest;
import com.analoghub.platform.iam.dto.ForgotPasswordResponse;
import com.analoghub.platform.iam.dto.GoogleOAuth2LoginRequest;
import com.analoghub.platform.iam.dto.LoginRequest;
import com.analoghub.platform.iam.dto.LogoutRequest;
import com.analoghub.platform.iam.dto.LogoutResponse;
import com.analoghub.platform.iam.dto.RefreshTokenRequest;
import com.analoghub.platform.iam.dto.RegisterUserRequest;
import com.analoghub.platform.iam.dto.ResetPasswordRequest;
import com.analoghub.platform.iam.dto.ResetPasswordResponse;
import com.analoghub.platform.iam.dto.RoleCode;
import com.analoghub.platform.iam.dto.StylePreferencesDto;
import com.analoghub.platform.iam.event.UserRegisteredEvent;
import com.analoghub.platform.iam.repository.RoleRepository;
import com.analoghub.platform.iam.repository.UserRepository;
import com.analoghub.platform.iam.repository.UserRoleRepository;
import com.analoghub.platform.security.AuthenticatedUser;
import com.analoghub.platform.security.JwtTokenProvider;
import com.analoghub.platform.security.SecurityContextUtils;
import com.analoghub.platform.security.TokenBlacklistRedis;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Slf4j
@Service
public class AuthService {

    public static final String LOGIN_ATTEMPTS_KEY_PREFIX = "auth:login_attempts:";
    public static final String PASSWORD_RESET_KEY_PREFIX = "auth:pwd_reset:";
    public static final Duration PASSWORD_RESET_TTL = Duration.ofMinutes(15);
    private static final String GENERIC_FORGOT_PASSWORD_MESSAGE =
            "Nếu địa chỉ email tồn tại trên hệ thống, hướng dẫn đặt lại mật khẩu đã được gửi.";
    private static final int MAX_LOGIN_ATTEMPTS = 5;
    private static final Duration LOGIN_LOCKOUT_TTL = Duration.ofMinutes(15);
    private static final String TOKEN_TYPE_BEARER = "Bearer";
    private static final String DUMMY_BCRYPT_HASH = "$2a$10$7EqJtq98hPqEX7fNZaFWoOHi6M1ws4cH2c.8eK2p8e8R5v2t9w5yW";
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final UserRoleRepository userRoleRepository;
    private final RefreshTokenFamilyService refreshTokenFamilyService;
    private final JwtTokenProvider jwtTokenProvider;
    private final TokenBlacklistRedis tokenBlacklistRedis;
    private final PasswordEncoder passwordEncoder;
    private final StringRedisTemplate stringRedisTemplate;
    private final GoogleIdTokenVerifier googleIdTokenVerifier;
    private final ApplicationEventPublisher eventPublisher;
    private final StorageService storageService;
    private final @Nullable LabMembershipLookup labMembershipLookup;
    private final @Nullable ObjectProvider<JavaMailSender> mailSenderProvider;
    private final String mailFromAddress;

    public AuthService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            UserRoleRepository userRoleRepository,
            RefreshTokenFamilyService refreshTokenFamilyService,
            JwtTokenProvider jwtTokenProvider,
            TokenBlacklistRedis tokenBlacklistRedis,
            PasswordEncoder passwordEncoder,
            StringRedisTemplate stringRedisTemplate,
            GoogleIdTokenVerifier googleIdTokenVerifier,
            ApplicationEventPublisher eventPublisher,
            StorageService storageService
    ) {
        this(
                userRepository,
                roleRepository,
                userRoleRepository,
                refreshTokenFamilyService,
                jwtTokenProvider,
                tokenBlacklistRedis,
                passwordEncoder,
                stringRedisTemplate,
                googleIdTokenVerifier,
                eventPublisher,
                storageService,
                null,
                null,
                "noreply@analoghub.vn"
        );
    }

    public AuthService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            UserRoleRepository userRoleRepository,
            RefreshTokenFamilyService refreshTokenFamilyService,
            JwtTokenProvider jwtTokenProvider,
            TokenBlacklistRedis tokenBlacklistRedis,
            PasswordEncoder passwordEncoder,
            StringRedisTemplate stringRedisTemplate,
            GoogleIdTokenVerifier googleIdTokenVerifier,
            ApplicationEventPublisher eventPublisher,
            StorageService storageService,
            @Nullable LabMembershipLookup labMembershipLookup
    ) {
        this(
                userRepository,
                roleRepository,
                userRoleRepository,
                refreshTokenFamilyService,
                jwtTokenProvider,
                tokenBlacklistRedis,
                passwordEncoder,
                stringRedisTemplate,
                googleIdTokenVerifier,
                eventPublisher,
                storageService,
                labMembershipLookup,
                null,
                "noreply@analoghub.vn"
        );
    }

    public AuthService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            UserRoleRepository userRoleRepository,
            RefreshTokenFamilyService refreshTokenFamilyService,
            JwtTokenProvider jwtTokenProvider,
            TokenBlacklistRedis tokenBlacklistRedis,
            PasswordEncoder passwordEncoder,
            StringRedisTemplate stringRedisTemplate,
            GoogleIdTokenVerifier googleIdTokenVerifier,
            ApplicationEventPublisher eventPublisher,
            StorageService storageService,
            @Nullable ObjectProvider<JavaMailSender> mailSenderProvider,
            String mailFromAddress
    ) {
        this(
                userRepository,
                roleRepository,
                userRoleRepository,
                refreshTokenFamilyService,
                jwtTokenProvider,
                tokenBlacklistRedis,
                passwordEncoder,
                stringRedisTemplate,
                googleIdTokenVerifier,
                eventPublisher,
                storageService,
                null,
                mailSenderProvider,
                mailFromAddress
        );
    }

    @Autowired
    public AuthService(
            UserRepository userRepository,
            RoleRepository roleRepository,
            UserRoleRepository userRoleRepository,
            RefreshTokenFamilyService refreshTokenFamilyService,
            JwtTokenProvider jwtTokenProvider,
            TokenBlacklistRedis tokenBlacklistRedis,
            PasswordEncoder passwordEncoder,
            StringRedisTemplate stringRedisTemplate,
            GoogleIdTokenVerifier googleIdTokenVerifier,
            ApplicationEventPublisher eventPublisher,
            StorageService storageService,
            @Nullable LabMembershipLookup labMembershipLookup,
            @Nullable ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${spring.mail.username:noreply@analoghub.vn}") String mailFromAddress
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.userRoleRepository = userRoleRepository;
        this.refreshTokenFamilyService = refreshTokenFamilyService;
        this.jwtTokenProvider = jwtTokenProvider;
        this.tokenBlacklistRedis = tokenBlacklistRedis;
        this.passwordEncoder = passwordEncoder;
        this.stringRedisTemplate = stringRedisTemplate;
        this.googleIdTokenVerifier = googleIdTokenVerifier;
        this.eventPublisher = eventPublisher;
        this.storageService = storageService;
        this.labMembershipLookup = labMembershipLookup;
        this.mailSenderProvider = mailSenderProvider;
        this.mailFromAddress = (mailFromAddress == null || mailFromAddress.isBlank())
                ? "noreply@analoghub.vn"
                : mailFromAddress.trim();
    }

    @Transactional
    public AuthTokenResponse register(RegisterUserRequest request, String userAgent) {
        String normalizedEmail = normalizeEmail(request.email());
        String normalizedPhone = normalizeVnPhone(request.phoneNumber());

        if (userRepository.existsByEmailAndDeletedAtIsNull(normalizedEmail)) {
            throw new BusinessException(
                    ErrorCode.EMAIL_ALREADY_EXISTS,
                    "Địa chỉ email '" + normalizedEmail + "' đã được sử dụng bởi một tài khoản khác."
            );
        }
        if (userRepository.existsByPhoneNumberAndDeletedAtIsNull(normalizedPhone)) {
            throw new BusinessException(
                    ErrorCode.PHONE_ALREADY_EXISTS,
                    "Số điện thoại '" + normalizedPhone + "' đã được đăng ký bởi một tài khoản khác."
            );
        }

        Map<String, Object> stylePrefsMap = request.stylePreferences() != null
                ? request.stylePreferences().toMap()
                : new LinkedHashMap<>();

        User user = User.builder()
                .email(normalizedEmail)
                .phoneNumber(normalizedPhone)
                .passwordHash(passwordEncoder.encode(request.password()))
                .fullName(request.fullName().trim())
                .accountStatus(AccountStatus.ACTIVE)
                .authProvider(AuthProvider.LOCAL)
                .stylePreferences(stylePrefsMap)
                .build();
        user = userRepository.save(user);

        assignDefaultCustomerRole(user.getId());
        Set<RoleCode> roles = Set.of(RoleCode.CUSTOMER);

        RefreshTokenFamilyService.IssuedRefreshToken issuedRefresh =
                refreshTokenFamilyService.createNewTokenFamily(user.getId(), userAgent);
        List<LabMembershipLookup.LabMembershipSummary> labMemberships = resolveUserLabMemberships(user.getId());
        String accessToken = issueJwtAccessToken(user.getId(), roles, extractLabIds(labMemberships));

        eventPublisher.publishEvent(new UserRegisteredEvent(
                user.getId(),
                user.getEmail(),
                user.getFullName(),
                Instant.now()
        ));

        return buildAuthTokenResponse(user, roles, labMemberships, accessToken, issuedRefresh, null, null);
    }

    @Transactional(noRollbackFor = {AuthException.class, BusinessException.class})
    public AuthTokenResponse login(LoginRequest request, String userAgent) {
        String normalizedEmail = normalizeEmail(request.email());
        ensureNotBruteForceLocked(normalizedEmail);

        Optional<User> userOpt = userRepository.findByEmailAndDeletedAtIsNull(normalizedEmail);
        if (userOpt.isEmpty() || userOpt.get().getPasswordHash() == null) {
            passwordEncoder.matches(request.password(), DUMMY_BCRYPT_HASH);
            int remaining = recordFailedLoginAttempt(normalizedEmail);
            throw buildInvalidCredentialsException(remaining);
        }

        User user = userOpt.get();
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            int remaining = recordFailedLoginAttempt(normalizedEmail);
            throw buildInvalidCredentialsException(remaining);
        }

        clearFailedLoginAttempts(normalizedEmail);
        requireActiveAccount(user);

        Set<RoleCode> roles = resolveUserRoles(user.getId());
        String deviceInfo = (request.deviceInfo() != null && !request.deviceInfo().isBlank())
                ? request.deviceInfo().trim()
                : userAgent;

        RefreshTokenFamilyService.IssuedRefreshToken issuedRefresh =
                refreshTokenFamilyService.createNewTokenFamily(user.getId(), deviceInfo);
        List<LabMembershipLookup.LabMembershipSummary> labMemberships = resolveUserLabMemberships(user.getId());
        String accessToken = issueJwtAccessToken(user.getId(), roles, extractLabIds(labMemberships));

        return buildAuthTokenResponse(user, roles, labMemberships, accessToken, issuedRefresh, null, null);
    }

    @Transactional
    public AuthTokenResponse loginWithGoogle(GoogleOAuth2LoginRequest request, String userAgent) {
        GoogleIdTokenVerifier.GoogleUserPayload googleUser = googleIdTokenVerifier.verify(request.idToken());
        String normalizedEmail = normalizeEmail(googleUser.email());

        Optional<User> existingOpt = userRepository
                .findByAuthProviderAndProviderIdAndDeletedAtIsNull(AuthProvider.GOOGLE, googleUser.sub())
                .or(() -> userRepository.findByEmailAndDeletedAtIsNull(normalizedEmail));

        boolean isNewUser;
        User user;
        Set<RoleCode> roles;

        if (existingOpt.isEmpty()) {
            isNewUser = true;
            user = User.builder()
                    .email(normalizedEmail)
                    .fullName(googleUser.fullName())
                    .accountStatus(AccountStatus.ACTIVE)
                    .authProvider(AuthProvider.GOOGLE)
                    .providerId(googleUser.sub())
                    .stylePreferences(new LinkedHashMap<>())
                    .build();
            user = userRepository.save(user);
            assignDefaultCustomerRole(user.getId());
            roles = Set.of(RoleCode.CUSTOMER);

            eventPublisher.publishEvent(new UserRegisteredEvent(
                    user.getId(),
                    user.getEmail(),
                    user.getFullName(),
                    Instant.now()
            ));
        } else {
            isNewUser = false;
            user = existingOpt.get();
            requireActiveAccount(user);

            if (user.getProviderId() == null || user.getProviderId().isBlank()) {
                user.setProviderId(googleUser.sub());
                user = userRepository.save(user);
            }
            roles = resolveUserRoles(user.getId());
        }

        String deviceInfo = (request.deviceInfo() != null && !request.deviceInfo().isBlank())
                ? request.deviceInfo().trim()
                : userAgent;

        RefreshTokenFamilyService.IssuedRefreshToken issuedRefresh =
                refreshTokenFamilyService.createNewTokenFamily(user.getId(), deviceInfo);
        List<LabMembershipLookup.LabMembershipSummary> labMemberships = resolveUserLabMemberships(user.getId());
        String accessToken = issueJwtAccessToken(user.getId(), roles, extractLabIds(labMemberships));

        return buildAuthTokenResponse(user, roles, labMemberships, accessToken, issuedRefresh, isNewUser, googleUser.pictureUrl());
    }

    @Transactional(noRollbackFor = {AuthException.class, BusinessException.class})
    public AuthTokenResponse refreshToken(RefreshTokenRequest request, String userAgent) {
        RefreshTokenFamilyService.IssuedRefreshToken rotated =
                refreshTokenFamilyService.validateAndRotate(request.refreshToken(), userAgent);

        UUID userId = rotated.tokenEntity().getUserId();
        User user = userRepository.findByIdAndDeletedAtIsNull(userId)
                .orElseThrow(() -> new AuthException(
                        ErrorCode.REFRESH_TOKEN_EXPIRED,
                        "Tài khoản người dùng không tồn tại hoặc đã bị vô hiệu hóa."
                ));

        if (!user.isActive()) {
            refreshTokenFamilyService.revokeAllUserTokens(userId);
            throw new AuthException(
                    ErrorCode.ACCOUNT_LOCKED_OR_DISABLED,
                    "Tài khoản của bạn đã bị tạm ngưng hoặc khóa vĩnh viễn."
            );
        }

        Set<RoleCode> roles = resolveUserRoles(userId);
        List<UUID> labIds = resolveUserLabIds(userId);
        String accessToken = issueJwtAccessToken(userId, roles, labIds);

        return AuthTokenResponse.builder()
                .accessToken(accessToken)
                .refreshToken(rotated.rawRefreshToken())
                .tokenType(TOKEN_TYPE_BEARER)
                .expiresInSeconds(resolveAccessExpiresInSeconds())
                .refreshExpiresInSeconds(rotated.expiresInSeconds())
                .build();
    }

    @Transactional
    public LogoutResponse logout(LogoutRequest request) {
        AuthenticatedUser currentUser = SecurityContextUtils.getRequiredCurrentUser();
        UUID userId = currentUser.getUserId();
        String jti = currentUser.getJti();

        if (jti != null && !jti.isBlank()) {
            Instant expiresAt = currentUser.getExpiresAt() != null
                    ? currentUser.getExpiresAt()
                    : Instant.now().plusMillis(jwtTokenProvider.getAccessExpirationMs());
            Duration remainingTtl = Duration.between(Instant.now(), expiresAt);
            tokenBlacklistRedis.blacklistToken(jti, remainingTtl, "USER_LOGOUT");
        }

        boolean logoutAllDevices = request != null && Boolean.TRUE.equals(request.logoutAllDevices());
        if (logoutAllDevices) {
            refreshTokenFamilyService.revokeAllUserTokens(userId);
        } else if (request != null && request.refreshToken() != null && !request.refreshToken().isBlank()) {
            refreshTokenFamilyService.revokeSingleToken(userId, request.refreshToken());
        }

        return new LogoutResponse(jti, logoutAllDevices, Instant.now());
    }

    @Transactional
    public ChangePasswordResponse changePassword(ChangePasswordRequest request) {
        AuthenticatedUser currentUser = SecurityContextUtils.getRequiredCurrentUser();
        UUID userId = currentUser.getUserId();

        if (!request.newPassword().equals(request.confirmNewPassword())) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_ERROR,
                    "Mật khẩu mới và xác nhận mật khẩu không khớp nhau."
            );
        }
        if (request.newPassword().equals(request.currentPassword())) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_ERROR,
                    "Mật khẩu mới không được trùng với mật khẩu hiện tại."
            );
        }

        User user = userRepository.findByIdForUpdate(userId)
                .or(() -> userRepository.findByIdAndDeletedAtIsNull(userId))
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.USER_NOT_FOUND,
                        "Không tìm thấy hồ sơ người dùng."
                ));

        if (user.getPasswordHash() == null || !passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new AuthException(
                    ErrorCode.INVALID_CREDENTIALS,
                    "Mật khẩu hiện tại không chính xác."
            );
        }

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.saveAndFlush(user);

        if (currentUser.getJti() != null && !currentUser.getJti().isBlank()) {
            Instant expiresAt = currentUser.getExpiresAt() != null
                    ? currentUser.getExpiresAt()
                    : Instant.now().plusMillis(jwtTokenProvider.getAccessExpirationMs());
            tokenBlacklistRedis.blacklistToken(
                    currentUser.getJti(),
                    Duration.between(Instant.now(), expiresAt),
                    "PASSWORD_CHANGED"
            );
        }
        refreshTokenFamilyService.revokeAllUserTokens(userId);

        return new ChangePasswordResponse(Instant.now());
    }

    @Transactional(readOnly = true)
    public ForgotPasswordResponse forgotPassword(ForgotPasswordRequest request) {
        String normalizedEmail = normalizeEmail(request.email());
        Instant now = Instant.now();

        Optional<User> userOpt = userRepository.findByEmailAndDeletedAtIsNull(normalizedEmail);
        if (userOpt.isPresent() && userOpt.get().isActive()) {
            User user = userOpt.get();
            String resetToken = generatePasswordResetToken();
            storePasswordResetTokenInRedis(resetToken, user.getId());
            sendPasswordResetEmail(user.getEmail(), user.getFullName(), resetToken);
        }

        return new ForgotPasswordResponse(GENERIC_FORGOT_PASSWORD_MESSAGE, now);
    }

    @Transactional
    public ResetPasswordResponse resetPassword(ResetPasswordRequest request) {
        if (request.confirmNewPassword() != null
                && !request.confirmNewPassword().isBlank()
                && !request.newPassword().equals(request.confirmNewPassword())) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_ERROR,
                    "Mật khẩu mới và xác nhận mật khẩu không khớp nhau."
            );
        }

        String normalizedToken = request.token().trim();
        String redisKey = PASSWORD_RESET_KEY_PREFIX + normalizedToken;
        UUID userId = consumePasswordResetToken(redisKey);

        User user = userRepository.findByIdForUpdate(userId)
                .or(() -> userRepository.findByIdAndDeletedAtIsNull(userId))
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.USER_NOT_FOUND,
                        "Không tìm thấy hồ sơ người dùng."
                ));

        requireActiveAccount(user);

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.saveAndFlush(user);

        clearFailedLoginAttempts(user.getEmail());
        Instant resetAt = Instant.now();
        refreshTokenFamilyService.revokeAllUserTokens(userId);
        tokenBlacklistRedis.recordUserRevokedAfter(userId, resetAt);

        return new ResetPasswordResponse(resetAt);
    }

    // =========================================================================
    // INTERNAL HELPERS
    // =========================================================================

    private static String generatePasswordResetToken() {
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private void storePasswordResetTokenInRedis(String token, UUID userId) {
        if (stringRedisTemplate == null) {
            throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR, "Dịch vụ phiên tạm Redis chưa sẵn sàng.");
        }
        ValueOperations<String, String> ops = stringRedisTemplate.opsForValue();
        if (ops == null) {
            throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR, "Dịch vụ phiên tạm Redis chưa sẵn sàng.");
        }
        ops.set(PASSWORD_RESET_KEY_PREFIX + token, userId.toString(), PASSWORD_RESET_TTL);
    }

    private UUID consumePasswordResetToken(String redisKey) {
        if (stringRedisTemplate == null) {
            throw new AuthException(ErrorCode.UNAUTHORIZED, "Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.");
        }
        ValueOperations<String, String> ops = stringRedisTemplate.opsForValue();
        String rawUserId = ops != null ? ops.get(redisKey) : null;
        if (rawUserId == null || rawUserId.isBlank()) {
            throw new AuthException(ErrorCode.UNAUTHORIZED, "Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.");
        }
        stringRedisTemplate.delete(redisKey);
        try {
            return UUID.fromString(rawUserId.trim());
        } catch (IllegalArgumentException ex) {
            throw new AuthException(ErrorCode.UNAUTHORIZED, "Mã đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.");
        }
    }

    private void sendPasswordResetEmail(String recipientEmail, String fullName, String resetToken) {
        JavaMailSender mailSender = mailSenderProvider != null ? mailSenderProvider.getIfAvailable() : null;
        if (mailSender == null) {
            log.warn("[AuthService] JavaMailSender not configured; skipping password reset email dispatch for {}", recipientEmail);
            return;
        }
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(mailFromAddress);
            message.setTo(recipientEmail);
            message.setSubject("[AnalogHub] Yêu cầu đặt lại mật khẩu tài khoản");
            message.setText(
                    "Xin chào " + fullName + ",\n\n"
                            + "Mã xác thực đặt lại mật khẩu AnalogHub của bạn (hiệu lực 15 phút): "
                            + resetToken + "\n\n"
                            + "Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email."
            );
            mailSender.send(message);
        } catch (Exception ex) {
            log.warn("[AuthService] Failed to send password reset email to {}: {}", recipientEmail, ex.getMessage());
        }
    }

    private void assignDefaultCustomerRole(UUID userId) {
        Role customerRole = roleRepository.findByCode(RoleCode.CUSTOMER)
                .orElseThrow(() -> new BusinessException(
                        ErrorCode.INTERNAL_SERVER_ERROR,
                        "Vai trò mặc định CUSTOMER chưa được khởi tạo trong hệ thống."
                ));
        UserRole userRole = UserRole.builder()
                .userId(userId)
                .roleId(customerRole.getId())
                .grantedAt(Instant.now())
                .build();
        userRoleRepository.save(userRole);
    }

    private Set<RoleCode> resolveUserRoles(UUID userId) {
        Set<RoleCode> roles = userRoleRepository.findRoleCodesByUserId(userId);
        if (roles == null || roles.isEmpty()) {
            return Set.of(RoleCode.CUSTOMER);
        }
        return new LinkedHashSet<>(roles);
    }

    private List<LabMembershipLookup.LabMembershipSummary> resolveUserLabMemberships(UUID userId) {
        if (labMembershipLookup == null || userId == null) {
            return List.of();
        }
        try {
            List<LabMembershipLookup.LabMembershipSummary> memberships =
                    labMembershipLookup.findLabMembershipsByMemberUserId(userId);
            return memberships != null ? memberships : List.of();
        } catch (Exception ex) {
            log.warn("[AuthService] Failed to resolve lab memberships for userId={}: {}", userId, ex.getMessage());
            return List.of();
        }
    }

    private List<UUID> resolveUserLabIds(UUID userId) {
        if (labMembershipLookup == null || userId == null) {
            return List.of();
        }
        try {
            List<UUID> labIds = labMembershipLookup.findLabIdsByMemberUserId(userId);
            if (labIds == null || labIds.isEmpty()) {
                return List.of();
            }
            return labIds.stream().filter(Objects::nonNull).distinct().toList();
        } catch (Exception ex) {
            log.warn("[AuthService] Failed to resolve labIds for userId={}: {}", userId, ex.getMessage());
            return List.of();
        }
    }

    private static List<UUID> extractLabIds(List<LabMembershipLookup.LabMembershipSummary> memberships) {
        if (memberships == null || memberships.isEmpty()) {
            return List.of();
        }
        return memberships.stream()
                .filter(Objects::nonNull)
                .map(LabMembershipLookup.LabMembershipSummary::labId)
                .filter(Objects::nonNull)
                .distinct()
                .toList();
    }

    private static List<Map<String, Object>> toLabMembershipMaps(
            List<LabMembershipLookup.LabMembershipSummary> memberships
    ) {
        if (memberships == null || memberships.isEmpty()) {
            return List.of();
        }
        return memberships.stream()
                .filter(m -> m != null && m.labId() != null)
                .map(m -> {
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("labId", m.labId());
                    if (m.labName() != null) {
                        item.put("labName", m.labName());
                    }
                    if (m.labSlug() != null) {
                        item.put("labSlug", m.labSlug());
                    }
                    if (m.memberRole() != null) {
                        item.put("memberRole", m.memberRole());
                    }
                    return item;
                })
                .toList();
    }

    private String issueJwtAccessToken(UUID userId, Set<RoleCode> roles, List<UUID> labIds) {
        List<String> roleNames = roles.stream().map(RoleCode::name).toList();
        return jwtTokenProvider.generateAccessToken(userId, roleNames, labIds != null ? labIds : List.of());
    }

    private long resolveAccessExpiresInSeconds() {
        long ms = jwtTokenProvider.getAccessExpirationMs();
        return ms > 0 ? ms / 1000L : 900L;
    }

    private AuthTokenResponse buildAuthTokenResponse(
            User user,
            Set<RoleCode> roles,
            List<LabMembershipLookup.LabMembershipSummary> labMemberships,
            String accessToken,
            RefreshTokenFamilyService.IssuedRefreshToken issuedRefresh,
            Boolean isNewUser,
            String fallbackAvatarUrl
    ) {
        AuthUserDto userDto = AuthUserDto.builder()
                .id(user.getId())
                .email(user.getEmail())
                .phoneNumber(user.getPhoneNumber())
                .fullName(user.getFullName())
                .avatarUrl(resolveAvatarReadUrl(user.getAvatarKey(), fallbackAvatarUrl))
                .accountStatus(user.getAccountStatus())
                .authProvider(user.getAuthProvider())
                .roles(roles)
                .labMemberships(toLabMembershipMaps(labMemberships))
                .stylePreferences(StylePreferencesDto.fromMap(user.getStylePreferences()))
                .createdAt(user.getCreatedAt())
                .build();

        return AuthTokenResponse.builder()
                .accessToken(accessToken)
                .refreshToken(issuedRefresh.rawRefreshToken())
                .tokenType(TOKEN_TYPE_BEARER)
                .expiresInSeconds(resolveAccessExpiresInSeconds())
                .refreshExpiresInSeconds(issuedRefresh.expiresInSeconds())
                .isNewUser(isNewUser)
                .user(userDto)
                .build();
    }

    private String resolveAvatarReadUrl(String avatarKey, String fallbackAvatarUrl) {
        if (avatarKey == null || avatarKey.isBlank()) {
            return fallbackAvatarUrl;
        }
        String trimmed = avatarKey.trim();
        if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
            return trimmed;
        }
        if (storageService != null) {
            try {
                String resolved = storageService.resolveReadUrl(trimmed);
                if (resolved != null && !resolved.isBlank()) {
                    return resolved;
                }
            } catch (Exception ex) {
                log.debug("[AuthService] Fallback avatarUrl for key={}: {}", trimmed, ex.getMessage());
            }
        }
        return trimmed;
    }

    private void requireActiveAccount(User user) {
        if (user.getAccountStatus() != AccountStatus.ACTIVE) {
            throw new AuthException(
                    ErrorCode.ACCOUNT_LOCKED_OR_DISABLED,
                    "Tài khoản của bạn đang bị tạm khóa hoặc đình chỉ hoạt động."
            );
        }
    }

    private void ensureNotBruteForceLocked(String normalizedEmail) {
        if (stringRedisTemplate == null) {
            return;
        }
        try {
            var ops = stringRedisTemplate.opsForValue();
            if (ops == null) {
                return;
            }
            String rawAttempts = ops.get(LOGIN_ATTEMPTS_KEY_PREFIX + normalizedEmail);
            if (rawAttempts != null) {
                long attempts = Long.parseLong(rawAttempts.trim());
                if (attempts >= MAX_LOGIN_ATTEMPTS) {
                    throw new AuthException(
                            ErrorCode.ACCOUNT_LOCKED_OR_DISABLED,
                            "Tài khoản tạm thời bị khóa 15 phút do nhập sai mật khẩu quá 5 lần liên tiếp."
                    );
                }
            }
        } catch (AuthException ex) {
            throw ex;
        } catch (Exception ex) {
            log.warn("[AuthService] Failed to read login_attempts from Redis for email={}: {}",
                    normalizedEmail, ex.getMessage());
        }
    }

    private int recordFailedLoginAttempt(String normalizedEmail) {
        if (stringRedisTemplate == null) {
            return MAX_LOGIN_ATTEMPTS - 1;
        }
        try {
            var ops = stringRedisTemplate.opsForValue();
            if (ops == null) {
                return MAX_LOGIN_ATTEMPTS - 1;
            }
            String key = LOGIN_ATTEMPTS_KEY_PREFIX + normalizedEmail;
            Long current = ops.increment(key);
            long count = current != null ? current : 1L;
            if (count == 1L) {
                stringRedisTemplate.expire(key, LOGIN_LOCKOUT_TTL);
            }
            return (int) Math.max(0L, MAX_LOGIN_ATTEMPTS - count);
        } catch (Exception ex) {
            log.warn("[AuthService] Failed to increment login_attempts in Redis for email={}: {}",
                    normalizedEmail, ex.getMessage());
            return MAX_LOGIN_ATTEMPTS - 1;
        }
    }

    private void clearFailedLoginAttempts(String normalizedEmail) {
        if (stringRedisTemplate == null) {
            return;
        }
        try {
            stringRedisTemplate.delete(LOGIN_ATTEMPTS_KEY_PREFIX + normalizedEmail);
        } catch (Exception ex) {
            log.debug("[AuthService] Failed to clear login_attempts in Redis for email={}: {}",
                    normalizedEmail, ex.getMessage());
        }
    }

    private static AuthException buildInvalidCredentialsException(int remainingAttempts) {
        if (remainingAttempts > 0) {
            return new AuthException(
                    ErrorCode.INVALID_CREDENTIALS,
                    String.format("Email hoặc mật khẩu không chính xác. Bạn còn %d lần thử trước khi tài khoản bị tạm khóa 15 phút.", remainingAttempts)
            );
        }
        return new AuthException(
                ErrorCode.INVALID_CREDENTIALS,
                "Email hoặc mật khẩu không chính xác. Tài khoản đã bị tạm khóa 15 phút."
        );
    }

    public static String normalizeEmail(String email) {
        if (email == null) {
            return "";
        }
        return email.trim().toLowerCase(Locale.ROOT);
    }

    public static String normalizeVnPhone(String phoneNumber) {
        if (phoneNumber == null) {
            return null;
        }
        String trimmed = phoneNumber.trim();
        if (trimmed.startsWith("+84")) {
            return "0" + trimmed.substring(3);
        }
        return trimmed;
    }
}
