import React, { useEffect, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Calendar, Camera, Mail, Phone, User } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { formatMonthYearVi } from "@/shared/utils/formatters";
import { iamApi, mapProfileToAuthUser, resolveAvatarUrl } from "../api/iamApi";
import type { UserProfileDto } from "../types";
import { AvatarCropModal } from "./AvatarCropModal";

const VN_PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)[0-9]{8}$/;

const personalInfoSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Họ và tên cần tối thiểu 2 ký tự")
    .max(120, "Họ và tên tối đa 120 ký tự"),
  phoneNumber: z
    .string()
    .trim()
    .regex(VN_PHONE_REGEX, "Vui lòng nhập số điện thoại di động Việt Nam hợp lệ"),
});

type PersonalInfoFormValues = z.infer<typeof personalInfoSchema>;

export interface PersonalInfoCardProps {
  profile: UserProfileDto;
}

export const PersonalInfoCard: React.FC<PersonalInfoCardProps> = ({ profile }) => {
  const queryClient = useQueryClient();
  const updateUser = useAuthStore((s) => s.updateUser);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [cropImageSrc, setCropImageSrc] = useState<string | null>(null);
  const [cropModalOpen, setCropModalOpen] = useState(false);
  const [avatarImgError, setAvatarImgError] = useState(false);

  const resolvedAvatarUrl = resolveAvatarUrl(profile.avatarUrl || profile.avatarKey);

  useEffect(() => {
    setAvatarImgError(false);
  }, [resolvedAvatarUrl]);

  useEffect(() => {
    return () => {
      if (cropImageSrc && cropImageSrc.startsWith("blob:")) {
        URL.revokeObjectURL(cropImageSrc);
      }
    };
  }, [cropImageSrc]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<PersonalInfoFormValues>({
    resolver: zodResolver(personalInfoSchema),
    defaultValues: {
      fullName: profile.fullName || "",
      phoneNumber: profile.phoneNumber || "",
    },
  });

  useEffect(() => {
    reset({
      fullName: profile.fullName || "",
      phoneNumber: profile.phoneNumber || "",
    });
  }, [profile.fullName, profile.phoneNumber, reset]);

  const mutation = useMutation({
    mutationFn: (values: PersonalInfoFormValues) =>
      iamApi.updateMyProfile({
        fullName: values.fullName,
        phoneNumber: values.phoneNumber,
        stylePreferences: profile.stylePreferences || undefined,
      }),
    onSuccess: (updated) => {
      updateUser(mapProfileToAuthUser(updated));
      queryClient.setQueryData(queryKeys.iam.me(), updated);
      notifySuccess("Đã lưu thông tin cá nhân", "Hồ sơ của bạn đã được cập nhật.");
    },
    onError: (err) => {
      notifyError("Không thể cập nhật hồ sơ", parseApiError(err));
    },
  });

  const avatarMutation = useMutation({
    mutationFn: (croppedFile: File) => iamApi.uploadMyAvatar(croppedFile),
    onSuccess: (updated) => {
      updateUser(mapProfileToAuthUser(updated));
      queryClient.setQueryData(queryKeys.iam.me(), updated);
      setCropModalOpen(false);
      notifySuccess(
        "Đã cập nhật ảnh đại diện",
        "Ảnh đại diện mới đã được lưu và hiển thị trên toàn hệ thống."
      );
    },
    onError: (err) => {
      notifyError("Không thể cập nhật ảnh đại diện", parseApiError(err));
    },
  });

  const handleAvatarFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const allowed = new Set(["image/jpeg", "image/png", "image/webp"]);
    if (file.type && !allowed.has(file.type.toLowerCase())) {
      notifyError("Định dạng ảnh chưa hỗ trợ", "Vui lòng chọn ảnh JPG, PNG hoặc WebP.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      notifyError("Tệp ảnh quá lớn", "Vui lòng chọn ảnh gốc có dung lượng dưới 10 MB.");
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setCropImageSrc((prev) => {
      if (prev && prev.startsWith("blob:")) {
        URL.revokeObjectURL(prev);
      }
      return previewUrl;
    });
    setCropModalOpen(true);
  };

  const initials =
    profile.fullName
      ?.split(" ")
      .filter(Boolean)
      .slice(-2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "AH";

  return (
    <section className="bg-canvas border border-border rounded-[var(--radius-card)] p-6 sm:p-8 shadow-[var(--shadow-editorial-card)] space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-border">
        <div className="relative shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Thay đổi ảnh đại diện"
            title="Nhấn để tải lên và cắt ảnh đại diện"
            className="group relative w-20 h-20 rounded-full overflow-hidden border border-border bg-terracotta-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta cursor-pointer block"
          >
            {resolvedAvatarUrl && !avatarImgError ? (
              <img
                src={resolvedAvatarUrl}
                alt={profile.fullName}
                onError={() => setAvatarImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="w-full h-full text-terracotta-cta text-xl font-serif font-semibold flex items-center justify-center">
                {initials}
              </span>
            )}

            <span
              aria-hidden="true"
              className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity flex items-center justify-center"
            >
              <Camera className="w-6 h-6 text-white" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Tải ảnh đại diện mới"
            className="absolute -bottom-0.5 -right-0.5 w-7 h-7 rounded-full bg-ink text-white border-2 border-canvas shadow-sm flex items-center justify-center hover:bg-terracotta-cta transition-colors cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleAvatarFileSelected}
            className="hidden"
          />
        </div>

        <div className="space-y-1 min-w-0">
          <h2 className="text-xl font-semibold font-serif text-ink truncate">
            {profile.fullName}
          </h2>
          <p className="text-sm text-ink-secondary truncate">{profile.email}</p>
          <p className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <Calendar className="w-3.5 h-3.5" />
            <span>{formatMonthYearVi(profile.createdAt)}</span>
          </p>
        </div>
      </div>

      <AvatarCropModal
        isOpen={cropModalOpen}
        imageSrc={cropImageSrc}
        isUploading={avatarMutation.isPending}
        onClose={() => {
          if (!avatarMutation.isPending) {
            setCropModalOpen(false);
          }
        }}
        onReselectFile={() => fileInputRef.current?.click()}
        onConfirmCrop={async (croppedFile) => {
          await avatarMutation.mutateAsync(croppedFile);
        }}
      />

      <form
        onSubmit={handleSubmit((values) => mutation.mutate(values))}
        className="space-y-5 max-w-xl"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Input
            label="Họ và tên"
            required
            leftIcon={<User className="w-4 h-4" />}
            placeholder="Ví dụ: Nguyễn Quang Minh"
            error={errors.fullName?.message}
            {...register("fullName")}
          />

          <Input
            label="Số điện thoại"
            required
            leftIcon={<Phone className="w-4 h-4" />}
            placeholder="0901234567"
            error={errors.phoneNumber?.message}
            {...register("phoneNumber")}
          />
        </div>

        <Input
          label="Email đăng nhập"
          value={profile.email}
          disabled
          leftIcon={<Mail className="w-4 h-4" />}
          helperText="Email dùng để nhận thông báo đơn tráng phim và bảo vệ tài khoản."
        />

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button
            type="submit"
            variant="primary"
            isLoading={mutation.isPending}
            disabled={!isDirty}
          >
            Lưu thay đổi
          </Button>
        </div>
      </form>
    </section>
  );
};
