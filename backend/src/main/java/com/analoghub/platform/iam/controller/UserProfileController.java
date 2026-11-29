package com.analoghub.platform.iam.controller;

import com.analoghub.platform.common.dto.ApiResponse;
import com.analoghub.platform.common.ratelimit.RateLimit;
import com.analoghub.platform.common.ratelimit.RateLimitScope;
import com.analoghub.platform.iam.dto.UpdateUserProfileRequest;
import com.analoghub.platform.iam.dto.UserProfileDto;
import com.analoghub.platform.iam.service.UserProfileService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * REST Controller for User Profile &amp; Style Preferences (APIs 4.7 - 4.8 of {@code 04-iam.md}).
 */
@RestController
@RequestMapping("/api/v1/users/me")
@RequiredArgsConstructor
public class UserProfileController {

    private final UserProfileService userProfileService;

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    @RateLimit(keyPrefix = "user_profile_get", capacity = 60, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<UserProfileDto>> getMyProfile() {
        UserProfileDto profile = userProfileService.getMyProfile();
        return ResponseEntity.ok(ApiResponse.success("Lấy thông tin hồ sơ cá nhân thành công.", profile));
    }

    @PutMapping
    @PreAuthorize("isAuthenticated()")
    @RateLimit(keyPrefix = "user_profile_update", capacity = 20, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<UserProfileDto>> updateMyProfile(
            @Valid @RequestBody UpdateUserProfileRequest request
    ) {
        UserProfileDto updated = userProfileService.updateMyProfile(request);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật hồ sơ cá nhân thành công.", updated));
    }

    public record PresignAvatarRequest(
            @NotBlank(message = "Tên tệp ảnh không được để trống")
            String fileName,
            @NotBlank(message = "Định dạng ảnh không được để trống")
            String contentType,
            @Min(1)
            @Max(2 * 1024 * 1024)
            long fileSizeBytes
    ) {}

    public record UpdateAvatarKeyRequest(
            @NotBlank(message = "Khóa ảnh đại diện không được để trống")
            @Pattern(
                    regexp = "^public/avatars/.*\\.(jpg|jpeg|png|webp)$",
                    message = "avatarKey phải hợp lệ trong thư mục public/avatars/"
            )
            String avatarKey
    ) {}

    @PostMapping(value = "/avatar", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("isAuthenticated()")
    @RateLimit(keyPrefix = "user_avatar_upload", capacity = 15, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<UserProfileDto>> uploadMyAvatar(
            @RequestParam("file") MultipartFile file
    ) {
        UserProfileDto updated = userProfileService.uploadMyAvatar(file);
        return ResponseEntity.ok(ApiResponse.success("Cập nhật ảnh đại diện thành công.", updated));
    }

    @PostMapping("/avatar/presign")
    @PreAuthorize("isAuthenticated()")
    @RateLimit(keyPrefix = "user_avatar_presign", capacity = 20, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<UserProfileService.PresignedAvatarUpload>> presignMyAvatar(
            @Valid @RequestBody PresignAvatarRequest request
    ) {
        UserProfileService.PresignedAvatarUpload presigned = userProfileService.presignMyAvatar(
                request.fileName(),
                request.contentType(),
                request.fileSizeBytes()
        );
        return ResponseEntity.ok(ApiResponse.success("Tạo đường dẫn tải ảnh đại diện thành công.", presigned));
    }

    @PutMapping("/avatar")
    @PreAuthorize("isAuthenticated()")
    @RateLimit(keyPrefix = "user_avatar_update", capacity = 20, windowSeconds = 60, scope = RateLimitScope.USER)
    public ResponseEntity<ApiResponse<UserProfileDto>> updateMyAvatarKey(
            @Valid @RequestBody UpdateAvatarKeyRequest request
    ) {
        UserProfileDto updated = userProfileService.updateMyAvatarKey(request.avatarKey());
        return ResponseEntity.ok(ApiResponse.success("Cập nhật ảnh đại diện thành công.", updated));
    }
}
