import React, { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { AlertCircle, Eye, EyeOff, Lock, Mail, Phone, User } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router";
import { z } from "zod";
import { iamApi, mapProfileToAuthUser } from "@/features/iam/api/iamApi";
import { GoogleAuthButton } from "@/features/iam/components/GoogleAuthButton";
import { parseApiError } from "@/shared/api/handleApiError";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import { resolveSafeRedirect } from "./login";

export function meta() {
  return [
    { title: "Tạo tài khoản — AnalogHub" },
    { name: "description", content: "Đăng ký tài khoản thành viên AnalogHub." },
  ];
}

const VN_PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)[0-9]{8}$/;
const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&_#-])[A-Za-z\d@$!%*?&_#-]{8,72}$/;

const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Họ và tên cần tối thiểu 2 ký tự")
      .max(120, "Họ và tên tối đa 120 ký tự"),
    phoneNumber: z
      .string()
      .trim()
      .regex(VN_PHONE_REGEX, "Số điện thoại di động Việt Nam không hợp lệ"),
    email: z.string().trim().email("Email chưa đúng định dạng"),
    password: z
      .string()
      .regex(
        STRONG_PASSWORD_REGEX,
        "Mật khẩu cần tối thiểu 8 ký tự gồm chữ hoa, chữ thường, số và ký tự đặc biệt (@$!%*?&_#-)"
      ),
    confirmPassword: z.string().min(1, "Vui lòng nhập lại mật khẩu để xác nhận"),
    acceptTerms: z.boolean().refine((checked) => checked === true, {
      message: "Bạn cần đồng ý với Điều khoản sử dụng và Chính sách bảo mật",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Mật khẩu xác nhận không khớp",
    path: ["confirmPassword"],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

const QUICK_FORMATS = [
  { value: "FMT_135", label: "Phim 35mm" },
  { value: "FMT_120", label: "Khổ trung 120" },
];

const QUICK_TONES = [
  { value: "WARM_PASTEL", label: "Ấm áp dịu mắt" },
  { value: "VINTAGE_GREEN", label: "Hoài cổ ánh xanh" },
  { value: "FINE_GRAIN_BW", label: "Đen trắng hạt mịn" },
];

export default function RegisterPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const setAuth = useAuthStore((s) => s.setAuth);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [favoriteFormats, setFavoriteFormats] = useState<string[]>(["FMT_135"]);
  const [preferredColorTones, setPreferredColorTones] = useState<string[]>(["WARM_PASTEL"]);
  const [formError, setFormError] = useState<string | null>(null);

  const redirectTarget = resolveSafeRedirect(searchParams.get("redirect"));

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      phoneNumber: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
    },
  });

  const registerMutation = useMutation({
    mutationFn: (values: RegisterFormValues) =>
      iamApi.register({
        fullName: values.fullName,
        phoneNumber: values.phoneNumber,
        email: values.email,
        password: values.password,
        stylePreferences: {
          favoriteFormats,
          preferredColorTones,
        },
      }),
    onSuccess: (res) => {
      const storeUser = mapProfileToAuthUser(res.user);
      setAuth(res.accessToken, storeUser, res.refreshToken ?? null);
      notifySuccess("Tạo tài khoản thành công", `Chào mừng ${storeUser.fullName} đến với AnalogHub!`);
      navigate(redirectTarget, { replace: true });
    },
    onError: (err) => {
      const msg = parseApiError(err);
      setFormError(msg);
      notifyError("Đăng ký chưa thành công", msg);
    },
  });

  const toggleFormat = (value: string) => {
    setFavoriteFormats((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  };

  const toggleTone = (value: string) => {
    setPreferredColorTones((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl sm:text-3xl font-semibold font-serif text-ink">
          Tạo tài khoản AnalogHub
        </h1>
        <p className="text-sm text-ink-secondary leading-relaxed">
          Lưu giữ từng cuộn phim của bạn và kết nối cùng cộng đồng nhiếp ảnh phim Việt Nam.
        </p>
      </div>

      {formError && (
        <div
          role="alert"
          className="p-3.5 rounded-[var(--radius-control)] bg-brick-bg border border-brick-text/20 text-xs text-brick-text leading-relaxed"
        >
          {formError}
        </div>
      )}

      <form
        onSubmit={handleSubmit((values) => {
          setFormError(null);
          registerMutation.mutate(values);
        })}
        className="space-y-4"
        noValidate
      >
        <Input
          label="Họ và tên"
          required
          leftIcon={<User className="w-4 h-4" />}
          placeholder="Ví dụ: Nguyễn Quang Minh"
          error={errors.fullName?.message}
          {...register("fullName")}
        />

        <Input
          label="Số điện thoại di động"
          required
          leftIcon={<Phone className="w-4 h-4" />}
          placeholder="0901234567"
          error={errors.phoneNumber?.message}
          {...register("phoneNumber")}
        />

        <Input
          label="Email"
          type="email"
          autoComplete="email"
          required
          leftIcon={<Mail className="w-4 h-4" />}
          placeholder="ban@analoghub.vn"
          error={errors.email?.message}
          {...register("email")}
        />

        <Input
          label="Mật khẩu"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          required
          leftIcon={<Lock className="w-4 h-4" />}
          rightIcon={
            <button
              type="button"
              aria-label="Hiện hoặc ẩn mật khẩu"
              onClick={() => setShowPassword((prev) => !prev)}
              className="hover:text-ink cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          }
          placeholder="Tạo mật khẩu an toàn"
          helperText="Ít nhất 8 ký tự gồm chữ hoa, chữ thường, số và ký tự đặc biệt."
          error={errors.password?.message}
          {...register("password")}
        />

        <Input
          label="Xác nhận mật khẩu"
          type={showConfirmPassword ? "text" : "password"}
          autoComplete="new-password"
          required
          leftIcon={<Lock className="w-4 h-4" />}
          rightIcon={
            <button
              type="button"
              aria-label="Hiện hoặc ẩn mật khẩu xác nhận"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              className="hover:text-ink cursor-pointer"
            >
              {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          }
          placeholder="Nhập lại mật khẩu của bạn"
          error={errors.confirmPassword?.message}
          {...register("confirmPassword")}
        />

        {/* Chọn nhanh gu chụp phim tùy chọn */}
        <div className="p-4 rounded-[var(--radius-card)] bg-surface border border-border space-y-3">
          <p className="text-xs font-medium text-ink">Gu chụp phim bạn thích (Tùy chọn)</p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_FORMATS.map((opt) => {
              const active = favoriteFormats.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggleFormat(opt.value)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer",
                    active
                      ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta font-medium"
                      : "bg-canvas border-border text-ink-secondary"
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
            {QUICK_TONES.map((opt) => {
              const active = preferredColorTones.includes(opt.value);
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => toggleTone(opt.value)}
                  className={cn(
                    "px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer",
                    active
                      ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta font-medium"
                      : "bg-canvas border-border text-ink-secondary"
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Đồng ý Điều khoản sử dụng & Chính sách bảo mật */}
        <div className="space-y-1.5">
          <label className="flex items-start gap-2.5 text-xs text-ink-secondary cursor-pointer select-none leading-relaxed">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-border-strong accent-terracotta-cta cursor-pointer shrink-0"
              aria-invalid={errors.acceptTerms ? true : undefined}
              {...register("acceptTerms")}
            />
            <span>
              Tôi đã đọc và đồng ý với{" "}
              <span className="font-medium text-ink underline decoration-border-strong underline-offset-2">
                Điều khoản sử dụng
              </span>{" "}
              và{" "}
              <span className="font-medium text-ink underline decoration-border-strong underline-offset-2">
                Chính sách bảo mật
              </span>{" "}
              của AnalogHub.
              <span className="text-brick-text ml-1">*</span>
            </span>
          </label>
          {errors.acceptTerms?.message && (
            <p className="flex items-center text-xs text-brick-text gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errors.acceptTerms.message}</span>
            </p>
          )}
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full"
          isLoading={registerMutation.isPending}
        >
          Tạo tài khoản
        </Button>
      </form>

      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-border" />
        <span className="shrink mx-3 text-xs text-ink-muted">hoặc</span>
        <div className="flex-grow border-t border-border" />
      </div>

      <GoogleAuthButton redirectTarget={redirectTarget} label="Đăng ký nhanh với Google" />

      <p className="text-center text-sm text-ink-secondary">
        Đã có tài khoản?{" "}
        <Link
          to={
            redirectTarget !== "/"
              ? `/auth/login?redirect=${encodeURIComponent(redirectTarget)}`
              : "/auth/login"
          }
          className="font-medium text-terracotta-cta hover:underline"
        >
          Đăng nhập
        </Link>
      </p>
    </div>
  );
}
