package com.analoghub.platform.messaging.dto;

public record ChatAttachmentPresignResponse(
        String s3Key,
        String uploadUrl,
        String objectKey,
        String uploadPutUrl,
        String publicPreviewUrl,
        long expiresInSeconds
) {
}
