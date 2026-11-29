import React, { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, Film, Palette, Plus, Sparkles } from "lucide-react";
import { parseApiError } from "@/shared/api/handleApiError";
import { queryKeys } from "@/shared/api/queryKeys";
import { Button } from "@/shared/components/ui/Button";
import { Input } from "@/shared/components/ui/Input";
import { useAuthStore } from "@/shared/stores/useAuthStore";
import { notifyError, notifySuccess } from "@/shared/stores/useToastStore";
import { cn } from "@/shared/utils/cn";
import { iamApi, mapProfileToAuthUser } from "../api/iamApi";
import type { StylePreferencesDto, UserProfileDto } from "../types";

const FORMAT_OPTIONS = [
  { value: "FMT_135", label: "Phim 35mm" },
  { value: "FMT_120", label: "Khổ trung 120" },
  { value: "HALF_FRAME", label: "Nửa khung 35mm" },
  { value: "FMT_SHEET", label: "Phim tấm khổ lớn" },
];

const PROCESS_OPTIONS = [
  { value: "C41", label: "Phim màu C-41" },
  { value: "ECN2", label: "Điện ảnh ECN-2" },
  { value: "BW", label: "Đen trắng thủ công" },
  { value: "E6", label: "Phim dương bản E-6" },
];

const TONE_OPTIONS = [
  { value: "WARM_PASTEL", label: "Ấm áp, dịu mắt" },
  { value: "VINTAGE_GREEN", label: "Hoài cổ ánh xanh" },
  { value: "VIVID_SATURATED", label: "Rực rỡ sắc nét" },
  { value: "CINEMATIC_TUNGSTEN", label: "Ánh đèn điện ảnh" },
  { value: "FINE_GRAIN_BW", label: "Đen trắng hạt mịn" },
];

const PRESET_CAMERAS = [
  "Nikon FM2",
  "Canon AE-1",
  "Olympus Mju II",
  "Pentax K1000",
  "Contax T2",
  "Leica M6",
  "Hasselblad 500C/M",
];

const SHOOTING_LEVELS = [
  { value: "BEGINNER", label: "Mới làm quen phim" },
  { value: "WEEKEND_HOBBYIST", label: "Chụp dạo cuối tuần" },
  { value: "DEDICATED_SHOOTER", label: "Gắn bó lâu năm" },
];

function toggleValue(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export interface FilmTasteSectionProps {
  profile: UserProfileDto;
}

export const FilmTasteSection: React.FC<FilmTasteSectionProps> = ({ profile }) => {
  const queryClient = useQueryClient();
  const updateUser = useAuthStore((s) => s.updateUser);

  const [formats, setFormats] = useState<string[]>(
    profile.stylePreferences?.favoriteFormats || ["FMT_135"]
  );
  const [processes, setProcesses] = useState<string[]>(
    profile.stylePreferences?.favoriteProcesses || ["C41"]
  );
  const [colorTones, setColorTones] = useState<string[]>(
    profile.stylePreferences?.preferredColorTones || ["WARM_PASTEL"]
  );
  const [cameras, setCameras] = useState<string[]>(
    profile.stylePreferences?.favoriteCameras || []
  );
  const [shootingLevel, setShootingLevel] = useState<string>(
    profile.stylePreferences?.shootingLevel || "WEEKEND_HOBBYIST"
  );
  const [customCamera, setCustomCamera] = useState("");

  useEffect(() => {
    const prefs = profile.stylePreferences;
    if (!prefs) return;
    setFormats(prefs.favoriteFormats || []);
    setProcesses(prefs.favoriteProcesses || []);
    setColorTones(prefs.preferredColorTones || []);
    setCameras(prefs.favoriteCameras || []);
    if (prefs.shootingLevel) {
      setShootingLevel(prefs.shootingLevel);
    }
  }, [profile.stylePreferences]);

  const mutation = useMutation({
    mutationFn: () => {
      if (!profile.phoneNumber) {
        throw new Error(
          "Vui lòng bổ sung số điện thoại ở mục Thông tin cá nhân trước khi lưu gu chụp phim."
        );
      }
      const nextPreferences: StylePreferencesDto = {
        favoriteFormats: formats,
        favoriteProcesses: processes,
        preferredColorTones: colorTones,
        favoriteCameras: cameras,
        shootingLevel,
      };
      return iamApi.updateMyProfile({
        fullName: profile.fullName,
        phoneNumber: profile.phoneNumber,
        stylePreferences: nextPreferences,
      });
    },
    onSuccess: (updated) => {
      updateUser(mapProfileToAuthUser(updated));
      queryClient.setQueryData(queryKeys.iam.me(), updated);
      notifySuccess("Đã lưu gu chụp phim", "Trợ lý AI và danh sách Phòng Lab sẽ ưu tiên gợi ý hợp gu bạn.");
    },
    onError: (err) => {
      notifyError("Chưa lưu được sở thích", parseApiError(err));
    },
  });

  const handleAddCustomCamera = () => {
    const trimmed = customCamera.trim();
    if (!trimmed) return;
    if (!cameras.includes(trimmed)) {
      setCameras((prev) => [...prev, trimmed]);
    }
    setCustomCamera("");
  };

  const mergedCameraOptions = Array.from(new Set([...PRESET_CAMERAS, ...cameras]));

  return (
    <section className="bg-canvas border border-border rounded-[var(--radius-card)] p-6 sm:p-8 shadow-[var(--shadow-editorial-card)] space-y-7">
      <div className="space-y-1">
        <div className="inline-flex items-center gap-1.5 text-xs font-medium text-terracotta-cta">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Cá nhân hóa trải nghiệm</span>
        </div>
        <h2 className="text-xl font-semibold font-serif text-ink">Gu chụp phim của bạn</h2>
        <p className="text-sm text-ink-secondary">
          Chia sẻ dòng phim, tông màu và chiếc máy bạn đang gắn bó để nhận gợi ý cuộn phim và
          phòng Lab phù hợp nhất.
        </p>
      </div>

      {/* Khổ phim */}
      <div className="space-y-2.5">
        <p className="text-xs font-medium text-ink-secondary flex items-center gap-1.5">
          <Film className="w-3.5 h-3.5 text-terracotta" />
          <span>Khổ phim thường chụp</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {FORMAT_OPTIONS.map((opt) => {
            const active = formats.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFormats((prev) => toggleValue(prev, opt.value))}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-sm transition-colors border cursor-pointer",
                  active
                    ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta font-medium"
                    : "bg-pill border-border text-ink-secondary hover:text-ink"
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quy trình hóa chất */}
      <div className="space-y-2.5">
        <p className="text-xs font-medium text-ink-secondary">Quy trình tráng hay dùng</p>
        <div className="flex flex-wrap gap-2">
          {PROCESS_OPTIONS.map((opt) => {
            const active = processes.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setProcesses((prev) => toggleValue(prev, opt.value))}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-sm transition-colors border cursor-pointer",
                  active
                    ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta font-medium"
                    : "bg-pill border-border text-ink-secondary hover:text-ink"
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tông màu */}
      <div className="space-y-2.5">
        <p className="text-xs font-medium text-ink-secondary flex items-center gap-1.5">
          <Palette className="w-3.5 h-3.5 text-terracotta" />
          <span>Tông màu ảnh yêu thích</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {TONE_OPTIONS.map((opt) => {
            const active = colorTones.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setColorTones((prev) => toggleValue(prev, opt.value))}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-sm transition-colors border cursor-pointer",
                  active
                    ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta font-medium"
                    : "bg-pill border-border text-ink-secondary hover:text-ink"
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Dòng máy gắn bó */}
      <div className="space-y-3">
        <p className="text-xs font-medium text-ink-secondary flex items-center gap-1.5">
          <Camera className="w-3.5 h-3.5 text-terracotta" />
          <span>Máy ảnh đang sử dụng</span>
        </p>
        <div className="flex flex-wrap gap-2">
          {mergedCameraOptions.map((cam) => {
            const active = cameras.includes(cam);
            return (
              <button
                key={cam}
                type="button"
                onClick={() => setCameras((prev) => toggleValue(prev, cam))}
                className={cn(
                  "px-3.5 py-1.5 rounded-full text-sm transition-colors border cursor-pointer",
                  active
                    ? "bg-terracotta-subtle border-terracotta/40 text-terracotta-cta font-medium"
                    : "bg-pill border-border text-ink-secondary hover:text-ink"
                )}
              >
                {cam}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 max-w-sm pt-1">
          <Input
            placeholder="Thêm máy khác (ví dụ: Rollei 35)..."
            value={customCamera}
            onChange={(e) => setCustomCamera(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddCustomCamera();
              }
            }}
          />
          <Button
            type="button"
            variant="secondary"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={handleAddCustomCamera}
          >
            Thêm
          </Button>
        </div>
      </div>

      {/* Nhịp độ chụp */}
      <div className="space-y-2.5">
        <p className="text-xs font-medium text-ink-secondary">Nhịp độ chụp ảnh phim</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {SHOOTING_LEVELS.map((lvl) => {
            const active = shootingLevel === lvl.value;
            return (
              <button
                key={lvl.value}
                type="button"
                onClick={() => setShootingLevel(lvl.value)}
                className={cn(
                  "px-4 py-3 rounded-[var(--radius-control)] text-sm text-left border transition-all cursor-pointer",
                  active
                    ? "bg-terracotta-subtle border-terracotta/45 text-terracotta-cta font-medium"
                    : "bg-surface border-border text-ink-secondary hover:text-ink"
                )}
              >
                {lvl.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex justify-end pt-2 border-t border-border">
        <Button
          type="button"
          variant="primary"
          isLoading={mutation.isPending}
          onClick={() => mutation.mutate()}
        >
          Lưu gu chụp phim
        </Button>
      </div>
    </section>
  );
};
