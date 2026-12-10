package com.analoghub.platform.common.storage;

import com.analoghub.platform.common.exception.ArchiveStorageException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.ResponseBytes;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.*;
import software.amazon.awssdk.services.s3.presigner.S3Presigner;
import software.amazon.awssdk.services.s3.presigner.model.GetObjectPresignRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedGetObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PresignedPutObjectRequest;
import software.amazon.awssdk.services.s3.presigner.model.PutObjectPresignRequest;

import java.time.Duration;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class StorageService {

    private final S3Client s3Client;
    private final S3Presigner s3Presigner;
    private final StorageProperties props;

    @EventListener(ApplicationReadyEvent.class)
    public void ensurePublicPrefixReadPolicy() {
        if (s3Client == null || props == null || props.getBucketName() == null || props.getBucketName().isBlank()) {
            return;
        }
        String bucket = props.getBucketName().trim();
        try {
            try {
                s3Client.headBucket(HeadBucketRequest.builder().bucket(bucket).build());
            } catch (NoSuchBucketException ignored) {
                s3Client.createBucket(CreateBucketRequest.builder().bucket(bucket).build());
            }
            String policy = """
                    {
                      "Version": "2012-10-17",
                      "Statement": [
                        {
                          "Sid": "AllowPublicReadForPublicPrefix",
                          "Effect": "Allow",
                          "Principal": {"AWS": ["*"]},
                          "Action": ["s3:GetObject"],
                          "Resource": ["arn:aws:s3:::%s/public/*"]
                        }
                      ]
                    }
                    """.formatted(bucket);
            s3Client.putBucketPolicy(PutBucketPolicyRequest.builder().bucket(bucket).policy(policy).build());
            log.info("[StorageService] Ensured public/* read policy on bucket={}", bucket);
        } catch (Exception e) {
            log.warn("[StorageService] Could not ensure public/* read policy on bucket={}: {}", bucket, e.getMessage());
        }
    }

    public record PresignedUploadResult(
            String objectKey,
            String uploadPutUrl,
            long expiresInSeconds
    ) {}

    public PresignedUploadResult generatePublicUploadUrl(
            StorageCategory category,
            UUID ownerOrEntityId,
            String originalFileName,
            String contentType,
            long fileSizeBytes
    ) {
        validateFile(category, originalFileName, contentType, fileSizeBytes);

        String ext = extractExtension(originalFileName, contentType);
        String objectKey = String.format("%s/%s/%s%s",
                category.getBasePrefix(),
                ownerOrEntityId,
                UUID.randomUUID(),
                ext
        );

        String putUrl = createPresignedPutUrl(objectKey, contentType);
        return new PresignedUploadResult(objectKey, putUrl, props.getPresignPutExpirationMinutes() * 60);
    }

    public String uploadPublicBytes(
            StorageCategory category,
            UUID ownerOrEntityId,
            String originalFileName,
            String contentType,
            byte[] bytes
    ) {
        long sizeBytes = bytes != null ? bytes.length : 0L;
        validateFile(category, originalFileName, contentType, sizeBytes);

        String ext = extractExtension(originalFileName, contentType);
        String objectKey = String.format("%s/%s/%s%s",
                category.getBasePrefix(),
                ownerOrEntityId,
                UUID.randomUUID(),
                ext
        );

        try {
            s3Client.putObject(
                    PutObjectRequest.builder()
                            .bucket(props.getBucketName())
                            .key(objectKey)
                            .contentType(contentType)
                            .build(),
                    RequestBody.fromBytes(bytes)
            );
            return objectKey;
        } catch (Exception e) {
            log.error("Failed to upload public object for key={}", objectKey, e);
            throw ArchiveStorageException.presignFailed(e);
        }
    }

    public PresignedUploadResult generateRollFrameUploadUrl(
            StorageCategory frameCategory,
            UUID labId,
            UUID orderId,
            UUID rollId,
            int frameNumber,
            String originalFileName,
            String contentType,
            long fileSizeBytes
    ) {
        validateFile(frameCategory, originalFileName, contentType, fileSizeBytes);

        String variant = switch (frameCategory) {
            case ROLL_SCAN_THUMB -> "thumb";
            case ROLL_SCAN_PREVIEW -> "preview";
            default -> "original";
        };
        String ext = extractExtension(originalFileName, contentType);

        String objectKey = String.format("private/tenants/%s/orders/%s/rolls/%s/frames/%02d_%s%s",
                labId, orderId, rollId, frameNumber, variant, ext
        );

        String putUrl = createPresignedPutUrl(objectKey, contentType);
        return new PresignedUploadResult(objectKey, putUrl, props.getPresignPutExpirationMinutes() * 60);
    }

    public PresignedUploadResult generateChatAttachmentUploadUrl(
            UUID conversationId,
            String originalFileName,
            String contentType,
            long fileSizeBytes
    ) {
        java.util.Set<String> allowedTypes = java.util.Set.of("image/jpeg", "image/png", "image/webp");
        long maxBytes = 10L * 1024 * 1024;
        if (contentType == null || !allowedTypes.contains(contentType.trim().toLowerCase())) {
            throw ArchiveStorageException.unsupportedFormat(contentType);
        }
        if (fileSizeBytes <= 0 || fileSizeBytes > maxBytes) {
            throw ArchiveStorageException.fileSizeExceeded(originalFileName, fileSizeBytes);
        }

        String normalizedType = contentType.trim().toLowerCase();
        String ext = extractExtension(originalFileName, normalizedType);
        String objectKey = String.format("private/chat/%s/%s%s",
                conversationId,
                UUID.randomUUID(),
                ext
        );

        String putUrl = createPresignedPutUrl(objectKey, normalizedType);
        return new PresignedUploadResult(objectKey, putUrl, props.getPresignPutExpirationMinutes() * 60);
    }

    public String resolveReadUrl(String objectKey) {
        if (objectKey == null || objectKey.isBlank()) {
            return null;
        }
        if (objectKey.startsWith("public/")) {
            return props.getPublicBaseUrl() + "/" + objectKey;
        }
        return createPresignedGetUrl(objectKey, null);
    }

    public String generateDownloadOriginalUrl(String objectKey, String downloadFileName) {
        return createPresignedGetUrl(objectKey, "attachment; filename=\"" + downloadFileName + "\"");
    }

    public boolean exists(String objectKey) {
        try {
            s3Client.headObject(HeadObjectRequest.builder()
                    .bucket(props.getBucketName())
                    .key(objectKey)
                    .build());
            return true;
        } catch (NoSuchKeyException e) {
            return false;
        }
    }

    public byte[] downloadBytes(String objectKey) {
        try {
            ResponseBytes<GetObjectResponse> objectBytes = s3Client.getObjectAsBytes(
                    GetObjectRequest.builder()
                            .bucket(props.getBucketName())
                            .key(objectKey)
                            .build()
            );
            return objectBytes.asByteArray();
        } catch (NoSuchKeyException e) {
            throw ArchiveStorageException.objectNotFoundOnStorage(objectKey);
        } catch (Exception e) {
            throw ArchiveStorageException.presignFailed(e);
        }
    }

    private void validateFile(StorageCategory category, String fileName, String contentType, long fileSizeBytes) {
        if (contentType == null || !category.getAllowedContentTypes().contains(contentType.toLowerCase())) {
            throw ArchiveStorageException.unsupportedFormat(contentType);
        }
        if (fileSizeBytes <= 0 || fileSizeBytes > category.getMaxSizeBytes()) {
            throw ArchiveStorageException.fileSizeExceeded(fileName, fileSizeBytes);
        }
    }

    private String createPresignedPutUrl(String objectKey, String contentType) {
        try {
            PutObjectRequest objectRequest = PutObjectRequest.builder()
                    .bucket(props.getBucketName())
                    .key(objectKey)
                    .contentType(contentType)
                    .build();

            PutObjectPresignRequest presignRequest = PutObjectPresignRequest.builder()
                    .signatureDuration(Duration.ofMinutes(props.getPresignPutExpirationMinutes()))
                    .putObjectRequest(objectRequest)
                    .build();

            PresignedPutObjectRequest presignedRequest = s3Presigner.presignPutObject(presignRequest);
            return presignedRequest.url().toString();
        } catch (Exception e) {
            log.error("Failed to generate Presigned PUT URL for key={}", objectKey, e);
            throw ArchiveStorageException.presignFailed(e);
        }
    }

    private String createPresignedGetUrl(String objectKey, String responseContentDisposition) {
        try {
            GetObjectRequest.Builder getBuilder = GetObjectRequest.builder()
                    .bucket(props.getBucketName())
                    .key(objectKey);

            if (responseContentDisposition != null) {
                getBuilder.responseContentDisposition(responseContentDisposition);
            }

            GetObjectPresignRequest presignRequest = GetObjectPresignRequest.builder()
                    .signatureDuration(Duration.ofMinutes(props.getPresignGetExpirationMinutes()))
                    .getObjectRequest(getBuilder.build())
                    .build();

            PresignedGetObjectRequest presignedRequest = s3Presigner.presignGetObject(presignRequest);
            return presignedRequest.url().toString();
        } catch (Exception e) {
            log.error("Failed to generate Presigned GET URL for key={}", objectKey, e);
            throw ArchiveStorageException.presignFailed(e);
        }
    }

    private String extractExtension(String fileName, String contentType) {
        if (fileName != null && fileName.contains(".")) {
            return fileName.substring(fileName.lastIndexOf('.')).toLowerCase();
        }
        return switch (contentType.toLowerCase()) {
            case "image/webp" -> ".webp";
            case "image/png" -> ".png";
            case "image/tiff" -> ".tiff";
            default -> ".jpg";
        };
    }
}