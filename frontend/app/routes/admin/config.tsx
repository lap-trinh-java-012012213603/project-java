import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save, Sliders } from "lucide-react";
import { adminApi } from "@/features/admin/api/adminApi";
import type { ServiceCategoryGroupCode } from "@/features/admin/types";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { Textarea } from "@/shared/components/ui/Textarea";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { formatVnd } from "@/shared/utils/formatters";

export default function AdminConfigPage() {
  const queryClient = useQueryClient();

  const feeRulesQuery = useQuery({
    queryKey: queryKeys.admin.feeRules(),
    queryFn: () => adminApi.getFeeRules(),
  });

  const categoriesQuery = useQuery({
    queryKey: queryKeys.admin.serviceCategories({ activeOnly: false }),
    queryFn: () => adminApi.getServiceCategories(false),
  });

  const publicSettingsQuery = useQuery({
    queryKey: queryKeys.admin.publicSettings(),
    queryFn: () => adminApi.getPublicSettings(),
  });

  const [labFeePercent, setLabFeePercent] = useState("8");
  const [marketFeePercent, setMarketFeePercent] = useState("3.5");
  const [enabledGroups, setEnabledGroups] = useState<
    Record<ServiceCategoryGroupCode, boolean>
  >({
    DEVELOPING: true,
    SCANNING: true,
    PRINTING: true,
  });

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [reasonNote, setReasonNote] = useState("");

  useEffect(() => {
    const rules = feeRulesQuery.data ?? [];
    const lab = rules.find((r) => r.feeScope === "LAB_ORDER");
    const market = rules.find((r) => r.feeScope === "MARKETPLACE_SALE");
    if (lab) {
      const pct = lab.commissionRate <= 1 ? lab.commissionRate * 100 : lab.commissionRate;
      setLabFeePercent(String(Number(pct.toFixed(2))));
    }
    if (market) {
      const pct =
        market.commissionRate <= 1 ? market.commissionRate * 100 : market.commissionRate;
      setMarketFeePercent(String(Number(pct.toFixed(2))));
    }
  }, [feeRulesQuery.data]);

  useEffect(() => {
    const cats = categoriesQuery.data ?? [];
    if (cats.length > 0) {
      setEnabledGroups({
        DEVELOPING: cats.some((c) => c.categoryGroup === "DEVELOPING" && c.isActive),
        SCANNING: cats.some((c) => c.categoryGroup === "SCANNING" && c.isActive),
        PRINTING: cats.some((c) => c.categoryGroup === "PRINTING" && c.isActive),
      });
    }
  }, [categoriesQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      adminApi.savePlatformConfig({
        labCommissionPercent: Number(labFeePercent) || 0,
        marketEscrowPercent: Number(marketFeePercent) || 0,
        enabledGroups,
        reasonNote,
      }),
    onSuccess: () => {
      notifySuccess("Đã lưu cấu hình biểu phí và danh mục dịch vụ.");
      setConfirmOpen(false);
      setReasonNote("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
    },
    onError: (err) => notifyError(parseApiError(err)),
  });

  const feeRules = feeRulesQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-ink">
            Danh mục Dịch vụ &amp; Biểu phí Giao dịch
          </h2>
          <p className="text-sm text-ink-secondary mt-0.5">
            Quản lý tỷ lệ hoa hồng Phòng Lab, phí bảo chứng Escrow SafeTrade 72h và các nhóm nghiệp vụ Tráng / Scan / In ảnh.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          leftIcon={<Save className="w-4 h-4" />}
          onClick={() => {
            setReasonNote("");
            setConfirmOpen(true);
          }}
        >
          Lưu cấu hình hệ thống
        </Button>
      </div>

      {/* Editable Fee & Category Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-canvas border border-border rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-terracotta-cta" />
            <h3 className="font-serif text-lg font-semibold text-ink">
              Điều chỉnh Biểu phí Hoa hồng &amp; Ký quỹ
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Phí hoa hồng đơn Phòng Lab (%)"
              type="number"
              step="0.5"
              min="0"
              max="50"
              value={labFeePercent}
              onChange={(e) => setLabFeePercent(e.target.value)}
            />
            <Input
              label="Phí bảo chứng Escrow Chợ máy ảnh (%)"
              type="number"
              step="0.5"
              min="0"
              max="50"
              value={marketFeePercent}
              onChange={(e) => setMarketFeePercent(e.target.value)}
            />
          </div>

          {feeRules.length > 0 && (
            <div className="pt-3 border-t border-border space-y-2">
              <p className="text-xs font-medium text-ink-secondary">
                Biểu phí hiện hành từ PlatformConfigController
              </p>
              <div className="divide-y divide-border text-xs">
                {feeRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="py-2 flex items-center justify-between gap-3"
                  >
                    <span className="font-medium text-ink">{rule.feeScope}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-ink-secondary">
                        {rule.commissionRate <= 1
                          ? `${(rule.commissionRate * 100).toFixed(1)}%`
                          : `${rule.commissionRate}%`}
                        {rule.fixedFeeVnd > 0 ? ` + ${formatVnd(rule.fixedFeeVnd)}` : ""}
                      </span>
                      <Badge variant={rule.isActive ? "sage" : "neutral"} size="sm">
                        {rule.isActive ? "Đang áp dụng" : "Tắt"}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="bg-canvas border border-border rounded-2xl p-6 space-y-4">
          <h3 className="font-serif text-lg font-semibold text-ink">
            Nhóm Danh mục Dịch vụ Buồng tối
          </h3>

          <div className="space-y-3">
            {(
              [
                [
                  "DEVELOPING",
                  "Tráng phim (Developing)",
                  "Quy trình tráng hóa chất C-41, E-6, B&W, ECN-2",
                ],
                [
                  "SCANNING",
                  "Scan phim (Scanning)",
                  "Quét số hóa cuộn phim qua Noritsu HS-1800 & Fuji Frontier SP-3000",
                ],
                [
                  "PRINTING",
                  "In ảnh (Printing)",
                  "Rửa & phóng ảnh giấy bạc thủ công 10×15, 13×18, 20×30",
                ],
              ] as Array<[ServiceCategoryGroupCode, string, string]>
            ).map(([code, title, desc]) => (
              <label
                key={code}
                className="flex items-start justify-between gap-4 p-3.5 rounded-xl bg-surface border border-border cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-ink">{title}</p>
                  <p className="text-xs text-ink-muted mt-0.5">{desc}</p>
                </div>
                <input
                  type="checkbox"
                  checked={enabledGroups[code]}
                  onChange={(e) =>
                    setEnabledGroups((prev) => ({
                      ...prev,
                      [code]: e.target.checked,
                    }))
                  }
                  className="mt-1 rounded border-border-strong text-terracotta-cta focus:ring-terracotta"
                />
              </label>
            ))}
          </div>

          {categories.length > 0 && (
            <div className="pt-2 text-xs text-ink-muted">
              Đang đồng bộ {categories.length} danh mục con từ cấu hình hệ thống.
            </div>
          )}
        </div>
      </div>

      {/* Public Settings Snapshot */}
      {publicSettingsQuery.data &&
        Object.keys(publicSettingsQuery.data).length > 0 && (
          <div className="bg-canvas border border-border rounded-2xl p-6 space-y-3">
            <h3 className="font-serif text-base font-semibold text-ink">
              Tham số vận hành công khai (Public Settings)
            </h3>
            <pre className="p-4 rounded-xl bg-surface border border-border text-xs text-ink overflow-x-auto">
              {JSON.stringify(publicSettingsQuery.data, null, 2)}
            </pre>
          </div>
        )}

      <Modal
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Xác nhận lưu cấu hình biểu phí & danh mục"
        description="Vui lòng nhập lý do thay đổi (tối thiểu 5 ký tự) để lưu vết kiểm toán."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setConfirmOpen(false)}>
              Hủy
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={saveMutation.isPending}
              disabled={reasonNote.trim().length < 5}
              onClick={() => saveMutation.mutate()}
            >
              Xác nhận lưu
            </Button>
          </>
        }
      >
        <Textarea
          label="Lý do cập nhật cấu hình"
          required
          rows={3}
          placeholder="Nhập căn cứ điều chỉnh biểu phí hoa hồng hoặc bật/tắt nhóm dịch vụ..."
          value={reasonNote}
          onChange={(e) => setReasonNote(e.target.value)}
        />
      </Modal>
    </div>
  );
}
