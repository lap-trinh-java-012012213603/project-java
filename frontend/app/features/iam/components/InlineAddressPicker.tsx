import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, Plus } from "lucide-react";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { Select } from "@/shared/components/ui/Select";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import { formatLocationArea, VN_PROVINCES } from "@/shared/utils/vnLocations";
import { iamApi } from "../api/iamApi";
import type { UserAddressDto } from "../types";

export interface InlineAddressPickerProps {
  selectedAddressId?: string | null;
  value?: string | null;
  onSelectAddress?: (addressId: string, address?: UserAddressDto) => void;
  onChange?: (addressId: string, address?: UserAddressDto) => void;
  label?: string;
  required?: boolean;
  enabled?: boolean;
  className?: string;
}

export const InlineAddressPicker: React.FC<InlineAddressPickerProps> = ({
  selectedAddressId,
  value,
  onSelectAddress,
  onChange,
  label = "Địa chỉ giao nhận",
  required = true,
  enabled = true,
  className,
}) => {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const queryClient = useQueryClient();

  const effectiveSelectedId = selectedAddressId ?? value ?? "";

  const emitChange = useCallback(
    (nextId: string, addr?: UserAddressDto) => {
      onSelectAddress?.(nextId, addr);
      onChange?.(nextId, addr);
    },
    [onSelectAddress, onChange]
  );

  const [showNewForm, setShowNewForm] = useState(false);
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [fullAddress, setFullAddress] = useState("");
  const [provinceCode, setProvinceCode] = useState("79");
  const [districtCode, setDistrictCode] = useState("760");
  const [wardCode, setWardCode] = useState("26734");
  const [formError, setFormError] = useState<string | null>(null);

  const addressesQuery = useQuery({
    queryKey: queryKeys.iam.addresses(),
    queryFn: iamApi.getMyAddresses,
    enabled: enabled && isAuthenticated,
  });

  const addresses = addressesQuery.data || [];

  useEffect(() => {
    if (addresses.length > 0 && !addresses.some((a) => a.id === effectiveSelectedId)) {
      const def = addresses.find((a) => a.isDefault) || addresses[0];
      emitChange(def.id, def);
    }
  }, [addresses, effectiveSelectedId, emitChange]);

  const districtOptions = useMemo(() => {
    const prov = VN_PROVINCES.find((p) => p.code === provinceCode);
    return prov?.districts || [];
  }, [provinceCode]);

  const wardOptions = useMemo(() => {
    const dist = districtOptions.find((d) => d.code === districtCode);
    return dist?.wards || [];
  }, [districtOptions, districtCode]);

  const createAddressMutation = useMutation({
    mutationFn: () =>
      iamApi.createAddress({
        recipientName: recipientName.trim(),
        recipientPhone: recipientPhone.trim(),
        fullAddress: fullAddress.trim(),
        provinceCode,
        districtCode,
        wardCode,
        isDefault: addresses.length === 0,
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.iam.addresses() });
      emitChange(created.id, created);
      setShowNewForm(false);
      setRecipientName("");
      setRecipientPhone("");
      setFullAddress("");
      setFormError(null);
      notifySuccess("Đã thêm địa chỉ giao nhận mới");
    },
    onError: (err) => {
      setFormError(parseApiError(err));
    },
  });

  return (
    <div className={cn("space-y-2.5", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-ink-secondary inline-flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-terracotta-cta" />
          <span>
            {label}
            {required && <span className="text-brick-text ml-1">*</span>}
          </span>
        </span>
        <button
          type="button"
          onClick={() => {
            setFormError(null);
            setShowNewForm((prev) => !prev);
          }}
          className="text-xs font-medium text-terracotta-cta hover:underline inline-flex items-center gap-1 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showNewForm ? "Đóng biểu mẫu" : "Thêm địa chỉ giao nhận mới"}</span>
        </button>
      </div>

      {addresses.length > 0 ? (
        <Select
          aria-label={label}
          options={addresses.map((addr) => ({
            value: addr.id,
            label: `${addr.recipientName} (${addr.recipientPhone}) — ${addr.fullAddress}, ${formatLocationArea(
              addr.provinceCode,
              addr.districtCode,
              addr.wardCode
            )}`,
          }))}
          value={effectiveSelectedId}
          onChange={(e) => {
            const nextId = e.target.value;
            const found = addresses.find((item) => item.id === nextId);
            emitChange(nextId, found);
          }}
        />
      ) : !showNewForm ? (
        <p className="text-xs text-ink-muted bg-surface border border-border rounded-xl p-3">
          Bạn chưa lưu địa chỉ giao nhận nào. Hãy bấm &quot;Thêm địa chỉ giao nhận mới&quot; bên trên.
        </p>
      ) : null}

      {showNewForm && (
        <div className="rounded-xl bg-surface border border-border p-3.5 space-y-3">
          {formError && (
            <div className="rounded-lg bg-brick-bg border border-brick-text/30 px-3 py-2 text-xs text-brick-text">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Input
              label="Người nhận"
              placeholder="Nguyễn Văn A"
              value={recipientName}
              onChange={(e) => setRecipientName(e.target.value)}
            />
            <Input
              label="Số điện thoại"
              placeholder="0901234567"
              value={recipientPhone}
              onChange={(e) => setRecipientPhone(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <Select
              label="Tỉnh / TP"
              options={VN_PROVINCES.map((p) => ({ value: p.code, label: p.name }))}
              value={provinceCode}
              onChange={(e) => {
                const nextProv = e.target.value;
                setProvinceCode(nextProv);
                const prov = VN_PROVINCES.find((item) => item.code === nextProv);
                const firstDist = prov?.districts[0];
                setDistrictCode(firstDist?.code || "");
                setWardCode(firstDist?.wards[0]?.code || "");
              }}
            />
            <Select
              label="Quận / Huyện"
              options={districtOptions.map((d) => ({ value: d.code, label: d.name }))}
              value={districtCode}
              onChange={(e) => {
                const nextDist = e.target.value;
                setDistrictCode(nextDist);
                const dist = districtOptions.find((item) => item.code === nextDist);
                setWardCode(dist?.wards[0]?.code || "");
              }}
            />
            <Select
              label="Phường / Xã"
              options={wardOptions.map((w) => ({ value: w.code, label: w.name }))}
              value={wardCode}
              onChange={(e) => setWardCode(e.target.value)}
            />
          </div>
          <Input
            label="Số nhà, tên đường"
            placeholder="123 Lê Lợi"
            value={fullAddress}
            onChange={(e) => setFullAddress(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setShowNewForm(false)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              isLoading={createAddressMutation.isPending}
              onClick={() => createAddressMutation.mutate()}
              disabled={!recipientName.trim() || !recipientPhone.trim() || !fullAddress.trim()}
            >
              Lưu địa chỉ này
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
