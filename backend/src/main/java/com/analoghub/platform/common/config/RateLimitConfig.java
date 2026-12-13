package com.analoghub.platform.common.config;

import io.github.bucket4j.distributed.ExpirationAfterWriteStrategy;
import io.github.bucket4j.distributed.proxy.ProxyManager;
import io.github.bucket4j.redis.lettuce.cas.LettuceBasedProxyManager;
import io.lettuce.core.ClientOptions;
import io.lettuce.core.RedisClient;
import io.lettuce.core.RedisURI;
import io.lettuce.core.SocketOptions;
import io.lettuce.core.api.StatefulRedisConnection;
import io.lettuce.core.codec.ByteArrayCodec;
import io.lettuce.core.codec.RedisCodec;
import io.lettuce.core.codec.StringCodec;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Duration;

/**
 * Configures a distributed Bucket4j {@link ProxyManager} backed by Redis Lettuce
 * ({@code bucket4j_jdk17-lettuce}) wrapped inside a non-null {@link ProxyManagerHolder}
 * so {@code @RateLimit} counters are shared across multiple backend instances in production
 * while falling back cleanly when Redis is unavailable in dev/test environments.
 */
@Slf4j
@Configuration
public class RateLimitConfig {

    public record ProxyManagerHolder(@Nullable ProxyManager<String> proxyManager) {
    }

    private RedisClient redisClient;
    private StatefulRedisConnection<String, byte[]> connection;

    @Bean
    public ProxyManagerHolder rateLimitProxyManagerHolder(
            @Value("${app.rate-limit.redis-enabled:true}") boolean redisEnabled,
            @Value("${spring.data.redis.host:localhost}") String host,
            @Value("${spring.data.redis.port:6379}") int port,
            @Value("${spring.data.redis.password:}") String password,
            @Value("${spring.data.redis.database:0}") int database,
            @Value("${spring.data.redis.ssl.enabled:false}") boolean sslEnabled,
            @Value("${app.rate-limit.connect-timeout-ms:1500}") long connectTimeoutMs
    ) {
        if (!redisEnabled) {
            return new ProxyManagerHolder(null);
        }
        try {
            RedisURI.Builder uriBuilder = RedisURI.builder()
                    .withHost(host)
                    .withPort(port)
                    .withDatabase(database)
                    .withSsl(sslEnabled)
                    .withTimeout(Duration.ofMillis(Math.max(500L, connectTimeoutMs)));

            if (password != null && !password.isBlank()) {
                uriBuilder.withPassword(password.toCharArray());
            }

            RedisClient client = RedisClient.create(uriBuilder.build());
            client.setOptions(ClientOptions.builder()
                    .socketOptions(SocketOptions.builder()
                            .connectTimeout(Duration.ofMillis(Math.max(500L, connectTimeoutMs)))
                            .build())
                    .build());

            StatefulRedisConnection<String, byte[]> conn =
                    client.connect(RedisCodec.of(StringCodec.UTF8, ByteArrayCodec.INSTANCE));

            this.redisClient = client;
            this.connection = conn;

            log.info("[RateLimitConfig] Initialized Redis LettuceBasedProxyManager at {}:{} (db={})", host, port, database);
            ProxyManager<String> manager = LettuceBasedProxyManager.builderFor(conn)
                    .withExpirationStrategy(
                            ExpirationAfterWriteStrategy.basedOnTimeForRefillingBucketUpToMax(Duration.ofMinutes(1))
                    )
                    .build();
            return new ProxyManagerHolder(manager);
        } catch (Exception ex) {
            log.warn("[RateLimitConfig] Redis unavailable at {}:{} ({}). RateLimitAspect will fall back to local buckets.",
                    host, port, ex.getMessage());
            shutdownQuietly();
            return new ProxyManagerHolder(null);
        }
    }

    @PreDestroy
    public void destroy() {
        shutdownQuietly();
    }

    private void shutdownQuietly() {
        if (connection != null) {
            try {
                connection.close();
            } catch (Exception ignored) {
            }
            connection = null;
        }
        if (redisClient != null) {
            try {
                redisClient.shutdown();
            } catch (Exception ignored) {
            }
            redisClient = null;
        }
    }
}
