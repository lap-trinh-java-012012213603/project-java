import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, MapPin, Plus, QrCode, Users } from "lucide-react";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { Select } from "@/shared/components/ui/Select";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { Textarea } from "@/shared/components/ui/Textarea";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { formatDateTimeVi, formatVnd } from "@/shared/utils/formatters";
import { communityApi } from "../api/communityApi";
import { formatWorkshopTypeLabel } from "../data/curatedCommunityFallback";
import type { WorkshopItem } from "../types";
import { WorkshopQrCheckInModal } from "./WorkshopQrCheckInModal";

const WORKSHOP_TYPE_OPTIONS = [
  { value: "PHOTOWALK", label: "Photowalk dạo phố cuối tuần" },
  { value: "DARKROOM_WORKSHOP", label: "Thực hành tráng rọi buồng tối" },
  { value: "CAMERA_CLINIC", label: "Giao lưu & Kiểm tra cơ tốc máy phim" },
];

function defaultDateTimeLocal(daysAhead: number, hour: number): string {
  const d = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  d.setHours(hour, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:00`;
}

export const WorkshopManagerTab: React.FC = () => {
  const queryClient = useQueryClient();

  const [createOpen, setCreateOpen] = useState(false);
  const [workshopType, setWorkshopType] = useState("PHOTOWALK");
  const [title, setTitle] = useState("");
  const [locationAddress, setLocationAddress] = useState("");
  const [startTimeLocal, setStartTimeLocal] = useState(() =>
    defaultDateTimeLocal(3, 7)
  );
  const [endTimeLocal, setEndTimeLocal] = useState(() =>
    defaultDateTimeLocal(3, 10)
  );
  const [maxParticipants, setMaxParticipants] = useState("20");
  const [ticketPriceVnd, setTicketPriceVnd] = useState("0");
  const [descriptionMarkdown, setDescriptionMarkdown] = useState("");

  const [qrWorkshop, setQrWorkshop] = useState<WorkshopItem | null>(null);

  const workshopsQuery = useQuery({
    queryKey: queryKeys.expert.myWorkshops(),
    queryFn: () => communityApi.listWorkshops({ status: "UPCOMING", page: 0, size: 20 }),
  });

  const createWorkshopMutation = useMutation({
    mutationFn: () =>
      communityApi.createWorkshop({
        workshopType,
        title: title.trim(),
        descriptionMarkdown: descriptionMarkdown.trim(),
        locationAddress: locationAddress.trim(),
        startTime: new Date(startTimeLocal).toISOString(),
        endTime: new Date(endTimeLocal).toISOString(),
        maxParticipants: Number(maxParticipants) || 20,
        ticketPriceVnd: Number(ticketPriceVnd) || 0,
      }),
    onSuccess: () => {
      setCreateOpen(false);
      setTitle("");
      setLocationAddress("");
      setDescriptionMarkdown("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.expert.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.community.all });
      notifySuccess("Đã khởi tạo sự kiện Workshop / Photowalk mới");
    },
    onError: (err) => {
      notifyError("Không thể tạo sự kiện Workshop", parseApiError(err));
    },
  });

  const workshops = workshopsQuery.data?.items || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface border border-border rounded-[var(--radius-card)] p-5">
        <div>
          <h2 className="font-serif text-xl font-semibold text-ink">
            Sự kiện Workshop &amp; Photowalk đang mở
          </h2>
          <p className="text-xs sm:text-sm text-ink-secondary mt-0.5">
            Tạo lịch dạo phố chụp phim hoặc buổi hướng dẫn buồng tối và quét mã QR vé tại điểm hẹn.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={() => setCreateOpen(true)}
        >
          + Tạo Workshop / Photowalk mới
        </Button>
      </div>

      {workshopsQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[1, 2].map((idx) => (
            <Skeleton key={idx} className="h-52 w-full" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {workshops.map((ws) => {
            const registered =
              ws.currentParticipants ??
              Math.max(0, ws.maxParticipants - (ws.remainingSlots ?? 0));
            return (
              <article
                key={ws.id}
                className="rounded-[var(--radius-card)] bg-canvas border border-border p-5 sm:p-6 flex flex-col justify-between gap-4 shadow-[var(--shadow-editorial-sm)]"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="terracotta" size="sm">
                      {formatWorkshopTypeLabel(ws.workshopType)}
                    </Badge>
                    <Badge variant={ws.ticketPriceVnd === 0 ? "sage" : "outline"} size="sm">
                      {formatVnd(ws.ticketPriceVnd, { freeLabel: "Miễn phí" })}
                    </Badge>
                  </div>

                  <h3 className="font-serif text-xl font-semibold text-ink leading-snug">
                    {ws.title}
                  </h3>

                  <div className="space-y-1.5 text-xs text-ink-secondary">
                    <p className="inline-flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-terracotta-cta shrink-0" />
                      <span>{formatDateTimeVi(ws.startTime)}</span>
                    </p>
                    <p className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-terracotta-cta shrink-0" />
                      <span className="truncate">{ws.locationAddress}</span>
                    </p>
                    <p className="inline-flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                      <span>
                        Đã đăng ký:{" "}
                        <strong className="text-ink">
                          {registered}/{ws.maxParticipants}
                        </strong>{" "}
                        người tham gia
                      </span>
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-border flex items-center justify-end">
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    leftIcon={<QrCode className="w-4 h-4" />}
                    onClick={() => setQrWorkshop(ws)}
                  >
                    Mở máy quét QR Check-in vé
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Workshop Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Tạo Workshop / Photowalk mới"
        description="Sự kiện sẽ hiển thị trên trang Cộng đồng để các thành viên đăng ký nhận mã vé QR."
        maxWidth="lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (title.trim().length < 10) {
              notifyError("Tiêu đề sự kiện cần từ 10 ký tự trở lên.");
              return;
            }
            if (locationAddress.trim().length < 10) {
              notifyError("Vui lòng ghi rõ địa chỉ điểm hẹn (tối thiểu 10 ký tự).");
              return;
            }
            if (descriptionMarkdown.trim().length < 50) {
              notifyError("Mô tả lịch trình sự kiện cần từ 50 ký tự trở lên.");
              return;
            }
            createWorkshopMutation.mutate();
          }}
          className="space-y-4"
        >
          <Select
            label="Loại hình sự kiện *"
            options={WORKSHOP_TYPE_OPTIONS}
            value={workshopType}
            onChange={(e) => setWorkshopType(e.target.value)}
          />

          <Input
            label="Tên sự kiện *"
            required
            placeholder="Ví dụ: Photowalk Sài Gòn sáng Chủ nhật — Săn nắng sớm Bến Bạch Đằng"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <Input
            label="Địa điểm tập trung *"
            required
            placeholder="Ví dụ: Bưu điện Trung tâm Sài Gòn, số 2 Công xã Paris, Quận 1"
            value={locationAddress}
            onChange={(e) => setLocationAddress(e.target.value)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Thời gian bắt đầu *"
              type="datetime-local"
              required
              value={startTimeLocal}
              onChange={(e) => setStartTimeLocal(e.target.value)}
            />
            <Input
              label="Thời gian kết thúc *"
              type="datetime-local"
              required
              value={endTimeLocal}
              onChange={(e) => setEndTimeLocal(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Số người tối đa (2–200) *"
              type="number"
              min={2}
              max={200}
              required
              value={maxParticipants}
              onChange={(e) => setMaxParticipants(e.target.value)}
            />
            <Input
              label="Phí tham dự (VNĐ, nhập 0 nếu miễn phí) *"
              type="number"
              min={0}
              step={10000}
              required
              value={ticketPriceVnd}
              onChange={(e) => setTicketPriceVnd(e.target.value)}
            />
          </div>

          <Textarea
            label="Mô tả lịch trình & chuẩn bị (tối thiểu 50 ký tự) *"
            required
            rows={4}
            placeholder="Nêu rõ lộ trình di chuyển, gợi ý dòng phim ISO phù hợp và lưu ý cho người mới tham gia..."
            value={descriptionMarkdown}
            onChange={(e) => setDescriptionMarkdown(e.target.value)}
          />

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" onClick={() => setCreateOpen(false)}>
              Hủy
            </Button>
            <Button type="submit" isLoading={createWorkshopMutation.isPending}>
              Khởi tạo sự kiện
            </Button>
          </div>
        </form>
      </Modal>

      <WorkshopQrCheckInModal
        isOpen={Boolean(qrWorkshop)}
        onClose={() => setQrWorkshop(null)}
        workshop={qrWorkshop}
      />
    </div>
  );
};
