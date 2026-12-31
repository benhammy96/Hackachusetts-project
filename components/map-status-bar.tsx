"use client";

import { Crosshair, MapPin } from "lucide-react";
import { useAtlas } from "./atlas-provider";
import { fmtScore, titleCase } from "@/lib/format";
import type { HexRecord } from "@/lib/types";

export type MapViewMode = "2d" | "3d" | "3d-offline";

export function MapStatusBar({
  mode,
  cursor,
  hoverHex,
  zoom,
  pitch,
  bearing,
  onOpenSources,
}: {
  mode: MapViewMode;
  cursor: { lat: number; lng: number } | null;
  hoverHex: HexRecord | null;
  zoom: number;
  pitch: number;
  bearing: number;
  onOpenSources?: () => void;
}) {
  const { scoreFor } = useAtlas();
  const result = hoverHex ? scoreFor(hoverHex) : null;
  return (
    <div
      role="status"
      aria-live="off"
      aria-label="Map status"
      className="flex h-9 shrink-0 items-center gap-3 border-t border-line bg-panel px-4 text-xs text-muted lg:h-7 lg:px-(--ui-pad) lg:text-(length:--ui-meta)"
    >
      {hoverHex && result ? (
        <>
          <Crosshair size={14} className="shrink-0 text-accent" />
          <span className="truncate">{titleCase(hoverHex.town)}</span>
          <span
            className="shrink-0 font-medium"
            style={{ color: result.band.color }}
          >
            {result.excluded ? "Fatal flaw" : `${fmtScore(result.score)} / 10`}
          </span>
        </>
      ) : (
        <>
          <MapPin size={14} className="shrink-0 text-accent" />
          <span className="truncate">
            {mode === "3d-offline" ? (
              "Offline basemap"
            ) : cursor ? (
              "Outside screening grid"
            ) : (
              <>
                <span className="hidden lg:inline">
                  Select a cell to inspect its score
                </span>
                <span className="lg:hidden">Tap a site to see its score</span>
              </>
            )}
          </span>
        </>
      )}
      <div className="num ml-auto flex shrink-0 items-center gap-3 text-[11px] text-subtle">
        {cursor && (
          <span className="hidden lg:inline">
            {cursor.lat.toFixed(4)}°, {cursor.lng.toFixed(4)}°
          </span>
        )}
        <span>Zoom {zoom.toFixed(1)}</span>
        {mode !== "2d" && (
          <span className="hidden lg:inline">
            Pitch {Math.round(pitch)}° · Bearing{" "}
            {Math.round((bearing + 360) % 360)}°
          </span>
        )}
        {onOpenSources && (
          <button
            type="button"
            onClick={onOpenSources}
            aria-label="Sources"
            title="Data sources"
            className="font-sans text-[11px] text-muted transition-colors hover:text-fg"
          >
            Sources
          </button>
        )}
      </div>
    </div>
  );
}
