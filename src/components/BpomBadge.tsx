"use client";

import React from "react";

interface BpomBadgeProps {
  golongan: string;
  compact?: boolean;
}

/**
 * Penanda resmi BPOM RI:
 * - Obat Bebas: lingkaran hijau tepi hitam
 * - Obat Bebas Terbatas: lingkaran biru tepi hitam
 * - Obat Keras: lingkaran merah tepi hitam dengan huruf K hitam di tengah
 */
export function BpomBadge({ golongan, compact = false }: BpomBadgeProps) {
  const isKeras = golongan === "keras";
  const isTerbatas = golongan === "bebas_terbatas";

  const label = isKeras
    ? "Perlu resep"
    : isTerbatas
      ? "Bebas terbatas"
      : "Obat bebas";

  const pillClasses = isKeras
    ? "bg-[#FEE2E2] text-[#B91C1C]"
    : isTerbatas
      ? "bg-[#DBEAFE] text-[#1D4ED8]"
      : "bg-[#DCFCE7] text-[#15803D]";

  const fill = isKeras ? "#EF4444" : isTerbatas ? "#2563EB" : "#22C55E";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold ${
        compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs"
      } ${pillClasses}`}
    >
      <svg
        width={compact ? 14 : 16}
        height={compact ? 14 : 16}
        viewBox="0 0 20 20"
        aria-hidden="true"
        className="shrink-0"
      >
        <circle cx="10" cy="10" r="8.5" fill={fill} stroke="#1F2421" strokeWidth="1.8" />
        {isKeras && (
          <text
            x="10"
            y="14"
            textAnchor="middle"
            fontSize="11"
            fontWeight="800"
            fill="#1F2421"
            fontFamily="sans-serif"
          >
            K
          </text>
        )}
      </svg>
      <span>{label}</span>
    </span>
  );
}
