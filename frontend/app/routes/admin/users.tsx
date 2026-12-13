import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, ShieldBan, UserCheck } from "lucide-react";
import { adminApi } from "@/features/admin/api/adminApi";
import type { AdminManagedUserItem } from "@/features/admin/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { Textarea } from "@/shared/components/ui/Textarea";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { formatDateVi } from "@/shared/utils/formatters";

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const [keyword, setKeyword] = useState("");
  const [statusOverrides, setStatusOverrides] = useState<
    Record<string, "ACTIVE" | "SUSPENDED" | "BANNED">
  >({});

  const [statusModal, setStatusModal] = useState<{
    user: AdminManagedUserItem;
    targetStatus: "ACTIVE" | "SUSPENDED" | "BANNED";
  } | null>(null);
  const [reasonNote, setReasonNote] = useState("");

  const usersQuery = useQuery({
    queryKey: queryKeys.admin.users({ keyword }),
    queryFn: () => adminApi.listManagedUsers(keyword),
  });

  const updateStatusMutation = useMutation({
    mutationFn: () => {
      if (!statusModal) throw new Error("Chưa chọn tài khoản.");
      return adminApi.updateUserAccountStatus(statusModal.user.userId, {
        targetStatus: statusModal.targetStatus,
        reasonNote,
      });
    },
    onSuccess: () => {
      if (statusModal) {
        setStatusOverrides((prev) => ({
          ...prev,
          [statusModal.user.userId]: statusModal.targetStatus,
        }));
      }
      notifySuccess("Đã cập nhật trạng thái tài khoản người dùng.");
      setStatusModal(null);
      setReasonNote("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.users({ keyword }) });
    },
    onError: (err) => notifyError(parseApiError(err)),
  });

  const users = (usersQuery.data ?? []).map((u) => ({
    ...u,
    accountStatus: statusOverrides[u.userId] ?? u.accountStatus,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-semibold text-ink">
          Người dùng &amp; Phân quyền Hệ sinh thái
        </h2>
        <p className="text-sm text-ink-secondary mt-0.5">
          Tra cứu hồ sơ thành viên đa vai trò (Khách hàng, Chủ Lab, Chuyên gia, Đối tác giao nhận) và quản lý trạng thái hoạt động.
        </p>
      </div>

      <div className="bg-canvas border border-border rounded-2xl p-4 max-w-md">
        <Input
          label="Tìm kiếm người dùng"
          placeholder="Nhập họ tên hoặc email..."
          leftIcon={<Search className="w-4 h-4" />}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
        />
      </div>

      <div className="bg-canvas border border-border rounded-2xl p-6">
        {users.length === 0 ? (
          <EmptyState
            title="Không tìm thấy người dùng"
            description="Không có tài khoản nào khớp với từ khóa tìm kiếm."
          />
        ) : (
          <div className="divide-y divide-border">
            {users.map((u) => (
              <div
                key={u.userId}
                className="py-4 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-base font-semibold text-ink">{u.fullName}</span>
                    <Badge
                      variant={
                        u.accountStatus === "ACTIVE"
                          ? "sage"
                          : u.accountStatus === "SUSPENDED"
                          ? "amber"
                          : "red"
                      }
                      size="sm"
                    >
                      {u.accountStatus}
                    </Badge>
                    {u.roles.map((r) => (
                      <Badge key={r} variant="outline" size="sm">
                        {r}
                      </Badge>
                    ))}
                  </div>
                  <p className="text-xs text-ink-secondary">
                    Email: {u.email}
                    {u.phoneNumber ? ` · SĐT: ${u.phoneNumber}` : ""}
                    {" · "}Tham gia: {formatDateVi(u.joinedAt)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {u.accountStatus !== "ACTIVE" && (
                    <Button
                      variant="primary"
                      size="sm"
                      leftIcon={<UserCheck className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setReasonNote("");
                        setStatusModal({ user: u, targetStatus: "ACTIVE" });
                      }}
                    >
                      Mở khóa tài khoản
                    </Button>
                  )}
                  {u.accountStatus === "ACTIVE" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setReasonNote("");
                        setStatusModal({ user: u, targetStatus: "SUSPENDED" });
                      }}
                    >
                      Tạm khóa
                    </Button>
                  )}
                  {u.accountStatus !== "BANNED" && (
                    <Button
                      variant="danger"
                      size="sm"
                      leftIcon={<ShieldBan className="w-3.5 h-3.5" />}
                      onClick={() => {
                        setReasonNote("");
                        setStatusModal({ user: u, targetStatus: "BANNED" });
                      }}
                    >
                      Khóa vĩnh viễn
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        isOpen={Boolean(statusModal)}
        onClose={() => setStatusModal(null)}
        title="Xác nhận thay đổi trạng thái tài khoản"
        description={
          statusModal
            ? `${statusModal.user.fullName} (${statusModal.user.email}) → ${statusModal.targetStatus}`
            : undefined
        }
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setStatusModal(null)}>
              Hủy
            </Button>
            <Button
              variant={statusModal?.targetStatus === "ACTIVE" ? "primary" : "danger"}
              size="sm"
              isLoading={updateStatusMutation.isPending}
              disabled={reasonNote.trim().length < 10}
              onClick={() => updateStatusMutation.mutate()}
            >
              Xác nhận cập nhật
            </Button>
          </>
        }
      >
        <Textarea
          label="Lý do cập nhật trạng thái (tối thiểu 10 ký tự)"
          required
          rows={3}
          placeholder="Nhập căn cứ vi phạm hoặc lý do khôi phục quyền truy cập..."
          value={reasonNote}
          onChange={(e) => setReasonNote(e.target.value)}
          helperText={`Đã nhập ${reasonNote.trim().length}/10 ký tự tối thiểu`}
        />
      </Modal>
    </div>
  );
}
