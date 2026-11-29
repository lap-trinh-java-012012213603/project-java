import React, { useEffect, useRef } from "react";
import { MapPin } from "lucide-react";
import { cn } from "../../utils/cn";
import { formatVnd } from "../../utils/formatters";

export interface LightMapMarker {
  id: string;
  name: string;
  address: string;
  lat: number;
  lon: number;
  priceVnd?: number;
  slug: string;
}

export interface ClientLightMapProps {
  markers: LightMapMarker[];
  selectedId?: string | null;
  onSelectMarker?: (marker: LightMapMarker) => void;
  className?: string;
}

export const ClientLightMap: React.FC<ClientLightMapProps> = ({
  markers,
  selectedId,
  onSelectMarker,
  className,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const layerGroupRef = useRef<import("leaflet").LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectMarker);
  onSelectRef.current = onSelectMarker;

  useEffect(() => {
    if (typeof window === "undefined" || !containerRef.current) return;

    let isCancelled = false;

    const initAndSyncMap = async () => {
      const leafletMod = await import("leaflet");
      const L = leafletMod.default ?? leafletMod;
      if (isCancelled || !containerRef.current) return;

      if (!mapRef.current) {
        const defaultLat = markers[0]?.lat ?? 10.7769;
        const defaultLon = markers[0]?.lon ?? 106.7009;
        const map = L.map(containerRef.current, {
          center: [defaultLat, defaultLon],
          zoom: 12,
          zoomControl: false,
        });

        L.control.zoom({ position: "topright" }).addTo(map);

        const mapTilerKey = import.meta.env.VITE_MAPTILER_API_KEY?.trim();
        if (mapTilerKey) {
          L.tileLayer(
            `https://api.maptiler.com/maps/basic-v2-light/256/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(
              mapTilerKey
            )}`,
            {
              attribution:
                '&copy; <a href="https://www.maptiler.com/copyright/" target="_blank" rel="noreferrer">MapTiler</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
              maxZoom: 20,
            }
          ).addTo(map);
        } else {
          L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
            attribution: "&copy; OpenStreetMap contributors",
            maxZoom: 19,
          }).addTo(map);
        }

        mapRef.current = map;
        layerGroupRef.current = L.layerGroup().addTo(map);
      }

      const map = mapRef.current;
      const layerGroup = layerGroupRef.current;
      if (!map || !layerGroup) return;

      layerGroup.clearLayers();

      const validMarkers = markers.filter(
        (m) => Number.isFinite(m.lat) && Number.isFinite(m.lon)
      );

      validMarkers.forEach((item) => {
        const isSelected = item.id === selectedId;
        const priceLabel = item.priceVnd ? formatVnd(item.priceVnd) : "Lab";

        const icon = L.divIcon({
          className: "analoghub-price-pin",
          html: `<div style="display:inline-flex;align-items:center;gap:4px;padding:4px 10px;border-radius:9999px;font-family:Inter,sans-serif;font-size:12px;font-weight:600;white-space:nowrap;box-shadow:0 3px 10px rgba(25,25,25,0.16);border:1.5px solid ${
            isSelected ? "#191919" : "#ffffff"
          };background:${isSelected ? "#191919" : "#C6613F"};color:#ffffff;transform:translate(-50%,-50%);">${priceLabel}</div>`,
          iconSize: [0, 0],
        });

        const marker = L.marker([item.lat, item.lon], { icon });
        marker.on("click", () => {
          onSelectRef.current?.(item);
        });
        marker.bindTooltip(item.name, { direction: "top", offset: [0, -14] });
        marker.addTo(layerGroup);
      });

      if (validMarkers.length > 0) {
        const selectedItem = validMarkers.find((m) => m.id === selectedId);
        if (selectedItem) {
          map.setView([selectedItem.lat, selectedItem.lon], 13, { animate: true });
        } else if (validMarkers.length === 1) {
          map.setView([validMarkers[0].lat, validMarkers[0].lon], 13);
        } else {
          const bounds = L.latLngBounds(validMarkers.map((m) => [m.lat, m.lon]));
          map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
        }
      }
    };

    void initAndSyncMap();

    return () => {
      isCancelled = true;
    };
  }, [markers, selectedId]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  return (
    <div
      className={cn(
        "relative w-full h-[460px] rounded-[var(--radius-card)] overflow-hidden border border-border bg-surface shadow-[var(--shadow-editorial-sm)]",
        className
      )}
    >
      <div ref={containerRef} className="w-full h-full z-0" />
      <div className="pointer-events-none absolute top-3 left-3 z-[400] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-canvas/95 border border-border text-xs font-medium text-ink shadow-[var(--shadow-editorial-sm)]">
        <MapPin className="w-3.5 h-3.5 text-terracotta-cta" />
        <span>Bản đồ Phòng Lab</span>
      </div>
    </div>
  );
};
