package com.analoghub.platform.filmlab.controller;

import com.analoghub.platform.filmlab.domain.Lab;
import com.analoghub.platform.filmlab.domain.LabCapacityRule;
import com.analoghub.platform.filmlab.domain.ServicePackage;
import com.analoghub.platform.filmlab.dto.LabAnalyticsResponse;
import com.analoghub.platform.filmlab.dto.LabCustomerDto;
import com.analoghub.platform.filmlab.dto.ServicePackageRequest;
import com.analoghub.platform.filmlab.dto.UpdateCapacityRuleRequest;
import com.analoghub.platform.filmlab.dto.UpdateLabProfileRequest;
import com.analoghub.platform.filmlab.dto.UpdateServicePackageStatusRequest;
import com.analoghub.platform.filmlab.service.LabAnalyticsService;
import com.analoghub.platform.filmlab.service.LabOwnerManagementService;
import jakarta.validation.Valid;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/labs/{labId}/owner")
public class LabOwnerController {

    private final LabOwnerManagementService labOwnerManagementService;
    private final @Nullable LabAnalyticsService labAnalyticsService;

    public LabOwnerController(LabOwnerManagementService labOwnerManagementService) {
        this(labOwnerManagementService, null);
    }

    @Autowired
    public LabOwnerController(
            LabOwnerManagementService labOwnerManagementService,
            @Nullable LabAnalyticsService labAnalyticsService
    ) {
        this.labOwnerManagementService = labOwnerManagementService;
        this.labAnalyticsService = labAnalyticsService;
    }

    @PutMapping("/profile")
    @PreAuthorize("@securityExpressions.isLabOwner(#labId)")
    public ResponseEntity<Lab> updateLabProfile(
            @PathVariable UUID labId,
            @RequestBody UpdateLabProfileRequest request) {
        Lab updatedLab = labOwnerManagementService.updateLabProfile(labId, request);
        return ResponseEntity.ok(updatedLab);
    }

    @GetMapping("/packages")
    @PreAuthorize("@securityExpressions.isLabOwner(#labId)")
    public ResponseEntity<List<ServicePackage>> listServicePackages(
            @PathVariable UUID labId) {
        return ResponseEntity.ok(labOwnerManagementService.listAllPackages(labId));
    }

    @PostMapping("/packages")
    @PreAuthorize("@securityExpressions.isLabOwner(#labId)")
    public ResponseEntity<ServicePackage> addServicePackage(
            @PathVariable UUID labId,
            @RequestBody ServicePackageRequest request) {
        ServicePackage newPackage = labOwnerManagementService.addServicePackage(labId, request);
        return ResponseEntity.ok(newPackage);
    }

    @PutMapping("/packages/{packageId}")
    @PreAuthorize("@securityExpressions.isLabOwner(#labId)")
    public ResponseEntity<ServicePackage> updateServicePackage(
            @PathVariable UUID labId,
            @PathVariable UUID packageId,
            @RequestBody ServicePackageRequest request) {
        return ResponseEntity.ok(labOwnerManagementService.updateServicePackage(labId, packageId, request));
    }

    @PatchMapping("/packages/{packageId}/status")
    @PreAuthorize("@securityExpressions.isLabOwner(#labId)")
    public ResponseEntity<ServicePackage> updateServicePackageStatus(
            @PathVariable UUID labId,
            @PathVariable UUID packageId,
            @Valid @RequestBody UpdateServicePackageStatusRequest request) {
        return ResponseEntity.ok(
                labOwnerManagementService.updateServicePackageStatus(labId, packageId, Boolean.TRUE.equals(request.active()))
        );
    }

    @PutMapping("/capacity-rules")
    @PreAuthorize("@securityExpressions.isLabOwner(#labId)")
    public ResponseEntity<LabCapacityRule> updateCapacityRule(
            @PathVariable UUID labId,
            @RequestBody UpdateCapacityRuleRequest request) {
        LabCapacityRule updatedRule = labOwnerManagementService.updateCapacityRule(labId, request);
        return ResponseEntity.ok(updatedRule);
    }

    @GetMapping("/customers")
    @PreAuthorize("@securityExpressions.isLabOwner(#labId)")
    public ResponseEntity<List<LabCustomerDto>> listCustomers(
            @PathVariable UUID labId) {
        return ResponseEntity.ok(labOwnerManagementService.listLabCustomers(labId));
    }

    @GetMapping("/analytics")
    @PreAuthorize("@securityExpressions.isLabOwner(#labId)")
    public ResponseEntity<LabAnalyticsResponse> getAnalytics(
            @PathVariable UUID labId,
            @RequestParam(defaultValue = "7") int days) {
        if (labAnalyticsService == null) {
            throw new IllegalStateException("LabAnalyticsService is not configured");
        }
        return ResponseEntity.ok(labAnalyticsService.getAnalyticsReport(labId, days));
    }
}
