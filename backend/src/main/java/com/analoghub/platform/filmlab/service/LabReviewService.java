package com.analoghub.platform.filmlab.service;

import com.analoghub.platform.common.dto.PageResponse;
import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.exception.ResourceNotFoundException;
import com.analoghub.platform.common.spi.LabOrderStatsLookup;
import com.analoghub.platform.common.storage.StorageService;
import com.analoghub.platform.filmlab.domain.Lab;
import com.analoghub.platform.filmlab.domain.LabReview;
import com.analoghub.platform.filmlab.dto.LabReviewListResponse;
import com.analoghub.platform.filmlab.dto.PostLabReviewRequest;
import com.analoghub.platform.filmlab.event.LabReviewPostedEvent;
import com.analoghub.platform.filmlab.repository.LabRepository;
import com.analoghub.platform.filmlab.repository.LabReviewRepository;
import com.analoghub.platform.iam.dto.UserSummaryDto;
import com.analoghub.platform.iam.facade.IamFacade;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
public class LabReviewService {

    private static final Set<String> REVIEWABLE_ORDER_STATUSES = Set.of("COMPLETED", "SCAN_DELIVERED");
    private static final Pattern PHOTO_URL_PATTERN = Pattern.compile("https?://\\S+\\.(jpg|jpeg|png|webp|gif)", Pattern.CASE_INSENSITIVE);

    private final LabReviewRepository labReviewRepository;
    private final LabRepository labRepository;
    private final ApplicationEventPublisher eventPublisher;
    private final @Nullable LabOrderStatsLookup labOrderStatsLookup;
    private final @Nullable IamFacade iamFacade;
    private final @Nullable StorageService storageService;

    public LabReviewService(
            LabReviewRepository labReviewRepository,
            LabRepository labRepository,
            ApplicationEventPublisher eventPublisher
    ) {
        this(labReviewRepository, labRepository, eventPublisher, null, null, null);
    }

    @Autowired
    public LabReviewService(
            LabReviewRepository labReviewRepository,
            LabRepository labRepository,
            ApplicationEventPublisher eventPublisher,
            @Nullable LabOrderStatsLookup labOrderStatsLookup,
            @Nullable IamFacade iamFacade,
            @Nullable StorageService storageService
    ) {
        this.labReviewRepository = labReviewRepository;
        this.labRepository = labRepository;
        this.eventPublisher = eventPublisher;
        this.labOrderStatsLookup = labOrderStatsLookup;
        this.iamFacade = iamFacade;
        this.storageService = storageService;
    }

    @Transactional(readOnly = true)
    public LabReviewListResponse listLabReviews(
            UUID labId,
            @Nullable Short rating,
            @Nullable Boolean hasPhotos,
            int page,
            int size
    ) {
        Lab lab = labRepository.findById(labId)
                .filter(l -> !l.isDeleted())
                .orElseThrow(() -> ResourceNotFoundException.lab(labId));

        if (rating != null && (rating < 1 || rating > 5)) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Số sao lọc phải nằm trong khoảng 1 đến 5");
        }

        List<LabReview> allPublished = labReviewRepository.findByLabIdAndModerationStatusOrderByCreatedAtDesc(
                labId,
                "PUBLISHED"
        );

        Map<Integer, Long> distribution = new LinkedHashMap<>();
        for (int star = 5; star >= 1; star--) {
            distribution.put(star, 0L);
        }
        for (LabReview review : allPublished) {
            int r = review.getRating();
            if (r >= 1 && r <= 5) {
                distribution.put(r, distribution.get(r) + 1L);
            }
        }

        List<LabReview> filtered = allPublished.stream()
                .filter(r -> rating == null || r.getRating() == rating)
                .filter(r -> hasPhotos == null || detectHasPhotos(r.getComment()) == hasPhotos)
                .toList();

        int safePage = Math.max(0, page);
        int safeSize = Math.min(100, Math.max(1, size));
        int totalElements = filtered.size();
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / safeSize);
        int fromIndex = Math.min(safePage * safeSize, totalElements);
        int toIndex = Math.min(fromIndex + safeSize, totalElements);
        List<LabReview> pageSlice = filtered.subList(fromIndex, toIndex);

        Map<UUID, UserSummaryDto> usersById = resolveUsers(pageSlice);
        List<LabReviewListResponse.LabReviewItemDto> items = pageSlice.stream()
                .map(r -> toReviewItemDto(r, usersById.get(r.getCustomerId())))
                .toList();

        BigDecimal avgRating = allPublished.isEmpty()
                ? (lab.getAvgRating() != null ? lab.getAvgRating() : BigDecimal.ZERO)
                : BigDecimal.valueOf(allPublished.stream().mapToInt(LabReview::getRating).average().orElse(0.0))
                        .setScale(2, RoundingMode.HALF_UP);

        return new LabReviewListResponse(
                labId,
                avgRating,
                allPublished.size(),
                distribution,
                PageResponse.from(items, safePage, safeSize, totalElements, totalPages)
        );
    }

    @Transactional
    public LabReview postReview(UUID labId, UUID customerId, PostLabReviewRequest request) {
        if (request == null || request.getOrderId() == null) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "orderId không được để trống");
        }
        if (request.getRating() < 1 || request.getRating() > 5) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Điểm đánh giá phải nằm trong khoảng 1 đến 5 sao");
        }

        // 1. Kiểm tra Lab có tồn tại không
        Lab lab = labRepository.findById(labId)
                .filter(l -> !l.isDeleted())
                .orElseThrow(() -> ResourceNotFoundException.lab(labId));

        // 2. Xác minh đơn hàng thuộc user, thuộc đúng Lab và đã hoàn tất (COMPLETED / SCAN_DELIVERED)
        if (labOrderStatsLookup != null) {
            LabOrderStatsLookup.OrderReviewEligibility order = labOrderStatsLookup
                    .findOrderForReview(request.getOrderId())
                    .orElseThrow(() -> ResourceNotFoundException.order(request.getOrderId()));

            if (!labId.equals(order.labId())) {
                throw new BusinessException(
                        ErrorCode.VALIDATION_ERROR,
                        "Đơn hàng không thuộc Film Lab đang đánh giá"
                );
            }
            if (!customerId.equals(order.customerId())) {
                throw new BusinessException(
                        ErrorCode.ACCESS_DENIED,
                        "Bạn chỉ có thể đánh giá đơn hàng do chính mình đặt"
                );
            }
            String normalizedStatus = order.status() != null ? order.status().trim().toUpperCase(Locale.ROOT) : "";
            if (!REVIEWABLE_ORDER_STATUSES.contains(normalizedStatus)) {
                throw new BusinessException(
                        ErrorCode.VALIDATION_ERROR,
                        "Chỉ có thể đánh giá đơn hàng đã hoàn tất (COMPLETED / SCAN_DELIVERED). Trạng thái hiện tại: " + order.status()
                );
            }
        }

        // 3. Kiểm tra xem order này đã được review chưa (Quy tắc 1 review / orderId)
        if (labReviewRepository.existsByOrderId(request.getOrderId())) {
            throw new BusinessException(ErrorCode.ALREADY_REVIEWED_LAB, "Đơn hàng này đã được đánh giá trước đó");
        }

        // 4. Lưu review mới
        LabReview review = LabReview.builder()
                .labId(labId)
                .customerId(customerId)
                .orderId(request.getOrderId())
                .rating(request.getRating())
                .comment(request.getComment())
                .moderationStatus("PUBLISHED")
                .build();

        LabReview saved = labReviewRepository.save(review);

        // 5. Cập nhật lại review_count và avg_rating cho Lab
        int currentCount = lab.getReviewCount();
        BigDecimal currentAvg = lab.getAvgRating() != null ? lab.getAvgRating() : BigDecimal.ZERO;
        int newReviewCount = currentCount + 1;

        BigDecimal currentTotalScore = currentAvg.multiply(BigDecimal.valueOf(currentCount));
        BigDecimal newTotalScore = currentTotalScore.add(BigDecimal.valueOf(request.getRating()));
        BigDecimal newAvgRating = newTotalScore.divide(BigDecimal.valueOf(newReviewCount), 2, RoundingMode.HALF_UP);

        lab.setReviewCount(newReviewCount);
        lab.setAvgRating(newAvgRating);
        labRepository.save(lab);

        // 6. Phát sự kiện
        eventPublisher.publishEvent(new LabReviewPostedEvent(saved.getId(), labId, request.getOrderId()));

        return saved;
    }

    @Transactional(readOnly = true)
    public LabReviewListResponse.LabReviewItemDto toItemDto(LabReview review) {
        UserSummaryDto user = (iamFacade != null && review.getCustomerId() != null)
                ? iamFacade.findUserById(review.getCustomerId()).orElse(null)
                : null;
        return toReviewItemDto(review, user);
    }

    private Map<UUID, UserSummaryDto> resolveUsers(List<LabReview> reviews) {
        if (iamFacade == null || reviews.isEmpty()) {
            return Map.of();
        }
        Set<UUID> ids = reviews.stream()
                .map(LabReview::getCustomerId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (ids.isEmpty()) {
            return Map.of();
        }
        Map<UUID, UserSummaryDto> result = iamFacade.findUsersByIds(ids);
        return result != null ? result : Map.of();
    }

    private LabReviewListResponse.LabReviewItemDto toReviewItemDto(LabReview review, @Nullable UserSummaryDto user) {
        String avatarUrl = null;
        if (user != null && user.avatarKey() != null && !user.avatarKey().isBlank()) {
            avatarUrl = storageService != null ? storageService.resolveReadUrl(user.avatarKey()) : user.avatarKey();
        }
        return new LabReviewListResponse.LabReviewItemDto(
                review.getId(),
                review.getLabId(),
                review.getCustomerId(),
                user != null ? user.fullName() : null,
                avatarUrl,
                review.getOrderId(),
                review.getRating(),
                review.getComment(),
                detectHasPhotos(review.getComment()),
                review.getCreatedAt()
        );
    }

    private static boolean detectHasPhotos(@Nullable String comment) {
        return comment != null && PHOTO_URL_PATTERN.matcher(comment).find();
    }
}
