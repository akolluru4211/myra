"use client";

import React, { useMemo } from "react";
import QRCode from "qrcode";

interface QrCodeViewProps {
  value: string;
  size?: number;
  fgColor?: string;
  bgColor?: string;
  className?: string;
  includeMargin?: boolean;
}

/**
 * Standard ISO-18004 QR code SVG renderer backed by `qrcode`.
 * Ensures reliable decoding across mobile cameras and jsQR.
 */
export function QrCodeView({
  value,
  size = 140,
  fgColor = "#000000",
  bgColor = "#FFFFFF",
  className = "",
  includeMargin = true,
}: QrCodeViewProps) {
  const { modules, moduleCount } = useMemo(() => {
    const safeValue = value?.trim() || "https://edworld.co.in";
    const qr = QRCode.create(safeValue, { errorCorrectionLevel: "M" });
    const count = qr.modules.size;
    const grid: boolean[][] = [];
    for (let r = 0; r < count; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < count; c++) {
        row.push(Boolean(qr.modules.get(r, c)));
      }
      grid.push(row);
    }
    return { modules: grid, moduleCount: count };
  }, [value]);

  const margin = includeMargin ? 4 : 0;
  const totalCount = moduleCount + margin * 2;

  return (
    <svg
      viewBox={`0 0 ${totalCount} ${totalCount}`}
      width={size}
      height={size}
      className={`shrink-0 ${className}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`QR Code for ${value}`}
    >
      <rect width={totalCount} height={totalCount} fill={bgColor} />
      {modules.map((row, r) =>
        row.map((cell, c) => {
          if (!cell) return null;
          return (
            <rect
              key={`${r}-${c}`}
              x={c + margin}
              y={r + margin}
              width={1}
              height={1}
              fill={fgColor}
            />
          );
        })
      )}
    </svg>
  );
}
