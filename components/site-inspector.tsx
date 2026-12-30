"use client";

import * as React from "react";
import * as Tabs from "@radix-ui/react-tabs";
import {
  Ban,
  ArrowUpRight,
  Database,
  ScanSearch,
  ChevronRight,
  Copy,
  Crosshair,
  FileText,
  MapPin,
  Navigation,
  Pin,
  Target,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAtlas } from "./atlas-provider";
import { Button, Kbd, KeyCombo, StatusTag } from "./ui/primitives";
import { InfoDot, Hint } from "./ui/info";
import { ScoreBreakdown } from "./score-breakdown";
import { CostEstimate } from "./cost-estimate";
import { findAlternatives } from "@/lib/alternatives";
import { eo658Checklist } from "@/lib/eo658";
import {
  fmtKm,
  fmtInt,
  fmtLatLng,
  fmtScore,
  fmtUsd,
  titleCase,
} from "@/lib/format";
import { LENS_LABEL, presetFor } from "@/lib/weights";
import { estimate } from "@/lib/economics";
import type { HexRecord, ScoreResult } from "@/lib/types";
import { cn } from "@/lib/utils";

const EXAMPLES: { label: string; detail: string; lat: number; lng: number }[] =
  [
    {
      label: "Holyoke",
      detail: "Hydropower near the computing center",
      lat: 42.2025,
      lng: -72.6079,
    },
    {
      label: "Chelsea",
      detail: "Dense residential neighborhood",
      lat: 42.3918,
      lng: -71.0328,
    },
    {
      label: "Quabbin Reservoir",
      detail: "Protected drinking water supply",
      lat: 42.38,
      lng: -72.29,
    },
  ];

export function SiteInspector({
  onOpenBrief,
  onShowMap,
  onOpenSources,
  findBetterSignal = 0,
}: {
  onOpenBrief: () => void;
  onShowMap: () => void;
  onOpenSources: () => void;
  /** Bumped by the F shortcut and the command menu to run "Find better". */
  findBetterSignal?: number;
}) {
  const {
    index,
    selected,
    selectedScore,
    loading,
    mw,
    cooling,
    lens,
    pinned,
    togglePin,
    select,
    scoreFor,
    scenario,
    meta,
  } = useAtlas();

  const [alternatives, setAlternatives] = React.useState<
    | {
        h3: string;
        town: string | null;
        score: number;
        distanceKm: number;
        reason: string;
      }[]
    | null
  >(null);
  const [searching, setSearching] = React.useState(false);

  const pendingSearch = React.useRef(0);
  React.useEffect(() => {
    setAlternatives(null);
    setSearching(false);
    return () => cancelAnimationFrame(pendingSearch.current);
  }, [selected?.h3, mw, cooling, lens]);

  const findBetter = () => {
    if (!index || !selected) return;
    setSearching(true);
    // Deferred so the button's pressed state paints before the scan runs.
    cancelAnimationFrame(pendingSearch.current);
    pendingSearch.current = requestAnimationFrame(() => {
      const found = findAlternatives(index, selected, {
        mw,
        cooling,
        lens,
        radiusKm: 25,
        k: 3,
      });
      setAlternatives(
        found.map((a) => ({
          h3: a.hex.h3,
          town: a.hex.town,
          score: a.result.score ?? 0,
          distanceKm: a.distanceKm,
          reason: a.reason,
        })),
      );
      setSearching(false);
    });
  };

  const lastSignal = React.useRef(findBetterSignal);
  React.useEffect(() => {
    if (findBetterSignal === lastSignal.current) return;
    lastSignal.current = findBetterSignal;
    findBetter();
    // findBetter reads the current selection; only the signal should trigger it.
  }, [findBetterSignal]);

  if (loading) {
    return (
      <Aside>
        <div className="space-y-3 p-4">
          <div className="h-3 w-24 animate-pulse rounded bg-[#1b2631]" />
          <div className="h-12 w-32 animate-pulse rounded bg-[#1b2631]" />
          <div className="h-2 w-full animate-pulse rounded bg-[#1b2631]" />
          <div className="h-2 w-full animate-pulse rounded bg-[#1b2631]" />
        </div>
      </Aside>
    );
  }

  if (!selected || !selectedScore) {
    return (
      <Aside>
        <div className="flex h-13 shrink-0 items-center gap-2 border-b border-line px-5">
          <ScanSearch size={17} aria-hidden className="text-accent" />
          <h2 className="text-sm font-semibold">Site inspector</h2>
        </div>
        <div className="flex flex-1 flex-col p-5">
          <div className="intro-site py-5 text-center">
            <SiteGraphic />
            <h3 className="mt-4 text-xl font-semibold tracking-tight">
              Screen a site
            </h3>
            <p className="mx-auto mt-2 max-w-[295px] text-[13px] leading-5 text-muted">
              Select a map cell or ranked site to see how it scores for a {mw}{" "}
              MW data center under the {LENS_LABEL[lens].toLowerCase()} lens.
            </p>
            <Button onClick={onShowMap} className="mt-4 h-10 lg:hidden">
              Choose on map
            </Button>
          </div>
          <div className="mb-3 mt-4 flex items-center justify-between">
            <h3 className="eyebrow">Example sites</h3>
            <span className="text-xs text-subtle">Score / 10</span>
          </div>
          <ul className="space-y-2">
            {EXAMPLES.map((ex) => {
              const hex = index?.at(ex.lat, ex.lng);
              if (!hex) return null;
              const result = scoreFor(hex);
              return (
                <li key={ex.label}>
                  <button
                    onClick={() => select(hex.h3, { fly: true })}
                    className="group flex w-full items-center gap-2 rounded-lg border border-line bg-raised/55 p-3 text-left transition-colors hover:border-accent/60 hover:bg-raised"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-[13px] font-semibold">
                        {ex.label}
                        <ArrowUpRight
                          aria-hidden
                          size={13}
                          className="text-subtle group-hover:text-accent"
                        />
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted">
                        {ex.detail}
                      </span>
                    </span>
                    <span
                      className="num rounded-md px-2 py-1 text-sm font-semibold"
                      style={{
                        color: result.band.color,
                        backgroundColor: result.band.color + "19",
                      }}
                    >
                      {fmtScore(result.score)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {meta && (
            <div className="mt-auto pt-8">
              <button
                onClick={onOpenSources}
                className="flex w-full items-center gap-3 border-t border-line pt-4 text-left text-muted hover:text-accent"
              >
                <Database aria-hidden size={18} />
                <span className="flex-1">
                  <span className="block text-[13px] font-medium">
                    {fmtInt(meta.hex_count)} screening cells
                  </span>
                  <span className="text-xs text-subtle">
                    {meta.hex_area_km2.toFixed(2)} km² each ·{" "}
                    {Object.keys(meta.sources).length} datasets
                  </span>
                </span>
                <ChevronRight aria-hidden size={16} />
              </button>
            </div>
          )}
        </div>
      </Aside>
    );
  }

  const r: ScoreResult = selectedScore;
  const preset = presetFor(mw);
  const eo = eo658Checklist(mw);
  const isPinned = pinned.includes(selected.h3);
  const unknowns = r.unresolved.filter((item) => item.severity === "critical");
  const cost = scenario ? estimate(scenario) : null;

  return (
    <Aside>
      {/* Action toolbar */}
      <div
        role="toolbar"
        aria-label="Site actions"
        className="sticky top-0 z-10 flex h-12 shrink-0 items-center justify-between border-b border-line bg-panel px-2"
      >
        <ToolButton
          label={isPinned ? "Unpin" : "Pin"}
          hint={isPinned ? "Unpin from comparison" : "Pin for comparison"}
          keys={["P"]}
          pressed={isPinned}
          onClick={() => togglePin(selected.h3)}
          disabled={!isPinned && pinned.length >= 3}
          disabledHint="Three sites are pinned already. Unpin one first."
        >
          <Pin size={12} aria-hidden />
        </ToolButton>
        <ToolButton
          label="Zoom"
          hint="Zoom the map to this cell"
          keys={["Z"]}
          onClick={() => {
            select(selected.h3, { fly: true });
            onShowMap();
          }}
        >
          <Crosshair size={12} aria-hidden />
        </ToolButton>
        <ToolButton
          label="Copy ID"
          hint="Copy the H3 cell ID"
          onClick={() => copy(selected.h3, "Cell ID copied")}
        >
          <Copy size={12} aria-hidden />
        </ToolButton>
        <ToolButton
          label="Copy coords"
          hint="Copy the cell center as latitude, longitude"
          onClick={() =>
            copy(
              `${selected.lat.toFixed(5)}, ${selected.lng.toFixed(5)}`,
              "Coordinates copied",
            )
          }
        >
          <MapPin size={12} aria-hidden />
        </ToolButton>
        <ToolButton
          label="Close"
          hint="Clear the selection"
          keys={["Esc"]}
          onClick={() => {
            select(null);
            onShowMap();
          }}
          iconOnly
          className="ml-auto"
        >
          <X size={13} aria-hidden />
        </ToolButton>
      </div>

      {/* 1. Where */}
      <div className="px-4 pt-3">
        <div className="min-w-0">
          <h2 className="truncate text-xl font-semibold tracking-tight text-fg">
            {titleCase(selected.town)}
          </h2>
          <p className="num mt-0.5 text-xs text-subtle">
            {fmtLatLng(selected.lat, selected.lng)}
          </p>
        </div>
        <details className="mt-2 text-xs text-muted">
          <summary className="cursor-pointer">
            {meta ? meta.hex_area_km2.toFixed(2) : "0.74"} km² cell ·{" "}
            <span className="text-warn">
              {unknowns.length} checks unresolved
            </span>
          </summary>
          <ul className="mt-2 space-y-2 rounded-lg border border-line bg-raised p-3">
            {unknowns.map((u) => (
              <li key={u.key}>
                <strong className="text-fg">{u.label}</strong>
                <p className="mt-1 leading-relaxed">{u.detail}</p>
              </li>
            ))}
          </ul>
        </details>
      </div>

      {/* 2. Score */}
      <div className="px-4 pt-3">
        {r.excluded ? (
          <div className="rounded-[8px] border border-unknown/50 bg-raised/60 p-3">
            <div className="flex items-center gap-2">
              <Ban size={16} className="shrink-0 text-unknown" aria-hidden />
              <span className="text-[14px] font-semibold text-fg">
                Fatal flaw
              </span>
              <span className="num ml-auto text-[26px] font-semibold text-unknown">
                0.0
              </span>
            </div>
            <ul className="mt-2 space-y-1">
              {r.exclusionReasons.map((reason) => (
                <li key={reason} className="text-xs leading-snug text-muted">
                  {reason}
                </li>
              ))}
            </ul>
            <p className="mt-2 border-t border-line pt-1.5 text-[11px] leading-snug text-subtle">
              A hard screen returns zero before any bonus is applied. This is a
              preliminary geospatial screen from published polygons, not a legal
              determination for a specific parcel.
            </p>
          </div>
        ) : (
          <div>
            <div className="flex items-end gap-2.5">
              <span
                className="num text-[46px] font-semibold leading-none"
                style={{ color: r.band.color }}
              >
                {fmtScore(r.score)}
              </span>
              <span className="num pb-1 text-[14px] text-subtle">/ 10</span>
              <div className="ml-auto pb-1 text-right">
                <div
                  className="text-[12px] font-medium"
                  style={{ color: r.band.color }}
                >
                  {r.band.label}
                </div>
                <div className="eyebrow">Screening estimate</div>
              </div>
            </div>

            <div className="mt-2.5 space-y-1.5">
              <LensRow label="Buildability" value={r.buildability} />
              <LensRow label="Community" value={r.community} />
            </div>

            {r.bonuses.length > 0 && (
              <details className="mt-2 text-xs text-muted">
                <summary className="cursor-pointer text-ok">
                  +{r.bonusTotal.toFixed(1)} in site and design bonuses
                </summary>
                <ul className="mt-2 space-y-0.5">
                  {r.bonuses.map((b) => (
                    <li
                      key={b.key}
                      className="flex items-baseline gap-1.5 text-[11px] text-ok"
                    >
                      <span className="num shrink-0">
                        +{b.amount.toFixed(1)}
                      </span>
                      <span className="min-w-0 text-muted">{b.label}</span>
                    </li>
                  ))}
                  {r.bonusTotal <
                    r.bonuses.reduce((s, b) => s + b.amount, 0) && (
                    <li className="text-[11px] text-subtle">
                      Capped at +{r.bonusTotal.toFixed(1)}
                    </li>
                  )}
                </ul>
              </details>
            )}
          </div>
        )}
      </div>

      {/* 4. Three high-signal metrics */}
      <dl className="mx-4 mt-3 divide-y divide-line rounded-[6px] border border-line bg-raised/40">
        <KeyMetric
          label={`Nearest ${preset.requiredKv} kV+ line`}
          value={fmtKm(
            preset.requiredKv === 345
              ? selected.d_tx345_km
              : preset.requiredKv === 115
                ? selected.d_tx115_km
                : selected.d_tx69_km,
          )}
          note="mapped line, not capacity"
        />
        <KeyMetric
          label="Annual power cost"
          value={cost ? fmtUsd(cost.annualElectricityUsd) : "Not available"}
          note="Modeled"
        />
        <KeyMetric
          label="Flood"
          value={
            selected.flood_100yr === null
              ? "Not screened"
              : selected.flood_100yr
                ? "1% hazard"
                : selected.flood_500yr
                  ? "0.2% hazard"
                  : "Outside mapped zones"
          }
          note="FEMA NFHL"
          tone={
            selected.flood_100yr
              ? "bad"
              : selected.flood_500yr
                ? "warn"
                : undefined
          }
        />
      </dl>

      {/* 5–6. Evidence. Factors are the default tab, so all eight stay visible. */}
      <Tabs.Root defaultValue="factors" className="mt-3">
        <Tabs.List
          aria-label="Site evidence"
          className="sticky top-12 z-10 flex h-11 items-stretch justify-between border-y border-line bg-panel px-3"
        >
          <InspectorTab value="factors">Factors</InspectorTab>
          <InspectorTab value="measurements">Measurements</InspectorTab>
          <InspectorTab value="eo658">EO 658</InspectorTab>
          <InspectorTab value="cost">Cost</InspectorTab>
        </Tabs.List>

        <Tabs.Content value="factors" className="px-4 pt-3 outline-none">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[13px] font-semibold text-fg">
              Why this score
            </h3>
            <InfoDot
              side="left"
              content={
                <>
                  Each factor is normalized to 0–1 where 1 is most favorable,
                  then weighted inside its lens. A factor with no data is
                  dropped from both the numerator and the denominator, so
                  missing data cannot read as a bad site or a good one. Expand a
                  row for the measurement and its source.
                </>
              }
            />
          </div>
          <ScoreBreakdown result={r} />
        </Tabs.Content>

        <Tabs.Content value="measurements" className="px-4 pt-2 outline-none">
          <MeasurementsTable hex={selected} />
        </Tabs.Content>

        <Tabs.Content value="eo658" className="px-4 pt-3 outline-none">
          <p className="text-xs leading-snug text-muted">{eo.summary}</p>
          {eo.items.length > 0 && (
            <ul className="mt-2 space-y-2">
              {eo.items.map((item) => (
                <li key={item.section}>
                  <p className="text-xs font-medium leading-snug text-fg">
                    <span className="num text-subtle">{item.section}</span> —{" "}
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-subtle">
                    {item.detail}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 border-t border-line pt-1.5 text-[11px] leading-snug text-warn/80">
            {eo.disclaimer}
          </p>
          <a
            href={eo.primarySourceUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-1 inline-block text-[11px] text-accent hover:underline"
          >
            Read Executive Order 658 →
          </a>
        </Tabs.Content>

        <Tabs.Content value="cost" className="px-4 pt-3 outline-none">
          <CostEstimate />
        </Tabs.Content>
      </Tabs.Root>

      {/* 7. Actions */}
      <div className="sticky bottom-0 z-10 mt-4 max-h-[min(50dvh,300px)] shrink-0 overflow-y-auto border-t border-line bg-panel px-3 py-3">
        <div className="flex gap-1.5">
          <Button
            variant="primary"
            onClick={onOpenBrief}
            className="h-10 flex-1 whitespace-nowrap px-2"
          >
            <FileText size={13} aria-hidden />
            Generate brief
            <Kbd className="ml-1">B</Kbd>
          </Button>
          <Button
            className="h-10 whitespace-nowrap px-2"
            onClick={() =>
              alternatives ? setAlternatives(null) : findBetter()
            }
            disabled={searching}
            title="Scan 25 km for better cells (F)"
          >
            <Target size={13} aria-hidden />
            {searching ? "Scanning…" : alternatives ? "Dismiss" : "Find better"}
            <Kbd className="ml-1">F</Kbd>
          </Button>
        </div>

        {alternatives !== null && (
          <div className="mt-2">
            {alternatives.length === 0 ? (
              <p className="text-[11px] text-subtle">
                No non-excluded cell within 25 km scores higher at {mw} MW under
                the {LENS_LABEL[lens]} lens.
              </p>
            ) : (
              <ul className="space-y-1">
                {alternatives.map((a) => (
                  <li key={a.h3}>
                    <button
                      onClick={() => {
                        select(a.h3, { fly: true });
                      }}
                      className="w-full rounded-[6px] border border-line bg-raised/50 px-2 py-1.5 text-left transition-colors hover:border-accent/50"
                    >
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1 text-xs font-medium text-fg">
                          <Navigation
                            size={10}
                            aria-hidden
                            className="shrink-0 text-accent"
                          />
                          <span className="truncate">{titleCase(a.town)}</span>
                          <span className="num shrink-0 text-subtle">
                            {a.distanceKm.toFixed(1)} km
                          </span>
                        </span>
                        <span className="num shrink-0 text-[12px] font-semibold text-ok">
                          {a.score.toFixed(1)}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] text-subtle">
                        {a.reason}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Aside>
  );
}

function SiteGraphic() {
  return (
    <svg viewBox="0 0 180 110" fill="none" aria-hidden className="mx-auto w-40">
      <g strokeLinejoin="round">
        {[24, 12, 0].map((offset, i) => (
          <g
            key={offset}
            transform={`translate(0 ${offset})`}
            opacity={0.35 + i * 0.3}
          >
            <path
              d="M24 52 90 22 156 52 90 82Z"
              fill="#122e34"
              stroke="#50c7b7"
              strokeWidth="1.4"
            />
            <path
              d="M46 42 112 72 M68 32 134 62 M134 42 68 72 M112 32 46 62"
              stroke="#56c9bc"
              opacity=".45"
            />
          </g>
        ))}
        <ellipse cx="90" cy="52" rx="17" ry="7" stroke="#60dfcb" />
        <path
          d="M90 50C86 46 72 32 72 21a18 18 0 1 1 36 0c0 11-14 25-18 29Z"
          fill="#59dfca"
          stroke="#101820"
          strokeWidth="2.5"
        />
        <circle cx="90" cy="21" r="6" fill="#101820" />
      </g>
    </svg>
  );
}

function Aside({ children }: { children: React.ReactNode }) {
  const { selected } = useAtlas();
  const ref = React.useRef<HTMLElement>(null);
  React.useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
  }, [selected?.h3]);
  return (
    <aside
      ref={ref}
      id="site-inspector"
      aria-label="Site inspector"
      className="flex shrink-0 flex-col overflow-y-auto border-l border-line bg-panel"
      tabIndex={-1}
    >
      {children}
      <div className="h-2 shrink-0" />
    </aside>
  );
}

function LensRow({ label, value }: { label: string; value: number | null }) {
  const pct = value === null ? 0 : (value / 10) * 100;
  return (
    <div className="flex items-center gap-2">
      <span className="w-[76px] shrink-0 text-xs text-muted">{label}</span>
      <div className="h-[5px] min-w-0 flex-1 overflow-hidden rounded-full bg-[#1b2631]">
        <div
          className="h-full rounded-full bg-accent/80 transition-[width] duration-200"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="num w-[28px] shrink-0 text-right text-[12px] font-medium text-fg">
        {value === null ? "—" : value.toFixed(1)}
      </span>
    </div>
  );
}

function KeyMetric({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string;
  note: string;
  tone?: "warn" | "bad";
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-2.5 py-1.5">
      <dt className="min-w-0">
        <span className="block text-xs text-muted">{label}</span>
        <span className="block text-[11px] text-subtle">{note}</span>
      </dt>
      <dd
        className={`num shrink-0 text-right text-[12.5px] font-semibold ${
          tone === "bad"
            ? "text-bad"
            : tone === "warn"
              ? "text-warn"
              : "text-fg"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

function boolLabel(v: boolean | null): string {
  return v === null ? "Not available" : v ? "Yes" : "No";
}

function InspectorTab({
  value,
  children,
}: {
  value: string;
  children: React.ReactNode;
}) {
  return (
    <Tabs.Trigger
      value={value}
      className="-mb-px border-b-2 border-transparent px-1.5 text-[12px] font-medium text-muted transition-colors duration-100 hover:text-fg data-[state=active]:border-accent data-[state=active]:text-fg"
    >
      {children}
    </Tabs.Trigger>
  );
}

function ToolButton({
  label,
  hint,
  keys,
  onClick,
  pressed,
  disabled,
  disabledHint,
  iconOnly,
  className,
  children,
}: {
  label: string;
  hint: string;
  keys?: string[];
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
  disabledHint?: string;
  iconOnly?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Hint
      side="bottom"
      content={
        <span className="flex items-center gap-2">
          {disabled && disabledHint ? disabledHint : hint}
          {keys && <KeyCombo keys={keys} />}
        </span>
      }
    >
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={pressed}
        aria-label={iconOnly ? label : undefined}
        className={cn(
          "inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-[6px] px-1 text-xs font-medium transition-colors duration-100",
          "disabled:cursor-not-allowed disabled:opacity-45",
          pressed
            ? "bg-accent-muted text-accent"
            : "text-muted hover:bg-raised hover:text-fg",
          className,
        )}
      >
        {children}
        {!iconOnly && <span>{label}</span>}
      </button>
    </Hint>
  );
}

function copy(text: string, message: string) {
  Promise.resolve()
    .then(() => navigator.clipboard.writeText(text))
    .then(() => toast.success(message, { description: text }))
    .catch(() =>
      toast("Copy failed", {
        description: "The browser blocked clipboard access.",
      }),
    );
}

/** Every raw measurement behind the score, as a two-column table. */
function MeasurementsTable({ hex }: { hex: HexRecord }) {
  const rows: [string, string | null][] = [
    ["Land use (MassGIS 2016)", hex.land_use_name],
    ["Land cover (MassGIS 2016)", hex.land_cover_name],
    ["Residents within 1 km", fmtInt(hex.pop_1km)],
    ["School or hospital within 500 m", boolLabel(hex.school_or_hospital_500m)],
    [
      "EJ block group",
      hex.in_ej
        ? `Yes — ${hex.ej_criteria ?? "designated"}`
        : hex.near_ej_1mi
          ? `Within 1 mile (${fmtKm(hex.d_ej_km)})`
          : `Nearest ${fmtKm(hex.d_ej_km)}`,
    ],
    ["Nearest 69 kV+ line", fmtKm(hex.d_tx69_km)],
    ["Nearest 115 kV+ line", fmtKm(hex.d_tx115_km)],
    ["Nearest 345 kV+ line", fmtKm(hex.d_tx345_km)],
    [
      "Nearest non-emitting generator",
      `${fmtKm(hex.d_clean_km)} (proximity, not supply)`,
    ],
    ["Municipal light plant town", boolLabel(hex.mlp_town)],
    ["Drinking water Zone II", fmtKm(hex.d_dw_zone2_km)],
    ["Surface water supply watershed", boolLabel(hex.in_sw_supply_watershed)],
    ["Sea level rise exposure (≤3 ft)", boolLabel(hex.coastal_slr)],
    [
      "Activity and Use Limitation site within 500 m",
      boolLabel(hex.aul_site_500m),
    ],
    [
      "Developed share within 1 km",
      hex.developed_frac_1km === null
        ? "Not available"
        : `${Math.round(hex.developed_frac_1km * 100)}%`,
    ],
    [
      "Nearest major highway",
      `${fmtKm(hex.d_highway_km)} — road access, not fiber`,
    ],
    ["Fiber route", "Not available in this build"],
    ["Basin water stress index", "Not available in this build"],
  ];
  return (
    <table className="w-full table-fixed border-collapse text-[11px]">
      <caption className="sr-only">
        Raw measurements for this screening cell
      </caption>
      <colgroup>
        <col />
        <col className="w-[44%]" />
      </colgroup>
      <thead>
        <tr className="border-b border-line">
          <th scope="col" className="eyebrow py-1 text-left font-semibold">
            Measure
          </th>
          <th scope="col" className="eyebrow py-1 text-right font-semibold">
            Value
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, value]) => {
          const missing = value === null || value.startsWith("Not available");
          return (
            <tr key={label} className="border-b border-line/50">
              <th
                scope="row"
                className="py-1 pr-3 text-left align-top font-normal text-subtle"
              >
                {label}
              </th>
              <td
                className={`num py-1 text-right align-top ${missing ? "text-unknown" : "text-muted"}`}
              >
                {value ?? "Not available"}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export { StatusTag };
