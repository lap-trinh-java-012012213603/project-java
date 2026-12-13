package com.analoghub.platform;

import com.analoghub.platform.aiassistant.service.kg.KnowledgeGraphSeedLoader;
import com.analoghub.platform.search.repository.LabSearchRepository;
import com.analoghub.platform.search.repository.ListingSearchRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.jdbc.datasource.AbstractDataSource;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;

import javax.sql.DataSource;
import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.SQLException;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

@ActiveProfiles("test")
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.MOCK,
        properties = {
                "spring.flyway.enabled=false",
                "spring.jpa.hibernate.ddl-auto=none",
                "spring.jpa.database-platform=org.hibernate.dialect.PostgreSQLDialect",
                "spring.jpa.properties.hibernate.boot.allow_jdbc_metadata_access=false",
                "spring.data.redis.repositories.enabled=false",
                "spring.data.elasticsearch.repositories.enabled=false"
        }
)
class AnaloghubBackendApplicationTests {

    @Autowired
    private ApplicationContext applicationContext;

    @MockitoBean
    private LettuceConnectionFactory redisConnectionFactory;

    @MockitoBean
    private StringRedisTemplate stringRedisTemplate;

    @MockitoBean
    private ElasticsearchOperations elasticsearchOperations;

    @MockitoBean
    private LabSearchRepository labSearchRepository;

    @MockitoBean
    private ListingSearchRepository listingSearchRepository;

    @MockitoBean
    private S3Client s3Client;

    @MockitoBean
    private S3Presigner s3Presigner;

    @MockitoBean
    private JavaMailSender javaMailSender;

    @MockitoBean
    private KnowledgeGraphSeedLoader knowledgeGraphSeedLoader;

    @TestConfiguration
    static class OfflineDataSourceTestConfig {

        @Bean
        @Primary
        DataSource offlineStubDataSource() {
            DatabaseMetaData metaData = mock(DatabaseMetaData.class);
            Connection stubConnection = (Connection) Proxy.newProxyInstance(
                    Connection.class.getClassLoader(),
                    new Class<?>[]{Connection.class},
                    (proxy, method, args) -> switch (method.getName()) {
                        case "getMetaData" -> metaData;
                        case "getAutoCommit" -> true;
                        case "isClosed" -> false;
                        case "isValid" -> true;
                        case "unwrap" -> null;
                        case "isWrapperFor" -> false;
                        case "prepareStatement", "createStatement", "prepareCall" ->
                                throw new SQLException("Offline stub DataSource active in AnaloghubBackendApplicationTests");
                        case "hashCode" -> System.identityHashCode(proxy);
                        case "equals" -> proxy == args[0];
                        case "toString" -> "OfflineStubJdbcConnection";
                        default -> null;
                    }
            );
            return new AbstractDataSource() {
                @Override
                public Connection getConnection() {
                    return stubConnection;
                }

                @Override
                public Connection getConnection(String username, String password) {
                    return stubConnection;
                }
            };
        }
    }

    @Test
    @Timeout(value = 45, unit = TimeUnit.SECONDS)
    void contextLoadsFastWithoutExternalDaemonStarvation() {
        assertThat(applicationContext).isNotNull();
        assertThat(applicationContext.containsBean("securityFilterChain")).isTrue();
    }
}
