package com.analoghub.platform.platformconfig.dto;

public record UpdateServiceCategoryCommand(
        String code,
        String name,
        String description,
        Integer displayOrder,
        Boolean isActive
) {
}
