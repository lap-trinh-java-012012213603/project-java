package com.analoghub.platform.delivery.controller;

import com.analoghub.platform.common.dto.ApiResponse;
import com.analoghub.platform.delivery.dto.ShippingFeeEstimateDto;
import com.analoghub.platform.delivery.provider.AhamoveLogisticsProvider;
import com.analoghub.platform.delivery.provider.InternalDriverProvider;
import com.analoghub.platform.delivery.provider.LalamoveLogisticsProvider;
import com.analoghub.platform.delivery.provider.LogisticsProviderRegistry;
import com.analoghub.platform.delivery.service.DeliveryPartnerService;
import com.analoghub.platform.platformconfig.facade.PlatformConfigFacade;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class DeliveryEstimateControllerTest {

    private DeliveryTaskController controller;

    @BeforeEach
    void setUp() {
        PlatformConfigFacade configFacade = mock(PlatformConfigFacade.class);
        when(configFacade.getDecimalOrDefault(anyString(), any(BigDecimal.class)))
                .thenAnswer(inv -> inv.getArgument(1));

        InternalDriverProvider internal = new InternalDriverProvider(configFacade);
        AhamoveLogisticsProvider ahamove = new AhamoveLogisticsProvider(configFacade);
        LalamoveLogisticsProvider lalamove = new LalamoveLogisticsProvider(configFacade);
        LogisticsProviderRegistry registry = new LogisticsProviderRegistry(
                List.of(internal, ahamove, lalamove),
                internal
        );

        controller = new DeliveryTaskController(mock(DeliveryPartnerService.class), registry);
    }

    @Test
    void estimatesSameProvinceLalamoveFee() {
        ResponseEntity<ApiResponse<ShippingFeeEstimateDto>> response = controller.estimateShippingFee(
                "79", "79", "LALAMOVE", null, null, null, null, false
        );

        ShippingFeeEstimateDto dto = response.getBody().getData();
        assertNotNull(dto);
        assertFalse(dto.isInterProvince());
        assertEquals(6.4, dto.distanceKm());
        assertEquals("LALAMOVE", dto.provider());
        assertTrue(dto.estimatedFeeVnd().compareTo(BigDecimal.ZERO) > 0);
    }

    @Test
    void estimatesInterProvinceAhamoveFee() {
        ResponseEntity<ApiResponse<ShippingFeeEstimateDto>> response = controller.estimateShippingFee(
                "01", "79", "ahamove", null, null, null, null, false
        );

        ShippingFeeEstimateDto dto = response.getBody().getData();
        assertNotNull(dto);
        assertTrue(dto.isInterProvince());
        assertEquals(42.0, dto.distanceKm());
        assertEquals("AHAMOVE", dto.provider());
        assertTrue(dto.estimatedFeeVnd().compareTo(BigDecimal.ZERO) > 0);
    }

    @Test
    void estimatesCoordinateDistanceWithTwoWayMultiplier() {
        ShippingFeeEstimateDto oneWay = controller.estimateShippingFee(
                null, null, "INTERNAL_DRIVER", 10.7769, 106.7009, 10.8231, 106.6297, false
        ).getBody().getData();
        ShippingFeeEstimateDto twoWay = controller.estimateShippingFee(
                null, null, "INTERNAL_DRIVER", 10.7769, 106.7009, 10.8231, 106.6297, true
        ).getBody().getData();

        assertNotNull(oneWay);
        assertNotNull(twoWay);
        assertTrue(oneWay.distanceKm() > 5.0);
        assertEquals(0, oneWay.estimatedFeeVnd().multiply(BigDecimal.valueOf(2)).compareTo(twoWay.estimatedFeeVnd()));
    }

    @Test
    void fallsBackToLalamoveWhenProviderBlankOrUnknown() {
        ShippingFeeEstimateDto blankDto = controller.estimateShippingFee(
                "79", "79", "  ", null, null, null, null, false
        ).getBody().getData();
        ShippingFeeEstimateDto unknownDto = controller.estimateShippingFee(
                "79", "79", "UNKNOWN_CARRIER", null, null, null, null, false
        ).getBody().getData();

        assertNotNull(blankDto);
        assertNotNull(unknownDto);
        assertEquals("LALAMOVE", blankDto.provider());
        assertEquals("LALAMOVE", unknownDto.provider());
    }
}
