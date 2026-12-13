import React, { useEffect, useState } from "react";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { Button } from "@/shared/components/ui/Button";
import { Modal } from "@/shared/components/ui/Modal";
import { Select } from "@/shared/components/ui/Select";
import { Textarea } from "@/shared/components/ui/Textarea";
import type { BlankRollReportInput, KanbanRollCardDto } from "../types";

export interface BlankRollModalProps {
  roll: KanbanRollCardDto | null;
  onClose: () => void;
  isSubmitting?: boolean;
  onConfirmBlankRoll: (roll: KanbanRollCardDto, input: BlankRollReportInput) => Promise<void> | void;
}

const BLANK_ROLL_REASONS = [
  { value: "FILM_SLIPPED_NOT_ADVANCED", label: "Phim bị tuột trục cuốn, không lên hình" },
  { value: "SEVERELY_OVEREXPOSED_LIGHT_LEAK", label: "Lộ sáng nặng / mở nắp lưng cháy toàn bộ cuộn" },
  { value: "SHUTTER_MALFUNCTION", label: "Màn trập máy ảnh bị kẹt không mở sáng" },
  { value: "UNEXPOSED_NEW_ROLL", label: "Cuộn phim chưa từng được chụp" },
];

export const BlankRollModal: React.FC<BlankRollModalProps> = ({
  roll,
  onClose,
  isSubmitting = false,
  onConfirmBlankRoll,
}) => {
  const [reasonCode, setReasonCode] = useState(BLANK_ROLL_REASONS[0].value);
  const [technicianNote, setTechnicianNote] = useState("");

  useEffect(() => {
    if (roll) {
      setReasonCode(BLANK_ROLL_REASONS[0].value);
      setTechnicianNote("");
    }
  }, [roll]);

  if (!roll) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void onConfirmBlankRoll(roll, {
      reasonCode,
      technicianNote: technicianNote.trim(),
    });
  };

  return (
    <Modal
      isOpen={Boolean(roll)}
      onClose={onClose}
      title={`Báo cuộn phim trắng · ${roll.rollCode}`}
      description={`Khách hàng: ${roll.customerName} · ${roll.filmStockLabel}`}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl bg-amber-bg border border-amber-text/20 p-3.5 flex items-start gap-2.5 text-xs text-amber-text leading-relaxed">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Khi xác nhận cuộn phim trắng, hệ thống sẽ tự động hoàn{" "}
            <strong>100% phí quét ảnh (scan)</strong> về Ví AnalogHub của khách hàng và gửi thông
            báo minh bạch kèm ghi chú kỹ thuật viên.
          </span>
        </div>

        <Select
          label="Nguyên nhân kỹ thuật xác định sau khi tráng"
          value={reasonCode}
          options={BLANK_ROLL_REASONS}
          onChange={(e) => setReasonCode(e.target.value)}
        />

        <Textarea
          label="Ghi chú kiểm tra buồng tối cho khách hàng"
          required
          rows={3}
          placeholder="Ví dụ: Dải phim trong suốt, số rìa Kodak hiển thị rõ bình thường nên hóa chất tráng chuẩn; phim không có hình do tuột chốt cuốn..."
          value={technicianNote}
          onChange={(e) => setTechnicianNote(e.target.value)}
        />

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-border">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-sage-text font-medium">
            <ShieldCheck className="w-3.5 h-3.5" />
            Hoàn 100% phí scan tự động
          </span>

          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onClose}>
              Hủy
            </Button>
            <Button
              type="submit"
              variant="danger"
              size="sm"
              isLoading={isSubmitting}
              disabled={technicianNote.trim().length < 5}
            >
              Xác nhận cuộn trắng &amp; Hoàn phí scan
            </Button>
          </div>
        </div>
      </form>
    </Modal>
  );
};
