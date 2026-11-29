import React, { useEffect, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router";
import { z } from "zod";
import { iamApi, mapProfileToAuthUser } from "@/features/iam/api/iamApi";
import { GoogleAuthButton } from "@/features/iam/components/GoogleAuthButton";
import { consumeGoogleOAuthCallback } from "@/features/iam/utils/googleOAuth";
import { parseApiError } from "@/shared/api/handleApiError";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";

export function meta() {
  return [
    { title: "Đăng nhập — AnalogHub" },
    { name: "description", content: "Đăng nhập vào hệ sinh thái nhiếp ảnh phim AnalogHub." },
  ];
}

const loginSchema = z.object({
  email: z.string().trim().email("Email chưa đúng định dạng"),
  password: z.string().min(1, "Vui lòng nhập mật khẩu"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function resolveSafeRedirect(rawRedirect: string | null): string {
  if (!rawRedirect) return "/";
  if (rawRedirect.startsWith("/") && !rawRedirect.startsWith("//")) {
    return rawRedirect;
  }
  return "/";
}

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const setAuth = useAuthStore((s) => s.setAuth);

  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const handledHashRef = useRef(false);

  const redirectTarget = resolveSafeRedirect(searchParams.get("redirect"));

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const loginMutation = useMutation({
    mutationFn: (values: LoginFormValues) =>
      iamApi.login({
        email: values.email,
        password: values.password,
        deviceInfo: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 120) : "Web",
      }),
    onSuccess: (res) => {
      const storeUser = mapProfileToAuthUser(res.user);
      setAuth(res.accessToken, storeUser, res.refreshToken ?? null);
      notifySuccess("Chào mừng bạn quay lại", `Xin chào ${storeUser.fullName}!`);
      navigate(redirectTarget, { replace: true });
    },
    onError: (err) => {
      const msg = parseApiError(err);
      setFormError(msg);
      notifyError("Đăng nhập chưa thành công", msg);
    },
  });

  // Dự phòng trường hợp Redirect URI trả trực tiếp về /auth/login#id_token=...
  useEffect(() => {
    if (handledHashRef.current || typeof window === "undefined") return;
    if (!window.location.hash.includes("id_token=") && !window.location.hash.includes("error=")) {
      return;
    }
    handledHashRef.current = true;

    const result = consumeGoogleOAuthCallback(window.location.hash, window.location.search);
    window.history.replaceState(null, "", window.location.pathname + window.location.search);

    if (result.error || !result.idToken) {
      setFormError(result.error || "Đăng nhập Google chưa hoàn tất.");
      return;
    }

    iamApi
      .loginWithGoogle({
        idToken: result.idToken,
        deviceInfo: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 120) : "Web",
      })
      .then((res) => {
        const storeUser = mapProfileToAuthUser(res.user);
        setAuth(res.accessToken, storeUser, res.refreshToken ?? null);
        notifySuccess("Đăng nhập thành công", `Xin chào ${storeUser.fullName}!`);
        navigate(result.redirectTarget, { replace: true });
      })
      .catch((err) => {
        const msg = parseApiError(err);
        setFormError(msg);
        notifyError("Không thể đăng nhập bằng Google", msg);
      });
  }, [navigate, setAuth]);

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl sm:text-3xl font-semibold font-serif text-ink">
          Chào mừng bạn quay lại
        </h1>
        <p className="text-sm text-ink-secondary leading-relaxed">
          Đăng nhập để theo dõi các cuộn phim đang tráng, mở Kho ảnh số và trao đổi trên Chợ.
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
          loginMutation.mutate(values);
        })}
        className="space-y-4"
        noValidate
      >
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
          autoComplete="current-password"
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
          placeholder="Nhập mật khẩu của bạn"
          error={errors.password?.message}
          {...register("password")}
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full"
          isLoading={loginMutation.isPending}
        >
          Đăng nhập
        </Button>
      </form>

      <div className="relative flex items-center py-1">
        <div className="flex-grow border-t border-border" />
        <span className="shrink mx-3 text-xs text-ink-muted">hoặc</span>
        <div className="flex-grow border-t border-border" />
      </div>

      <GoogleAuthButton
        redirectTarget={redirectTarget}
        onError={(msg) => setFormError(msg)}
      />

      <p className="text-center text-sm text-ink-secondary">
        Chưa có tài khoản?{" "}
        <Link
          to={
            redirectTarget !== "/"
              ? `/auth/register?redirect=${encodeURIComponent(redirectTarget)}`
              : "/auth/register"
          }
          className="font-medium text-terracotta-cta hover:underline"
        >
          Tạo tài khoản mới
        </Link>
      </p>
    </div>
  );
}
