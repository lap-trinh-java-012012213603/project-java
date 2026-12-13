package com.analoghub.platform.platformconfig.facade;

import com.analoghub.platform.platformconfig.dto.FeeCalculationResult;
import com.analoghub.platform.platformconfig.dto.FeeConfigDto;
import com.analoghub.platform.platformconfig.dto.FeeScope;
import com.analoghub.platform.platformconfig.dto.ServiceCategoryDto;
import com.analoghub.platform.platformconfig.dto.ServiceCategoryGroup;
import com.analoghub.platform.platformconfig.dto.SystemConfigDto;
import com.analoghub.platform.platformconfig.dto.UpdateFeeConfigCommand;
import com.analoghub.platform.platformconfig.dto.UpdateServiceCategoryCommand;
import com.analoghub.platform.platformconfig.dto.UpdateSystemConfigCommand;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PlatformConfigFacade {

    // =========================================================================
    // 1. System Configurations (cfg_system_configurations)
    // =========================================================================

    Optional<String> getString(String configKey);

    String getStringOrDefault(String configKey, String defaultValue);

    int getIntOrDefault(String configKey, int defaultValue);

    long getLongOrDefault(String configKey, long defaultValue);

    BigDecimal getDecimalOrDefault(String configKey, BigDecimal defaultValue);

    boolean getBooleanOrDefault(String configKey, boolean defaultValue);

    List<SystemConfigDto> getAllSystemConfigs();

    SystemConfigDto upsertSystemConfig(UpdateSystemConfigCommand command, UUID changedBy);

    // =========================================================================
    // 2. Fee Configurations & Commission Calculation (cfg_fee_configurations)
    // =========================================================================

    FeeConfigDto getFeeConfig(FeeScope feeScope);

    List<FeeConfigDto> getAllFeeConfigs();

    BigDecimal calculateCommissionFee(FeeScope feeScope, BigDecimal grossAmountVnd);

    FeeCalculationResult calculateFeeBreakdown(FeeScope feeScope, BigDecimal grossAmountVnd);

    FeeConfigDto updateFeeConfig(UpdateFeeConfigCommand command, UUID changedBy);

    // =========================================================================
    // 3. Service Categories (cfg_service_categories)
    // =========================================================================

    List<ServiceCategoryDto> getActiveServiceCategories();

    default List<ServiceCategoryDto> getAllServiceCategories() {
        return getActiveServiceCategories();
    }

    List<ServiceCategoryDto> getServiceCategoriesByGroup(ServiceCategoryGroup categoryGroup);

    Optional<ServiceCategoryDto> getServiceCategoryByCode(String code);

    boolean isValidActiveServiceCategory(String code);

    default ServiceCategoryDto updateServiceCategory(UpdateServiceCategoryCommand command, UUID changedBy) {
        throw new UnsupportedOperationException("updateServiceCategory not implemented");
    }
}
