import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Eye, Search } from "lucide-react";
import { adminApi } from "@/features/admin/api/adminApi";
import type { AdminAuditLogItem } from "@/features/admin/types";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { PaginationBar } from "@/shared/components/ui/PaginationBar";
import { Select } from "@/shared/components/ui/Select";
import { formatDateTimeVi } from "@/shared/utils/formatters";

export default function AdminAuditLogsPage() {
  const [actionCode, setActionCode] = useState("");
  const [targetEntityType, setTargetEntityType] = useState("");
  const [page, setPage] = useState(0);
  const [selectedLog, setSelectedLog] = useState<AdminAuditLogItem | null>(null);

  const logsQuery = useQuery({
    queryKey: queryKeys.admin.auditLogs({
      actionCode,
      targetEntityType,
      page,
      size: 20,
    }),
    queryFn: () =>
      adminApi.searchAuditLogs({
        actionCode: actionCode.trim() || undefined,
        targetEntityType: targetEntityType || undefined,
        page,
        size: 20,
      }),
  });

  const logs = logsQuery.data?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-semibold text-ink">
          Nhật ký Kiểm toán Bất biến (Audit Log)
        </h2>
        <p className="text-sm text-ink-secondary mt-0.5">
          Truy vết toàn bộ hành động phê duyệt, phán quyết tranh chấp, giải ngân rút tiền và kiểm duyệt nội dung của Quản trị viên.
        </p>
      </div>

      <div className="bg-canvas border border-border rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input
          label="Mã hành động (Action Code)"
          placeholder="VD: RESOLVE_DISPUTE, APPROVE_ROLE..."
          leftIcon={<Search className="w-4 h-4" />}
          value={actionCode}
          onChange={(e) => {
            setActionCode(e.target.value);
            setPage(0);
          }}
        />
        <Select
          label="Loại thực thể tác động"
          value={targetEntityType}
          onChange={(e) => {
            setTargetEntityType(e.target.value);
            setPage(0);
          }}
          options={[
            { value: "", label: "Tất cả thực thể" },
            { value: "ROLE_APPLICATION", label: "Hồ sơ nâng cấp vai trò" },
            { value: "FILM_LAB", label: "Phòng Lab" },
            { value: "DISPUTE_TICKET", label: "Tranh chấp Escrow" },
            { value: "MODERATION_TICKET", label: "Ticket Kiểm duyệt" },
            { value: "PAYOUT_REQUEST", label: "Lệnh rút tiền Payout" },
          ]}
        />
      </div>

      <div className="bg-canvas border border-border rounded-2xl p-6 space-y-5">
        {logs.length === 0 ? (
          <EmptyState
            title="Chưa có bản ghi Audit Log"
            description="Không tìm thấy nhật ký kiểm toán nào khớp với bộ lọc."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-ink-muted">
                  <th className="py-2.5 pr-3">Thời điểm</th>
                  <th className="py-2.5 px-3">Người thực thi</th>
                  <th className="py-2.5 px-3">Mã hành động</th>
                  <th className="py-2.5 px-3">Thực thể</th>
                  <th className="py-2.5 px-3">IP</th>
                  <th className="py-2.5 pl-3 text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {logs.map((log) => (
                  <tr key={log.auditLogId}>
                    <td className="py-3 pr-3 text-ink-secondary whitespace-nowrap">
                      {formatDateTimeVi(log.createdAt)}
                    </td>
                    <td className="py-3 px-3">
                      <p className="font-medium text-ink">
                        {log.actor?.fullName || "Hệ thống"}
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {log.actor?.email || "—"}
                      </p>
                    </td>
                    <td className="py-3 px-3">
                      <Badge variant="terracotta" size="sm">
                        {log.actionCode}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-ink-secondary">
                      {log.targetEntityType}
                      {log.targetEntityId ? ` (#${log.targetEntityId.slice(0, 8)})` : ""}
                    </td>
                    <td className="py-3 px-3 text-ink-muted">
                      {log.ipAddress || "—"}
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<Eye className="w-3.5 h-3.5" />}
                        onClick={() => setSelectedLog(log)}
                      >
                        JSON
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationBar
          page={page}
          totalPages={logsQuery.data?.totalPages ?? 0}
          totalElements={logsQuery.data?.totalElements}
          pageSize={20}
          itemLabel="bản ghi"
          onPageChange={setPage}
        />
      </div>

      <Modal
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="Chi tiết bản ghi Nhật ký Kiểm toán"
        description={
          selectedLog
            ? `${selectedLog.actionCode} · ${formatDateTimeVi(selectedLog.createdAt)}`
            : undefined
        }
        maxWidth="2xl"
        footer={
          <Button variant="outline" size="sm" onClick={() => setSelectedLog(null)}>
            Đóng
          </Button>
        }
      >
        {selectedLog && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <p className="font-semibold text-ink-secondary mb-1.5">
                Trạng thái trước (Old Value)
              </p>
              <pre className="p-3.5 rounded-xl bg-surface border border-border text-ink overflow-x-auto whitespace-pre-wrap">
                {JSON.stringify(selectedLog.oldValue ?? null, null, 2)}
              </pre>
            </div>
            <div>
              <p className="font-semibold text-ink-secondary mb-1.5">
                Trạng thái sau (New Value)
              </p>
              <pre className="p-3.5 rounded-xl bg-surface border border-border text-ink overflow-x-auto whitespace-pre-wrap">
                {JSON.stringify(selectedLog.newValue ?? null, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
