import React, { useEffect, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router";
import { z } from "zod";
import { iamApi, mapProfileToAuthUser } from "@/features/iam/api/iamApi";
import { GoogleAuthButton } from "@/features/iam/components/GoogleAuthButton";
import { consumeGoogleOAuthCallback } from "@/features/iam/utils/googleOAuth";
import { parseApiError } from "@/shared/api/handleApiError";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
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

const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Vui lòng nhập email đúng định dạng"),
});

type LoginFormValues = z.infer<typeof loginSchema>;
type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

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
  const [forgotModalOpen, setForgotModalOpen] = useState(false);
  const [forgotSuccessMessage, setForgotSuccessMessage] = useState<string | null>(null);
  const [forgotErrorMessage, setForgotErrorMessage] = useState<string | null>(null);
  const handledHashRef = useRef(false);

  const redirectTarget = resolveSafeRedirect(searchParams.get("redirect"));

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const forgotForm = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const forgotPasswordMutation = useMutation({
    mutationFn: (values: ForgotPasswordFormValues) => iamApi.requestPasswordReset(values.email),
    onSuccess: (res) => {
      setForgotErrorMessage(null);
      setForgotSuccessMessage(res.message);
      notifySuccess("Đã gửi yêu cầu khôi phục", "Vui lòng kiểm tra hộp thư email của bạn.");
    },
    onError: (err) => {
      const msg = parseApiError(err);
      setForgotErrorMessage(msg);
      notifyError("Không thể gửi yêu cầu khôi phục", msg);
    },
  });

  const handleOpenForgotModal = () => {
    const typedEmail = getValues("email").trim();
    forgotForm.reset({ email: typedEmail });
    setForgotSuccessMessage(null);
    setForgotErrorMessage(null);
    setForgotModalOpen(true);
  };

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

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-ink-secondary"
            >
              Mật khẩu
              <span className="text-brick-text ml-1">*</span>
            </label>
            <button
              type="button"
              onClick={handleOpenForgotModal}
              className="text-xs font-medium text-terracotta-cta hover:underline cursor-pointer"
            >
              Quên mật khẩu?
            </button>
          </div>
          <Input
            id="login-password"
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
        </div>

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

      <Modal
        isOpen={forgotModalOpen}
        onClose={() => setForgotModalOpen(false)}
        title="Khôi phục mật khẩu"
        description="Nhập email bạn đã đăng ký với AnalogHub để nhận hướng dẫn đặt lại mật khẩu."
        maxWidth="sm"
      >
        {forgotSuccessMessage ? (
          <div className="space-y-4">
            <div className="p-4 rounded-[var(--radius-card)] bg-sage-bg border border-sage-text/20 text-sm text-sage-text flex items-start gap-2.5 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{forgotSuccessMessage}</span>
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setForgotModalOpen(false)}
              >
                Đã hiểu
              </Button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={forgotForm.handleSubmit((values) => {
              setForgotErrorMessage(null);
              forgotPasswordMutation.mutate(values);
            })}
            className="space-y-4"
            noValidate
          >
            {forgotErrorMessage && (
              <div
                role="alert"
                className="p-3 rounded-[var(--radius-control)] bg-brick-bg border border-brick-text/20 text-xs text-brick-text leading-relaxed"
              >
                {forgotErrorMessage}
              </div>
            )}

            <Input
              label="Email tài khoản"
              type="email"
              autoComplete="email"
              required
              leftIcon={<Mail className="w-4 h-4" />}
              placeholder="ban@analoghub.vn"
              error={forgotForm.formState.errors.email?.message}
              {...forgotForm.register("email")}
            />

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setForgotModalOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={forgotPasswordMutation.isPending}
              >
                Gửi hướng dẫn khôi phục
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
