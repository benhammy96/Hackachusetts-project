"use client";

import * as React from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { MotionConfig, motion } from "motion/react";
import {
  ArrowUpRight,
  CircleDashed,
  Database,
  ScanSearch,
  ChevronRight,
  Copy,
  Crosshair,
  LocateFixed,
  FileText,
  MapPin,
  Navigation,
  Pin,
  Target,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAtlas } from "./atlas-provider";
import { Bar, Button, Kbd, KeyCombo, StatusTag } from "./ui/primitives";
import { AnimatedNumber, Disclosure, PinFeedback } from "./ui/motion";
import { InfoDot, Hint } from "./ui/info";
import { ScoreBreakdown } from "./score-breakdown";
import { CostEstimate } from "./cost-estimate";
import { findAlternatives } from "@/lib/alternatives";
import { eo658Checklist } from "@/lib/eo658";
import { fmtKm, fmtInt, fmtLatLng, fmtUsd, titleCase } from "@/lib/format";
import { LENS_LABEL, presetFor } from "@/lib/weights";
import { estimate } from "@/lib/economics";
import { scoreEvidence } from "@/lib/score";
import type { FactorKey, HexRecord, ScoreResult } from "@/lib/types";
import { cn } from "@/lib/utils";

const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const INSPECTOR_BAR_COLOR = "rgb(89 223 202 / 0.82)";

const SHORT_FACTOR_LABEL: Record<FactorKey, string> = {
  grid_access: "Grid access",
  clean_power: "Clean power",
  fiber: "Fiber",
  land_readiness: "Land",
  residents: "Residents",
  environmental_justice: "EJ",
  water: "Water",
  climate_risk: "Climate",
};

function compactFactorLabel(factor: ScoreResult["factors"][number]): string {
  return SHORT_FACTOR_LABEL[factor.key] ?? factor.label;
}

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
  const [tab, setTab] = React.useState("factors");
  const [target, setTarget] = React.useState<{ key: FactorKey } | null>(null);
  const evidence = React.useMemo(
    () => selectedScore && scoreEvidence(selectedScore),
    [selectedScore],
  );

  function showFactor(key: FactorKey) {
    setTab("factors");
    setTarget({ key });
  }

  const scroll = React.useRef<HTMLDivElement>(null);
  const results = React.useRef<HTMLDivElement>(null);
  const pendingSearch = React.useRef(0);

  React.useLayoutEffect(() => {
    if (scroll.current && selected) scroll.current.scrollTop = 0;
    setTarget(null);
  }, [selected]);

  React.useEffect(() => {
    if (alternatives !== null) {
      results.current?.scrollIntoView({ block: "nearest" });
    }
  }, [alternatives]);
  React.useEffect(() => {
    setAlternatives(null);
    setSearching(false);
    return () => cancelAnimationFrame(pendingSearch.current);
  }, [selectedScore]);

  const findBetter = React.useCallback(() => {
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
  }, [index, selected, mw, cooling, lens]);

  const lastSignal = React.useRef(findBetterSignal);
  React.useEffect(() => {
    if (findBetterSignal === lastSignal.current) return;
    lastSignal.current = findBetterSignal;
    findBetter();
  }, [findBetterSignal, findBetter]);

  if (loading) {
    return (
      <Aside>
        <div className="space-y-3 p-4">
          <div className="h-3 w-24 rounded bg-[#1b2631]" />
          <div className="h-12 w-32 rounded bg-[#1b2631]" />
          <div className="h-2 w-full rounded bg-[#1b2631]" />
          <div className="h-2 w-full rounded bg-[#1b2631]" />
        </div>
      </Aside>
    );
  }

  if (!selected || !selectedScore || !evidence) {
    return (
      <Aside>
        <div className="flex h-13 shrink-0 items-center gap-2 border-b border-line px-5 lg:h-10 lg:px-(--ui-pad)">
          <ScanSearch size={17} aria-hidden className="text-accent" />
          <h2 className="text-sm font-semibold">Site inspector</h2>
        </div>
        <div className="inspector-scroll flex flex-col p-5 lg:p-(--ui-pad)">
          <div className="atlas-empty intro-site py-5 text-center lg:py-3">
            <SiteGraphic />
            <h3 className="mt-4 text-xl font-semibold tracking-tight lg:mt-2 lg:text-[17px]">
              Screen a site
            </h3>
            <p className="mx-auto mt-2 max-w-[295px] text-[13px] leading-5 text-muted lg:text-(length:--ui-text) lg:leading-[1.5]">
              Select a map cell or ranked site to see how it scores for a {mw}{" "}
              MW data center under the {LENS_LABEL[lens].toLowerCase()} lens.
            </p>
            <Button onClick={onShowMap} className="mt-4 h-10 lg:hidden">
              Choose on map
            </Button>
          </div>
          <div className="mb-3 mt-4 flex items-center justify-between lg:mb-2 lg:mt-3">
            <h3 className="eyebrow">Example sites</h3>
            <span className="text-xs text-subtle">Score / 10</span>
          </div>
          <ul className="atlas-reveal space-y-2">
            {EXAMPLES.map((ex) => {
              const hex = index?.at(ex.lat, ex.lng);
              if (!hex) return null;
              const result = scoreFor(hex);
              return (
                <li key={ex.label}>
                  <button
                    onClick={() => select(hex.h3, { fly: true })}
                    className="atlas-card atlas-action group flex w-full items-center gap-2 rounded-lg border border-line bg-raised/55 p-3 text-left hover:border-accent/60 hover:bg-raised lg:p-2.5"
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
                      <AnimatedNumber value={result.score} />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {meta && (
            <div className="mt-auto pt-8 lg:pt-4">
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
  const cost = scenario ? estimate(scenario) : null;
  const scoreColor =
    r.band.key === "fatal" ? "var(--color-unknown)" : r.band.color;
  const findLabel = searching
    ? "Scanning…"
    : alternatives
      ? "Dismiss"
      : "Find better";

  return (
    <MotionConfig reducedMotion="user">
    <Aside>
      <div className="inspector-toolbar flex shrink-0 items-center gap-1 border-b border-line bg-panel px-2 py-1">
        <div className="flex min-w-0 flex-1 items-center gap-1.5 text-subtle">
          <MapPin size={13} className="shrink-0 text-accent" aria-hidden />
          <span className="text-[11px] font-medium whitespace-nowrap">
            Site inspector
          </span>
        </div>
        <div
          role="toolbar"
          aria-label="Site actions"
          className="flex shrink-0 items-center gap-1"
        >
          <ToolButton
            label={isPinned ? "Unpin" : "Pin"}
            hint={isPinned ? "Unpin from comparison" : "Pin for comparison"}
            keys={["P"]}
            pressed={isPinned}
            className="inspector-pin"
            onClick={() => togglePin(selected.h3)}
            disabled={!isPinned && pinned.length >= 3}
            disabledHint="Three sites are pinned already. Unpin one first."
          >
            <PinFeedback pinned={isPinned}>
              <Pin
                size={15}
                aria-hidden
                fill={isPinned ? "currentColor" : "none"}
              />
            </PinFeedback>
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
            <Crosshair size={15} aria-hidden />
          </ToolButton>
          <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-line" />
          <ToolButton
            label="Copy ID"
            hint="Copy the H3 cell ID"
            onClick={() => copy(selected.h3, "Cell ID copied")}
          >
            <Copy size={15} aria-hidden />
          </ToolButton>
          <ToolButton
            label="Copy coords"
            hint="Copy cell center coordinates"
            onClick={() =>
              copy(
                `${selected.lat.toFixed(5)}, ${selected.lng.toFixed(5)}`,
                "Coordinates copied",
              )
            }
          >
            <LocateFixed size={15} aria-hidden />
          </ToolButton>
          <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-line" />
          <ToolButton
            label="Close"
            hint="Clear the selection"
            keys={["Esc"]}
            onClick={() => {
              select(null);
              onShowMap();
            }}
          >
            <X size={16} aria-hidden />
          </ToolButton>
        </div>
      </div>

      <div ref={scroll} className="inspector-scroll">
        {/* Site identity & overall suitability score */}
        <div className="px-(--ui-pad) pb-2.5 pt-3">
          <div className="flex items-center gap-1.5">
            <h2 className="text-[17px] font-semibold leading-[1.2] tracking-[-0.015em] text-fg [overflow-wrap:anywhere]">
              {titleCase(selected.town)}
            </h2>
            <InfoDot
              side="bottom"
              label="Site coordinates and cell area"
              content={
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px]">
                  <dt className="text-subtle">Coordinates</dt>
                  <dd className="tabular-nums text-right text-fg">
                    {fmtLatLng(selected.lat, selected.lng)}
                  </dd>
                  {meta && (
                    <>
                      <dt className="text-subtle">Cell area</dt>
                      <dd className="tabular-nums text-right text-fg">
                        {meta.hex_area_km2.toFixed(2)} km²
                      </dd>
                    </>
                  )}
                  <dt className="text-subtle">H3 index</dt>
                  <dd className="font-mono text-right text-[10.5px] text-muted">
                    {selected.h3}
                  </dd>
                </dl>
              }
            />
            <span className="sr-only">
              {fmtLatLng(selected.lat, selected.lng)}
              {meta ? ` · ${meta.hex_area_km2.toFixed(2)} km² cell` : ""}
            </span>
          </div>

          <div className="mt-2 flex items-end justify-between gap-3">
            <div className="flex items-baseline gap-1.5">
              <span
                className="text-[40px] font-semibold leading-[0.92] tracking-[-0.035em] tabular-nums"
                style={{ color: scoreColor }}
              >
                <AnimatedNumber value={r.score} />
              </span>
              <span className="text-[12px] font-normal text-subtle tabular-nums">
                / 10
              </span>
            </div>
            <div className="min-w-0 pb-0.5 text-right">
              <div
                className="text-[12px] font-medium leading-tight"
                style={{ color: scoreColor }}
              >
                {r.band.label}
              </div>
              <div className="mt-0.5 text-[11px] leading-tight text-subtle">
                Screening estimate
              </div>
            </div>
          </div>
        </div>

        {/* Consolidated assessment notes: confirmed limits, unresolved checks, missing data */}
        <ScoreSummary
          key={`summary-${r.h3}`}
          result={r}
          evidence={evidence}
          onFactor={showFactor}
        />

        {/* Buildability & community scores */}
        {!r.excluded && (
          <div className="border-t border-line/70 px-(--ui-pad) py-2.5">
            <div className="space-y-1.5">
              <LensRow label="Buildability" value={r.buildability} />
              <LensRow label="Community" value={r.community} />
            </div>

            {r.bonuses.length > 0 && (
              <div className="mt-1.5">
                <InspectorDisclosure
                  label={
                    <span className="text-[11px] text-subtle">
                      <span className="tabular-nums font-medium text-accent/90">
                        +{r.bonusTotal.toFixed(1)}
                      </span>{" "}
                      site and design bonuses
                    </span>
                  }
                >
                  <ul className="mb-0.5 space-y-1 pb-0.5 pl-[17px] pt-0.5">
                    {r.bonuses.map((b) => (
                      <li
                        key={b.key}
                        className="flex items-baseline justify-between gap-2 text-[11px]"
                      >
                        <span className="min-w-0 text-muted">{b.label}</span>
                        <span className="shrink-0 tabular-nums text-accent/90">
                          +{b.amount.toFixed(1)}
                        </span>
                      </li>
                    ))}
                    {r.bonusTotal <
                      r.bonuses.reduce((s, b) => s + b.amount, 0) && (
                      <li className="text-[11px] text-subtle">
                        Capped at +{r.bonusTotal.toFixed(1)}
                      </li>
                    )}
                  </ul>
                </InspectorDisclosure>
              </div>
            )}
          </div>
        )}

        {/* Key site measurements */}
        <dl className="divide-y divide-line/50 border-t border-line/70 px-(--ui-pad)">
          <KeyMetric
            label={`Nearest ${preset.requiredKv} kV+ line`}
            hint={`Atlas assumes a ${preset.requiredKv} kV or higher line for ${mw} MW. This is the distance to the nearest mapped line, not available interconnection capacity.`}
            value={fmtKm(
              preset.requiredKv === 345
                ? selected.d_tx345_km
                : preset.requiredKv === 115
                  ? selected.d_tx115_km
                  : selected.d_tx69_km,
            )}
            note="Mapped distance"
          />
          <KeyMetric
            label="Annual power cost"
            hint="Atlas estimates annual electricity cost from IT demand, operating hours, power usage effectiveness and electricity price. Adjust the assumptions in Cost."
            value={
              cost ? (
                <AnimatedNumber
                  value={cost.annualElectricityUsd}
                  format={fmtUsd}
                />
              ) : (
                "Not available"
              )
            }
            note={scenario ? `Modeled · ${scenario.itMw} MW IT` : "Modeled"}
          />
          <KeyMetric
            label="Flood classification"
            descriptive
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

        {/* Evidence tabs */}
        <Tabs.Root
          value={tab}
          onValueChange={(value) => {
            setTab(value);
            setTarget(null);
          }}
        >
          <Tabs.List
            aria-label="Site evidence"
            className="inspector-tabs flex h-(--ui-tab) items-stretch justify-between gap-2 border-y border-line/80 bg-panel px-(--ui-pad)"
          >
            <InspectorTab value="factors" active={tab === "factors"}>
              Factors
            </InspectorTab>
            <InspectorTab value="measurements" active={tab === "measurements"}>
              Measurements
            </InspectorTab>
            <InspectorTab value="cost" active={tab === "cost"}>
              Cost
            </InspectorTab>
            <InspectorTab value="eo658" active={tab === "eo658"}>
              EO 658
            </InspectorTab>
          </Tabs.List>

          <Tabs.Content value="factors" className="px-(--ui-pad) pb-3 pt-2.5">
            <motion.div
              key="factors"
              initial={{ opacity: 0, y: 2 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.14, ease: EASE_OUT }}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[11.5px] font-medium text-muted">
                  Points by group
                </h3>
                <InfoDot
                  side="left"
                  label="How factors affect the score"
                  content={
                    <>
                      Each group is scored on a 0–10 scale. When statewide data
                      is unavailable for a factor, its weight is normalized
                      proportionally across the measured factors in that group.
                      Displayed point allocations are rounded to two decimal
                      places. The composite score combines both group scores
                      under the active lens weighting, applies eligible site and
                      design bonuses, and is bounded at 10.0.
                    </>
                  }
                />
              </div>
              <ScoreBreakdown result={r} evidence={evidence} target={target} />
            </motion.div>
          </Tabs.Content>

          <Tabs.Content
            value="measurements"
            className="px-(--ui-pad) pb-3 pt-2.5"
          >
            <motion.div
              key="measurements"
              initial={{ opacity: 0, y: 2 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.14, ease: EASE_OUT }}
            >
              <MeasurementsTable hex={selected} />
            </motion.div>
          </Tabs.Content>

          <Tabs.Content value="cost" className="px-(--ui-pad) pb-3 pt-2.5">
            <motion.div
              key="cost"
              initial={{ opacity: 0, y: 2 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.14, ease: EASE_OUT }}
            >
              <CostEstimate />
            </motion.div>
          </Tabs.Content>

          <Tabs.Content value="eo658" className="px-(--ui-pad) pb-3 pt-2.5">
            <motion.div
              key="eo658"
              initial={{ opacity: 0, y: 2 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.14, ease: EASE_OUT }}
            >
              <div className="flex items-baseline justify-between gap-2 border-b border-line/70 pb-1.5">
                <h3 className="text-[11.5px] font-medium text-fg">
                  Executive Order 658
                </h3>
                <span className="tabular-nums text-[11px] text-subtle">
                  {eo.applies ? `Engaged (${mw} MW)` : `Below ${eo.thresholdMw} MW`}
                </span>
              </div>
              <p className="mt-2 text-[11.5px] leading-[1.45] text-muted">
                {eo.summary}
              </p>
              {eo.items.length > 0 && (
                <ul className="mt-2 divide-y divide-line/40">
                  {eo.items.map((item) => (
                    <li key={item.section} className="py-0.5">
                      <InspectorDisclosure
                        label={
                          <span className="flex min-w-0 items-baseline gap-1.5">
                            <span className="shrink-0 tabular-nums text-[11px] text-subtle">
                              {item.section.replace("Section ", "§")}
                            </span>
                            <span className="truncate text-[11.5px] text-fg/92">
                              {item.title}
                            </span>
                          </span>
                        }
                      >
                        <div className="space-y-1.5 pb-2 pl-[18px] pr-1 pt-0.5">
                          <p className="text-[11px] leading-[1.45] text-muted">
                            {item.detail}
                          </p>
                          {item.askAbout && (
                            <p className="border-l border-line pl-2 text-[11px] leading-[1.4] text-subtle">
                              {item.askAbout}
                            </p>
                          )}
                        </div>
                      </InspectorDisclosure>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-2.5 flex flex-col gap-1.5 border-t border-line/60 pt-2">
                <p className="text-[11px] leading-[1.4] text-subtle">
                  {eo.disclaimer}
                </p>
                <a
                  href={eo.primarySourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex w-fit items-center gap-1 text-[11.5px] font-medium text-sky-400 transition-colors hover:text-sky-300 hover:underline"
                >
                  Read Executive Order 658
                </a>
              </div>
            </motion.div>
          </Tabs.Content>
        </Tabs.Root>

        {alternatives !== null && (
          <div
            ref={results}
            className="border-t border-line/70 px-(--ui-pad) py-2.5"
          >
            <h3 className="mb-1.5 text-[11.5px] font-medium text-muted">
              Higher-scoring nearby cells
            </h3>
            {alternatives.length === 0 ? (
              <p className="text-[11px] text-subtle">
                No non-excluded cell within 25 km scores higher at {mw} MW under
                the {LENS_LABEL[lens]} lens.
              </p>
            ) : (
              <ul className="divide-y divide-line/50">
                {alternatives.map((a) => (
                  <li key={a.h3}>
                    <button
                      onClick={() => {
                        select(a.h3, { fly: true });
                      }}
                      className="atlas-action -mx-1.5 w-[calc(100%+12px)] rounded-[4px] px-1.5 py-1.5 text-left hover:bg-raised/70"
                    >
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1.5 text-[12px] font-medium text-fg">
                          <Navigation
                            size={10}
                            aria-hidden
                            className="shrink-0 text-accent/80"
                          />
                          <span className="truncate">{titleCase(a.town)}</span>
                          <span className="shrink-0 tabular-nums text-[11px] font-normal text-subtle">
                            {a.distanceKm.toFixed(1)} km
                          </span>
                        </span>
                        <span className="shrink-0 tabular-nums text-[12px] font-medium text-accent">
                          {a.score.toFixed(1)}
                        </span>
                      </span>
                      <span className="mt-0.5 block truncate pl-[16px] text-[11px] text-subtle">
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
      {/* Actions stay available while the evidence scrolls. */}
      <div className="shrink-0 border-t border-line/80 bg-panel px-(--ui-pad) py-2">
        <div className="flex gap-1.5">
          <Button
            variant="primary"
            aria-label="Generate brief"
            aria-keyshortcuts="B"
            onClick={onOpenBrief}
            className="h-10 flex-1 whitespace-nowrap px-2.5 lg:h-8 lg:px-2.5"
          >
            <FileText size={13} aria-hidden />
            Generate brief
            <Kbd className="ml-0.5 border-bg/15 bg-bg/12 text-bg">B</Kbd>
          </Button>
          <Button
            className="h-10 whitespace-nowrap bg-raised/75 px-2.5 lg:h-8 lg:px-2.5"
            onClick={() =>
              alternatives ? setAlternatives(null) : findBetter()
            }
            disabled={searching}
            aria-label={findLabel}
            aria-keyshortcuts="F"
            title={
              alternatives
                ? "Dismiss alternatives"
                : "Scan 25 km for better cells (F)"
            }
          >
            <Target size={13} aria-hidden />
            {findLabel}
            <Kbd className="ml-0.5">F</Kbd>
          </Button>
        </div>
      </div>
    </Aside>
    </MotionConfig>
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
  return (
    <aside
      id="site-inspector"
      aria-label="Site inspector"
      className="flex min-h-0 shrink-0 flex-col border-l border-line bg-panel"
      tabIndex={-1}
    >
      {children}
    </aside>
  );
}

function ScoreSummary({
  result,
  evidence,
  onFactor,
}: {
  result: ScoreResult;
  evidence: ReturnType<typeof scoreEvidence>;
  onFactor: (key: FactorKey) => void;
}) {
  const { limits, missing } = evidence;
  const checks = result.unresolved.filter(
    (item) => item.severity === "critical",
  );

  const hasLimits = !result.excluded && limits.length > 0;
  const hasChecks = checks.length > 0;
  const hasMissing = missing.length > 0;

  if (!result.excluded && !hasLimits && !hasChecks && !hasMissing) {
    return null;
  }

  const summaryBits: string[] = [];
  if (hasChecks) summaryBits.push(`${checks.length} checks`);
  if (hasMissing) summaryBits.push(`${missing.length} missing`);

  return (
    <section
      aria-label="Assessment notes"
      className="site-summary border-t border-line/70 px-(--ui-pad) py-2"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h3 className="text-[11.5px] font-medium text-muted">
            {result.excluded ? "Review required" : "Assessment notes"}
          </h3>
          {hasLimits && (
            <InfoDot
              label="How Atlas identifies the main limits"
              side="left"
              content="Limiting factors are the measured inputs that would raise the score most if improved individually. Unresolved checks require off-map verification. Missing factors are excluded from the weighted average rather than imputed."
            />
          )}
        </div>
        {summaryBits.length > 0 && (
          <span className="text-[11px] text-subtle tabular-nums">
            {summaryBits.join(" · ")}
          </span>
        )}
      </div>

      {/* Confirmed exclusion or condensed limiting factors */}
      {result.excluded ? (
        <div className="mt-1.5 space-y-1">
          {result.exclusionReasons.map((reason) => (
            <p
              key={reason}
              className="flex items-start gap-2 text-[11.5px] leading-[1.4] text-warn"
            >
              <span
                aria-hidden
                className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-warn"
              />
              <span>{reason}</span>
            </p>
          ))}
          <p className="pl-[14px] text-[11px] leading-[1.4] text-subtle">
            Hard screen returns zero before bonuses. Preliminary geospatial
            screen from published polygons, not a legal determination.
          </p>
        </div>
      ) : (
        hasLimits && (
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="w-[50px] shrink-0 text-[11px] text-subtle">
              Limiting
            </span>
            <div className="-ml-1 flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5">
              {limits.map((factor, i) => (
                <React.Fragment key={factor.key}>
                  {i > 0 && (
                    <span aria-hidden className="text-[11px] text-subtle/60">
                      ·
                    </span>
                  )}
                  <button
                    type="button"
                    title={factor.label}
                    aria-label={factor.label}
                    onClick={() => onFactor(factor.key)}
                    className="evidence-link inline-flex items-center gap-1 rounded-[4px] px-1 py-0.5 text-left text-[11.5px] font-medium text-fg/92 transition-colors hover:bg-raised hover:text-fg"
                  >
                    <span
                      aria-hidden
                      className="h-1.5 w-1.5 shrink-0 rounded-full bg-warn/90"
                    />
                    <span>{compactFactorLabel(factor)}</span>
                  </button>
                </React.Fragment>
              ))}
            </div>
          </div>
        )
      )}

      {/* Unresolved off-map checks */}
      {hasChecks && (
        <div
          className={cn(
            "space-y-0",
            result.excluded || hasLimits ? "mt-1" : "mt-1",
          )}
        >
          {checks.map((check) => (
            <InspectorDisclosure key={check.key} label={check.label}>
              <p className="pb-1.5 pl-[18px] pr-1 pt-0.5 text-[11px] leading-[1.45] text-subtle">
                {check.detail}
              </p>
            </InspectorDisclosure>
          ))}
        </div>
      )}

      {/* Condensed missing factors (no estimated range) */}
      {hasMissing && (
        <div
          className={cn(
            "flex items-baseline gap-2",
            result.excluded || hasLimits || hasChecks
              ? "mt-1.5 border-t border-line/45 pt-1.5"
              : "mt-1",
          )}
        >
          <span className="w-[50px] shrink-0 text-[11px] text-subtle">
            Missing
          </span>
          <div className="-ml-1 flex min-w-0 flex-wrap items-center gap-x-1 gap-y-0.5">
            {missing.map((factor, i) => (
              <React.Fragment key={factor.key}>
                {i > 0 && (
                  <span aria-hidden className="text-[11px] text-subtle/60">
                    ·
                  </span>
                )}
                <button
                  type="button"
                  title={factor.label}
                  aria-label={factor.label}
                  onClick={() => onFactor(factor.key)}
                  className="evidence-link inline-flex items-center gap-1 rounded-[4px] px-1 py-0.5 text-left text-[11.5px] text-unknown transition-colors hover:bg-raised hover:text-fg"
                >
                  <CircleDashed
                    size={11}
                    aria-hidden
                    className="shrink-0 text-unknown/85"
                  />
                  <span>{compactFactorLabel(factor)}</span>
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function LensRow({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="grid grid-cols-[80px_1fr_32px] items-center gap-2.5">
      <span className="text-[12px] text-muted">{label}</span>
      <Bar
        value={value}
        max={10}
        color={INSPECTOR_BAR_COLOR}
        className="h-[4px] w-full"
      />
      <span
        className={cn(
          "tabular-nums text-right text-[12px] font-medium",
          value === null ? "text-unknown" : "text-fg",
        )}
      >
        <AnimatedNumber value={value} />
      </span>
    </div>
  );
}

function InspectorDisclosure({
  label,
  children,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const id = React.useId();
  return (
    <>
      <button
        type="button"
        className="inspector-disclosure -mx-1.5 flex min-h-[26px] w-[calc(100%+12px)] items-center gap-1.5 rounded-[4px] px-1.5 text-left text-[12px] text-muted transition-colors hover:bg-raised/70 hover:text-fg"
        aria-controls={id}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <ChevronRight
          size={11}
          aria-hidden
          className={cn(
            "shrink-0 text-subtle/85 transition-transform duration-150",
            open && "rotate-90 text-muted",
          )}
        />
        <span className="min-w-0 truncate">{label}</span>
      </button>
      <Disclosure id={id} open={open}>
        {children}
      </Disclosure>
    </>
  );
}

function KeyMetric({
  label,
  value,
  note,
  hint,
  tone,
  descriptive,
}: {
  label: string;
  value: React.ReactNode;
  note: string;
  hint?: string;
  tone?: "warn" | "bad";
  descriptive?: boolean;
}) {
  const missing = value === "Not available" || value === "Not screened";
  return (
    <div className="flex min-h-[42px] items-center justify-between gap-3 py-2">
      <dt className="flex min-w-0 flex-wrap items-center gap-x-1">
        <span className="truncate text-[12px] font-normal leading-tight text-muted">
          {label}
        </span>
        {hint && (
          <InfoDot
            label={`About ${label.toLowerCase()}`}
            content={hint}
            side="left"
          />
        )}
        <span className="mt-0.5 basis-full text-[11px] leading-tight text-subtle">
          {note}
        </span>
      </dt>
      <dd
        className={cn(
          "max-w-[50%] shrink-0 text-right text-[12px] font-medium leading-tight",
          !descriptive && "tabular-nums",
          missing
            ? "text-unknown"
            : tone === "bad"
              ? "text-bad"
              : tone === "warn"
                ? "text-warn"
                : "text-fg",
        )}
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
  active,
  children,
}: {
  value: string;
  active: boolean;
  children: React.ReactNode;
}) {
  return (
    <Tabs.Trigger
      value={value}
      className="atlas-action relative flex shrink-0 items-center justify-center whitespace-nowrap px-0.5 text-[11.5px] font-medium text-subtle transition-colors hover:text-muted data-[state=active]:text-fg"
      data-tab={value}
    >
      {children}
      {active && (
        <motion.span
          layoutId="inspector-tab-indicator"
          aria-hidden
          transition={{ duration: 0.16, ease: EASE_OUT }}
          className="pointer-events-none absolute inset-x-0 -bottom-px h-[1.5px] rounded-full bg-accent/90"
        />
      )}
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
        aria-keyshortcuts={keys?.[0] === "Esc" ? "Escape" : keys?.[0]}
        aria-label={label}
        className={cn(
          "atlas-action inline-flex size-(--ui-control) items-center justify-center rounded-[6px]",
          "disabled:cursor-not-allowed disabled:opacity-45",
          pressed
            ? "bg-accent-muted text-accent"
            : "text-muted hover:bg-raised hover:text-fg",
          className,
        )}
      >
        {children}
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
    <table className="w-full table-fixed border-collapse text-[11.5px]">
      <caption className="sr-only">
        Raw measurements for this screening cell
      </caption>
      <colgroup>
        <col />
        <col className="w-[44%]" />
      </colgroup>
      <thead>
        <tr className="border-b border-line/70">
          <th
            scope="col"
            className="pb-1.5 text-left text-[11px] font-medium text-subtle"
          >
            Measure
          </th>
          <th
            scope="col"
            className="pb-1.5 text-right text-[11px] font-medium text-subtle"
          >
            Value
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([label, value]) => {
          const missing = value === null || value.startsWith("Not available");
          return (
            <tr key={label} className="border-b border-line/40">
              <th
                scope="row"
                className="py-1.5 pr-3 text-left align-top font-normal text-subtle"
              >
                {label}
              </th>
              <td
                className={cn(
                  "tabular-nums py-1.5 text-right align-top",
                  missing ? "text-unknown" : "text-fg/88",
                )}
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
