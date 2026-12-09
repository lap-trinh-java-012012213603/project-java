import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { adminApi } from "@/features/admin/api/adminApi";
import type {
  ModerationActionCode,
  ModerationTicketAdminItem,
} from "@/features/admin/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { PaginationBar } from "@/shared/components/ui/PaginationBar";
import { Select } from "@/shared/components/ui/Select";
import { Textarea } from "@/shared/components/ui/Textarea";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { formatDateTimeVi } from "@/shared/utils/formatters";

export default function AdminModerationPage() {
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState("OPEN");
  const [targetTypeFilter, setTargetTypeFilter] = useState("");
  const [page, setPage] = useState(0);

  const [activeTicket, setActiveTicket] = useState<ModerationTicketAdminItem | null>(
    null
  );
  const [moderationAction, setModerationAction] =
    useState<ModerationActionCode>("HIDE_CONTENT");
  const [suspensionDays, setSuspensionDays] = useState("7");
  const [resolutionNote, setResolutionNote] = useState("");

  const ticketsQuery = useQuery({
    queryKey: queryKeys.admin.moderationTickets({
      status: statusFilter,
      targetType: targetTypeFilter,
      page,
      size: 12,
    }),
    queryFn: () =>
      adminApi.listModerationTickets({
        status: statusFilter,
        targetType: targetTypeFilter || undefined,
        page,
        size: 12,
      }),
  });

  const resolveMutation = useMutation({
    mutationFn: () => {
      if (!activeTicket) throw new Error("Chưa chọn ticket kiểm duyệt.");
      return adminApi.resolveModerationTicket(activeTicket.ticketId, {
        moderationAction,
        suspensionDays:
          moderationAction === "HIDE_CONTENT_AND_SUSPEND_USER"
            ? Math.min(365, Math.max(1, Number(suspensionDays) || 7))
            : undefined,
        resolutionNote,
        violatorUserId: activeTicket.reportedContentSummary?.authorUserId,
      });
    },
    onSuccess: () => {
      notifySuccess("Đã xử lý ticket kiểm duyệt nội dung.");
      setActiveTicket(null);
      setResolutionNote("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => notifyError(parseApiError(err)),
  });

  const tickets = ticketsQuery.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-semibold text-ink">
          Kiểm duyệt Chợ máy ảnh &amp; Cộng đồng
        </h2>
        <p className="text-sm text-ink-secondary mt-0.5">
          Xử lý báo cáo vi phạm tin đăng thiết bị, bài viết cẩm nang, thảo luận và phê duyệt đồng bộ tri thức AI RAG.
        </p>
      </div>

      <div className="bg-canvas border border-border rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Select
          label="Trạng thái Ticket"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(0);
          }}
          options={[
            { value: "OPEN", label: "Đang chờ xử lý (OPEN)" },
            { value: "RESOLVED", label: "Đã xử lý (RESOLVED)" },
          ]}
        />
        <Select
          label="Loại nội dung bị báo cáo"
          value={targetTypeFilter}
          onChange={(e) => {
            setTargetTypeFilter(e.target.value);
            setPage(0);
          }}
          options={[
            { value: "", label: "Tất cả nội dung" },
            { value: "MARKETPLACE_LISTING", label: "Tin đăng Chợ máy ảnh" },
            { value: "COMMUNITY_ARTICLE", label: "Bài viết Cẩm nang" },
            { value: "DISCUSSION_THREAD", label: "Chủ đề Thảo luận" },
            { value: "COMMENT", label: "Bình luận" },
          ]}
        />
      </div>

      <div className="bg-canvas border border-border rounded-2xl p-6 space-y-5">
        {tickets.length === 0 ? (
          <EmptyState
            title="Không có ticket báo cáo vi phạm"
            description="Hàng đợi kiểm duyệt hiện tại đã sạch."
          />
        ) : (
          <div className="divide-y divide-border">
            {tickets.map((ticket) => (
              <div
                key={ticket.ticketId}
                className="py-4 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="red" size="sm">
                      {ticket.reportCount} lượt báo cáo
                    </Badge>
                    <Badge variant="outline" size="sm">
                      {ticket.targetType}
                    </Badge>
                    <Badge
                      variant={ticket.status === "RESOLVED" ? "sage" : "amber"}
                      size="sm"
                    >
                      {ticket.status}
                    </Badge>
                  </div>
                  <p className="text-sm font-semibold text-ink">
                    {ticket.reportedContentSummary?.title ||
                      `Nội dung #${ticket.targetId.slice(0, 8)}`}
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Tác giả:{" "}
                    {ticket.reportedContentSummary?.authorFullName || "Chưa xác định"} · Lý
                    do: {(ticket.topReasonCodes || []).join(", ") || "Vi phạm tiêu chuẩn"} ·{" "}
                    {formatDateTimeVi(ticket.createdAt)}
                  </p>
                  {ticket.resolutionNote && (
                    <p className="text-xs text-ink-muted italic">
                      Kết luận: &ldquo;{ticket.resolutionNote}&rdquo;
                    </p>
                  )}
                </div>

                {ticket.status === "OPEN" && (
                  <Button
                    variant="primary"
                    size="sm"
                    leftIcon={<ShieldAlert className="w-3.5 h-3.5" />}
                    onClick={() => {
                      setModerationAction("HIDE_CONTENT");
                      setSuspensionDays("7");
                      setResolutionNote("");
                      setActiveTicket(ticket);
                    }}
                  >
                    Xử lý vi phạm
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}

        <PaginationBar
          page={page}
          totalPages={ticketsQuery.data?.totalPages ?? 0}
          totalElements={ticketsQuery.data?.totalElements}
          pageSize={12}
          itemLabel="ticket"
          onPageChange={setPage}
        />
      </div>

      <Modal
        isOpen={Boolean(activeTicket)}
        onClose={() => setActiveTicket(null)}
        title="Xác nhận biện pháp chế tài kiểm duyệt"
        description="Quyết định kiểm duyệt bắt buộc đi kèm lý do (tối thiểu 10 ký tự)."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setActiveTicket(null)}>
              Hủy
            </Button>
            <Button
              variant={
                moderationAction === "DISMISS_REPORTS" ||
                moderationAction === "APPROVE_ARTICLE_FOR_RAG"
                  ? "primary"
                  : "danger"
              }
              size="sm"
              isLoading={resolveMutation.isPending}
              disabled={resolutionNote.trim().length < 10}
              onClick={() => resolveMutation.mutate()}
            >
              Xác nhận thực thi
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Hành động kiểm duyệt"
            value={moderationAction}
            onChange={(e) =>
              setModerationAction(e.target.value as ModerationActionCode)
            }
            options={[
              { value: "DISMISS_REPORTS", label: "Bác bỏ báo cáo — Giữ nguyên nội dung" },
              { value: "HIDE_CONTENT", label: "Ẩn nội dung vi phạm" },
              {
                value: "HIDE_CONTENT_AND_SUSPEND_USER",
                label: "Ẩn nội dung & Tạm khóa tài khoản có thời hạn",
              },
              {
                value: "HIDE_CONTENT_AND_BAN_USER",
                label: "Ẩn nội dung & Khóa vĩnh viễn tài khoản",
              },
              {
                value: "APPROVE_ARTICLE_FOR_RAG",
                label: "Phê duyệt bài viết vào kho tri thức AI RAG",
              },
            ]}
          />

          {moderationAction === "HIDE_CONTENT_AND_SUSPEND_USER" && (
            <Input
              label="Số ngày tạm khóa tài khoản (1–365)"
              type="number"
              min="1"
              max="365"
              value={suspensionDays}
              onChange={(e) => setSuspensionDays(e.target.value)}
            />
          )}

          <Textarea
            label="Lý do xử lý kiểm duyệt"
            required
            rows={3}
            placeholder="Ghi rõ điều khoản cộng đồng hoặc quy tắc đăng bán bị vi phạm..."
            value={resolutionNote}
            onChange={(e) => setResolutionNote(e.target.value)}
            helperText={`Đã nhập ${resolutionNote.trim().length}/10 ký tự tối thiểu`}
          />
        </div>
      </Modal>
    </div>
  );
}
