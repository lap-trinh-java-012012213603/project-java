import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CheckCircle2, Eye, UserCheck, XCircle } from "lucide-react";
import { adminApi } from "@/features/admin/api/adminApi";
import type {
  ApprovalDecisionCode,
  ProvisionedLabAdminItem,
  RoleApplicationAdminItem,
} from "@/features/admin/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Modal } from "@/shared/components/ui/Modal";
import { PaginationBar } from "@/shared/components/ui/PaginationBar";
import { Select } from "@/shared/components/ui/Select";
import { Textarea } from "@/shared/components/ui/Textarea";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import { formatDateTimeVi } from "@/shared/utils/formatters";

type ApprovalTab = "role-applications" | "labs";

const ROLE_LABELS: Record<string, string> = {
  LAB_OWNER: "Chủ Phòng Lab (LAB_OWNER)",
  EXPERT: "Chuyên gia nhiếp ảnh (EXPERT)",
  DELIVERY_PARTNER: "Đối tác giao nhận (DELIVERY_PARTNER)",
};

export default function AdminApprovalsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<ApprovalTab>("role-applications");

  // Role applications filter & pagination
  const [roleStatus, setRoleStatus] = useState("PENDING");
  const [requestedRole, setRequestedRole] = useState("");
  const [page, setPage] = useState(0);

  // Labs filter
  const [labStatus, setLabStatus] = useState("PENDING_APPROVAL");

  // Detail & decision modals
  const [detailApplication, setDetailApplication] =
    useState<RoleApplicationAdminItem | null>(null);
  const [roleDecisionTarget, setRoleDecisionTarget] = useState<{
    application: RoleApplicationAdminItem;
    decision: ApprovalDecisionCode;
  } | null>(null);
  const [labDecisionTarget, setLabDecisionTarget] = useState<{
    lab: ProvisionedLabAdminItem;
    decision: ApprovalDecisionCode;
  } | null>(null);
  const [reviewNote, setReviewNote] = useState("");

  const roleAppsQuery = useQuery({
    queryKey: queryKeys.admin.roleApplications({
      status: roleStatus,
      requestedRole,
      page,
      size: 10,
    }),
    queryFn: () =>
      adminApi.listRoleApplications({
        status: roleStatus,
        requestedRole: requestedRole || undefined,
        page,
        size: 10,
      }),
    enabled: activeTab === "role-applications",
  });

  const labsQuery = useQuery({
    queryKey: queryKeys.admin.pendingLabs(labStatus),
    queryFn: () => adminApi.listLabsByStatus(labStatus),
    enabled: activeTab === "labs",
  });

  const decideRoleMutation = useMutation({
    mutationFn: ({
      applicationId,
      decision,
      note,
    }: {
      applicationId: string;
      decision: ApprovalDecisionCode;
      note: string;
    }) =>
      adminApi.decideRoleApplication(applicationId, {
        decision,
        reviewNote: note,
      }),
    onSuccess: (_, vars) => {
      notifySuccess(
        vars.decision === "APPROVE"
          ? "Đã phê duyệt hồ sơ nâng cấp vai trò."
          : "Đã từ chối hồ sơ nâng cấp vai trò."
      );
      setRoleDecisionTarget(null);
      setReviewNote("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => notifyError(parseApiError(err)),
  });

  const decideLabMutation = useMutation({
    mutationFn: async ({
      labId,
      decision,
      note,
    }: {
      labId: string;
      decision: ApprovalDecisionCode;
      note: string;
    }): Promise<unknown> =>
      decision === "APPROVE"
        ? adminApi.approveLabOpening(labId, note)
        : adminApi.rejectLabOpening(labId, note),
    onSuccess: (_, vars) => {
      notifySuccess(
        vars.decision === "APPROVE"
          ? "Đã phê duyệt kích hoạt Phòng Lab lên trang khám phá công khai."
          : "Đã từ chối yêu cầu mở Phòng Lab."
      );
      setLabDecisionTarget(null);
      setReviewNote("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => notifyError(parseApiError(err)),
  });

  const roleApps = roleAppsQuery.data?.items ?? [];
  const labs = labsQuery.data ?? [];

  return (
    <div className="space-y-6">
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-ink">
            Phê duyệt Phòng Lab &amp; Nâng cấp Vai trò
          </h2>
          <p className="text-sm text-ink-secondary mt-0.5">
            Thẩm định hồ sơ năng lực Chuyên gia, Đối tác giao nhận và Giấy phép Phòng Lab mới.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-pill p-1 border border-border self-start">
          <button
            type="button"
            onClick={() => setActiveTab("role-applications")}
            className={cn(
              "inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
              activeTab === "role-applications"
                ? "bg-canvas text-terracotta-cta shadow-[var(--shadow-editorial-sm)]"
                : "text-ink-secondary hover:text-ink"
            )}
          >
            <UserCheck className="w-4 h-4" />
            <span>Hồ sơ nâng cấp vai trò</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("labs")}
            className={cn(
              "inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer",
              activeTab === "labs"
                ? "bg-canvas text-terracotta-cta shadow-[var(--shadow-editorial-sm)]"
                : "text-ink-secondary hover:text-ink"
            )}
          >
            <Building2 className="w-4 h-4" />
            <span>Hồ sơ mở Phòng Lab</span>
          </button>
        </div>
      </div>

      {/* Tab 1: Role Applications */}
      {activeTab === "role-applications" && (
        <div className="bg-canvas border border-border rounded-2xl p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <Select
              label="Trạng thái hồ sơ"
              value={roleStatus}
              onChange={(e) => {
                setRoleStatus(e.target.value);
                setPage(0);
              }}
              options={[
                { value: "PENDING", label: "Đang chờ duyệt (PENDING)" },
                { value: "APPROVED", label: "Đã phê duyệt (APPROVED)" },
                { value: "REJECTED", label: "Đã từ chối (REJECTED)" },
              ]}
            />
            <Select
              label="Vai trò yêu cầu"
              value={requestedRole}
              onChange={(e) => {
                setRequestedRole(e.target.value);
                setPage(0);
              }}
              options={[
                { value: "", label: "Tất cả vai trò" },
                { value: "LAB_OWNER", label: "Chủ Phòng Lab" },
                { value: "EXPERT", label: "Chuyên gia nhiếp ảnh" },
                { value: "DELIVERY_PARTNER", label: "Đối tác giao nhận" },
              ]}
            />
          </div>

          {roleApps.length === 0 ? (
            <EmptyState
              title="Không có hồ sơ nâng cấp vai trò"
              description="Chưa có hồ sơ nào khớp với bộ lọc trạng thái hiện tại."
            />
          ) : (
            <div className="divide-y divide-border">
              {roleApps.map((app) => (
                <div
                  key={app.applicationId}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-base font-semibold text-ink">
                        {app.applicant.fullName}
                      </span>
                      <Badge variant="terracotta" size="sm">
                        {ROLE_LABELS[app.requestedRole] || app.requestedRole}
                      </Badge>
                      <Badge
                        variant={
                          app.status === "APPROVED"
                            ? "sage"
                            : app.status === "REJECTED"
                            ? "red"
                            : "amber"
                        }
                        size="sm"
                      >
                        {app.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-secondary">
                      Email: {app.applicant.email}
                      {app.applicant.phoneNumber ? ` · SĐT: ${app.applicant.phoneNumber}` : ""}
                      {" · "}Nộp lúc: {formatDateTimeVi(app.submittedAt)}
                    </p>
                    {app.reviewNote && (
                      <p className="text-xs text-ink-muted italic">
                        Ghi chú thẩm định: &ldquo;{app.reviewNote}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Eye className="w-3.5 h-3.5" />}
                      onClick={() => setDetailApplication(app)}
                    >
                      Xem hồ sơ
                    </Button>
                    {app.status === "PENDING" && (
                      <>
                        <Button
                          variant="primary"
                          size="sm"
                          leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                          onClick={() => {
                            setReviewNote("");
                            setRoleDecisionTarget({
                              application: app,
                              decision: "APPROVE",
                            });
                          }}
                        >
                          Phê duyệt
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          leftIcon={<XCircle className="w-3.5 h-3.5" />}
                          onClick={() => {
                            setReviewNote("");
                            setRoleDecisionTarget({
                              application: app,
                              decision: "REJECT",
                            });
                          }}
                        >
                          Từ chối
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <PaginationBar
            page={page}
            totalPages={roleAppsQuery.data?.totalPages ?? 0}
            totalElements={roleAppsQuery.data?.totalElements}
            pageSize={10}
            itemLabel="hồ sơ"
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Tab 2: Film Lab Openings */}
      {activeTab === "labs" && (
        <div className="bg-canvas border border-border rounded-2xl p-6 space-y-5">
          <div className="max-w-xs">
            <Select
              label="Trạng thái Phòng Lab"
              value={labStatus}
              onChange={(e) => setLabStatus(e.target.value)}
              options={[
                { value: "PENDING_APPROVAL", label: "Chờ duyệt mở Lab (PENDING_APPROVAL)" },
                { value: "ACTIVE", label: "Đang hoạt động (ACTIVE)" },
                { value: "SUSPENDED", label: "Tạm đình chỉ (SUSPENDED)" },
              ]}
            />
          </div>

          {labs.length === 0 ? (
            <EmptyState
              title="Không có Phòng Lab nào trong danh sách"
              description="Chưa có Phòng Lab nào ở trạng thái đã chọn."
            />
          ) : (
            <div className="divide-y divide-border">
              {labs.map((lab) => (
                <div
                  key={lab.labId}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="text-base font-semibold text-ink">{lab.name}</span>
                      <Badge
                        variant={lab.status === "ACTIVE" ? "sage" : "amber"}
                        size="sm"
                      >
                        {lab.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-secondary">
                      Địa chỉ: {lab.fullAddress || "Chưa cập nhật địa chỉ chi tiết"}
                      {lab.slug ? ` · Slug: /${lab.slug}` : ""}
                    </p>
                  </div>

                  {lab.status === "PENDING_APPROVAL" && (
                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setReviewNote("");
                          setLabDecisionTarget({ lab, decision: "APPROVE" });
                        }}
                      >
                        Phê duyệt mở Lab
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setReviewNote("");
                          setLabDecisionTarget({ lab, decision: "REJECT" });
                        }}
                      >
                        Từ chối
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal xem chi tiết hồ sơ */}
      <Modal
        isOpen={Boolean(detailApplication)}
        onClose={() => setDetailApplication(null)}
        title="Chi tiết hồ sơ năng lực & pháp lý"
        description={detailApplication?.applicant.fullName}
        maxWidth="lg"
        footer={
          <Button variant="outline" size="sm" onClick={() => setDetailApplication(null)}>
            Đóng
          </Button>
        }
      >
        {detailApplication && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-surface border border-border">
              <div>
                <span className="text-xs text-ink-muted">Họ và tên</span>
                <p className="font-semibold text-ink">{detailApplication.applicant.fullName}</p>
              </div>
              <div>
                <span className="text-xs text-ink-muted">Email</span>
                <p className="text-ink">{detailApplication.applicant.email}</p>
              </div>
              <div>
                <span className="text-xs text-ink-muted">Vai trò hiện tại</span>
                <p className="text-ink">
                  {(detailApplication.applicant.currentRoles || ["CUSTOMER"]).join(", ")}
                </p>
              </div>
              <div>
                <span className="text-xs text-ink-muted">Vai trò đăng ký nâng cấp</span>
                <p className="font-semibold text-terracotta-cta">
                  {ROLE_LABELS[detailApplication.requestedRole] ||
                    detailApplication.requestedRole}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-ink-secondary mb-1.5">
                Dữ liệu hồ sơ đính kèm (Portfolio / Thiết bị / GPKD)
              </p>
              <pre className="p-4 rounded-xl bg-surface border border-border text-xs text-ink overflow-x-auto whitespace-pre-wrap">
                {JSON.stringify(detailApplication.portfolioPayload ?? {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal xác nhận duyệt / từ chối hồ sơ nâng vai trò */}
      <Modal
        isOpen={Boolean(roleDecisionTarget)}
        onClose={() => setRoleDecisionTarget(null)}
        title={
          roleDecisionTarget?.decision === "APPROVE"
            ? "Xác nhận phê duyệt nâng cấp vai trò"
            : "Xác nhận từ chối hồ sơ vai trò"
        }
        description={
          roleDecisionTarget
            ? `${roleDecisionTarget.application.applicant.fullName} — Vui lòng nhập lý do thẩm định (tối thiểu 10 ký tự).`
            : undefined
        }
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setRoleDecisionTarget(null)}
            >
              Hủy
            </Button>
            <Button
              variant={roleDecisionTarget?.decision === "APPROVE" ? "primary" : "danger"}
              size="sm"
              isLoading={decideRoleMutation.isPending}
              disabled={reviewNote.trim().length < 10}
              onClick={() => {
                if (!roleDecisionTarget) return;
                decideRoleMutation.mutate({
                  applicationId: roleDecisionTarget.application.applicationId,
                  decision: roleDecisionTarget.decision,
                  note: reviewNote,
                });
              }}
            >
              Xác nhận quyết định
            </Button>
          </>
        }
      >
        <Textarea
          label="Lý do phê duyệt / từ chối"
          required
          placeholder="Nhập kết quả kiểm tra giấy phép kinh doanh, hệ thống máy tráng/scan hoặc portfolio..."
          value={reviewNote}
          onChange={(e) => setReviewNote(e.target.value)}
          helperText={`Đã nhập ${reviewNote.trim().length}/10 ký tự tối thiểu`}
        />
      </Modal>

      {/* Modal xác nhận duyệt / từ chối mở Phòng Lab */}
      <Modal
        isOpen={Boolean(labDecisionTarget)}
        onClose={() => setLabDecisionTarget(null)}
        title={
          labDecisionTarget?.decision === "APPROVE"
            ? "Xác nhận kích hoạt Phòng Lab"
            : "Xác nhận từ chối mở Phòng Lab"
        }
        description={
          labDecisionTarget
            ? `${labDecisionTarget.lab.name} — Bắt buộc nhập ghi chú thẩm định (tối thiểu 5 ký tự).`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setLabDecisionTarget(null)}>
              Hủy
            </Button>
            <Button
              variant={labDecisionTarget?.decision === "APPROVE" ? "primary" : "danger"}
              size="sm"
              isLoading={decideLabMutation.isPending}
              disabled={reviewNote.trim().length < 5}
              onClick={() => {
                if (!labDecisionTarget) return;
                decideLabMutation.mutate({
                  labId: labDecisionTarget.lab.labId,
                  decision: labDecisionTarget.decision,
                  note: reviewNote,
                });
              }}
            >
              Xác nhận quyết định
            </Button>
          </>
        }
      >
        <Textarea
          label="Ghi chú thẩm định Phòng Lab"
          required
          placeholder="Xác nhận năng lực máy Noritsu/Frontier, địa chỉ quầy nhận phim và bảng giá niêm yết..."
          value={reviewNote}
          onChange={(e) => setReviewNote(e.target.value)}
          helperText={`Đã nhập ${reviewNote.trim().length}/5 ký tự tối thiểu`}
        />
      </Modal>
    </div>
  );
}
