package com.analoghub.platform.filmlab.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record LabCustomerDto(
        UUID customerId,
        String fullName,
        String email,
        String phoneNumber,
        String avatarUrl,
        long totalOrders,
        long totalRolls,
        BigDecimal totalSpentVnd,
        Instant lastOrderAt
) {}
