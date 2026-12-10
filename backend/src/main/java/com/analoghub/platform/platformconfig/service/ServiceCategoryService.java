package com.analoghub.platform.platformconfig.service;

import com.analoghub.platform.common.exception.BusinessException;
import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.exception.ResourceNotFoundException;
import com.analoghub.platform.platformconfig.domain.ServiceCategory;
import com.analoghub.platform.platformconfig.dto.ServiceCategoryDto;
import com.analoghub.platform.platformconfig.dto.ServiceCategoryGroup;
import com.analoghub.platform.platformconfig.dto.UpdateServiceCategoryCommand;
import com.analoghub.platform.platformconfig.event.SystemConfigChangedEvent;
import com.analoghub.platform.platformconfig.repository.ServiceCategoryRepository;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

/**
 * Manages standardized Film Lab service categories ({@code cfg_service_categories})
 * with Redis caching under {@code cfg:cat:all}.
 */
@Slf4j
@Service
public class ServiceCategoryService {

    public static final String CACHE_KEY_ALL = "cfg:cat:all";
    public static final Duration CACHE_TTL = Duration.ofHours(6);

    private final ServiceCategoryRepository serviceCategoryRepository;
    private final RedisTemplate<String, Object> redisTemplate;
    private final @Nullable ApplicationEventPublisher eventPublisher;

    public ServiceCategoryService(
            ServiceCategoryRepository serviceCategoryRepository,
            RedisTemplate<String, Object> redisTemplate
    ) {
        this(serviceCategoryRepository, redisTemplate, null);
    }

    @Autowired
    public ServiceCategoryService(
            ServiceCategoryRepository serviceCategoryRepository,
            RedisTemplate<String, Object> redisTemplate,
            @Nullable ApplicationEventPublisher eventPublisher
    ) {
        this.serviceCategoryRepository = serviceCategoryRepository;
        this.redisTemplate = redisTemplate;
        this.eventPublisher = eventPublisher;
    }

    @Transactional(readOnly = true)
    @SuppressWarnings("unchecked")
    public List<ServiceCategoryDto> getAllServiceCategories() {
        try {
            ValueOperations<String, Object> ops = redisTemplate.opsForValue();
            if (ops != null) {
                Object cached = ops.get(CACHE_KEY_ALL);
                if (cached instanceof List<?> list) {
                    return (List<ServiceCategoryDto>) list;
                }
            }
        } catch (Exception ex) {
            log.warn("[ServiceCategory] Redis cache read failed for key={}: {}", CACHE_KEY_ALL, ex.getMessage());
        }

        List<ServiceCategoryDto> all = serviceCategoryRepository
                .findAllByOrderByCategoryGroupAscDisplayOrderAscCodeAsc()
                .stream()
                .map(this::toDto)
                .toList();

        writeCache(CACHE_KEY_ALL, all, CACHE_TTL);
        return all;
    }

    @Transactional(readOnly = true)
    public List<ServiceCategoryDto> getActiveServiceCategories() {
        return getAllServiceCategories().stream()
                .filter(ServiceCategoryDto::isActive)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ServiceCategoryDto> getServiceCategoriesByGroup(ServiceCategoryGroup categoryGroup) {
        if (categoryGroup == null) {
            return getActiveServiceCategories();
        }
        return getAllServiceCategories().stream()
                .filter(dto -> dto.isActive() && dto.categoryGroup() == categoryGroup)
                .toList();
    }

    @Transactional(readOnly = true)
    public Optional<ServiceCategoryDto> getServiceCategoryByCode(String code) {
        if (code == null || code.isBlank()) {
            return Optional.empty();
        }
        String normalizedCode = code.trim();
        return getAllServiceCategories().stream()
                .filter(dto -> dto.code().equalsIgnoreCase(normalizedCode))
                .findFirst();
    }

    @Transactional(readOnly = true)
    public boolean isValidActiveServiceCategory(String code) {
        return getServiceCategoryByCode(code)
                .map(ServiceCategoryDto::isActive)
                .orElse(false);
    }

    @Transactional
    public ServiceCategoryDto updateServiceCategory(UpdateServiceCategoryCommand command, UUID changedBy) {
        if (command == null || command.code() == null || command.code().isBlank()) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Mã danh mục dịch vụ (code) không được để trống");
        }
        String normalizedCode = command.code().trim().toUpperCase(Locale.ROOT);
        ServiceCategory entity = serviceCategoryRepository.findByCode(normalizedCode)
                .orElseThrow(() -> new ResourceNotFoundException(
                        ErrorCode.RESOURCE_NOT_FOUND,
                        "Không tìm thấy danh mục dịch vụ với mã: " + normalizedCode
                ));

        String oldSnapshot = formatSnapshot(entity);

        if (command.name() != null) {
            String trimmedName = command.name().trim();
            if (trimmedName.isEmpty()) {
                throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Tên danh mục dịch vụ không được để trống");
            }
            entity.setName(trimmedName);
        }
        if (command.description() != null) {
            entity.setDescription(command.description().trim());
        }
        if (command.displayOrder() != null) {
            if (command.displayOrder() < 0) {
                throw new BusinessException(ErrorCode.VALIDATION_ERROR, "displayOrder không được nhỏ hơn 0");
            }
            entity.setDisplayOrder(command.displayOrder());
        }
        if (command.isActive() != null) {
            entity.setActive(command.isActive());
        }
        entity.setUpdatedBy(changedBy);
        entity.setUpdatedAt(Instant.now());

        ServiceCategory saved = serviceCategoryRepository.save(entity);
        evictAllCache();

        if (eventPublisher != null) {
            eventPublisher.publishEvent(new SystemConfigChangedEvent(
                    "cfg:cat:" + saved.getCode(),
                    oldSnapshot,
                    formatSnapshot(saved),
                    changedBy
            ));
        }

        return toDto(saved);
    }

    private void evictAllCache() {
        try {
            redisTemplate.delete(CACHE_KEY_ALL);
        } catch (Exception ex) {
            log.warn("[ServiceCategory] Redis cache eviction failed for key={}: {}", CACHE_KEY_ALL, ex.getMessage());
        }
    }

    private void writeCache(String cacheKey, Object value, Duration ttl) {
        try {
            ValueOperations<String, Object> ops = redisTemplate.opsForValue();
            if (ops != null && value != null) {
                ops.set(cacheKey, value, ttl);
            }
        } catch (Exception ex) {
            log.warn("[ServiceCategory] Redis cache write failed for key={}: {}", cacheKey, ex.getMessage());
        }
    }

    private static String formatSnapshot(ServiceCategory entity) {
        return String.format(
                "{\"code\":\"%s\",\"name\":\"%s\",\"isActive\":%s,\"displayOrder\":%d}",
                entity.getCode(),
                entity.getName(),
                entity.isActive(),
                entity.getDisplayOrder()
        );
    }

    private ServiceCategoryDto toDto(ServiceCategory entity) {
        return new ServiceCategoryDto(
                entity.getId(),
                entity.getCode(),
                entity.getName(),
                entity.getCategoryGroup(),
                entity.getDescription(),
                entity.getDisplayOrder(),
                entity.isActive()
        );
    }
}
