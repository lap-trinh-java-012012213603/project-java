import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Loader2,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { bookingApi } from "@/features/booking/api/bookingApi";
import type { TransactionStatusResponse, VnpayIpnResponse } from "@/features/booking/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { useLabOrderHistoryStore } from "@/shared/stores/useLabOrderHistoryStore";
import { formatDateTimeVi, formatVnd } from "@/shared/utils/formatters";

export function meta() {
  return [
    { title: "Kết quả thanh toán VNPay — AnalogHub" },
    {
      name: "description",
      content: "Xác thực kết quả giao dịch thanh toán VNPay và cập nhật trạng thái ký quỹ đơn hàng.",
    },
  ];
}

const VNPAY_RESPONSE_MESSAGES: Record<string, string> = {
  "07": "Giao dịch bị nghi ngờ gian lận hoặc bất thường theo quy định của ngân hàng.",
  "09": "Thẻ hoặc tài khoản ngân hàng chưa đăng ký dịch vụ InternetBanking.",
  "10": "Bạn đã xác thực thông tin thẻ/tài khoản không đúng quá 3 lần.",
  "11": "Đã hết thời gian chờ thanh toán. Vui lòng khởi tạo lại giao dịch mới.",
  "12": "Thẻ hoặc tài khoản ngân hàng của bạn hiện đang bị khóa.",
  "13": "Bạn đã nhập sai mật khẩu xác thực giao dịch (OTP).",
  "24": "Bạn đã hủy giao dịch thanh toán trên cổng VNPay.",
  "51": "Tài khoản của bạn không đủ số dư để thực hiện giao dịch này.",
  "65": "Tài khoản của bạn đã vượt quá hạn mức giao dịch trong ngày.",
};

function getVnpayFailureMessage(responseCode?: string): string {
  if (!responseCode) {
    return "Thanh toán chưa hoàn tất. Vui lòng thử lại.";
  }
  return (
    VNPAY_RESPONSE_MESSAGES[responseCode] ||
    `Thanh toán chưa thành công (mã phản hồi: ${responseCode}).`
  );
}

function formatVnpayPayDate(raw?: string): string {
  if (!raw) return "";
  const cleaned = raw.trim();
  if (!/^\d{14}$/.test(cleaned)) {
    return "";
  }
  const year = cleaned.slice(0, 4);
  const month = cleaned.slice(4, 6);
  const day = cleaned.slice(6, 8);
  const hour = cleaned.slice(8, 10);
  const minute = cleaned.slice(10, 12);
  return `${hour}:${minute} ${day}/${month}/${year}`;
}

function getIpnVerificationErrorMessage(rspCode?: string): string {
  switch (rspCode) {
    case "97":
      return "Chữ ký xác thực giao dịch (checksum) không hợp lệ. Hệ thống từ chối ghi nhận thanh toán để bảo vệ an toàn.";
    case "04":
      return "Số tiền phản hồi từ cổng thanh toán không khớp với giá trị đơn hàng.";
    case "01":
      return "Không tìm thấy giao dịch thanh toán tương ứng trong hệ thống AnalogHub.";
    default:
      return "Không thể xác thực kết quả thanh toán từ VNPay. Vui lòng kiểm tra lại hoặc liên hệ hỗ trợ.";
  }
}

type CallbackPhase =
  | { status: "loading" }
  | { status: "missing_params" }
  | { status: "verification_error"; message: string }
  | {
      status: "completed";
      ipn: VnpayIpnResponse;
      txn: TransactionStatusResponse | null;
      paymentSucceeded: boolean;
    };

export default function PaymentCallbackPage() {
  const [searchParams] = useSearchParams();
  const inFlightRef = useRef<{ key: string; promise: Promise<CallbackPhase> } | null>(null);
  const [phase, setPhase] = useState<CallbackPhase>({ status: "loading" });

  const vnpParams = useMemo(() => {
    const params: Record<string, string> = {};
    searchParams.forEach((value, key) => {
      if (key.startsWith("vnp_")) {
        params[key] = value;
      }
    });
    return params;
  }, [searchParams]);

  useEffect(() => {
    const txnRef = vnpParams.vnp_TxnRef?.trim();
    const amountRaw = vnpParams.vnp_Amount?.trim();
    const responseCode = vnpParams.vnp_ResponseCode?.trim();
    const secureHash = vnpParams.vnp_SecureHash?.trim();

    if (!txnRef || !amountRaw || !responseCode || !secureHash) {
      setPhase({ status: "missing_params" });
      return;
    }

    const requestKey = `${txnRef}:${amountRaw}:${responseCode}:${secureHash}`;
    if (inFlightRef.current?.key !== requestKey) {
      const verifyPayment = async (): Promise<CallbackPhase> => {
        try {
          const ipn = await bookingApi.confirmVnpayIpn(vnpParams);

          if (ipn.RspCode !== "00" && ipn.RspCode !== "02") {
            return {
              status: "verification_error",
              message: getIpnVerificationErrorMessage(ipn.RspCode),
            };
          }

          let txn: TransactionStatusResponse | null = null;
          if (useAuthStore.getState().isAuthenticated && txnRef) {
            try {
              txn = await bookingApi.getTransactionStatus(txnRef);
              if (txn.status === "SUCCEEDED" && txn.paymentPurpose === "LAB_ORDER") {
                useLabOrderHistoryStore
                  .getState()
                  .updateOrderStatus(txn.referenceId, "PAID_WAITING_FILM");
              }
            } catch {
              // Không chặn hiển thị kết quả xác nhận VNPay nếu API tra cứu trạng thái gặp lỗi tạm thời
            }
          }

          const txnStatusParam = vnpParams.vnp_TransactionStatus?.trim();
          const paymentSucceeded =
            responseCode === "00" && (!txnStatusParam || txnStatusParam === "00");

          return {
            status: "completed",
            ipn,
            txn,
            paymentSucceeded,
          };
        } catch (err) {
          return {
            status: "verification_error",
            message: parseApiError(err),
          };
        }
      };

      inFlightRef.current = { key: requestKey, promise: verifyPayment() };
    }

    let cancelled = false;
    void inFlightRef.current.promise.then((nextPhase) => {
      if (!cancelled) {
        setPhase(nextPhase);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [vnpParams]);

  if (phase.status === "loading") {
    return (
      <main className="max-w-2xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14">
        <div className="bg-canvas border border-border rounded-[var(--radius-card)] p-8 shadow-[var(--shadow-editorial-card)] text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-terracotta-subtle text-terracotta-cta mx-auto flex items-center justify-center">
            <Loader2 className="w-7 h-7 animate-spin" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold font-serif text-ink">
              Đang xác thực kết quả thanh toán từ VNPay...
            </h1>
            <p className="text-sm text-ink-secondary">
              Vui lòng giữ nguyên trang này trong giây lát để hệ thống kiểm tra chữ ký và cập nhật đơn hàng.
            </p>
          </div>
        </div>
      </main>
    );
  }

  if (phase.status === "missing_params") {
    return (
      <main className="max-w-2xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14">
        <div className="bg-canvas border border-border rounded-[var(--radius-card)] p-8 shadow-[var(--shadow-editorial-card)] text-center space-y-6">
          <div className="w-14 h-14 rounded-full bg-amber-bg text-amber-text mx-auto flex items-center justify-center">
            <AlertCircle className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <Badge variant="amber">Thiếu thông tin giao dịch</Badge>
            <h1 className="text-2xl font-semibold font-serif text-ink">
              Không tìm thấy dữ liệu trả về từ VNPay
            </h1>
            <p className="text-sm text-ink-secondary leading-relaxed">
              Đường dẫn xác nhận thanh toán thiếu tham số bắt buộc. Vui lòng quay lại đặt lịch hoặc kiểm tra lại liên kết từ cổng thanh toán.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link to="/bookings/new" className="w-full sm:w-auto">
              <Button variant="primary" size="lg" className="w-full">
                Đặt lịch tráng phim
              </Button>
            </Link>
            <Link to="/" className="w-full sm:w-auto">
              <Button variant="outline" size="lg" className="w-full">
                Về trang chủ
              </Button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (phase.status === "verification_error") {
    return (
      <main className="max-w-2xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14">
        <div className="bg-canvas border border-border rounded-[var(--radius-card)] p-8 shadow-[var(--shadow-editorial-card)] text-center space-y-6">
          <div className="w-14 h-14 rounded-full bg-brick-bg text-brick-text mx-auto flex items-center justify-center">
            <XCircle className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <Badge variant="red">Xác thực thất bại</Badge>
            <h1 className="text-2xl font-semibold font-serif text-ink">
              Không thể xác nhận giao dịch thanh toán
            </h1>
            <div className="rounded-[var(--radius-control)] bg-brick-bg border border-brick-text/20 px-4 py-3 text-sm text-brick-text">
              {phase.message}
            </div>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link to="/labs" className="w-full sm:w-auto">
              <Button variant="primary" size="lg" className="w-full">
                Tìm Phòng Lab
              </Button>
            </Link>
            <Link to="/marketplace" className="w-full sm:w-auto">
              <Button variant="outline" size="lg" className="w-full">
                Chợ máy ảnh
              </Button>
            </Link>
            <Link to="/" className="w-full sm:w-auto">
              <Button variant="ghost" size="lg" className="w-full">
                Về trang chủ
              </Button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const amountNumber = Number(vnpParams.vnp_Amount);
  const displayAmount = Number.isFinite(amountNumber)
    ? formatVnd(amountNumber / 100)
    : formatVnd(phase.txn?.amountVnd);
  const txnCodeDisplay = vnpParams.vnp_TxnRef || phase.txn?.txnCode || "";
  const gatewayTxnNo = vnpParams.vnp_TransactionNo || phase.txn?.gatewayTxnNo || "";
  const bankCode = vnpParams.vnp_BankCode || "";
  const paidTimeDisplay = phase.txn?.paidAt
    ? formatDateTimeVi(phase.txn.paidAt)
    : formatVnpayPayDate(vnpParams.vnp_PayDate);

  if (phase.paymentSucceeded) {
    const escrowStatusLabel =
      phase.txn?.escrowHold?.status === "HELD" || phase.paymentSucceeded
        ? "Đang tạm giữ an toàn (Escrow)"
        : "Đã ghi nhận giao dịch";

    const primaryOrderLink =
      phase.txn?.paymentPurpose === "LAB_ORDER" && phase.txn?.referenceId
        ? `/orders/${phase.txn.referenceId}`
        : "/orders-wallet";

    return (
      <main className="max-w-2xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14">
        <div className="bg-canvas border border-border rounded-[var(--radius-card)] p-8 shadow-[var(--shadow-editorial-card)] space-y-6">
          <div className="text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-sage-bg text-sage-text mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <Badge variant="sage">Thanh toán thành công</Badge>
              <h1 className="text-2xl sm:text-3xl font-semibold font-serif text-ink">
                Giao dịch VNPay đã được xác nhận
              </h1>
              <p className="text-sm text-ink-secondary">
                Hệ thống đã ghi nhận thanh toán và kích hoạt trạng thái bảo vệ giao dịch cho đơn hàng của bạn.
              </p>
            </div>
          </div>

          <div className="rounded-[var(--radius-control)] bg-sage-bg/70 border border-sage-text/20 p-5 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <span className="text-ink-secondary">Mã giao dịch</span>
              <span className="font-semibold text-ink">{txnCodeDisplay}</span>
            </div>
            {gatewayTxnNo && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-ink-secondary">Mã giao dịch VNPay</span>
                <span className="font-medium text-ink">{gatewayTxnNo}</span>
              </div>
            )}
            {bankCode && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-ink-secondary">Ngân hàng</span>
                <span className="font-medium text-ink inline-flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-sage-text" />
                  <span>{bankCode}</span>
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-4">
              <span className="text-ink-secondary">Số tiền thanh toán</span>
              <span className="text-base font-semibold text-terracotta-cta">{displayAmount}</span>
            </div>
            {paidTimeDisplay && (
              <div className="flex items-center justify-between gap-4">
                <span className="text-ink-secondary">Thời gian thanh toán</span>
                <span className="font-medium text-ink">{paidTimeDisplay}</span>
              </div>
            )}
            <div className="pt-2.5 border-t border-sage-text/20 flex items-center justify-between gap-4">
              <span className="text-ink-secondary inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-sage-text" />
                <span>Trạng thái ký quỹ</span>
              </span>
              <span className="font-semibold text-sage-text">{escrowStatusLabel}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link to={primaryOrderLink} className="w-full sm:w-auto">
              <Button variant="primary" size="lg" className="w-full">
                Xem chi tiết đơn hàng của tôi
              </Button>
            </Link>
            <Link to="/orders-wallet" className="w-full sm:w-auto">
              <Button variant="outline" size="lg" className="w-full">
                Đơn hàng &amp; Ví
              </Button>
            </Link>
            <Link to="/" className="w-full sm:w-auto">
              <Button variant="ghost" size="lg" className="w-full">
                Về trang chủ
              </Button>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-2xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-14">
      <div className="bg-canvas border border-border rounded-[var(--radius-card)] p-8 shadow-[var(--shadow-editorial-card)] space-y-6 text-center">
        <div className="w-14 h-14 rounded-full bg-amber-bg text-amber-text mx-auto flex items-center justify-center">
          <XCircle className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <Badge variant="amber">Thanh toán chưa hoàn tất</Badge>
          <h1 className="text-2xl sm:text-3xl font-semibold font-serif text-ink">
            Giao dịch không thành công
          </h1>
          <p className="text-sm text-ink-secondary leading-relaxed">
            {getVnpayFailureMessage(vnpParams.vnp_ResponseCode)}
          </p>
        </div>

        <div className="rounded-[var(--radius-control)] bg-surface border border-border p-4 text-sm space-y-2 text-left">
          <div className="flex items-center justify-between gap-4">
            <span className="text-ink-secondary">Mã giao dịch</span>
            <span className="font-semibold text-ink">{txnCodeDisplay}</span>
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-ink-secondary">Số tiền</span>
            <span className="font-semibold text-ink">{displayAmount}</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <Link to="/bookings/new" className="w-full sm:w-auto">
            <Button variant="primary" size="lg" className="w-full">
              Đặt lịch lại
            </Button>
          </Link>
          <Link to="/marketplace" className="w-full sm:w-auto">
            <Button variant="outline" size="lg" className="w-full">
              Chợ máy ảnh
            </Button>
          </Link>
          <Link to="/" className="w-full sm:w-auto">
            <Button variant="ghost" size="lg" className="w-full">
              Về trang chủ
            </Button>
          </Link>
        </div>
      </div>
    </main>
  );
}
