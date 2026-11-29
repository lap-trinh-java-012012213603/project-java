import React, { useEffect, useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ImagePlus, Loader2, Trash2, UploadCloud } from "lucide-react";
import { parseApiError } from "@/shared/api/handleApiError";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { Modal } from "@/shared/components/ui/Modal";
import { Select } from "@/shared/components/ui/Select";
import { Textarea } from "@/shared/components/ui/Textarea";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { uploadFileToPresignedUrl } from "@/shared/utils/presignedUpload";
import { VN_PROVINCES } from "@/shared/utils/vnLocations";
import { marketplaceApi } from "../api/marketplaceApi";
import type { ListingDetail } from "../types";

export interface CreateListingModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialListing?: ListingDetail | null;
  onSuccess?: (listingId: string) => void;
}

interface UploadedPhotoItem {
  previewUrl: string;
  objectKey: string;
}

const CATEGORY_OPTIONS = [
  { value: "CAMERA_BODY", label: "Thân máy phim" },
  { value: "LENS", label: "Ống kính rời" },
  { value: "FILM_ROLL", label: "Cuộn phim lẻ" },
  { value: "FLASH_ACCESSORY", label: "Đèn Flash & Phụ kiện" },
  { value: "DARKROOM_GEAR", label: "Thiết bị buồng tối" },
];

const CONDITION_OPTIONS = [
  { value: "MINT", label: "Sưu tầm như mới (99%)" },
  { value: "NEAR_MINT", label: "Rất đẹp (97–98%)" },
  { value: "EXCELLENT", label: "Ngoại hình đẹp (93–95%)" },
  { value: "USER_GOOD", label: "Hoạt động tốt, trầy nhẹ" },
  { value: "FOR_PARTS", label: "Lấy linh kiện / Trưng bày" },
];

export const CreateListingModal: React.FC<CreateListingModalProps> = ({
  isOpen,
  onClose,
  initialListing,
  onSuccess,
}) => {
  const isEditMode = Boolean(initialListing);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("CAMERA_BODY");
  const [brand, setBrand] = useState("");
  const [modelName, setModelName] = useState("");
  const [conditionGrade, setConditionGrade] = useState("EXCELLENT");
  const [priceVnd, setPriceVnd] = useState("");
  const [provinceCode, setProvinceCode] = useState("79");
  const [districtCode, setDistrictCode] = useState("760");
  const [allowPriceOffer, setAllowPriceOffer] = useState(true);
  const [allowSwap, setAllowSwap] = useState(false);
  const [preferredSwapItems, setPreferredSwapItems] = useState("");
  const [description, setDescription] = useState("");

  // Mechanical inspection specs
  const [shutterSpeedAccuracy, setShutterSpeedAccuracy] = useState("");
  const [lightMeterStatus, setLightMeterStatus] = useState("");
  const [opticsCondition, setOpticsCondition] = useState("");
  const [lightSealCondition, setLightSealCondition] = useState("");
  const [mountType, setMountType] = useState("");

  const [photos, setPhotos] = useState<UploadedPhotoItem[]>([]);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormError(null);
    if (initialListing) {
      setTitle(initialListing.title || "");
      setCategory(initialListing.category || "CAMERA_BODY");
      setBrand(initialListing.brand || "");
      setModelName(initialListing.modelName || "");
      setConditionGrade(initialListing.conditionGrade || "EXCELLENT");
      setPriceVnd(initialListing.priceVnd ? String(initialListing.priceVnd) : "");
      setProvinceCode(initialListing.provinceCode || "79");
      setDistrictCode(initialListing.districtCode || "760");
      setAllowPriceOffer(Boolean(initialListing.allowPriceOffer));
      setAllowSwap(Boolean(initialListing.allowSwap));
      setPreferredSwapItems(initialListing.preferredSwapItems || "");
      setDescription(initialListing.description || "");
      setShutterSpeedAccuracy(
        String(initialListing.technicalSpecs?.shutterSpeedAccuracy || "")
      );
      setLightMeterStatus(String(initialListing.technicalSpecs?.lightMeterStatus || ""));
      setOpticsCondition(String(initialListing.technicalSpecs?.opticsCondition || ""));
      setLightSealCondition(
        String(initialListing.technicalSpecs?.lightSealCondition || "")
      );
      setMountType(String(initialListing.technicalSpecs?.mountType || ""));
      setPhotos(
        (initialListing.images || []).map((img) => ({
          previewUrl: img.imageUrl,
          objectKey: img.s3Key || img.imageUrl,
        }))
      );
    } else {
      setTitle("");
      setCategory("CAMERA_BODY");
      setBrand("");
      setModelName("");
      setConditionGrade("EXCELLENT");
      setPriceVnd("");
      setProvinceCode("79");
      setDistrictCode("760");
      setAllowPriceOffer(true);
      setAllowSwap(false);
      setPreferredSwapItems("");
      setDescription("");
      setShutterSpeedAccuracy("");
      setLightMeterStatus("");
      setOpticsCondition("");
      setLightSealCondition("");
      setMountType("");
      setPhotos([]);
    }
  }, [isOpen, initialListing]);

  const provinceOptions = useMemo(
    () => VN_PROVINCES.map((p) => ({ value: p.code, label: p.name })),
    []
  );

  const districtOptions = useMemo(() => {
    const prov = VN_PROVINCES.find((p) => p.code === provinceCode);
    return (prov?.districts || []).map((d) => ({ value: d.code, label: d.name }));
  }, [provinceCode]);

  const handleProvinceChange = (nextProvince: string) => {
    setProvinceCode(nextProvince);
    const prov = VN_PROVINCES.find((p) => p.code === nextProvince);
    setDistrictCode(prov?.districts[0]?.code || "");
  };

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files || []);
    e.target.value = "";
    if (fileList.length === 0) return;

    const remainingSlots = 10 - photos.length;
    const filesToUpload = fileList.slice(0, Math.max(0, remainingSlots));
    if (filesToUpload.length === 0) {
      notifyError("Tối đa 10 ảnh thiết bị cho mỗi tin đăng");
      return;
    }

    setUploadingCount((c) => c + filesToUpload.length);
    for (const file of filesToUpload) {
      try {
        const presigned = await marketplaceApi.presignListingImage({
          fileName: file.name,
          contentType: file.type || "image/jpeg",
          fileSizeBytes: Math.max(1, file.size),
        });
        await uploadFileToPresignedUrl(presigned.uploadPutUrl, file);
        setPhotos((prev) => [
          ...prev,
          {
            previewUrl: presigned.publicPreviewUrl || URL.createObjectURL(file),
            objectKey: presigned.objectKey,
          },
        ]);
      } catch (err) {
        notifyError(`Không thể tải ảnh ${file.name}`, parseApiError(err));
      } finally {
        setUploadingCount((c) => Math.max(0, c - 1));
      }
    }
  };

  const submitMutation = useMutation({
    mutationFn: async () => {
      const numericPrice = Number(priceVnd);
      const payloadCommon = {
        title: title.trim(),
        description: description.trim(),
        category,
        brand: brand.trim(),
        modelName: modelName.trim(),
        conditionGrade,
        technicalSpecs: {
          shutterSpeedAccuracy: shutterSpeedAccuracy.trim() || undefined,
          lightMeterStatus: lightMeterStatus.trim() || undefined,
          opticsCondition: opticsCondition.trim() || undefined,
          lightSealCondition: lightSealCondition.trim() || undefined,
          mountType: mountType.trim() || undefined,
        },
        priceVnd: numericPrice,
        allowPriceOffer,
        allowSwap,
        preferredSwapItems: allowSwap ? preferredSwapItems.trim() || undefined : undefined,
        provinceCode,
        districtCode,
        imageS3Keys: photos.map((p) => p.objectKey),
      };

      if (initialListing) {
        return marketplaceApi.updateListing(initialListing.id, {
          ...payloadCommon,
          status: initialListing.status || "PUBLISHED",
          version: initialListing.version ?? 0,
        });
      }
      return marketplaceApi.createListing({
        ...payloadCommon,
        publishImmediately: true,
      });
    },
    onSuccess: (res) => {
      notifySuccess(
        isEditMode ? "Đã cập nhật tin đăng thiết bị" : "Đăng tin thiết bị thành công"
      );
      onClose();
      onSuccess?.(res.id);
    },
    onError: (err) => {
      setFormError(parseApiError(err));
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (title.trim().length < 10) {
      setFormError("Tiêu đề tin đăng cần từ 10 ký tự trở lên để người mua dễ nhận biết.");
      return;
    }
    if (description.trim().length < 30) {
      setFormError("Mô tả chi tiết cần tối thiểu 30 ký tự.");
      return;
    }
    if (!brand.trim() || !modelName.trim()) {
      setFormError("Vui lòng nhập đầy đủ thương hiệu và tên dòng máy.");
      return;
    }
    const price = Number(priceVnd);
    if (!Number.isFinite(price) || price < 10000) {
      setFormError("Giá bán tối thiểu là 10.000 ₫.");
      return;
    }
    if (photos.length === 0) {
      setFormError("Vui lòng tải lên ít nhất 1 ảnh thực tế của thiết bị.");
      return;
    }

    submitMutation.mutate();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEditMode ? "Chỉnh sửa tin đăng thiết bị" : "Đăng bán / Giao lưu thiết bị"}
      description="Ảnh thật và tình trạng cơ tốc minh bạch giúp bạn chốt giao dịch nhanh hơn qua cơ chế bảo vệ 72 giờ."
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5 max-h-[75vh] overflow-y-auto pr-1">
        {formError && (
          <div className="rounded-xl bg-brick-bg border border-brick-text/30 px-4 py-3 text-xs sm:text-sm text-brick-text">
            {formError}
          </div>
        )}

        {/* Photos Presigned Uploader */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">
              Ảnh thực tế thiết bị ({photos.length}/10) *
            </span>
            {uploadingCount > 0 && (
              <span className="inline-flex items-center gap-1 text-xs text-terracotta-cta">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Đang tải {uploadingCount} ảnh...
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
            {photos.map((photo, idx) => (
              <div
                key={`${photo.objectKey}-${idx}`}
                className="relative aspect-square rounded-xl overflow-hidden border border-border bg-surface group"
              >
                <img
                  src={photo.previewUrl}
                  alt={`Ảnh thiết bị ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  aria-label={`Xóa ảnh ${idx + 1}`}
                  onClick={() =>
                    setPhotos((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                  }
                  className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center opacity-90 hover:bg-brick-text transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}

            {photos.length < 10 && (
              <label className="aspect-square rounded-xl border border-dashed border-border-strong bg-surface hover:border-terracotta hover:bg-terracotta-subtle/30 transition-colors flex flex-col items-center justify-center gap-1.5 text-center p-2 cursor-pointer">
                <UploadCloud className="w-5 h-5 text-terracotta-cta" />
                <span className="text-[11px] font-medium text-ink-secondary">
                  Thêm ảnh
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleFilesSelected}
                />
              </label>
            )}
          </div>
        </div>

        {/* Basic Info */}
        <Input
          label="Tiêu đề tin đăng"
          required
          placeholder="Ví dụ: Nikon FM2n Chrome kèm ống kính 50mm f/1.4 AI-S"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Select
            label="Danh mục"
            required
            options={CATEGORY_OPTIONS}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
          <Input
            label="Thương hiệu"
            required
            placeholder="Nikon, Leica, Canon..."
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
          />
          <Input
            label="Tên dòng máy"
            required
            placeholder="FM2n, M6 TTL..."
            value={modelName}
            onChange={(e) => setModelName(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Đánh giá ngoại hình"
            required
            options={CONDITION_OPTIONS}
            value={conditionGrade}
            onChange={(e) => setConditionGrade(e.target.value)}
          />
          <Input
            label="Giá mong muốn (VNĐ)"
            type="number"
            required
            min={10000}
            step={50000}
            placeholder="8900000"
            value={priceVnd}
            onChange={(e) => setPriceVnd(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select
            label="Tỉnh / Thành phố"
            required
            options={provinceOptions}
            value={provinceCode}
            onChange={(e) => handleProvinceChange(e.target.value)}
          />
          <Select
            label="Quận / Huyện"
            required
            options={districtOptions}
            value={districtCode}
            onChange={(e) => setDistrictCode(e.target.value)}
          />
        </div>

        {/* Mechanical Inspection Fields */}
        <div className="rounded-[var(--radius-card)] bg-surface border border-border p-4 space-y-3">
          <p className="text-xs font-semibold text-ink">
            Kiểm tra cơ học &amp; Tình trạng kỹ thuật (hiển thị bảng 2 cột dễ đọc)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Tốc độ màn trập (Cơ tốc)"
              placeholder="Ví dụ: Chuẩn từ 1s – 1/4000s"
              value={shutterSpeedAccuracy}
              onChange={(e) => setShutterSpeedAccuracy(e.target.value)}
            />
            <Input
              label="Hệ thống đo sáng"
              placeholder="Ví dụ: Hoạt động chuẩn, đèn LED rõ"
              value={lightMeterStatus}
              onChange={(e) => setLightMeterStatus(e.target.value)}
            />
            <Input
              label="Kính &amp; Buồng ngắm"
              placeholder="Ví dụ: Trong sạch, không mốc rễ"
              value={opticsCondition}
              onChange={(e) => setOpticsCondition(e.target.value)}
            />
            <Input
              label="Mút chắn sáng"
              placeholder="Ví dụ: Mới thay, không lọt sáng"
              value={lightSealCondition}
              onChange={(e) => setLightSealCondition(e.target.value)}
            />
          </div>
          <Input
            label="Ngàm ống kính / Phiên bản"
            placeholder="Ví dụ: Ngàm Nikon F"
            value={mountType}
            onChange={(e) => setMountType(e.target.value)}
          />
        </div>

        {/* Negotiation & Swap Toggles */}
        <div className="rounded-[var(--radius-card)] bg-surface border border-border p-4 space-y-3">
          <div className="flex flex-wrap gap-6 text-sm text-ink">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={allowPriceOffer}
                onChange={(e) => setAllowPriceOffer(e.target.checked)}
                className="accent-terracotta-cta w-4 h-4"
              />
              <span>Nhận đề nghị trả giá nhẹ</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={allowSwap}
                onChange={(e) => setAllowSwap(e.target.checked)}
                className="accent-terracotta-cta w-4 h-4"
              />
              <span>Nhận giao lưu / đổi máy khác</span>
            </label>
          </div>

          {allowSwap && (
            <Input
              label="Thiết bị bạn muốn giao lưu (tùy chọn)"
              placeholder="Ví dụ: Ưu tiên đổi Contax G1 hoặc ống kính 35mm f/2"
              value={preferredSwapItems}
              onChange={(e) => setPreferredSwapItems(e.target.value)}
            />
          )}
        </div>

        <Textarea
          label="Mô tả chi tiết tình trạng &amp; phụ kiện đi kèm"
          required
          rows={4}
          placeholder="Kể thêm lịch sử sử dụng, cuộn phim gần nhất đã chụp thử, phụ kiện tặng kèm..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-border">
          <Button type="button" variant="ghost" onClick={onClose}>
            Hủy
          </Button>
          <Button
            type="submit"
            isLoading={submitMutation.isPending}
            disabled={uploadingCount > 0}
            leftIcon={<ImagePlus className="w-4 h-4" />}
          >
            {isEditMode ? "Lưu thay đổi tin đăng" : "Đăng tin lên Chợ"}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
