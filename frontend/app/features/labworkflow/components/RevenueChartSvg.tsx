import React from "react";
import { formatVnd } from "@/shared/utils/formatters";
import type { LabDailyRevenuePoint } from "../types";

export interface RevenueChartSvgProps {
  points: LabDailyRevenuePoint[];
}

/**
 * Biểu đồ SVG thuần 7 ngày (an toàn 100% SSR, nhẹ bundle):
 * - Cột màu Sage biểu diễn sản lượng cuộn phim mỗi ngày.
 * - Đường gấp khúc & chấm Terracotta biểu diễn doanh thu mỗi ngày.
 */
export const RevenueChartSvg: React.FC<RevenueChartSvgProps> = ({ points }) => {
  const safePoints = points.length > 0 ? points : [];
  const width = 680;
  const height = 260;
  const padLeft = 56;
  const padRight = 44;
  const padTop = 24;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxRevenue = Math.max(1_000_000, ...safePoints.map((p) => p.revenueVnd));
  const maxRolls = Math.max(10, ...safePoints.map((p) => p.rollsProcessed));
  const stepX = safePoints.length > 0 ? plotW / safePoints.length : plotW;
  const barWidth = Math.min(36, Math.max(18, stepX * 0.44));

  const coords = safePoints.map((point, idx) => {
    const centerX = padLeft + stepX * idx + stepX / 2;
    const barH = (point.rollsProcessed / maxRolls) * (plotH * 0.88);
    const barY = padTop + plotH - barH;
    const lineY = padTop + plotH - (point.revenueVnd / maxRevenue) * (plotH * 0.92);
    return {
      point,
      centerX,
      barX: centerX - barWidth / 2,
      barY,
      barH,
      lineY,
    };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.centerX.toFixed(1)} ${c.lineY.toFixed(1)}`)
    .join(" ");

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-[#7FA68A]" />
            <span>Sản lượng cuộn phim</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-1 rounded-full bg-[#C6613F]" />
            <span>Doanh thu ngày (VNĐ)</span>
          </span>
        </div>
        <span className="text-[11px] text-ink-muted">7 ngày gần nhất</span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          role="img"
          aria-label="Biểu đồ sản lượng cuộn phim và doanh thu 7 ngày"
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[520px] h-auto"
        >
          {/* Horizontal grid lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const y = padTop + plotH * (1 - ratio);
            const revLabel = `${Math.round((maxRevenue * ratio) / 1_000_000 * 10) / 10}tr`;
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#EAEAEA"
                  strokeDasharray="4 4"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="10"
                  fill="#8A8A8A"
                >
                  {revLabel}
                </text>
              </g>
            );
          })}

          {/* Sage Bars: Rolls Processed */}
          {coords.map((c) => (
            <g key={`bar-${c.point.dateLabel}`}>
              <rect
                x={c.barX}
                y={c.barY}
                width={barWidth}
                height={Math.max(2, c.barH)}
                rx={6}
                fill="#DCEAE0"
                stroke="#7FA68A"
                strokeWidth="1"
              >
                <title>
                  {`${c.point.dateLabel}: ${c.point.rollsProcessed} cuộn · ${formatVnd(c.point.revenueVnd)}`}
                </title>
              </rect>
              <text
                x={c.centerX}
                y={c.barY - 5}
                textAnchor="middle"
                fontSize="10"
                fill="#4D6B57"
                fontWeight="600"
              >
                {c.point.rollsProcessed}c
              </text>
              <text
                x={c.centerX}
                y={height - 14}
                textAnchor="middle"
                fontSize="11"
                fill="#5C5C5C"
                fontWeight="500"
              >
                {c.point.dateLabel}
              </text>
            </g>
          ))}

          {/* Terracotta Line: Revenue */}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="#C6613F"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {coords.map((c) => (
            <circle
              key={`dot-${c.point.dateLabel}`}
              cx={c.centerX}
              cy={c.lineY}
              r="4.5"
              fill="#FFFFFF"
              stroke="#C6613F"
              strokeWidth="2.5"
            >
              <title>{`${c.point.dateLabel}: ${formatVnd(c.point.revenueVnd)}`}</title>
            </circle>
          ))}
        </svg>
      </div>
    </div>
  );
};
