import { AxiosError } from "axios";
import type { ApiErrorResponse } from "./apiEnvelope";

const ERROR_MESSAGE_MAP: Record<string, string> = {
  // Xác thực & Bảo mật tài khoản
  UNAUTHORIZED: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  SEC_TOKEN_EXPIRED: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  SEC_TOKEN_MISSING: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
  TOKEN_REUSE_DETECTED: "Cảnh báo bảo mật: Vui lòng đăng nhập lại để bảo vệ tài khoản.",
  IAM_REFRESH_TOKEN_REUSE_DETECTED:
    "Cảnh báo bảo mật: Vui lòng đăng nhập lại để bảo vệ tài khoản.",
  SEC_ACCOUNT_SUSPENDED: "Tài khoản của bạn hiện đang tạm khóa. Vui lòng liên hệ hỗ trợ.",

  // Đặt lịch Phòng Lab
  LAB_CAPACITY_EXCEEDED: "Phòng Lab đã nhận đủ số cuộn phim trong ngày. Vui lòng chọn ngày hoặc tiệm khác.",
  ORDER_PAYMENT_TIMEOUT: "Đơn hàng đã quá thời gian thanh toán 15 phút. Vui lòng đặt lại đơn mới.",

  // Chợ máy ảnh, Ví & Khiếu nại
  INSUFFICIENT_WALLET_BALANCE: "Số dư khả dụng trong ví hiện chưa đủ để thực hiện giao dịch này.",
  ESCROW_HOLD_FROZEN: "Khoản tiền đơn hàng đang được tạm giữ để bộ phận hỗ trợ xác minh.",
  DISPUTE_WINDOW_EXPIRED: "Đơn hàng đã quá thời hạn 72 giờ kiểm tra và gửi yêu cầu hỗ trợ.",

  // Trợ lý AI & Tần suất thao tác
  CV_IMAGE_UNREADABLE: "Tệp ảnh chưa rõ nét để Trợ lý AI phân tích. Vui lòng thử lại với tấm ảnh khác.",
  RAG_NO_RELEVANT_KNOWLEDGE: "Trợ lý chưa tìm thấy tài liệu phù hợp cho câu hỏi này. Bạn hãy thử diễn đạt chi tiết hơn nhé.",
  RATE_LIMIT_EXCEEDED: "Bạn đang thao tác hơi nhanh. Vui lòng chờ khoảng 1 phút rồi thử lại.",
  CMN_RATE_LIMIT_EXCEEDED: "Bạn đang thao tác hơi nhanh. Vui lòng chờ khoảng 1 phút rồi thử lại.",
};

export function parseApiError(error: unknown): string {
  if (error instanceof AxiosError) {
    const data = error.response?.data as ApiErrorResponse | undefined;
    const resolvedCode = data?.code || data?.errorCode;
    if (resolvedCode && ERROR_MESSAGE_MAP[resolvedCode]) {
      return ERROR_MESSAGE_MAP[resolvedCode];
    }
    if (data?.message) {
      return data.message;
    }
    if (error.response?.status === 500) {
      return "Hệ thống đang bận xử lý. Vui lòng thử lại sau ít phút.";
    }
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Đã có sự cố xảy ra. Vui lòng thử lại.";
}
