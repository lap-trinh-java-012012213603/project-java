import React from "react";
import { ArrowRight, CheckCircle2, Clock, MapPin, Scale, Truck, X } from "lucide-react";
import { Link } from "react-router";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Drawer } from "@/shared/components/ui/Drawer";
import { StarRating } from "@/shared/components/ui/StarRating";
import {
  formatFilmFormatLabel,
  formatProcessLabel,
  formatScannerLabel,
  formatVnd,
} from "@/shared/utils/formatters";
import { formatLocationArea } from "@/shared/utils/vnLocations";
import type { LabSearchHitDto } from "../types";

export interface LabCompareDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  labs: LabSearchHitDto[];
  onRemoveLab?: (labId: string) => void;
  onClearAll?: () => void;
}

export const LabCompareDrawer: React.FC<LabCompareDrawerProps> = ({
  isOpen,
  onClose,
  labs,
  onRemoveLab,
  onClearAll,
}) => {
  const lowestPrice =
    labs.length > 0
      ? Math.min(...labs.map((l) => l.minPriceVnd ?? Number.MAX_SAFE_INTEGER))
      : null;
  const fastestHours =
    labs.length > 0
      ? Math.min(...labs.map((l) => l.estimatedTurnaroundHours ?? Number.MAX_SAFE_INTEGER))
      : null;

  return (
    <Drawer
      isOpen={isOpen}
      onClose={onClose}
      side="bottom"
      title={`So sánh Phòng Lab (${labs.length}/3)`}
      className="h-[86vh] max-w-6xl mx-auto"
      footer={
        <>
          {onClearAll && labs.length > 0 && (
            <Button type="button" variant="ghost" size="sm" onClick={onClearAll}>
              Xóa tất cả lựa chọn
            </Button>
          )}
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Đóng bảng so sánh
          </Button>
        </>
      }
    >
      {labs.length === 0 ? (
        <div className="py-12 text-center space-y-2">
          <Scale className="w-8 h-8 text-ink-muted mx-auto" />
          <p className="text-sm font-medium text-ink">Chưa có Phòng Lab nào trong danh sách so sánh</p>
          <p className="text-xs text-ink-secondary">
            Chọn nút &quot;So sánh&quot; trên tối đa 3 Phòng Lab để đối chiếu giá, máy scan và tốc độ trả ảnh.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border align-top">
                <th className="w-44 py-3 pr-4 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  Tiêu chí so sánh
                </th>
                {labs.map((lab) => (
                  <th key={lab.labId} className="p-3 text-left align-top min-w-[210px]">
                    <div className="rounded-[var(--radius-card)] bg-surface border border-border p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={`/labs/${lab.slug || lab.labId}`}
                          onClick={onClose}
                          className="font-serif text-base font-semibold text-ink hover:text-terracotta-cta leading-snug"
                        >
                          {lab.name}
                        </Link>
                        {onRemoveLab && (
                          <button
                            type="button"
                            aria-label={`Bỏ ${lab.name} khỏi so sánh`}
                            onClick={() => onRemoveLab(lab.labId)}
                            className="text-ink-muted hover:text-ink p-1 rounded-md hover:bg-pill cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <p className="text-xs text-ink-secondary flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-ink-muted shrink-0" />
                        <span className="truncate">
                          {lab.provinceCode || lab.districtCode
                            ? formatLocationArea(lab.provinceCode, lab.districtCode)
                            : lab.fullAddress}
                        </span>
                      </p>

                      <Link to={`/labs/${lab.slug || lab.labId}`} onClick={onClose} className="block">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          className="w-full"
                          rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
                        >
                          Xem &amp; Đặt lịch
                        </Button>
                      </Link>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr>
                <td className="py-3.5 pr-4 text-xs font-medium text-ink-secondary">
                  Giá tráng &amp; scan từ
                </td>
                {labs.map((lab) => {
                  const price = lab.minPriceVnd ?? 65000;
                  const isBest = lowestPrice !== null && price === lowestPrice && labs.length > 1;
                  return (
                    <td key={lab.labId} className="p-3.5">
                      <div className="flex items-center gap-2">
                        <span className="text-base font-semibold text-ink">{formatVnd(price)}</span>
                        {isBest && (
                          <Badge variant="sage" size="sm">
                            Giá tốt nhất
                          </Badge>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-3.5 pr-4 text-xs font-medium text-ink-secondary">
                  Điểm đánh giá
                </td>
                {labs.map((lab) => (
                  <td key={lab.labId} className="p-3.5">
                    <StarRating rating={lab.avgRating} reviewCount={lab.reviewCount} />
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3.5 pr-4 text-xs font-medium text-ink-secondary">
                  Thời gian trả ảnh SLA
                </td>
                {labs.map((lab) => {
                  const hrs = lab.estimatedTurnaroundHours ?? 24;
                  const isFastest =
                    fastestHours !== null && hrs === fastestHours && labs.length > 1;
                  return (
                    <td key={lab.labId} className="p-3.5">
                      <div className="flex items-center gap-2 text-ink">
                        <Clock className="w-4 h-4 text-terracotta shrink-0" />
                        <span className="font-medium">~{hrs} giờ</span>
                        {isFastest && (
                          <Badge variant="terracotta" size="sm">
                            Nhanh nhất
                          </Badge>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>

              <tr>
                <td className="py-3.5 pr-4 text-xs font-medium text-ink-secondary">
                  Quy trình hỗ trợ
                </td>
                {labs.map((lab) => (
                  <td key={lab.labId} className="p-3.5">
                    <div className="flex flex-wrap gap-1.5">
                      {(lab.supportedProcesses || []).map((proc) => (
                        <Badge key={proc} variant="amber" size="sm">
                          {formatProcessLabel(proc)}
                        </Badge>
                      ))}
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3.5 pr-4 text-xs font-medium text-ink-secondary">
                  Khổ phim hỗ trợ
                </td>
                {labs.map((lab) => (
                  <td key={lab.labId} className="p-3.5">
                    <div className="flex flex-wrap gap-1.5">
                      {(lab.supportedFormats || []).map((fmt) => (
                        <Badge key={fmt} variant="neutral" size="sm">
                          {formatFilmFormatLabel(fmt)}
                        </Badge>
                      ))}
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3.5 pr-4 text-xs font-medium text-ink-secondary">
                  Hệ thống máy scan
                </td>
                {labs.map((lab) => (
                  <td key={lab.labId} className="p-3.5">
                    <div className="flex flex-wrap gap-1.5">
                      {(lab.scannerModels || []).length > 0 ? (
                        lab.scannerModels.map((sc) => (
                          <Badge key={sc} variant="outline" size="sm">
                            {formatScannerLabel(sc)}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs text-ink-muted">Đang cập nhật</span>
                      )}
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3.5 pr-4 text-xs font-medium text-ink-secondary">
                  Giao nhận tận nơi
                </td>
                {labs.map((lab) => (
                  <td key={lab.labId} className="p-3.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-sage-text">
                      <Truck className="w-4 h-4 shrink-0" />
                      <span>Hỗ trợ lấy &amp; trả phim 2 chiều</span>
                    </div>
                  </td>
                ))}
              </tr>

              <tr>
                <td className="py-3.5 pr-4 text-xs font-medium text-ink-secondary">
                  Trạng thái tiếp nhận
                </td>
                {labs.map((lab) => (
                  <td key={lab.labId} className="p-3.5">
                    {lab.isAcceptingOrders !== false ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sage-text">
                        <CheckCircle2 className="w-4 h-4" />
                        Đang mở nhận cuộn phim
                      </span>
                    ) : (
                      <Badge variant="neutral" size="sm">
                        Tạm ngưng nhận
                      </Badge>
                    )}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </Drawer>
  );
};
