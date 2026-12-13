package com.analoghub.platform.digitalarchive.controller;

import com.analoghub.platform.common.dto.ApiResponse;
import com.analoghub.platform.digitalarchive.dto.ArchiveAlbumDto;
import com.analoghub.platform.digitalarchive.dto.ArchiveRollDetailResponse;
import com.analoghub.platform.digitalarchive.dto.UpdateRollMetadataRequest;
import com.analoghub.platform.digitalarchive.service.ContactSheetGeneratorService;
import com.analoghub.platform.digitalarchive.service.DigitalArchiveService;
import com.analoghub.platform.security.SecurityContextUtils;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/archive")
@PreAuthorize("isAuthenticated()")
@RequiredArgsConstructor
public class DigitalArchiveController {

    private final DigitalArchiveService archiveService;
    private final ContactSheetGeneratorService contactSheetGeneratorService;

    public record ContactSheetKeyResponse(String contactSheetS3Key) {}
    public record DownloadUrlResponse(String downloadUrl) {}

    @PostMapping("/albums")
    public ResponseEntity<ApiResponse<ArchiveAlbumDto>> createAlbum(
            @Valid @RequestBody ArchiveAlbumDto.SaveAlbumRequest request
    ) {
        UUID userId = SecurityContextUtils.getRequiredCurrentUserId();
        return ResponseEntity.ok(ApiResponse.success("Tạo album thành công", archiveService.createAlbum(userId, request)));
    }

    @GetMapping("/albums")
    public ResponseEntity<ApiResponse<List<ArchiveAlbumDto>>> listAlbums() {
        UUID userId = SecurityContextUtils.getRequiredCurrentUserId();
        return ResponseEntity.ok(ApiResponse.success(archiveService.listUserAlbums(userId)));
    }

    @DeleteMapping("/albums/{albumId}")
    public ResponseEntity<ApiResponse<Void>> deleteAlbum(
            @PathVariable UUID albumId
    ) {
        UUID userId = SecurityContextUtils.getRequiredCurrentUserId();
        archiveService.deleteAlbum(userId, albumId);
        return ResponseEntity.ok(ApiResponse.success("Xóa album thành công", null));
    }

    @GetMapping("/rolls")
    public ResponseEntity<ApiResponse<List<ArchiveRollDetailResponse>>> listRolls() {
        UUID userId = SecurityContextUtils.getRequiredCurrentUserId();
        return ResponseEntity.ok(ApiResponse.success(archiveService.listUserRolls(userId)));
    }

    @GetMapping("/rolls/{rollId}")
    public ResponseEntity<ApiResponse<ArchiveRollDetailResponse>> getRollDetail(
            @PathVariable UUID rollId
    ) {
        UUID userId = SecurityContextUtils.getRequiredCurrentUserId();
        return ResponseEntity.ok(ApiResponse.success(archiveService.getRollDetail(userId, rollId)));
    }

    @PatchMapping("/rolls/{rollId}/metadata")
    public ResponseEntity<ApiResponse<ArchiveRollDetailResponse>> updateRollMetadata(
            @PathVariable UUID rollId,
            @Valid @RequestBody UpdateRollMetadataRequest request
    ) {
        UUID userId = SecurityContextUtils.getRequiredCurrentUserId();
        return ResponseEntity.ok(ApiResponse.success(
                "Cập nhật thông tin cuộn film thành công",
                archiveService.updateRollMetadata(userId, rollId, request)
        ));
    }

    @PostMapping("/rolls/{rollId}/contact-sheet")
    public ResponseEntity<ApiResponse<ContactSheetKeyResponse>> regenerateContactSheet(
            @PathVariable UUID rollId
    ) {
        UUID userId = SecurityContextUtils.getRequiredCurrentUserId();
        String s3Key = contactSheetGeneratorService.generateContactSheetForOwner(userId, rollId);
        return ResponseEntity.ok(ApiResponse.success(new ContactSheetKeyResponse(s3Key != null ? s3Key : "")));
    }

    @PatchMapping("/frames/{frameId}")
    public ResponseEntity<ApiResponse<ArchiveRollDetailResponse.FrameDto>> updateFrame(
            @PathVariable UUID frameId,
            @RequestParam(required = false) Boolean isFavorite,
            @RequestBody(required = false) Map<String, Object> exifMetadata
    ) {
        UUID userId = SecurityContextUtils.getRequiredCurrentUserId();
        return ResponseEntity.ok(ApiResponse.success(
                archiveService.updateFrameExifAndFavorite(userId, frameId, isFavorite, exifMetadata)
        ));
    }

    @GetMapping("/frames/{frameId}/download-url")
    public ResponseEntity<ApiResponse<DownloadUrlResponse>> getFrameDownloadUrl(
            @PathVariable UUID frameId
    ) {
        UUID userId = SecurityContextUtils.getRequiredCurrentUserId();
        String url = archiveService.getFrameOriginalDownloadUrl(userId, frameId);
        return ResponseEntity.ok(ApiResponse.success(new DownloadUrlResponse(url)));
    }

    @GetMapping("/rolls/{rollId}/download-links")
    public ResponseEntity<ApiResponse<List<DigitalArchiveService.FrameDownloadLinkDto>>> getRollBatchDownloadLinks(
            @PathVariable UUID rollId
    ) {
        UUID userId = SecurityContextUtils.getRequiredCurrentUserId();
        return ResponseEntity.ok(ApiResponse.success(archiveService.getRollBatchDownloadLinks(userId, rollId)));
    }
}
