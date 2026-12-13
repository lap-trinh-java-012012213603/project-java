package com.analoghub.platform.admin.dto;

import com.analoghub.platform.iam.dto.AccountStatus;
import jakarta.validation.constraints.Size;

public record UpdateAdminUserStatusRequest(
        AccountStatus status,
        AccountStatus targetStatus,

        @Size(max = 500, message = "Lý do không được vượt quá 500 ký tự")
        String reason,

        @Size(max = 500, message = "Lý do không được vượt quá 500 ký tự")
        String reasonNote
) {
    public AccountStatus resolvedStatus() {
        return status != null ? status : targetStatus;
    }

    public String resolvedReason() {
        if (reason != null && !reason.isBlank()) {
            return reason.trim();
        }
        if (reasonNote != null && !reasonNote.isBlank()) {
            return reasonNote.trim();
        }
        return null;
    }
}
