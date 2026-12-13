package com.analoghub.platform.filmlab.service;

import com.analoghub.platform.common.exception.ErrorCode;
import com.analoghub.platform.common.exception.ResourceNotFoundException;
import com.analoghub.platform.common.spi.LabOrderStatsLookup;
import com.analoghub.platform.common.storage.StorageService;
import com.analoghub.platform.filmlab.domain.Lab;
import com.analoghub.platform.filmlab.domain.LabCapacityRule;
import com.analoghub.platform.filmlab.domain.ServicePackage;
import com.analoghub.platform.filmlab.dto.LabCustomerDto;
import com.analoghub.platform.filmlab.dto.ServicePackageRequest;
import com.analoghub.platform.filmlab.dto.UpdateCapacityRuleRequest;
import com.analoghub.platform.filmlab.dto.UpdateLabProfileRequest;
import com.analoghub.platform.filmlab.repository.LabCapacityRuleRepository;
import com.analoghub.platform.filmlab.repository.LabRepository;
import com.analoghub.platform.filmlab.repository.ServicePackageRepository;
import com.analoghub.platform.iam.dto.UserSummaryDto;
import com.analoghub.platform.iam.facade.IamFacade;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class LabOwnerManagementService {

    private final LabRepository labRepository;
    private final ServicePackageRepository servicePackageRepository;
    private final LabCapacityRuleRepository labCapacityRuleRepository;
    private final @Nullable LabOrderStatsLookup labOrderStatsLookup;
    private final @Nullable IamFacade iamFacade;
    private final @Nullable StorageService storageService;

    public LabOwnerManagementService(
            LabRepository labRepository,
            ServicePackageRepository servicePackageRepository,
            LabCapacityRuleRepository labCapacityRuleRepository
    ) {
        this(labRepository, servicePackageRepository, labCapacityRuleRepository, null, null, null);
    }

    @Autowired
    public LabOwnerManagementService(
            LabRepository labRepository,
            ServicePackageRepository servicePackageRepository,
            LabCapacityRuleRepository labCapacityRuleRepository,
            @Nullable LabOrderStatsLookup labOrderStatsLookup,
            @Nullable IamFacade iamFacade,
            @Nullable StorageService storageService
    ) {
        this.labRepository = labRepository;
        this.servicePackageRepository = servicePackageRepository;
        this.labCapacityRuleRepository = labCapacityRuleRepository;
        this.labOrderStatsLookup = labOrderStatsLookup;
        this.iamFacade = iamFacade;
        this.storageService = storageService;
    }

    @Transactional
    public Lab updateLabProfile(UUID labId, UpdateLabProfileRequest request) {
        Lab lab = labRepository.findById(labId)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.RESOURCE_NOT_FOUND));

        lab.setName(request.getName());
        lab.setBio(request.getBio());
        lab.setPhone(request.getPhone());
        lab.setFullAddress(request.getFullAddress());
        lab.setDistrictCode(request.getDistrictCode());
        lab.setProvinceCode(request.getProvinceCode());

        return labRepository.save(lab);
    }

    @Transactional(readOnly = true)
    public List<ServicePackage> listAllPackages(UUID labId) {
        if (!labRepository.existsById(labId)) {
            throw ResourceNotFoundException.lab(labId);
        }
        return servicePackageRepository.findByLabIdAndDeletedAtIsNullOrderByCreatedAtDesc(labId);
    }

    @Transactional
    public ServicePackage addServicePackage(UUID labId, ServicePackageRequest request) {
        Lab lab = labRepository.findById(labId)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.RESOURCE_NOT_FOUND));

        BigDecimal unitPrice = resolveUnitPrice(request);

        ServicePackage servicePackage = ServicePackage.builder()
                .labId(lab.getId())
                .categoryCode(request.getCategoryCode())
                .name(request.getName())
                .filmFormat(request.getFilmFormat())
                .processType(request.getProcessType())
                .scanResolution(request.getScanResolution() != null ? request.getScanResolution() : "NONE")
                .unitPriceVnd(unitPrice)
                .estimatedHours(request.getEstimatedHours() > 0 ? request.getEstimatedHours() : 24)
                .isActive(true)
                .build();

        return servicePackageRepository.save(servicePackage);
    }

    @Transactional
    public ServicePackage updateServicePackage(UUID labId, UUID packageId, ServicePackageRequest request) {
        ServicePackage existing = servicePackageRepository.findByIdAndLabIdAndDeletedAtIsNull(packageId, labId)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.LAB_SERVICE_NOT_FOUND));

        if (request.getCategoryCode() != null && !request.getCategoryCode().isBlank()) {
            existing.setCategoryCode(request.getCategoryCode());
        }
        if (request.getName() != null && !request.getName().isBlank()) {
            existing.setName(request.getName());
        }
        if (request.getFilmFormat() != null && !request.getFilmFormat().isBlank()) {
            existing.setFilmFormat(request.getFilmFormat());
        }
        if (request.getProcessType() != null && !request.getProcessType().isBlank()) {
            existing.setProcessType(request.getProcessType());
        }
        if (request.getScanResolution() != null && !request.getScanResolution().isBlank()) {
            existing.setScanResolution(request.getScanResolution());
        }
        if (request.getDevFeeVnd() != null || request.getScanFeeVnd() != null) {
            existing.setUnitPriceVnd(resolveUnitPrice(request));
        }
        if (request.getEstimatedHours() > 0) {
            existing.setEstimatedHours(request.getEstimatedHours());
        }

        return servicePackageRepository.save(existing);
    }

    @Transactional
    public ServicePackage updateServicePackageStatus(UUID labId, UUID packageId, boolean active) {
        ServicePackage existing = servicePackageRepository.findByIdAndLabIdAndDeletedAtIsNull(packageId, labId)
                .orElseThrow(() -> new ResourceNotFoundException(ErrorCode.LAB_SERVICE_NOT_FOUND));

        existing.setActive(active);
        return servicePackageRepository.save(existing);
    }

    @Transactional(readOnly = true)
    public List<LabCustomerDto> listLabCustomers(UUID labId) {
        if (!labRepository.existsById(labId)) {
            throw ResourceNotFoundException.lab(labId);
        }
        if (labOrderStatsLookup == null) {
            return List.of();
        }

        List<LabOrderStatsLookup.LabCustomerSummary> summaries = labOrderStatsLookup.findLabCustomerSummaries(labId);
        if (summaries == null || summaries.isEmpty()) {
            return List.of();
        }

        Map<UUID, UserSummaryDto> usersById = Map.of();
        if (iamFacade != null) {
            Set<UUID> customerIds = summaries.stream()
                    .map(LabOrderStatsLookup.LabCustomerSummary::customerId)
                    .filter(Objects::nonNull)
                    .collect(Collectors.toSet());
            if (!customerIds.isEmpty()) {
                Map<UUID, UserSummaryDto> fetched = iamFacade.findUsersByIds(customerIds);
                if (fetched != null) {
                    usersById = fetched;
                }
            }
        }

        Map<UUID, UserSummaryDto> finalUsers = usersById;
        return summaries.stream()
                .map(s -> {
                    UserSummaryDto u = finalUsers.get(s.customerId());
                    String avatarUrl = null;
                    if (u != null && u.avatarKey() != null && !u.avatarKey().isBlank()) {
                        avatarUrl = storageService != null ? storageService.resolveReadUrl(u.avatarKey()) : u.avatarKey();
                    }
                    return new LabCustomerDto(
                            s.customerId(),
                            u != null ? u.fullName() : null,
                            u != null ? u.email() : null,
                            u != null ? u.phoneNumber() : null,
                            avatarUrl,
                            s.totalOrders(),
                            s.totalRolls(),
                            s.totalSpentVnd() != null ? s.totalSpentVnd() : BigDecimal.ZERO,
                            s.lastOrderAt()
                    );
                })
                .toList();
    }

    @Transactional
    public LabCapacityRule updateCapacityRule(UUID labId, UpdateCapacityRuleRequest request) {
        if (!labRepository.existsById(labId)) {
            throw new ResourceNotFoundException(ErrorCode.RESOURCE_NOT_FOUND);
        }

        LabCapacityRule rule = labCapacityRuleRepository.findByLabIdAndProcessType(labId, request.getProcessType())
                .orElse(LabCapacityRule.builder()
                        .labId(labId)
                        .processType(request.getProcessType())
                        .build());

        rule.setMaxDailyRolls(request.getMaxDailyRolls());
        rule.setBaseTurnaroundHours(request.getBaseTurnaroundHours());
        rule.setPenaltyHoursPerBatch(request.getPenaltyHoursPerBatch());
        rule.setAcceptingOrders(request.isAcceptingOrders());

        return labCapacityRuleRepository.save(rule);
    }

    private static BigDecimal resolveUnitPrice(ServicePackageRequest request) {
        BigDecimal devFee = request.getDevFeeVnd() != null ? request.getDevFeeVnd() : BigDecimal.ZERO;
        BigDecimal scanFee = request.getScanFeeVnd() != null ? request.getScanFeeVnd() : BigDecimal.ZERO;
        return devFee.add(scanFee);
    }
}
