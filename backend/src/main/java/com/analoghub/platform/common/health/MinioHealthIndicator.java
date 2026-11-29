package com.analoghub.platform.common.health;

import com.analoghub.platform.common.storage.StorageProperties;
import org.springframework.boot.health.autoconfigure.contributor.ConditionalOnEnabledHealthIndicator;
import org.springframework.boot.health.contributor.AbstractHealthIndicator;
import org.springframework.boot.health.contributor.Health;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.HeadBucketRequest;
import software.amazon.awssdk.services.s3.model.ListBucketsResponse;
import software.amazon.awssdk.services.s3.model.NoSuchBucketException;

/**
 * Custom Spring Boot Actuator HealthIndicator verifying MinIO / S3-compatible object storage connectivity.
 */
@Component("minio")
@ConditionalOnEnabledHealthIndicator("minio")
public class MinioHealthIndicator extends AbstractHealthIndicator {

    private final S3Client s3Client;
    private final StorageProperties storageProperties;

    public MinioHealthIndicator(S3Client s3Client, StorageProperties storageProperties) {
        super("MinIO/S3 object storage health check failed");
        this.s3Client = s3Client;
        this.storageProperties = storageProperties;
    }

    @Override
    protected void doHealthCheck(Health.Builder builder) {
        if (storageProperties != null) {
            if (StringUtils.hasText(storageProperties.getEndpoint())) {
                builder.withDetail("endpoint", storageProperties.getEndpoint().trim());
            }
            if (StringUtils.hasText(storageProperties.getRegion())) {
                builder.withDetail("region", storageProperties.getRegion().trim());
            }
        }

        String bucketName = storageProperties != null ? storageProperties.getBucketName() : null;
        if (StringUtils.hasText(bucketName)) {
            String trimmedBucket = bucketName.trim();
            builder.withDetail("bucket", trimmedBucket);
            try {
                s3Client.headBucket(HeadBucketRequest.builder().bucket(trimmedBucket).build());
                builder.up();
            } catch (NoSuchBucketException ex) {
                builder.down(ex).withDetail("reason", "Configured bucket does not exist");
            }
            return;
        }

        ListBucketsResponse response = s3Client.listBuckets();
        builder.up().withDetail("bucketsCount", response.buckets().size());
    }
}
