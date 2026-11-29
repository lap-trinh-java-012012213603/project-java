import React, { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit2, MapPin, Plus, Trash2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Badge } from "@/shared/components/ui/Badge";
import { Button } from "@/shared/components/ui/Button";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { Select } from "@/shared/components/ui/Select";
import { Skeleton } from "@/shared/components/ui/Skeleton";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { formatLocationArea, VN_PROVINCES } from "@/shared/utils/vnLocations";
import { iamApi } from "../api/iamApi";
import type { UpsertUserAddressRequest, UserAddressDto } from "../types";

const VN_PHONE_REGEX = /^(0|\+84)(3|5|7|8|9)[0-9]{8}$/;

const addressSchema = z.object({
  recipientName: z
    .string()
    .trim()
    .min(2, "Tên người nhận tối thiểu 2 ký tự")
    .max(120, "Tên người nhận tối đa 120 ký tự"),
  recipientPhone: z
    .string()
    .trim()
    .regex(VN_PHONE_REGEX, "Số điện thoại người nhận không hợp lệ"),
  provinceCode: z.string().min(1, "Vui lòng chọn Tỉnh / Thành phố"),
  districtCode: z.string().min(1, "Vui lòng chọn Quận / Huyện"),
  wardCode: z.string().min(1, "Vui lòng chọn Phường / Xã"),
  fullAddress: z
    .string()
    .trim()
    .min(10, "Vui lòng ghi rõ số nhà và tên đường (tối thiểu 10 ký tự)")
    .max(300, "Địa chỉ tối đa 300 ký tự"),
  isDefault: z.boolean(),
});

type AddressFormValues = z.infer<typeof addressSchema>;

export const AddressBookSection: React.FC = () => {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<UserAddressDto | null>(null);

  const { data: addresses = [], isLoading } = useQuery({
    queryKey: queryKeys.iam.addresses(),
    queryFn: () => iamApi.getMyAddresses(),
  });

  const defaultProvince = VN_PROVINCES[0];
  const defaultDistrict = defaultProvince.districts[0];
  const defaultWard = defaultDistrict.wards[0];

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      recipientName: "",
      recipientPhone: "",
      provinceCode: defaultProvince.code,
      districtCode: defaultDistrict.code,
      wardCode: defaultWard.code,
      fullAddress: "",
      isDefault: false,
    },
  });

  const selectedProvinceCode = watch("provinceCode");
  const selectedDistrictCode = watch("districtCode");

  const provinceObj = useMemo(
    () => VN_PROVINCES.find((p) => p.code === selectedProvinceCode) || VN_PROVINCES[0],
    [selectedProvinceCode]
  );

  const districtObj = useMemo(
    () =>
      provinceObj.districts.find((d) => d.code === selectedDistrictCode) ||
      provinceObj.districts[0],
    [provinceObj, selectedDistrictCode]
  );

  const openCreateModal = () => {
    setEditingAddress(null);
    reset({
      recipientName: "",
      recipientPhone: "",
      provinceCode: defaultProvince.code,
      districtCode: defaultDistrict.code,
      wardCode: defaultWard.code,
      fullAddress: "",
      isDefault: addresses.length === 0,
    });
    setModalOpen(true);
  };

  const openEditModal = (addr: UserAddressDto) => {
    const matchedProvince =
      VN_PROVINCES.find((p) => p.code === addr.provinceCode) || defaultProvince;
    const matchedDistrict =
      matchedProvince.districts.find((d) => d.code === addr.districtCode) ||
      matchedProvince.districts[0];
    const matchedWard =
      matchedDistrict.wards.find((w) => w.code === addr.wardCode) || matchedDistrict.wards[0];

    setEditingAddress(addr);
    reset({
      recipientName: addr.recipientName,
      recipientPhone: addr.recipientPhone,
      provinceCode: matchedProvince.code,
      districtCode: matchedDistrict.code,
      wardCode: matchedWard.code,
      fullAddress: addr.fullAddress,
      isDefault: addr.isDefault,
    });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: (values: AddressFormValues) => {
      const province = VN_PROVINCES.find((p) => p.code === values.provinceCode);
      const payload: UpsertUserAddressRequest = {
        ...values,
        latitude: province?.lat,
        longitude: province?.lon,
      };
      if (editingAddress) {
        return iamApi.updateAddress(editingAddress.id, payload);
      }
      return iamApi.createAddress(payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.iam.addresses() });
      setModalOpen(false);
      notifySuccess(
        editingAddress ? "Đã cập nhật địa chỉ" : "Đã thêm địa chỉ mới",
        "Địa chỉ này sẽ sẵn sàng khi bạn đặt lịch giao nhận phim hoặc mua máy."
      );
    },
    onError: (err) => {
      notifyError("Không thể lưu địa chỉ", parseApiError(err));
    },
  });

  const setDefaultMutation = useMutation({
    mutationFn: (addr: UserAddressDto) =>
      iamApi.updateAddress(addr.id, {
        recipientName: addr.recipientName,
        recipientPhone: addr.recipientPhone,
        fullAddress: addr.fullAddress,
        wardCode: addr.wardCode,
        districtCode: addr.districtCode,
        provinceCode: addr.provinceCode,
        latitude: addr.latitude ?? undefined,
        longitude: addr.longitude ?? undefined,
        isDefault: true,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.iam.addresses() });
      notifySuccess("Đã đổi địa chỉ mặc định");
    },
    onError: (err) => {
      notifyError("Không thể đặt làm mặc định", parseApiError(err));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => iamApi.deleteAddress(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.iam.addresses() });
      notifySuccess("Đã xóa địa chỉ");
    },
    onError: (err) => {
      notifyError("Không thể xóa địa chỉ", parseApiError(err));
    },
  });

  return (
    <section className="bg-canvas border border-border rounded-[var(--radius-card)] p-6 sm:p-8 shadow-[var(--shadow-editorial-card)] space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold font-serif text-ink">
            Sổ địa chỉ nhận máy &amp; trả phim gốc
          </h2>
          <p className="text-sm text-ink-secondary">
            Dùng khi tài xế đến lấy cuộn phim, giao trả phim âm bản hoặc nhận máy ảnh bạn đặt
            mua trên Chợ.
          </p>
        </div>

        <Button
          type="button"
          variant="primary"
          size="sm"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={openCreateModal}
        >
          Thêm địa chỉ
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : addresses.length === 0 ? (
        <EmptyState
          icon={<MapPin className="w-5 h-5" />}
          title="Chưa có địa chỉ nào được lưu"
          description="Lưu sẵn địa chỉ nhà hoặc văn phòng để đặt lịch tài xế đến nhận phim chỉ với một chạm."
          action={
            <Button
              type="button"
              variant="outline"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={openCreateModal}
            >
              Thêm địa chỉ đầu tiên
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className="p-4 sm:p-5 rounded-[var(--radius-card)] border border-border bg-surface/60 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm text-ink">{addr.recipientName}</span>
                  <span className="text-ink-muted">·</span>
                  <span className="text-sm text-ink-secondary">{addr.recipientPhone}</span>
                  {addr.isDefault && (
                    <Badge variant="sage" size="sm">
                      Mặc định
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-ink">{addr.fullAddress}</p>
                <p className="text-xs text-ink-secondary">
                  {formatLocationArea(addr.provinceCode, addr.districtCode, addr.wardCode)}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!addr.isDefault && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setDefaultMutation.mutate(addr)}
                  >
                    Đặt mặc định
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Sửa địa chỉ"
                  leftIcon={<Edit2 className="w-3.5 h-3.5" />}
                  onClick={() => openEditModal(addr)}
                >
                  Sửa
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Xóa địa chỉ"
                  onClick={() => deleteMutation.mutate(addr.id)}
                  className="text-brick-text hover:bg-brick-bg/60"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingAddress ? "Cập nhật địa chỉ" : "Thêm địa chỉ nhận hàng"}
        description="Thông tin này chỉ hiển thị cho bạn và đơn vị giao nhận khi có đơn hàng."
        maxWidth="lg"
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Hủy bỏ
            </Button>
            <Button
              type="button"
              variant="primary"
              isLoading={saveMutation.isPending}
              onClick={handleSubmit((values) => saveMutation.mutate(values))}
            >
              {editingAddress ? "Lưu cập nhật" : "Lưu địa chỉ"}
            </Button>
          </>
        }
      >
        <form className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Tên người nhận"
              required
              placeholder="Ví dụ: Nguyễn Quang Minh"
              error={errors.recipientName?.message}
              {...register("recipientName")}
            />
            <Input
              label="Số điện thoại người nhận"
              required
              placeholder="0901234567"
              error={errors.recipientPhone?.message}
              {...register("recipientPhone")}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Tỉnh / Thành phố"
              required
              options={VN_PROVINCES.map((p) => ({ value: p.code, label: p.name }))}
              error={errors.provinceCode?.message}
              value={provinceObj.code}
              onChange={(e) => {
                const nextProv =
                  VN_PROVINCES.find((p) => p.code === e.target.value) || VN_PROVINCES[0];
                const nextDist = nextProv.districts[0];
                const nextWard = nextDist.wards[0];
                setValue("provinceCode", nextProv.code);
                setValue("districtCode", nextDist.code);
                setValue("wardCode", nextWard.code);
              }}
            />

            <Select
              label="Quận / Huyện"
              required
              options={provinceObj.districts.map((d) => ({ value: d.code, label: d.name }))}
              error={errors.districtCode?.message}
              value={districtObj.code}
              onChange={(e) => {
                const nextDist =
                  provinceObj.districts.find((d) => d.code === e.target.value) ||
                  provinceObj.districts[0];
                setValue("districtCode", nextDist.code);
                setValue("wardCode", nextDist.wards[0]?.code || "");
              }}
            />

            <Select
              label="Phường / Xã"
              required
              options={districtObj.wards.map((w) => ({ value: w.code, label: w.name }))}
              error={errors.wardCode?.message}
              {...register("wardCode")}
            />
          </div>

          <Input
            label="Số nhà, tên đường, tòa nhà"
            required
            placeholder="Ví dụ: 142 Nguyễn Thị Minh Khai, Lầu 3"
            error={errors.fullAddress?.message}
            {...register("fullAddress")}
          />

          <label className="inline-flex items-center gap-2.5 text-sm text-ink cursor-pointer select-none pt-1">
            <input
              type="checkbox"
              className="w-4 h-4 rounded border-border-strong accent-terracotta-cta"
              {...register("isDefault")}
            />
            <span>Đặt làm địa chỉ nhận phim và máy ảnh mặc định</span>
          </label>
        </form>
      </Modal>
    </section>
  );
};
