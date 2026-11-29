package com.analoghub.platform.common.ops;

import com.analoghub.platform.common.config.OpenApiConfig;
import com.analoghub.platform.common.health.MinioHealthIndicator;
import com.analoghub.platform.common.storage.StorageProperties;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.junit.jupiter.api.Test;
import org.springdoc.core.models.GroupedOpenApi;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.Status;
import org.springframework.context.annotation.Bean;
import org.springframework.core.io.ClassPathResource;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.Bucket;
import software.amazon.awssdk.services.s3.model.HeadBucketRequest;
import software.amazon.awssdk.services.s3.model.HeadBucketResponse;
import software.amazon.awssdk.services.s3.model.ListBucketsResponse;
import software.amazon.awssdk.services.s3.model.NoSuchBucketException;

import java.io.IOException;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class OpsOpenApiAndHealthConfigTest {

    private static final Set<String> EXPECTED_PLATFORM_MODULES = Set.of(
            "common",
            "security",
            "platformconfig",
            "iam",
            "payment",
            "delivery",
            "filmlab",
            "messaging",
            "labworkflow",
            "digitalarchive",
            "booking",
            "marketplace",
            "community",
            "search",
            "aiassistant",
            "notification",
            "admin"
    );

    @Test
    void openApiConfigExposesGlobalBearerAuthAndAll17ModuleGroups() throws Exception {
        OpenApiConfig config = new OpenApiConfig();
        config.setTitle("AnalogHub API");
        config.setVersion("2.0.0");
        config.setDescription("Modular Monolith OpenAPI");
        config.setContactName("AnalogHub Team");
        config.setContactEmail("team@analoghub.vn");

        OpenAPI openApi = config.analogHubOpenAPI();
        assertThat(openApi.getInfo().getTitle()).isEqualTo("AnalogHub API");
        assertThat(openApi.getInfo().getVersion()).isEqualTo("2.0.0");
        assertThat(openApi.getInfo().getContact().getName()).isEqualTo("AnalogHub Team");
        assertThat(openApi.getComponents().getSecuritySchemes()).containsKey("bearerAuth");
        SecurityScheme scheme = openApi.getComponents().getSecuritySchemes().get("bearerAuth");
        assertThat(scheme.getType()).isEqualTo(SecurityScheme.Type.HTTP);
        assertThat(scheme.getScheme()).isEqualTo("bearer");
        assertThat(scheme.getBearerFormat()).isEqualTo("JWT");

        List<GroupedOpenApi> groups = new ArrayList<>();
        for (Method method : OpenApiConfig.class.getDeclaredMethods()) {
            if (method.isAnnotationPresent(Bean.class) && GroupedOpenApi.class.equals(method.getReturnType())) {
                groups.add((GroupedOpenApi) method.invoke(config));
            }
        }

        assertThat(groups).hasSize(17);

        Map<String, String> scannedSubPackageByGroup = new LinkedHashMap<>();
        for (GroupedOpenApi group : groups) {
            assertThat(group.getGroup()).matches("\\d{2}-[a-z]+");
            assertThat(group.getDisplayName()).isNotBlank();
            assertThat(group.getPackagesToScan()).hasSize(1);
            String pkg = group.getPackagesToScan().getFirst();
            assertThat(pkg).startsWith(OpenApiConfig.BASE_PACKAGE + ".");
            scannedSubPackageByGroup.put(
                    group.getGroup(),
                    pkg.substring((OpenApiConfig.BASE_PACKAGE + ".").length())
            );
        }

        assertThat(scannedSubPackageByGroup.keySet()).containsExactlyInAnyOrder(
                "01-common",
                "02-security",
                "03-platformconfig",
                "04-iam",
                "05-payment",
                "06-delivery",
                "07-filmlab",
                "08-messaging",
                "09-labworkflow",
                "10-digitalarchive",
                "11-booking",
                "12-marketplace",
                "13-community",
                "14-search",
                "15-aiassistant",
                "16-notification",
                "17-admin"
        );
        assertThat(Set.copyOf(scannedSubPackageByGroup.values()))
                .containsExactlyInAnyOrderElementsOf(EXPECTED_PLATFORM_MODULES);
    }

    @Test
    void minioHealthIndicatorReportsUpWhenConfiguredBucketExistsWithoutLeakingCredentials() {
        S3Client s3Client = mock(S3Client.class);
        when(s3Client.headBucket(any(HeadBucketRequest.class)))
                .thenReturn(HeadBucketResponse.builder().build());

        StorageProperties props = new StorageProperties();
        props.setEndpoint("http://localhost:9000");
        props.setRegion("ap-southeast-1");
        props.setBucketName("analoghub-media");
        props.setAccessKey("minio-secret-access-key");
        props.setSecretKey("minio-secret-password");

        MinioHealthIndicator indicator = new MinioHealthIndicator(s3Client, props);
        Health health = indicator.health();

        assertThat(health.getStatus()).isEqualTo(Status.UP);
        assertThat(health.getDetails())
                .containsEntry("endpoint", "http://localhost:9000")
                .containsEntry("region", "ap-southeast-1")
                .containsEntry("bucket", "analoghub-media")
                .doesNotContainKeys("accessKey", "secretKey");
        verify(s3Client).headBucket(any(HeadBucketRequest.class));
    }

    @Test
    void minioHealthIndicatorReportsDownWhenBucketMissingOrClientFails() {
        S3Client s3Client = mock(S3Client.class);
        when(s3Client.headBucket(any(HeadBucketRequest.class)))
                .thenThrow(NoSuchBucketException.builder().message("Bucket not found").build());

        StorageProperties props = new StorageProperties();
        props.setEndpoint("http://localhost:9000");
        props.setBucketName("missing-bucket");

        MinioHealthIndicator indicator = new MinioHealthIndicator(s3Client, props);
        Health missingBucketHealth = indicator.health();

        assertThat(missingBucketHealth.getStatus()).isEqualTo(Status.DOWN);
        assertThat(missingBucketHealth.getDetails())
                .containsEntry("bucket", "missing-bucket")
                .containsEntry("reason", "Configured bucket does not exist");

        S3Client failingS3 = mock(S3Client.class);
        when(failingS3.headBucket(any(HeadBucketRequest.class)))
                .thenThrow(new RuntimeException("Connection refused"));
        Health errorHealth = new MinioHealthIndicator(failingS3, props).health();
        assertThat(errorHealth.getStatus()).isEqualTo(Status.DOWN);
    }

    @Test
    void minioHealthIndicatorFallsBackToListBucketsWhenBucketNameBlank() {
        S3Client s3Client = mock(S3Client.class);
        when(s3Client.listBuckets()).thenReturn(ListBucketsResponse.builder()
                .buckets(Bucket.builder().name("analoghub-media").build())
                .build());

        StorageProperties props = new StorageProperties();
        props.setEndpoint("http://localhost:9000");
        props.setBucketName("   ");

        Health health = new MinioHealthIndicator(s3Client, props).health();

        assertThat(health.getStatus()).isEqualTo(Status.UP);
        assertThat(health.getDetails()).containsEntry("bucketsCount", 1);
        verify(s3Client).listBuckets();
    }

    @Test
    void applicationYmlConfiguresActuatorReadinessLivenessSpringDocAndErrorHardening() {
        YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
        yaml.setResources(new ClassPathResource("application.yml"));
        Properties props = yaml.getObject();

        assertThat(props).isNotNull();
        assertThat(props.getProperty("server.shutdown")).isEqualTo("graceful");
        assertThat(props.getProperty("server.error.include-stacktrace")).isEqualTo("never");
        assertThat(props.getProperty("server.error.include-binding-errors")).isEqualTo("never");
        assertThat(props.getProperty("server.error.include-exception")).isEqualTo("false");

        assertThat(props.getProperty("springdoc.swagger-ui.display-request-duration")).isEqualTo("true");
        assertThat(props.getProperty("springdoc.swagger-ui.persist-authorization")).isEqualTo("true");

        assertThat(props.getProperty("management.endpoint.health.probes.enabled")).isEqualTo("true");
        assertThat(props.getProperty("management.endpoint.health.roles[0]")).isEqualTo("ADMIN");
        assertThat(props.getProperty("management.endpoint.health.group.readiness.include"))
                .isEqualTo("readinessState,db,redis,elasticsearch,minio");
        assertThat(props.getProperty("management.endpoint.health.group.liveness.include"))
                .isEqualTo("livenessState");
        assertThat(props.getProperty("management.health.db.enabled")).isEqualTo("true");
        assertThat(props.getProperty("management.health.redis.enabled")).isEqualTo("true");
        assertThat(props.getProperty("management.health.elasticsearch.enabled")).isEqualTo("true");
        assertThat(props.getProperty("management.health.diskspace.enabled")).isEqualTo("true");
    }

    @Test
    void applicationYmlSetsDevAsDefaultProfileWithoutEnvironmentPlaceholders() throws IOException {
        Properties props = loadYamlProperties("application.yml");
        assertThat(props.getProperty("spring.profiles.default")).isEqualTo("dev");

        String rawYaml = readClasspathResource("application.yml");
        Matcher matcher = Pattern.compile("\\$\\{([^}]+)}").matcher(rawYaml);
        assertThat(matcher.find()).isFalse();
    }

    @Test
    void applicationDevYmlProvidesDefaultsForAllPlaceholdersMatchingCompose() throws IOException {
        Properties props = loadYamlProperties("application-dev.yml");
        assertThat(props.getProperty("server.port")).isEqualTo("${SERVER_PORT:8080}");
        assertThat(props.getProperty("spring.datasource.url"))
                .isEqualTo("jdbc:postgresql://${POSTGRES_HOST:localhost}:${POSTGRES_PORT:5432}/${POSTGRES_DB:analoghub}");
        assertThat(props.getProperty("spring.jpa.hibernate.ddl-auto")).isEqualTo("${JPA_DDL_AUTO:validate}");
        assertThat(props.getProperty("app.storage.access-key")).isEqualTo("${STORAGE_ACCESS_KEY:minioadmin}");
        assertThat(props.getProperty("app.storage.bucket-name")).isEqualTo("${STORAGE_BUCKET_NAME:analoghub-media}");

        String rawYaml = readClasspathResource("application-dev.yml");
        Matcher matcher = Pattern.compile("\\$\\{([^}]+)}").matcher(rawYaml);
        int placeholderCount = 0;
        while (matcher.find()) {
            placeholderCount++;
            String expression = matcher.group(1);
            assertThat(expression)
                    .as("Dev placeholder ${%s} must declare a default with ':'", expression)
                    .contains(":");
        }
        assertThat(placeholderCount).isGreaterThan(0);
    }

    @Test
    void applicationProdYmlRequiresEnvVariablesWithoutDefaultsAndHardensJpa() throws IOException {
        Properties props = loadYamlProperties("application-prod.yml");
        assertThat(props.getProperty("server.error.include-message")).isEqualTo("never");
        assertThat(props.getProperty("spring.jpa.show-sql")).isEqualTo("false");
        assertThat(props.getProperty("spring.jpa.hibernate.ddl-auto")).isEqualTo("validate");
        assertThat(props.getProperty("spring.jpa.properties.hibernate.format_sql")).isEqualTo("false");

        String rawYaml = readClasspathResource("application-prod.yml");
        Matcher matcher = Pattern.compile("\\$\\{([^}]+)}").matcher(rawYaml);
        int placeholderCount = 0;
        while (matcher.find()) {
            placeholderCount++;
            String expression = matcher.group(1);
            assertThat(expression)
                    .as("Prod placeholder ${%s} must NOT define a default value", expression)
                    .matches("^[A-Z0-9_]+$");
        }
        assertThat(placeholderCount).isGreaterThan(0);
    }

    private Properties loadYamlProperties(String classpathLocation) {
        YamlPropertiesFactoryBean yaml = new YamlPropertiesFactoryBean();
        yaml.setResources(new ClassPathResource(classpathLocation));
        Properties props = yaml.getObject();
        assertThat(props).isNotNull();
        return props;
    }

    private String readClasspathResource(String classpathLocation) throws IOException {
        try (var stream = new ClassPathResource(classpathLocation).getInputStream()) {
            return new String(stream.readAllBytes(), StandardCharsets.UTF_8);
        }
    }
}
