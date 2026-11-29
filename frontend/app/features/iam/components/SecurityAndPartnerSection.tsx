import React, { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Lock, Sparkles, Store } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { Textarea } from "@/shared/components/ui/Textarea";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { formatDateVi } from "@/shared/utils/formatters";
import { iamApi } from "../api/iamApi";
import type { UpgradableRoleCode } from "../types";

const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&_#-])[A-Za-z\d@$!%*?&_#-]{8,72}$/;

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại"),
    newPassword: z
      .string()
      .regex(
        STRONG_PASSWORD_REGEX,
        "Mật khẩu cần 8+ ký tự gồm chữ hoa, chữ thường, số và ký tự đặc biệt (@$!%*?&_#-)"
      ),
    confirmNewPassword: z.string().min(1, "Vui lòng nhập lại mật khẩu mới"),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: "Hai lần nhập mật khẩu mới chưa khớp nhau",
    path: ["confirmNewPassword"],
  });

type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

function formatApplicationRoleLabel(role: string): string {
  if (role === "LAB_OWNER") return "Mở Phòng Lab đối tác";
  if (role === "EXPERT") return "Chuyên gia chia sẻ kiến thức";
  return "Đối tác cộng đồng";
}

function formatApplicationStatus(status: string): {
  label: string;
  variant: "amber" | "sage" | "red" | "neutral";
} {
  if (status === "APPROVED") return { label: "Đã chấp thuận", variant: "sage" };
  if (status === "REJECTED") return { label: "Cần bổ sung hồ sơ", variant: "red" };
  return { label: "Đang chờ duyệt", variant: "amber" };
}

export const SecurityAndPartnerSection: React.FC = () => {
  const queryClient = useQueryClient();
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);

  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [requestedRole, setRequestedRole] = useState<UpgradableRoleCode>("LAB_OWNER");
  const [orgName, setOrgName] = useState("");
  const [experienceYears, setExperienceYears] = useState("2 năm");
  const [portfolioLink, setPortfolioLink] = useState("");
  const [bioNote, setBioNote] = useState("");

  const { data: applications = [] } = useQuery({
    queryKey: queryKeys.iam.roleApplications(),
    queryFn: () => iamApi.getMyRoleApplications(),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmNewPassword: "",
    },
  });

  const passwordMutation = useMutation({
    mutationFn: (values: ChangePasswordFormValues) => iamApi.changePassword(values),
    onSuccess: () => {
      reset();
      notifySuccess(
        "Đã đổi mật khẩu thành công",
        "Mật khẩu mới sẽ áp dụng cho lần đăng nhập tiếp theo."
      );
    },
    onError: (err) => {
      notifyError("Không thể đổi mật khẩu", parseApiError(err));
    },
  });

  const applicationMutation = useMutation({
    mutationFn: () => {
      if (orgName.trim().length < 3 || bioNote.trim().length < 15) {
        throw new Error("Vui lòng điền tên phòng Lab/lĩnh vực và đôi dòng giới thiệu kinh nghiệm.");
      }
      return iamApi.submitRoleApplication({
        requestedRole,
        portfolioPayload: {
          displayTitle: orgName.trim(),
          experience: experienceYears.trim(),
          referenceUrl: portfolioLink.trim() || undefined,
          introduction: bioNote.trim(),
        },
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.iam.roleApplications() });
      setApplyModalOpen(false);
      setOrgName("");
      setPortfolioLink("");
      setBioNote("");
      notifySuccess(
        "Đã gửi hồ sơ hợp tác",
        "Đội ngũ AnalogHub sẽ xem xét và phản hồi bạn trong 24–48 giờ."
      );
    },
    onError: (err) => {
      notifyError("Chưa gửi được hồ sơ", parseApiError(err));
    },
  });

  return (
    <div className="space-y-6">
      {/* Đổi mật khẩu */}
      <section className="bg-canvas border border-border rounded-[var(--radius-card)] p-6 sm:p-8 shadow-[var(--shadow-editorial-card)] space-y-5">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold font-serif text-ink">Đổi mật khẩu</h2>
          <p className="text-sm text-ink-secondary">
            Giữ an toàn cho kho ảnh số và số dư Ví AnalogHub của bạn.
          </p>
        </div>

        <form
          onSubmit={handleSubmit((values) => passwordMutation.mutate(values))}
          className="space-y-4 max-w-md"
        >
          <Input
            label="Mật khẩu hiện tại"
            type={showCurrentPwd ? "text" : "password"}
            required
            leftIcon={<Lock className="w-4 h-4" />}
            rightIcon={
              <button
                type="button"
                aria-label="Hiện hoặc ẩn mật khẩu hiện tại"
                onClick={() => setShowCurrentPwd((p) => !p)}
                className="hover:text-ink cursor-pointer"
              >
                {showCurrentPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
            error={errors.currentPassword?.message}
            {...register("currentPassword")}
          />

          <Input
            label="Mật khẩu mới"
            type={showNewPwd ? "text" : "password"}
            required
            leftIcon={<Lock className="w-4 h-4" />}
            rightIcon={
              <button
                type="button"
                aria-label="Hiện hoặc ẩn mật khẩu mới"
                onClick={() => setShowNewPwd((p) => !p)}
                className="hover:text-ink cursor-pointer"
              >
                {showNewPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
            helperText="Tối thiểu 8 ký tự gồm chữ hoa, chữ thường, số và ký tự đặc biệt."
            error={errors.newPassword?.message}
            {...register("newPassword")}
          />

          <Input
            label="Nhập lại mật khẩu mới"
            type="password"
            required
            leftIcon={<Lock className="w-4 h-4" />}
            error={errors.confirmNewPassword?.message}
            {...register("confirmNewPassword")}
          />

          <div className="pt-1">
            <Button type="submit" variant="primary" isLoading={passwordMutation.isPending}>
              Cập nhật mật khẩu
            </Button>
          </div>
        </form>
      </section>

      {/* Đồng hành cùng cộng đồng AnalogHub */}
      <section className="bg-surface border border-border rounded-[var(--radius-card)] p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold font-serif text-ink">
              Đồng hành cùng cộng đồng AnalogHub
            </h2>
            <p className="text-sm text-ink-secondary max-w-xl leading-relaxed">
              Bạn đang vận hành một tiệm tráng rửa phim hoặc muốn đóng góp cẩm nang chuyên sâu cho
              người mới? Hãy gửi lời giới thiệu để cộng tác cùng chúng tôi.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            leftIcon={<Store className="w-4 h-4" />}
            onClick={() => setApplyModalOpen(true)}
            className="shrink-0"
          >
            Đăng ký hợp tác
          </Button>
        </div>

        {applications.length > 0 && (
          <div className="space-y-2.5 pt-2 border-t border-border">
            <p className="text-xs font-medium text-ink-secondary">Hồ sơ bạn đã gửi</p>
            {applications.map((app) => {
              const statusMeta = formatApplicationStatus(app.status);
              return (
                <div
                  key={app.id}
                  className="p-4 bg-canvas border border-border rounded-[var(--radius-control)] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-ink">
                        {formatApplicationRoleLabel(app.requestedRole)}
                      </span>
                      <Badge variant={statusMeta.variant} size="sm">
                        {statusMeta.label}
                      </Badge>
                    </div>
                    {app.reviewNote && (
                      <p className="text-xs text-ink-secondary">Phản hồi: {app.reviewNote}</p>
                    )}
                  </div>
                  {app.createdAt && (
                    <span className="text-xs text-ink-muted">
                      Gửi ngày {formatDateVi(app.createdAt)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Modal
        isOpen={applyModalOpen}
        onClose={() => setApplyModalOpen(false)}
        title="Đăng ký đồng hành cùng AnalogHub"
        description="Điền vài thông tin ngắn gọn để đội ngũ liên hệ hỗ trợ bạn."
        maxWidth="lg"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setApplyModalOpen(false)}>
              Đóng
            </Button>
            <Button
              type="button"
              variant="primary"
              isLoading={applicationMutation.isPending}
              onClick={() => applicationMutation.mutate()}
            >
              Gửi đăng ký
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setRequestedRole("LAB_OWNER")}
              className={`p-3.5 rounded-[var(--radius-control)] border text-left transition-all cursor-pointer ${
                requestedRole === "LAB_OWNER"
                  ? "bg-terracotta-subtle border-terracotta/45 text-terracotta-cta"
                  : "bg-surface border-border text-ink-secondary"
              }`}
            >
              <div className="flex items-center gap-2 font-medium text-sm">
                <Store className="w-4 h-4" />
                <span>Mở Phòng Lab đối tác</span>
              </div>
              <p className="text-xs text-ink-secondary mt-1">
                Nhận đơn tráng scan và trả ảnh trực tiếp cho khách hàng.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setRequestedRole("EXPERT")}
              className={`p-3.5 rounded-[var(--radius-control)] border text-left transition-all cursor-pointer ${
                requestedRole === "EXPERT"
                  ? "bg-terracotta-subtle border-terracotta/45 text-terracotta-cta"
                  : "bg-surface border-border text-ink-secondary"
              }`}
            >
              <div className="flex items-center gap-2 font-medium text-sm">
                <Sparkles className="w-4 h-4" />
                <span>Chuyên gia cộng đồng</span>
              </div>
              <p className="text-xs text-ink-secondary mt-1">
                Viết cẩm nang buồng tối và tổ chức Workshop cuối tuần.
              </p>
            </button>
          </div>

          <Input
            label={requestedRole === "LAB_OWNER" ? "Tên Phòng Lab dự kiến" : "Lĩnh vực thế mạnh"}
            required
            placeholder={
              requestedRole === "LAB_OWNER"
                ? "Ví dụ: Saigon Film Corner"
                : "Ví dụ: Tráng phim đen trắng & bảo dưỡng máy cơ"
            }
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Kinh nghiệm hoạt động"
              placeholder="Ví dụ: 3 năm vận hành buồng tối"
              value={experienceYears}
              onChange={(e) => setExperienceYears(e.target.value)}
            />
            <Input
              label="Trang Instagram / Website (nếu có)"
              placeholder="https://instagram.com/..."
              value={portfolioLink}
              onChange={(e) => setPortfolioLink(e.target.value)}
            />
          </div>

          <Textarea
            label="Đôi dòng giới thiệu"
            required
            placeholder="Chia sẻ ngắn gọn về hệ máy tráng/scan hoặc những chủ đề bạn mong muốn đồng hành cùng cộng đồng..."
            value={bioNote}
            onChange={(e) => setBioNote(e.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
};
