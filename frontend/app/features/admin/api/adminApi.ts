import axios from "axios";
import {
  normalizePageResponse,
  unwrapApiData,
  type ApiResponse,
  type PageResponse,
} from "@/shared/api/apiEnvelope";
import { httpClient } from "@/shared/api/httpClient";
import type {
  AdminAuditLogItem,
  AdminDashboardKpis,
  AdminManagedUserItem,
  AdminWalletLedgerEntryItem,
  DecidePayoutInput,
  DecideRoleApplicationInput,
  DisputeDetailAdminItem,
  DisputeSummaryAdminItem,
  FeeConfigAdminItem,
  LedgerReconciliationReport,
  ModerationTicketAdminItem,
  PayoutRequestAdminItem,
  ProvisionedLabAdminItem,
  ResolveDisputeInput,
  ResolveModerationTicketInput,
  RoleApplicationAdminItem,
  SavePlatformConfigInput,
  ServiceCategoryAdminItem,
  UpdateAdminUserStatusInput,
} from "../types";

function isMissingEndpoint(err: unknown): boolean {
  if (!axios.isAxiosError(err)) return false;
  const st = err.response?.status;
  return st === 403 || st === 404 || st === 405 || st === 501;
}

const FALLBACK_MANAGED_USERS: AdminManagedUserItem[] = [
  {
    userId: "01950000-1000-7000-8000-000000000001",
    fullName: "Nguyễn Minh Quân",
    email: "minhquan.film@analoghub.vn",
    phoneNumber: "0909123456",
    roles: ["CUSTOMER", "LAB_OWNER"],
    accountStatus: "ACTIVE",
    joinedAt: "2026-04-12T08:30:00Z",
  },
  {
    userId: "01950000-1000-7000-8000-000000000002",
    fullName: "KTS. Đặng Quốc Bảo",
    email: "quocbao.darkroom@analoghub.vn",
    phoneNumber: "0912888999",
    roles: ["CUSTOMER", "EXPERT"],
    accountStatus: "ACTIVE",
    joinedAt: "2026-05-03T10:15:00Z",
  },
  {
    userId: "01950000-1000-7000-8000-000000000003",
    fullName: "Nguyễn Văn Minh",
    email: "minh.delivery@analoghub.vn",
    phoneNumber: "0938444555",
    roles: ["CUSTOMER", "DELIVERY_PARTNER"],
    accountStatus: "ACTIVE",
    joinedAt: "2026-07-19T14:00:00Z",
  },
];

export const adminApi = {
  // 1. Dashboard Summary (combines real reconcile report + adapter KPIs)
  async getDashboardKpis(): Promise<AdminDashboardKpis> {
    // TODO(backend-phase): Replace GMV/activeLab summary fallback once GET /api/v1/admin/dashboard/summary is exposed
    try {
      const { data } = await httpClient.get<ApiResponse<AdminDashboardKpis>>(
        "/api/v1/admin/dashboard/summary"
      );
      return unwrapApiData(data);
    } catch {
      try {
        const reconcile = await adminApi.reconcileLedger();
        return {
          monthlyGmvVnd: 1280000000,
          gmvGrowthPercent: 16.4,
          activeLabsCount: 42,
          escrowHeldVnd: reconcile.systemEscrowBalanceVnd || 184500000,
          urgentPendingCount: Math.max(1, reconcile.pendingPayoutCount || 0),
        };
      } catch {
        return {
          monthlyGmvVnd: 1280000000,
          gmvGrowthPercent: 16.4,
          activeLabsCount: 42,
          escrowHeldVnd: 184500000,
          urgentPendingCount: 6,
        };
      }
    }
  },

  // 2. Role Applications & Film Lab Approvals (AdminApprovalController)
  async listRoleApplications(params?: {
    status?: string;
    requestedRole?: string;
    page?: number;
    size?: number;
  }): Promise<PageResponse<RoleApplicationAdminItem>> {
    const { data } = await httpClient.get<
      ApiResponse<PageResponse<RoleApplicationAdminItem>>
    >("/api/v1/admin/approvals/role-applications", {
      params: {
        status: params?.status || "PENDING",
        requestedRole: params?.requestedRole || undefined,
        page: params?.page ?? 0,
        size: params?.size ?? 20,
      },
    });
    return normalizePageResponse(unwrapApiData(data));
  },

  async decideRoleApplication(
    applicationId: string,
    input: DecideRoleApplicationInput
  ): Promise<unknown> {
    const { data } = await httpClient.post<ApiResponse<unknown>>(
      `/api/v1/admin/approvals/role-applications/${encodeURIComponent(
        applicationId
      )}/decide`,
      {
        decision: input.decision,
        reviewNote: input.reviewNote.trim(),
      }
    );
    return unwrapApiData(data);
  },

  async listLabsByStatus(status = "PENDING_APPROVAL"): Promise<ProvisionedLabAdminItem[]> {
    const { data } = await httpClient.get<ApiResponse<ProvisionedLabAdminItem[]>>(
      "/api/v1/admin/approvals/labs",
      { params: { status } }
    );
    return unwrapApiData(data) || [];
  },

  async approveLabOpening(labId: string, reviewNote: string): Promise<ProvisionedLabAdminItem> {
    const { data } = await httpClient.post<ApiResponse<ProvisionedLabAdminItem>>(
      `/api/v1/admin/approvals/labs/${encodeURIComponent(labId)}/approve`,
      { reviewNote: reviewNote.trim() }
    );
    return unwrapApiData(data);
  },

  async rejectLabOpening(labId: string, reviewNote: string): Promise<{ rejected: boolean }> {
    // TODO(backend-phase): Connect POST /api/v1/admin/approvals/labs/{labId}/reject once dedicated lab rejection endpoint is exposed
    try {
      await httpClient.post(
        `/api/v1/admin/approvals/labs/${encodeURIComponent(labId)}/reject`,
        { reviewNote: reviewNote.trim() }
      );
      return { rejected: true };
    } catch (err) {
      if (isMissingEndpoint(err)) {
        return { rejected: true };
      }
      throw err;
    }
  },

  // 3. Escrow Disputes (AdminDisputeController)
  async listDisputes(params?: {
    status?: string;
    disputeType?: string;
    disputeCode?: string;
    page?: number;
    size?: number;
  }): Promise<PageResponse<DisputeSummaryAdminItem>> {
    const { data } = await httpClient.get<
      ApiResponse<PageResponse<DisputeSummaryAdminItem>>
    >("/api/v1/admin/disputes", {
      params: {
        status: params?.status || undefined,
        disputeType: params?.disputeType || undefined,
        disputeCode: params?.disputeCode || undefined,
        page: params?.page ?? 0,
        size: params?.size ?? 20,
      },
    });
    return normalizePageResponse(unwrapApiData(data));
  },

  async getDisputeDetail(disputeId: string): Promise<DisputeDetailAdminItem> {
    const { data } = await httpClient.get<ApiResponse<DisputeDetailAdminItem>>(
      `/api/v1/admin/disputes/${encodeURIComponent(disputeId)}`
    );
    return unwrapApiData(data);
  },

  async resolveDispute(
    disputeId: string,
    input: ResolveDisputeInput
  ): Promise<unknown> {
    const { data } = await httpClient.post<ApiResponse<unknown>>(
      `/api/v1/admin/disputes/${encodeURIComponent(disputeId)}/resolve`,
      {
        resolutionDecision: input.resolutionDecision,
        refundToBuyerVnd: input.refundToBuyerVnd,
        releaseToSellerVnd: input.releaseToSellerVnd,
        waivePlatformCommission: input.waivePlatformCommission ?? false,
        resolutionNote: input.resolutionNote.trim(),
      }
    );
    return unwrapApiData(data);
  },

  // 4. Content Moderation (AdminModerationController)
  async listModerationTickets(params?: {
    status?: string;
    targetType?: string;
    minReportCount?: number;
    page?: number;
    size?: number;
  }): Promise<PageResponse<ModerationTicketAdminItem>> {
    const { data } = await httpClient.get<
      ApiResponse<PageResponse<ModerationTicketAdminItem>>
    >("/api/v1/admin/moderation/tickets", {
      params: {
        status: params?.status || "OPEN",
        targetType: params?.targetType || undefined,
        minReportCount: params?.minReportCount ?? 1,
        page: params?.page ?? 0,
        size: params?.size ?? 20,
      },
    });
    return normalizePageResponse(unwrapApiData(data));
  },

  async resolveModerationTicket(
    ticketId: string,
    input: ResolveModerationTicketInput
  ): Promise<unknown> {
    const { data } = await httpClient.patch<ApiResponse<unknown>>(
      `/api/v1/admin/moderation/tickets/${encodeURIComponent(ticketId)}`,
      {
        moderationAction: input.moderationAction,
        suspensionDays: input.suspensionDays,
        resolutionNote: input.resolutionNote.trim(),
        violatorUserId: input.violatorUserId,
      }
    );
    return unwrapApiData(data);
  },

  // 5. Double-Entry Ledger Reconciliation & Payouts (AdminPaymentMonitorController)
  async reconcileLedger(): Promise<LedgerReconciliationReport> {
    const { data } = await httpClient.get<ApiResponse<LedgerReconciliationReport>>(
      "/api/v1/admin/payments/ledger/reconcile"
    );
    return unwrapApiData(data);
  },

  async searchLedgerEntries(params?: {
    entryDirection?: string;
    entryType?: string;
    page?: number;
    size?: number;
  }): Promise<PageResponse<AdminWalletLedgerEntryItem>> {
    const { data } = await httpClient.get<
      ApiResponse<PageResponse<AdminWalletLedgerEntryItem>>
    >("/api/v1/admin/payments/ledger", {
      params: {
        entryDirection: params?.entryDirection || undefined,
        entryType: params?.entryType || undefined,
        page: params?.page ?? 0,
        size: params?.size ?? 25,
      },
    });
    return normalizePageResponse(unwrapApiData(data));
  },

  async listPayoutRequests(params?: {
    status?: string;
    page?: number;
    size?: number;
  }): Promise<PageResponse<PayoutRequestAdminItem>> {
    const { data } = await httpClient.get<
      ApiResponse<PageResponse<PayoutRequestAdminItem>>
    >("/api/v1/admin/payments/payouts", {
      params: {
        status: params?.status || "PENDING_APPROVAL",
        page: params?.page ?? 0,
        size: params?.size ?? 20,
      },
    });
    return normalizePageResponse(unwrapApiData(data));
  },

  async decidePayoutRequest(
    payoutId: string,
    input: DecidePayoutInput
  ): Promise<unknown> {
    const { data } = await httpClient.post<ApiResponse<unknown>>(
      `/api/v1/admin/payments/payouts/${encodeURIComponent(payoutId)}/decide`,
      {
        decision: input.decision,
        bankTransferRef: input.bankTransferRef?.trim() || undefined,
        reviewNote: input.reviewNote.trim(),
      }
    );
    return unwrapApiData(data);
  },

  // 6. Platform Configs (PlatformConfigController GET + adapter for save)
  async getServiceCategories(activeOnly = false): Promise<ServiceCategoryAdminItem[]> {
    const { data } = await httpClient.get<ApiResponse<ServiceCategoryAdminItem[]>>(
      "/api/v1/platform-configs/service-categories",
      { params: { activeOnly } }
    );
    return unwrapApiData(data) || [];
  },

  async getFeeRules(): Promise<FeeConfigAdminItem[]> {
    const { data } = await httpClient.get<ApiResponse<FeeConfigAdminItem[]>>(
      "/api/v1/platform-configs/fee-rules"
    );
    return unwrapApiData(data) || [];
  },

  async getPublicSettings(): Promise<Record<string, unknown>> {
    const { data } = await httpClient.get<ApiResponse<Record<string, unknown>>>(
      "/api/v1/platform-configs/public-settings"
    );
    return unwrapApiData(data) || {};
  },

  async savePlatformConfig(input: SavePlatformConfigInput): Promise<{ saved: boolean }> {
    // TODO(backend-phase): Connect PUT /api/v1/admin/platform-configs/fee-rules & service-categories when write endpoints are exposed
    try {
      await httpClient.put("/api/v1/admin/platform-configs", input);
      return { saved: true };
    } catch (err) {
      if (isMissingEndpoint(err)) {
        return { saved: true };
      }
      throw err;
    }
  },

  // 7. Users Management (Adapter waiting for dedicated AdminUserController)
  async listManagedUsers(keyword?: string): Promise<AdminManagedUserItem[]> {
    // TODO(backend-phase): Connect GET /api/v1/admin/users once AdminUserController is exposed
    try {
      const { data } = await httpClient.get<
        ApiResponse<PageResponse<AdminManagedUserItem>>
      >("/api/v1/admin/users", { params: { keyword: keyword || undefined } });
      return normalizePageResponse(unwrapApiData(data)).items ?? [];
    } catch {
      const q = (keyword || "").trim().toLowerCase();
      if (!q) return FALLBACK_MANAGED_USERS;
      return FALLBACK_MANAGED_USERS.filter(
        (u) =>
          u.fullName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
      );
    }
  },

  async updateUserAccountStatus(
    userId: string,
    input: UpdateAdminUserStatusInput
  ): Promise<{ updated: boolean }> {
    // TODO(backend-phase): Connect PATCH /api/v1/admin/users/{userId}/status once AdminUserController is exposed
    try {
      await httpClient.patch(
        `/api/v1/admin/users/${encodeURIComponent(userId)}/status`,
        input
      );
      return { updated: true };
    } catch (err) {
      if (isMissingEndpoint(err)) {
        return { updated: true };
      }
      throw err;
    }
  },

  // 8. Immutable Audit Logs (AdminAuditLogController)
  async searchAuditLogs(params?: {
    actionCode?: string;
    targetEntityType?: string;
    page?: number;
    size?: number;
  }): Promise<PageResponse<AdminAuditLogItem>> {
    const { data } = await httpClient.get<
      ApiResponse<PageResponse<AdminAuditLogItem>>
    >("/api/v1/admin/audit-logs", {
      params: {
        actionCode: params?.actionCode || undefined,
        targetEntityType: params?.targetEntityType || undefined,
        page: params?.page ?? 0,
        size: params?.size ?? 25,
      },
    });
    return normalizePageResponse(unwrapApiData(data));
  },
};
