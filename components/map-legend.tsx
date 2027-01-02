"use client";

import * as React from "react";
import { AlertTriangle, ChevronDown, Layers, WifiOff } from "lucide-react";
import { useAtlas, type LayerToggles } from "./atlas-provider";
import { Disclosure } from "./ui/motion";
import { SegmentedControl, Toggle } from "./ui/primitives";
import { InfoDot } from "./ui/info";
import { BANDS, FATAL_BAND } from "@/lib/weights";

interface OverlayStatus {
  loading: boolean;
  error: string | null;
  data: unknown;
}

const OVERLAYS: {
  key: keyof LayerToggles;
  label: string;
  swatch: string;
  state?: keyof OverlayStateMap;
  note: string;
}[] = [
  {
    key: "transmission",
    label: "Transmission lines",
    swatch: "#7ac6e6",
    state: "transmission",
    note: "Mapped OpenStreetMap lines. Brighter, thicker lines represent higher voltages. Capacity is unverified.",
  },
  {
    key: "ej",
    label: "EJ block groups",
    swatch: "#E6B765",
    state: "ej",
    note: "MassGIS 2020 Environmental Justice Populations. The layer contains only designated EJ block groups.",
  },
  {
    key: "protected",
    label: "Protected open space",
    swatch: "#68C49A",
    state: "protected",
    note: "MassGIS Protected and Recreational OpenSpace, permanently protected or Article 97. Generalised for display; the per-cell exclusion uses full resolution.",
  },
  {
    key: "flood",
    label: "FEMA 1% floodplain",
    swatch: "#E27D77",
    state: "flood",
    note: "FEMA National Flood Hazard Layer special flood hazard areas. Generalised for display; a preliminary screen, not a flood determination.",
  },
];

interface OverlayStateMap {
  transmission: OverlayStatus;
  ej: OverlayStatus;
  protected: OverlayStatus;
  flood: OverlayStatus;
}

type MapView = "2d" | "3d";

export function MapLegend({
  basemapFailed,
  streetsFailed,
  overlayState,
}: {
  basemapFailed: boolean;
  streetsFailed: boolean;
  overlayState: OverlayStateMap;
}) {
  const { layers, setLayer } = useAtlas();
  // Closed by default: the map is the instrument, the layer list is a tool.
  const [open, setOpen] = React.useState(false);
  const [legendOpen, setLegendOpen] = React.useState(false);
  const controls = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open && !legendOpen) return;
    const close = () => {
      setOpen(false);
      setLegendOpen(false);
    };
    const outside = (e: PointerEvent) => {
      if (!controls.current?.contains(e.target as Node)) close();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, legendOpen]);
  const activeOverlays = OVERLAYS.filter((o) => layers[o.key]).length;

  return (
    <div ref={controls}>
      {(basemapFailed || streetsFailed) && (
        <div className="absolute left-3 top-[72px] z-10 flex max-w-[320px] flex-col gap-1.5">
          {basemapFailed && (
            <Notice>
              Part of the basemap geometry did not load. Scores are unaffected —
              they come from the grid file, not the basemap.
            </Notice>
          )}
          {streetsFailed && (
            <Notice>
              Street and building tiles could not load, so the 3D view is using
              the offline basemap. Scores are unaffected.
            </Notice>
          )}
        </div>
      )}

      {layers.hexes && (
        <div data-tour="suitability-legend" className="score-legend absolute left-(--ui-pad) z-10 max-h-[calc(100%-100px)] overflow-y-auto rounded-lg border border-line bg-panel/95 shadow-sm">
          <button
            type="button"
            className="block w-full p-3 text-left lg:p-2.5"
            aria-expanded={legendOpen}
            aria-label="Suitability legend"
            onClick={() => {
              setLegendOpen((v) => !v);
              setOpen(false);
            }}
          >
            <span className="flex items-center justify-between gap-4 text-xs font-medium">
              Site suitability
              <ChevronDown
                size={14}
                className={`transition-transform duration-180 ${legendOpen ? "" : "rotate-180"}`}
                aria-hidden
              />
            </span>
            {!legendOpen && (
              <>
                <span className="mt-2 flex w-44 gap-0.5 lg:mt-1.5 lg:w-36 overflow-hidden rounded-sm">
                  {[...BANDS].reverse().map((b) => (
                    <span
                      key={b.key}
                      className="h-2 lg:h-1.5"
                      style={{
                        background: b.color,
                        flex: b.key === "avoid" ? 2 : 1,
                      }}
                    />
                  ))}
                </span>
                <span className="mt-1 flex justify-between text-[11px] text-muted">
                  <span>0 · Low</span>
                  <span>High · 10</span>
                </span>
              </>
            )}
          </button>
          <Disclosure open={legendOpen}>
            <ul className="space-y-2 px-3 pb-3">
              {BANDS.map((b) => (
                <LegendRow
                  key={b.key}
                  color={b.color}
                  range={`${b.min.toFixed(1)}–${b.key === "strong" ? "10" : (Math.floor(b.max * 10) / 10).toFixed(1)}`}
                  label={b.label}
                />
              ))}
              <LegendRow
                color={FATAL_BAND.color}
                range="0"
                label="Excluded · fatal flaw"
              />
            </ul>
          </Disclosure>
        </div>
      )}

      {/* View switch and layer control */}
      <div data-tour="layer-controls" className="map-tools pointer-events-none absolute right-(--ui-pad) top-(--ui-pad) z-20 flex flex-col items-end gap-1.5">
        <div className="pointer-events-auto flex items-center gap-1.5">
          <SegmentedControl<MapView>
            label="Map view"
            value={layers.mode3d ? "3d" : "2d"}
            onChange={(v) => setLayer("mode3d", v === "3d")}
            className="h-10 bg-panel/95 lg:h-8 lg:p-0.5"
            options={[
              {
                value: "2d",
                label: "2D",
                hint: "Flat screening map, works offline",
              },
              {
                value: "3d",
                label: "3D",
                hint: "Streets, place names and 3D buildings from OpenStreetMap",
              },
            ]}
          />
          <button
            type="button"
            onClick={() => {
              setOpen((v) => !v);
              setLegendOpen(false);
            }}
            aria-expanded={open}
            aria-controls="map-layer-panel"
            className={`atlas-action inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-[13px] lg:h-8 lg:gap-1.5 lg:px-2 lg:text-(length:--ui-text) font-medium transition-colors duration-100 ${
              open
                ? "border-subtle bg-raised text-fg"
                : "border-line bg-panel/95 text-muted hover:border-subtle hover:text-fg"
            }`}
          >
            <Layers size={13} aria-hidden />
            Layers
            {activeOverlays > 0 && (
              <span className="num text-[11px] text-accent">
                {activeOverlays}
              </span>
            )}
            <ChevronDown
              size={12}
              aria-hidden
              className={`text-subtle transition-transform duration-150 ${open ? "rotate-180" : ""}`}
            />
          </button>
        </div>

        <div
          id="map-layer-panel"
          data-open={open}
          inert={!open}
          className="atlas-popup absolute right-0 top-full mt-1.5 max-h-[calc(100cqh-80px)] w-[260px] lg:w-[228px] overflow-y-auto rounded-lg border border-line bg-panel p-2 shadow-2xl [&_label]:min-h-10 lg:[&_label]:min-h-8"
        >
          <Toggle
            label="Suitability grid"
            checked={layers.hexes}
            onChange={(v) => setLayer("hexes", v)}
          />
          <Toggle
            label="Extrude by score"
            disabled={!layers.hexes}
            checked={layers.extrude}
            onChange={(v) => setLayer("extrude", v)}
          />
          <div className="my-1 h-px bg-line" />
          {OVERLAYS.map((o) => {
            const st = o.state ? overlayState[o.state] : undefined;
            const on = layers[o.key];
            const detail =
              on && st?.loading
                ? "loading"
                : on && st?.error
                  ? "failed"
                  : undefined;
            return (
              <div key={o.key} className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                  <Toggle
                    label={o.label}
                    swatch={o.swatch}
                    checked={on}
                    onChange={(v) => setLayer(o.key, v)}
                    detail={detail}
                  />
                </div>
                <InfoDot
                  side="left"
                  content={o.note}
                  label={`About ${o.label}`}
                />
              </div>
            );
          })}
          {OVERLAYS.some(
            (o) => o.state && layers[o.key] && overlayState[o.state!].error,
          ) && (
            <p className="mt-1 flex items-start gap-1.5 px-1.5 pb-1 text-[10px] leading-snug text-warn">
              <AlertTriangle
                size={11}
                className="mt-px shrink-0"
                aria-hidden
              />
              An overlay failed to load. Scores are unaffected — they come
              from the grid file, not the overlays.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function LegendRow({
  color,
  range,
  label,
}: {
  color: string;
  range: string;
  label: string;
}) {
  return (
    <li className="flex items-center gap-2 text-xs">
      <span
        aria-hidden
        className="h-2.5 w-4 shrink-0 rounded-[2px]"
        style={{ background: color }}
      />
      <span className="num w-[54px] shrink-0 whitespace-nowrap text-[11px] text-subtle">
        {range}
      </span>
      <span className="whitespace-nowrap text-muted">{label}</span>
    </li>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-[8px] border border-warn/40 bg-panel/97 px-2.5 py-2">
      <WifiOff size={13} className="mt-0.5 shrink-0 text-warn" aria-hidden />
      <p className="text-[11px] leading-snug text-muted">{children}</p>
    </div>
  );
}
