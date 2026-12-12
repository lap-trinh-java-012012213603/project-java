import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, Gauge, Plus, Printer, Save } from "lucide-react";
import { labWorkflowApi } from "@/features/labworkflow/api/labWorkflowApi";
import { useActiveLab } from "@/features/labworkflow/hooks/useActiveLab";
import type { LabOwnerPackageDto, SaveLabPackageInput } from "@/features/labworkflow/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { Select } from "@/shared/components/ui/Select";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import {
  formatFilmFormatLabel,
  formatProcessLabel,
  formatScanResolutionLabel,
  formatVnd,
} from "@/shared/utils/formatters";

export function meta() {
  return [
    { title: "Gói dịch vụ & Công suất — AnalogHub Lab" },
    { name: "description", content: "Quản lý bảng giá Tráng, Scan, In ảnh và giới hạn công suất ngày." },
  ];
}

function formatCategoryBadge(categoryCode: string): { label: string; variant: "sage" | "terracotta" | "amber" | "neutral" } {
  const code = categoryCode.toUpperCase();
  if (code === "PRINTING") return { label: "In ảnh (Printing)", variant: "terracotta" };
  if (code === "DEV_ONLY") return { label: "Chỉ tráng phim", variant: "amber" };
  return { label: "Tráng & Scan", variant: "sage" };
}

export default function LabPortalPackagesPage() {
  const { labId } = useActiveLab();
  const queryClient = useQueryClient();

  const [dailyCapacity, setDailyCapacity] = useState(40);
  const [modalOpen, setModalOpen] = useState(false);

  const [pkgCategory, setPkgCategory] = useState<"DEV_ONLY" | "DEV_AND_SCAN" | "PRINTING">(
    "DEV_AND_SCAN"
  );
  const [pkgName, setPkgName] = useState("");
  const [pkgFormat, setPkgFormat] = useState("FMT_135");
  const [pkgProcess, setPkgProcess] = useState("C41");
  const [pkgResolution, setPkgResolution] = useState("STD_JPEG");
  const [pkgPrice, setPkgPrice] = useState("85000");
  const [pkgHours, setPkgHours] = useState("24");

  const packagesQuery = useQuery({
    queryKey: queryKeys.labPortal.packages(labId),
    queryFn: () => labWorkflowApi.getOwnerPackages(labId),
  });

  const createPackageMutation = useMutation({
    mutationFn: (payload: SaveLabPackageInput) =>
      labWorkflowApi.createOwnerPackage(labId, payload),
    onSuccess: (created) => {
      queryClient.setQueryData<LabOwnerPackageDto[]>(
        queryKeys.labPortal.packages(labId),
        (old) => [created, ...(old || [])]
      );
      setModalOpen(false);
      setPkgName("");
      notifySuccess("Đã thêm gói dịch vụ mới", created.name);
    },
    onError: (err) => {
      notifyError("Không thể thêm gói dịch vụ", parseApiError(err));
    },
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ pkg, nextActive }: { pkg: LabOwnerPackageDto; nextActive: boolean }) =>
      labWorkflowApi.togglePackageStatus(labId, pkg.id, nextActive),
    onSuccess: ({ id, isActive }) => {
      queryClient.setQueryData<LabOwnerPackageDto[]>(
        queryKeys.labPortal.packages(labId),
        (old) => (old || []).map((item) => (item.id === id ? { ...item, isActive } : item))
      );
      notifySuccess(isActive ? "Đã mở bán gói dịch vụ" : "Đã tạm ẩn gói dịch vụ");
    },
    onError: (err) => {
      notifyError("Không thể đổi trạng thái gói", parseApiError(err));
    },
  });

  const saveCapacityMutation = useMutation({
    mutationFn: () => labWorkflowApi.updateDailyCapacity(labId, dailyCapacity, true),
    onSuccess: () => {
      notifySuccess(
        "Đã cập nhật công suất buồng tối",
        `Giới hạn tiếp nhận mới: ${dailyCapacity} cuộn/ngày.`
      );
    },
    onError: (err) => {
      notifyError("Không thể cập nhật công suất", parseApiError(err));
    },
  });

  const packages = packagesQuery.data || [];

  const handleSubmitPackage = (e: React.FormEvent) => {
    e.preventDefault();
    const unitPriceVnd = Number(pkgPrice);
    const estimatedHours = Number(pkgHours);
    if (!pkgName.trim() || !Number.isFinite(unitPriceVnd) || unitPriceVnd <= 0) return;

    createPackageMutation.mutate({
      categoryCode: pkgCategory,
      name: pkgName.trim(),
      filmFormat: pkgFormat,
      processType: pkgCategory === "PRINTING" ? "PRINTING" : pkgProcess,
      scanResolution: pkgCategory === "PRINTING" ? "PRINT_10X15" : pkgResolution,
      unitPriceVnd,
      estimatedHours: Number.isFinite(estimatedHours) && estimatedHours > 0 ? estimatedHours : 24,
    });
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-border">
        <div className="space-y-1">
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-ink">
            Gói dịch vụ &amp; Công suất ngày
          </h1>
          <p className="text-sm text-ink-secondary">
            Quản lý bảng giá Tráng, Scan, In ảnh (10×15 &amp; 13×18 cm) và giới hạn số cuộn tiếp nhận mỗi ngày.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={() => setModalOpen(true)}
        >
          Thêm gói dịch vụ
        </Button>
      </header>

      {/* Daily Capacity Slider Card */}
      <section className="rounded-[var(--radius-card)] bg-surface border border-border p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="font-serif text-lg font-semibold text-ink inline-flex items-center gap-2">
              <Gauge className="w-5 h-5 text-terracotta-cta" />
              <span>Công suất tối đa mỗi ngày</span>
            </h2>
            <p className="text-xs text-ink-secondary">
              Hệ thống tự động cảnh báo hoặc tạm đóng đặt lịch khi số cuộn trong ngày đạt ngưỡng này.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-full bg-terracotta-subtle px-3.5 py-1 text-sm font-semibold text-terracotta-cta tabular-nums">
              {dailyCapacity} cuộn/ngày
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              isLoading={saveCapacityMutation.isPending}
              leftIcon={<Save className="w-3.5 h-3.5" />}
              onClick={() => saveCapacityMutation.mutate()}
            >
              Lưu công suất
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <input
            type="range"
            min={10}
            max={120}
            step={5}
            aria-label="Công suất tối đa mỗi ngày"
            value={dailyCapacity}
            onChange={(e) => setDailyCapacity(Number(e.target.value))}
            className="w-full accent-terracotta-cta cursor-pointer"
          />
          <div className="flex justify-between text-[11px] text-ink-muted">
            <span>10 cuộn/ngày</span>
            <span>Tự động tạm ngưng nhận đơn khi đạt ngưỡng</span>
            <span>120 cuộn/ngày</span>
          </div>
        </div>
      </section>

      {/* Packages Table */}
      <section className="rounded-[var(--radius-card)] bg-canvas border border-border overflow-hidden">
        {packagesQuery.isLoading ? (
          <div className="p-5 space-y-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left border-collapse text-sm">
              <thead className="bg-surface border-b border-border text-xs text-ink-secondary">
                <tr>
                  <th className="px-5 py-3.5 font-semibold">Tên gói dịch vụ</th>
                  <th className="px-4 py-3.5 font-semibold">Danh mục</th>
                  <th className="px-4 py-3.5 font-semibold">Thông số</th>
                  <th className="px-4 py-3.5 font-semibold">Giá niêm yết</th>
                  <th className="px-4 py-3.5 font-semibold">SLA trả ảnh</th>
                  <th className="px-5 py-3.5 font-semibold text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {packages.map((pkg) => {
                  const cat = formatCategoryBadge(pkg.categoryCode);
                  const isPrint = pkg.categoryCode === "PRINTING";
                  return (
                    <tr key={pkg.id} className="hover:bg-surface/60 transition-colors">
                      <td className="px-5 py-4 font-medium text-ink">{pkg.name}</td>
                      <td className="px-4 py-4">
                        <Badge variant={cat.variant} size="sm">
                          {isPrint && <Printer className="w-3 h-3 mr-1" />}
                          {cat.label}
                        </Badge>
                      </td>
                      <td className="px-4 py-4 text-xs text-ink-secondary">
                        {formatFilmFormatLabel(pkg.filmFormat)}
                        {!isPrint && ` · ${formatProcessLabel(pkg.processType)}`}
                        {!isPrint && pkg.scanResolution !== "NO_SCAN"
                          ? ` · ${formatScanResolutionLabel(pkg.scanResolution)}`
                          : ""}
                      </td>
                      <td className="px-4 py-4 font-semibold text-ink">
                        {formatVnd(pkg.unitPriceVnd)}
                      </td>
                      <td className="px-4 py-4 text-xs text-ink-secondary">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-terracotta" />~{pkg.estimatedHours} giờ
                        </span>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={pkg.isActive}
                          aria-label={`Bật hoặc tắt gói ${pkg.name}`}
                          onClick={() =>
                            toggleStatusMutation.mutate({ pkg, nextActive: !pkg.isActive })
                          }
                          className={cn(
                            "relative inline-flex h-5 w-9 items-center rounded-full transition-colors cursor-pointer",
                            pkg.isActive ? "bg-sage-text" : "bg-border-strong"
                          )}
                        >
                          <span
                            className={cn(
                              "inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform",
                              pkg.isActive ? "translate-x-4.5" : "translate-x-1"
                            )}
                          />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal + Thêm gói dịch vụ */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Thêm gói dịch vụ Phòng Lab"
        description="Thiết lập gói tráng, scan hoặc in ảnh giấy để hiển thị công khai trên bảng giá của tiệm."
      >
        <form onSubmit={handleSubmitPackage} className="space-y-4">
          <Select
            label="Nhóm dịch vụ"
            value={pkgCategory}
            onChange={(e) =>
              setPkgCategory(e.target.value as "DEV_ONLY" | "DEV_AND_SCAN" | "PRINTING")
            }
            options={[
              { value: "DEV_AND_SCAN", label: "Tráng & Scan ảnh số" },
              { value: "DEV_ONLY", label: "Chỉ tráng hóa chất (không scan)" },
              { value: "PRINTING", label: "In ảnh giấy (Printing 10×15 / 13×18)" },
            ]}
          />

          <Input
            label="Tên gói dịch vụ"
            required
            placeholder="Ví dụ: Tráng & Scan 35mm C-41 Pro TIFF (Frontier)"
            value={pkgName}
            onChange={(e) => setPkgName(e.target.value)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Khổ phim"
              value={pkgFormat}
              onChange={(e) => setPkgFormat(e.target.value)}
              options={[
                { value: "FMT_135", label: "Phim 35mm" },
                { value: "FMT_120", label: "Khổ trung 120" },
              ]}
            />
            {pkgCategory !== "PRINTING" ? (
              <Select
                label="Quy trình hóa chất"
                value={pkgProcess}
                onChange={(e) => setPkgProcess(e.target.value)}
                options={[
                  { value: "C41", label: "Phim màu C-41" },
                  { value: "ECN2", label: "Điện ảnh ECN-2" },
                  { value: "BW", label: "Đen trắng thủ công" },
                  { value: "E6", label: "Dương bản E-6" },
                ]}
              />
            ) : (
              <Select
                label="Khổ giấy in"
                value={pkgResolution}
                onChange={(e) => setPkgResolution(e.target.value)}
                options={[
                  { value: "PRINT_10X15", label: "10×15 cm (Matte / Glossy)" },
                  { value: "PRINT_13X18", label: "13×18 cm (Matte / Glossy)" },
                ]}
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Đơn giá (VNĐ / cuộn)"
              type="number"
              min={10000}
              step={5000}
              required
              value={pkgPrice}
              onChange={(e) => setPkgPrice(e.target.value)}
            />
            <Input
              label="Thời gian hoàn thành SLA (giờ)"
              type="number"
              min={2}
              max={168}
              required
              value={pkgHours}
              onChange={(e) => setPkgHours(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
              Hủy
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={createPackageMutation.isPending}
              disabled={!pkgName.trim()}
            >
              Lưu gói dịch vụ
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
