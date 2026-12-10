package com.analoghub.platform.iam.service;

import com.analoghub.platform.common.exception.AuthException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.math.BigInteger;
import java.nio.charset.StandardCharsets;
import java.security.KeyFactory;
import java.security.Signature;
import java.security.interfaces.RSAPublicKey;
import java.security.spec.RSAPublicKeySpec;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

/**
 * Verifies Google OIDC {@code id_token} strings using Google's JWKS RSA public keys
 * and extracts the authenticated Google profile claims.
 */
@Slf4j
@Component
public class GoogleIdTokenVerifier {

    public static final String DEFAULT_GOOGLE_JWKS_URI = "https://www.googleapis.com/oauth2/v3/certs";
    private static final Duration JWKS_CACHE_TTL = Duration.ofHours(6);
    private static final Set<String> ALLOWED_ISSUERS = Set.of(
            "https://accounts.google.com",
            "accounts.google.com"
    );
    private static final String PLACEHOLDER_CLIENT_ID = "your-google-client-id";

    private final ObjectMapper objectMapper;
    private final String configuredClientId;
    private final Supplier<String> jwksJsonFetcher;
    private final Clock clock;

    private final Object cacheMonitor = new Object();
    private volatile Map<String, RSAPublicKey> cachedPublicKeys = Map.of();
    private volatile Instant cacheExpiresAt = Instant.EPOCH;

    @Autowired
    public GoogleIdTokenVerifier(
            ObjectMapper objectMapper,
            @Value("${spring.security.oauth2.client.registration.google.client-id:}") String configuredClientId,
            @Value("${app.oauth2.google.jwks-uri:" + DEFAULT_GOOGLE_JWKS_URI + "}") String jwksUri
    ) {
        this(
                objectMapper,
                configuredClientId,
                buildDefaultJwksFetcher(jwksUri),
                Clock.systemUTC()
        );
    }

    public GoogleIdTokenVerifier(ObjectMapper objectMapper, String configuredClientId) {
        this(
                objectMapper,
                configuredClientId,
                buildDefaultJwksFetcher(DEFAULT_GOOGLE_JWKS_URI),
                Clock.systemUTC()
        );
    }

    public GoogleIdTokenVerifier(
            ObjectMapper objectMapper,
            String configuredClientId,
            Supplier<String> jwksJsonFetcher,
            Clock clock
    ) {
        this.objectMapper = objectMapper;
        this.configuredClientId = configuredClientId != null ? configuredClientId.trim() : "";
        this.jwksJsonFetcher = jwksJsonFetcher != null
                ? jwksJsonFetcher
                : buildDefaultJwksFetcher(DEFAULT_GOOGLE_JWKS_URI);
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public record GoogleUserPayload(
            String sub,
            String email,
            boolean emailVerified,
            String fullName,
            String pictureUrl
    ) {
    }

    /**
     * Parses, verifies the RS256 signature against Google's JWKS endpoint, and validates claims
     * of a Google OAuth2 / OIDC {@code id_token}.
     *
     * @throws AuthException with {@code OAUTH2_AUTHENTICATION_FAILED} (401) if invalid, forged, expired, or unverified
     */
    public GoogleUserPayload verify(String idToken) {
        if (idToken == null || idToken.isBlank()) {
            throw AuthException.oauth2Failed("Google", "Google ID Token không được để trống.");
        }

        String trimmedToken = idToken.trim();
        String[] parts = trimmedToken.split("\\.");
        if (parts.length != 3 || parts[0].isBlank() || parts[1].isBlank() || parts[2].isBlank()) {
            throw AuthException.oauth2Failed("Google", "Cấu trúc Google ID Token không hợp lệ.");
        }

        try {
            byte[] headerBytes = Base64.getUrlDecoder().decode(parts[0]);
            JsonNode header = objectMapper.readTree(new String(headerBytes, StandardCharsets.UTF_8));

            String alg = textOrNull(header, "alg");
            if (!"RS256".equals(alg)) {
                throw AuthException.oauth2Failed("Google", "Thuật toán ký Google ID Token không được hỗ trợ.");
            }
            String kid = textOrNull(header, "kid");
            if (kid == null) {
                throw AuthException.oauth2Failed("Google", "Google ID Token thiếu định danh khóa ký (kid).");
            }

            RSAPublicKey publicKey = resolvePublicKey(kid);
            byte[] signingInput = (parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII);
            byte[] signatureBytes = Base64.getUrlDecoder().decode(parts[2]);

            if (!verifyRsaSha256Signature(publicKey, signingInput, signatureBytes)) {
                throw AuthException.oauth2Failed("Google", "Chữ ký Google ID Token không hợp lệ hoặc đã bị giả mạo.");
            }

            byte[] payloadBytes = Base64.getUrlDecoder().decode(parts[1]);
            JsonNode payload = objectMapper.readTree(new String(payloadBytes, StandardCharsets.UTF_8));

            String iss = textOrNull(payload, "iss");
            if (iss == null || !ALLOWED_ISSUERS.contains(iss)) {
                throw AuthException.oauth2Failed("Google", "Issuer (iss) của Google ID Token không hợp lệ.");
            }

            if (!configuredClientId.isEmpty() && !PLACEHOLDER_CLIENT_ID.equalsIgnoreCase(configuredClientId)) {
                String aud = textOrNull(payload, "aud");
                if (!configuredClientId.equals(aud)) {
                    throw AuthException.oauth2Failed("Google", "Google ID Token không thuộc ứng dụng AnalogHub (aud mismatch).");
                }
            }

            long expEpochSeconds = payload.path("exp").asLong(0L);
            if (expEpochSeconds <= clock.instant().getEpochSecond()) {
                throw AuthException.oauth2Failed("Google", "Google ID Token đã hết hạn.");
            }

            String sub = textOrNull(payload, "sub");
            String email = textOrNull(payload, "email");
            boolean emailVerified = payload.path("email_verified").isBoolean()
                    ? payload.path("email_verified").asBoolean()
                    : "true".equalsIgnoreCase(textOrNull(payload, "email_verified"));

            if (sub == null || sub.isBlank() || email == null || email.isBlank() || !emailVerified) {
                throw AuthException.oauth2Failed("Google", "Tài khoản Google chưa xác thực email hợp lệ.");
            }

            String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
            String fullName = textOrNull(payload, "name");
            if (fullName == null || fullName.isBlank()) {
                int atIdx = normalizedEmail.indexOf('@');
                fullName = atIdx > 0 ? normalizedEmail.substring(0, atIdx) : "AnalogHub User";
            }
            String picture = textOrNull(payload, "picture");

            return new GoogleUserPayload(sub.trim(), normalizedEmail, true, fullName.trim(), picture);
        } catch (AuthException ex) {
            throw ex;
        } catch (Exception ex) {
            log.debug("[GoogleOAuth2] Failed to parse/verify Google ID Token: {}", ex.getMessage());
            throw AuthException.oauth2Failed("Google", "Google ID Token không hợp lệ hoặc đã bị thay đổi.");
        }
    }

    private RSAPublicKey resolvePublicKey(String kid) {
        Instant now = clock.instant();
        Map<String, RSAPublicKey> snapshot = cachedPublicKeys;
        if (now.isBefore(cacheExpiresAt) && snapshot.containsKey(kid)) {
            return snapshot.get(kid);
        }

        synchronized (cacheMonitor) {
            Instant checkNow = clock.instant();
            boolean expired = !checkNow.isBefore(cacheExpiresAt);
            if (!expired && cachedPublicKeys.containsKey(kid)) {
                return cachedPublicKeys.get(kid);
            }

            // Reload once when cache is expired or incoming kid is not yet in cache (key rotation)
            Map<String, RSAPublicKey> refreshed = fetchAndParseJwks();
            this.cachedPublicKeys = refreshed;
            this.cacheExpiresAt = checkNow.plus(JWKS_CACHE_TTL);

            RSAPublicKey key = refreshed.get(kid);
            if (key == null) {
                throw AuthException.oauth2Failed("Google", "Không tìm thấy khóa công khai Google phù hợp cho kid=" + kid);
            }
            return key;
        }
    }

    private Map<String, RSAPublicKey> fetchAndParseJwks() {
        try {
            String jwksJson = jwksJsonFetcher.get();
            if (jwksJson == null || jwksJson.isBlank()) {
                throw new IllegalStateException("Empty JWKS response");
            }
            JsonNode root = objectMapper.readTree(jwksJson);
            JsonNode keysNode = root.path("keys");
            if (!keysNode.isArray()) {
                throw new IllegalStateException("JWKS response missing 'keys' array");
            }

            KeyFactory rsaKeyFactory = KeyFactory.getInstance("RSA");
            Map<String, RSAPublicKey> parsedKeys = new LinkedHashMap<>();
            for (JsonNode jwk : keysNode) {
                String kty = textOrNull(jwk, "kty");
                String kid = textOrNull(jwk, "kid");
                String n = textOrNull(jwk, "n");
                String e = textOrNull(jwk, "e");
                if (!"RSA".equalsIgnoreCase(kty) || kid == null || n == null || e == null) {
                    continue;
                }
                BigInteger modulus = new BigInteger(1, Base64.getUrlDecoder().decode(n));
                BigInteger exponent = new BigInteger(1, Base64.getUrlDecoder().decode(e));
                RSAPublicKey rsaKey = (RSAPublicKey) rsaKeyFactory.generatePublic(new RSAPublicKeySpec(modulus, exponent));
                parsedKeys.put(kid, rsaKey);
            }

            if (parsedKeys.isEmpty()) {
                throw new IllegalStateException("No valid RSA keys found in Google JWKS");
            }
            return Collections.unmodifiableMap(parsedKeys);
        } catch (Exception ex) {
            log.warn("[GoogleOAuth2] Unable to fetch or parse Google JWKS certs: {}", ex.getMessage());
            throw AuthException.oauth2Failed("Google", "Không thể xác thực chữ ký khóa công khai Google.");
        }
    }

    private static boolean verifyRsaSha256Signature(RSAPublicKey publicKey, byte[] signingInput, byte[] signatureBytes) {
        try {
            Signature verifier = Signature.getInstance("SHA256withRSA");
            verifier.initVerify(publicKey);
            verifier.update(signingInput);
            return verifier.verify(signatureBytes);
        } catch (Exception ex) {
            return false;
        }
    }

    private static Supplier<String> buildDefaultJwksFetcher(String jwksUri) {
        String resolvedUri = (jwksUri == null || jwksUri.isBlank()) ? DEFAULT_GOOGLE_JWKS_URI : jwksUri.trim();
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(Duration.ofSeconds(5));
        RestClient restClient = RestClient.builder()
                .requestFactory(requestFactory)
                .build();
        return () -> restClient.get()
                .uri(resolvedUri)
                .retrieve()
                .body(String.class);
    }

    private static String textOrNull(JsonNode node, String field) {
        JsonNode child = node.get(field);
        if (child == null || child.isNull()) {
            return null;
        }
        String text = child.asText();
        return (text == null || text.isBlank()) ? null : text;
    }
}
