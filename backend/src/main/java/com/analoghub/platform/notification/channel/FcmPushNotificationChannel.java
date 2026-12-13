package com.analoghub.platform.notification.channel;

import com.analoghub.platform.notification.repository.DeviceTokenRepository;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

@Slf4j
@Component
public class FcmPushNotificationChannel {

    private static final String DEFAULT_OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";
    private static final String DEFAULT_FCM_BASE_URL = "https://fcm.googleapis.com";
    private static final String FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";

    private final @Nullable DeviceTokenRepository deviceTokenRepository;
    private final ObjectMapper objectMapper;
    private final String credentialsPath;
    private final String defaultOauthTokenUrl;
    private final String fcmApiBaseUrl;
    private final RestClient restClient;
    private final boolean asyncExecution;
    private final AtomicBoolean unconfiguredWarnLogged = new AtomicBoolean(false);

    private volatile @Nullable ServiceAccountCredentials cachedServiceAccount;
    private volatile @Nullable CachedAccessToken cachedAccessToken;

    public FcmPushNotificationChannel() {
        this(null, new ObjectMapper(), "", DEFAULT_OAUTH_TOKEN_URL, DEFAULT_FCM_BASE_URL, RestClient.create(), true);
    }

    @Autowired
    public FcmPushNotificationChannel(
            @Nullable DeviceTokenRepository deviceTokenRepository,
            @Nullable ObjectMapper objectMapper,
            @Value("${app.notification.fcm.credentials-path:${FIREBASE_CREDENTIALS_PATH:}}") String credentialsPath,
            @Value("${app.notification.fcm.oauth-token-url:https://oauth2.googleapis.com/token}") String defaultOauthTokenUrl,
            @Value("${app.notification.fcm.api-base-url:https://fcm.googleapis.com}") String fcmApiBaseUrl
    ) {
        this(
                deviceTokenRepository,
                objectMapper != null ? objectMapper : new ObjectMapper(),
                credentialsPath,
                defaultOauthTokenUrl,
                fcmApiBaseUrl,
                RestClient.create(),
                true
        );
    }

    public FcmPushNotificationChannel(
            @Nullable DeviceTokenRepository deviceTokenRepository,
            ObjectMapper objectMapper,
            String credentialsPath,
            String defaultOauthTokenUrl,
            String fcmApiBaseUrl,
            RestClient restClient,
            boolean asyncExecution
    ) {
        this.deviceTokenRepository = deviceTokenRepository;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
        this.credentialsPath = credentialsPath != null ? credentialsPath.trim() : "";
        this.defaultOauthTokenUrl = defaultOauthTokenUrl != null && !defaultOauthTokenUrl.isBlank()
                ? defaultOauthTokenUrl.trim()
                : DEFAULT_OAUTH_TOKEN_URL;
        this.fcmApiBaseUrl = fcmApiBaseUrl != null && !fcmApiBaseUrl.isBlank()
                ? trimTrailingSlash(fcmApiBaseUrl)
                : DEFAULT_FCM_BASE_URL;
        this.restClient = restClient != null ? restClient : RestClient.create();
        this.asyncExecution = asyncExecution;
    }

    public void sendPushToDevices(
            UUID recipientUserId,
            List<String> activeTokens,
            String title,
            String body,
            Map<String, Object> dataPayload
    ) {
        if (activeTokens == null || activeTokens.isEmpty()) {
            return;
        }
        if (credentialsPath.isBlank()) {
            if (unconfiguredWarnLogged.compareAndSet(false, true)) {
                log.warn("[FCM] FIREBASE_CREDENTIALS_PATH is not configured; skipping live FCM push dispatch in dev mode");
            } else {
                log.debug("[FCM] Simulated push for user={} across {} device(s)", recipientUserId, activeTokens.size());
            }
            return;
        }

        Runnable task = () -> dispatchMulticast(recipientUserId, activeTokens, title, body, dataPayload);
        if (asyncExecution) {
            Thread.startVirtualThread(task);
        } else {
            task.run();
        }
    }

    public void dispatchMulticast(
            UUID recipientUserId,
            List<String> activeTokens,
            String title,
            String body,
            @Nullable Map<String, Object> dataPayload
    ) {
        ServiceAccountCredentials credentials = loadServiceAccountCredentials();
        if (credentials == null) {
            return;
        }

        String accessToken;
        try {
            accessToken = obtainAccessToken(credentials);
        } catch (Exception ex) {
            log.error("[FCM] Failed to obtain Firebase OAuth2 access token: {}", ex.getMessage());
            return;
        }

        Map<String, String> stringData = toStringMap(dataPayload);
        String sendEndpoint = fcmApiBaseUrl + "/v1/projects/" + credentials.projectId() + "/messages:send";

        for (String token : activeTokens) {
            if (token == null || token.isBlank()) {
                continue;
            }
            sendSingleFcmMessage(recipientUserId, token.trim(), title, body, stringData, sendEndpoint, accessToken);
        }
    }

    private void sendSingleFcmMessage(
            UUID recipientUserId,
            String deviceToken,
            String title,
            String body,
            Map<String, String> data,
            String sendEndpoint,
            String accessToken
    ) {
        Map<String, Object> message = new LinkedHashMap<>();
        message.put("token", deviceToken);
        message.put("notification", Map.of(
                "title", title != null ? title : "",
                "body", body != null ? body : ""
        ));
        if (!data.isEmpty()) {
            message.put("data", data);
        }

        try {
            restClient.post()
                    .uri(sendEndpoint)
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("Authorization", "Bearer " + accessToken)
                    .body(Map.of("message", message))
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientResponseException ex) {
            String responseBody = ex.getResponseBodyAsString();
            if (isUnregisteredTokenResponse(ex.getStatusCode().value(), responseBody)) {
                deactivateInvalidToken(recipientUserId, deviceToken);
            } else {
                log.warn("[FCM] Push delivery failed for user={} status={}: {}",
                        recipientUserId, ex.getStatusCode().value(), ex.getMessage());
            }
        } catch (Exception ex) {
            log.warn("[FCM] Push delivery error for user={}: {}", recipientUserId, ex.getMessage());
        }
    }

    private boolean isUnregisteredTokenResponse(int statusCode, @Nullable String responseBody) {
        if (responseBody != null && responseBody.contains("UNREGISTERED")) {
            return true;
        }
        return statusCode == 404 && responseBody != null && responseBody.contains("Requested entity was not found");
    }

    private void deactivateInvalidToken(@Nullable UUID recipientUserId, String deviceToken) {
        if (deviceTokenRepository == null) {
            return;
        }
        try {
            deviceTokenRepository.findByDeviceToken(deviceToken).ifPresent(entity -> {
                if (entity.isActive()) {
                    entity.setActive(false);
                    deviceTokenRepository.saveAndFlush(entity);
                    log.info("[FCM] Deactivated UNREGISTERED device token for user={}", recipientUserId);
                }
            });
        } catch (Exception ex) {
            log.warn("[FCM] Failed to deactivate UNREGISTERED token: {}", ex.getMessage());
        }
    }

    private @Nullable ServiceAccountCredentials loadServiceAccountCredentials() {
        ServiceAccountCredentials existing = cachedServiceAccount;
        if (existing != null) {
            return existing;
        }
        synchronized (this) {
            if (cachedServiceAccount != null) {
                return cachedServiceAccount;
            }
            try {
                Path path = Path.of(credentialsPath);
                if (!Files.exists(path)) {
                    log.warn("[FCM] Credentials file not found at {}; skipping push dispatch", credentialsPath);
                    return null;
                }
                JsonNode node = objectMapper.readTree(Files.readString(path, StandardCharsets.UTF_8));
                String projectId = node.hasNonNull("project_id") ? node.get("project_id").asText() : "";
                String clientEmail = node.hasNonNull("client_email") ? node.get("client_email").asText() : "";
                String privateKeyPem = node.hasNonNull("private_key") ? node.get("private_key").asText() : "";
                String tokenUri = node.hasNonNull("token_uri") ? node.get("token_uri").asText() : defaultOauthTokenUrl;
                if (projectId.isBlank() || clientEmail.isBlank() || privateKeyPem.isBlank()) {
                    log.warn("[FCM] Invalid Firebase service account JSON at {}", credentialsPath);
                    return null;
                }
                PrivateKey privateKey = parsePkcs8PrivateKey(privateKeyPem);
                cachedServiceAccount = new ServiceAccountCredentials(projectId, clientEmail, privateKey, tokenUri);
                return cachedServiceAccount;
            } catch (Exception ex) {
                log.warn("[FCM] Unable to load Firebase credentials from {}: {}", credentialsPath, ex.getMessage());
                return null;
            }
        }
    }

    private String obtainAccessToken(ServiceAccountCredentials credentials) throws Exception {
        Instant now = Instant.now();
        CachedAccessToken current = cachedAccessToken;
        if (current != null && now.isBefore(current.expiresAt().minusSeconds(120))) {
            return current.token();
        }
        synchronized (this) {
            current = cachedAccessToken;
            if (current != null && now.isBefore(current.expiresAt().minusSeconds(120))) {
                return current.token();
            }
            String assertion = buildSignedJwtAssertion(credentials, now);
            MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
            form.add("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer");
            form.add("assertion", assertion);

            String tokenEndpoint = defaultOauthTokenUrl.equals(DEFAULT_OAUTH_TOKEN_URL)
                    ? credentials.tokenUri()
                    : defaultOauthTokenUrl;

            String responseJson = restClient.post()
                    .uri(tokenEndpoint)
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .body(String.class);

            JsonNode root = objectMapper.readTree(responseJson);
            String token = root.get("access_token").asText();
            long expiresIn = root.hasNonNull("expires_in") ? root.get("expires_in").asLong(3600L) : 3600L;
            cachedAccessToken = new CachedAccessToken(token, now.plusSeconds(expiresIn));
            return token;
        }
    }

    private String buildSignedJwtAssertion(ServiceAccountCredentials credentials, Instant now) throws Exception {
        long iat = now.getEpochSecond();
        long exp = iat + 3600L;
        String headerJson = objectMapper.writeValueAsString(Map.of("alg", "RS256", "typ", "JWT"));
        String claimsJson = objectMapper.writeValueAsString(Map.of(
                "iss", credentials.clientEmail(),
                "scope", FCM_SCOPE,
                "aud", credentials.tokenUri(),
                "iat", iat,
                "exp", exp
        ));

        Base64.Encoder encoder = Base64.getUrlEncoder().withoutPadding();
        String signingInput = encoder.encodeToString(headerJson.getBytes(StandardCharsets.UTF_8))
                + "."
                + encoder.encodeToString(claimsJson.getBytes(StandardCharsets.UTF_8));

        Signature signature = Signature.getInstance("SHA256withRSA");
        signature.initSign(credentials.privateKey());
        signature.update(signingInput.getBytes(StandardCharsets.US_ASCII));
        String encodedSig = encoder.encodeToString(signature.sign());
        return signingInput + "." + encodedSig;
    }

    private static PrivateKey parsePkcs8PrivateKey(String pem) throws Exception {
        String normalized = pem
                .replace("-----BEGIN PRIVATE KEY-----", "")
                .replace("-----END PRIVATE KEY-----", "")
                .replace("\\n", "")
                .replaceAll("\\s+", "");
        byte[] keyBytes = Base64.getDecoder().decode(normalized);
        PKCS8EncodedKeySpec keySpec = new PKCS8EncodedKeySpec(keyBytes);
        return KeyFactory.getInstance("RSA").generatePrivate(keySpec);
    }

    private static Map<String, String> toStringMap(@Nullable Map<String, Object> payload) {
        if (payload == null || payload.isEmpty()) {
            return Map.of();
        }
        Map<String, String> result = new LinkedHashMap<>();
        for (Map.Entry<String, Object> entry : payload.entrySet()) {
            if (entry.getKey() != null && entry.getValue() != null) {
                result.put(entry.getKey(), String.valueOf(entry.getValue()));
            }
        }
        return result;
    }

    private static String trimTrailingSlash(String url) {
        String trimmed = url.trim();
        return trimmed.endsWith("/") ? trimmed.substring(0, trimmed.length() - 1) : trimmed;
    }

    private record ServiceAccountCredentials(
            String projectId,
            String clientEmail,
            PrivateKey privateKey,
            String tokenUri
    ) {
    }

    private record CachedAccessToken(String token, Instant expiresAt) {
    }
}
