"use client";

import * as React from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { MotionConfig, motion } from "motion/react";
import {
  ArrowUpRight,
  ChevronRight,
  CircleDashed,
  Copy,
  Crosshair,
  Database,
  LocateFixed,
  MapPin,
  Navigation,
  Pin,
  ScanSearch,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAtlas } from "./atlas-provider";
import { Button, Kbd, KeyCombo } from "./ui/primitives";
import { Disclosure, PinFeedback } from "./ui/motion";
import { InfoDot, Hint } from "./ui/info";
import { ScoreBreakdown } from "./score-breakdown";
import { CostEstimate } from "./cost-estimate";
import { findAlternatives } from "@/lib/alternatives";
import { eo658Checklist } from "@/lib/eo658";
import {
  fmtInt,
  fmtKm,
  fmtLatLng,
  fmtScore,
  fmtUsd,
  titleCase,
} from "@/lib/format";
import { LENS_LABEL, presetFor } from "@/lib/weights";
import { estimate } from "@/lib/economics";
import { scoreEvidence } from "@/lib/score";
import type {
  Band,
  FactorKey,
  HexRecord,
  LensGroup,
  ScoreResult,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

function scoreTextClass(key: Band["key"]): string {
  switch (key) {
    case "strong":
      return "text-ok";
    case "workable":
      return "text-[#98b878]";
    case "contested":
      return "text-warn";
    case "avoid":
      return "text-bad";
    case "fatal":
      return "text-unknown";
  }
}

export const EXAMPLES: { label: string; detail: string; lat: number; lng: number }[] =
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
  const [expandedGroup, setExpandedGroup] = React.useState<{
    group: LensGroup;
    nonce: number;
  } | null>(null);
  const evidence = React.useMemo(
    () => selectedScore && scoreEvidence(selectedScore),
    [selectedScore],
  );

  function showFactor(key: FactorKey) {
    setTab("factors");
    setTarget({ key });
  }

  function showGroup(group: LensGroup) {
    setTab("factors");
    setTarget(null);
    setExpandedGroup({ group, nonce: Date.now() });
  }

  const scroll = React.useRef<HTMLDivElement>(null);
  const results = React.useRef<HTMLDivElement>(null);
  const pendingSearch = React.useRef(0);

  React.useLayoutEffect(() => {
    if (scroll.current && selected) scroll.current.scrollTop = 0;
    setTarget(null);
    setExpandedGroup(null);
  }, [selected]);

  React.useEffect(() => {
    if (alternatives !== null) {
      results.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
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
        <div className="space-y-3 p-3">
          <div className="h-3 w-24 rounded-[3px] bg-raised" />
          <div className="h-8 w-28 rounded-[3px] bg-raised" />
          <div className="h-2.5 w-full rounded-[3px] bg-raised" />
          <div className="h-2.5 w-full rounded-[3px] bg-raised" />
        </div>
      </Aside>
    );
  }

  if (!selected || !selectedScore || !evidence) {
    return (
      <Aside>
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-3 lg:h-[36px] lg:px-(--ui-pad)">
          <ScanSearch size={14} aria-hidden className="text-accent" />
          <h2 className="text-[12.5px] font-medium text-fg">Site inspector</h2>
        </div>
        <div className="inspector-scroll flex flex-col p-4 lg:p-(--ui-pad)">
          <div className="intro-site py-3 text-center">
            <SiteGraphic />
            <h3 className="mt-2.5 text-[15px] font-medium tracking-[-0.01em] text-fg">
              Screen a site
            </h3>
            <p className="mx-auto mt-1.5 max-w-[260px] text-[12px] leading-[1.45] text-muted">
              Select a map cell or ranked site to inspect screening evidence for{" "}
              {mw} MW under the {LENS_LABEL[lens].toLowerCase()} lens.
            </p>
            <Button onClick={onShowMap} className="mt-3 h-9 lg:hidden">
              Choose on map
            </Button>
          </div>

          <div className="mt-2 border-t border-line pt-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <h3 className="text-[11.5px] font-medium text-muted">
                Example sites
              </h3>
              <span className="text-[11px] text-subtle">Score / 10</span>
            </div>
            <ul>
              {EXAMPLES.map((ex) => {
                const hex = index?.at(ex.lat, ex.lng);
                if (!hex) return null;
                const result = scoreFor(hex);
                return (
                  <li key={ex.label}>
                    <button
                      type="button"
                      onClick={() => select(hex.h3, { fly: true })}
                      className="group -mx-1.5 flex w-[calc(100%+12px)] items-center justify-between gap-2 rounded-[4px] px-1.5 py-2 text-left transition-colors hover:bg-hover"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1 text-[12.5px] font-medium text-fg">
                          {ex.label}
                          <ArrowUpRight
                            aria-hidden
                            size={12}
                            className="text-subtle transition-colors group-hover:text-accent"
                          />
                        </span>
                        <span className="mt-0.5 block text-[11px] text-subtle">
                          {ex.detail}
                        </span>
                      </span>
                      <span
                        className={cn(
                          "num shrink-0 text-[12.5px] font-medium",
                          scoreTextClass(result.band.key),
                        )}
                      >
                        {fmtScore(result.score)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {meta && (
            <div className="mt-auto pt-6 lg:pt-4">
              <button
                type="button"
                onClick={onOpenSources}
                className="flex w-full items-center gap-2.5 border-t border-line pt-3 text-left text-muted transition-colors hover:text-fg"
              >
                <Database
                  aria-hidden
                  size={14}
                  className="shrink-0 text-subtle"
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] font-medium">
                    <span className="num">{fmtInt(meta.hex_count)}</span>{" "}
                    screening cells
                  </span>
                  <span className="num block text-[11px] text-subtle">
                    {meta.hex_area_km2.toFixed(2)} km² each ·{" "}
                    {Object.keys(meta.sources).length} datasets
                  </span>
                </span>
                <ChevronRight aria-hidden size={13} className="text-subtle" />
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
  const findLabel = searching
    ? "Scanning…"
    : alternatives
      ? "Dismiss"
      : "Find better";

  const gridDistance = fmtKm(
    preset.requiredKv === 345
      ? selected.d_tx345_km
      : preset.requiredKv === 115
        ? selected.d_tx115_km
        : selected.d_tx69_km,
  );

  const floodLabel =
    selected.flood_100yr === null
      ? "Not screened"
      : selected.flood_100yr
        ? "1% hazard"
        : selected.flood_500yr
          ? "0.2% hazard"
          : "Outside mapped zones";

  return (
    <MotionConfig reducedMotion="user">
      <Aside>
        {/* Preserved top icon-only toolbar */}
        <div className="inspector-toolbar flex h-[36px] shrink-0 items-center gap-1 border-b border-line bg-panel px-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 text-subtle">
            <MapPin size={13} className="shrink-0 text-accent" aria-hidden />
            <span className="whitespace-nowrap text-[11px] font-medium">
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
          <motion.div
            key={selected.h3}
            initial={{ opacity: 0.72 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.14, ease: EASE_OUT }}
          >
            {/* SECTION 1: Site overview */}
            <div className="px-(--ui-pad) pb-2.5 pt-2.5">
              <div className="flex items-center gap-1.5">
                <h2 className="min-w-0 text-[20px] font-medium leading-[1.15] tracking-[-0.015em] text-fg [overflow-wrap:anywhere]">
                  {titleCase(selected.town)}
                </h2>
                <InfoDot
                  side="bottom"
                  label="Site coordinates and cell area"
                  content={
                    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[11px]">
                      <dt className="text-subtle">Coordinates</dt>
                      <dd className="num text-right text-fg">
                        {fmtLatLng(selected.lat, selected.lng)}
                      </dd>
                      {meta && (
                        <>
                          <dt className="text-subtle">Cell area</dt>
                          <dd className="num text-right text-fg">
                            {meta.hex_area_km2.toFixed(2)} km²
                          </dd>
                        </>
                      )}
                      <dt className="text-subtle">H3 index</dt>
                      <dd className="num text-right text-[10.5px] text-muted">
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

              <div className="mt-1.5 flex items-center justify-between gap-3">
                <div className="flex items-baseline gap-1">
                  <span
                    className={cn(
                      "num text-[32px] font-medium leading-none tracking-[-0.03em]",
                      scoreTextClass(r.band.key),
                    )}
                  >
                    {fmtScore(r.score)}
                  </span>
                  <span className="num text-[12px] text-subtle">/ 10</span>
                </div>
                <div className="min-w-0 text-right">
                  <div
                    className={cn(
                      "text-[12px] font-medium leading-tight",
                      scoreTextClass(r.band.key),
                    )}
                  >
                    {r.band.label}
                  </div>
                  <Hint
                    side="left"
                    content="Preliminary geospatial screen derived from published statewide datasets. Not a permitting, zoning, or interconnection determination."
                  >
                    <button
                      type="button"
                      className="mt-0.5 text-[10.5px] leading-tight text-subtle underline decoration-white/20 decoration-dotted underline-offset-3 transition-colors hover:text-muted focus-visible:text-fg"
                    >
                      Screening estimate
                    </button>
                  </Hint>
                </div>
              </div>
            </div>

            {/* SECTION 2: Key metrics (no row dividers, minimal icons, accessible tooltips) */}
            <dl className="space-y-0.5 border-t border-line px-(--ui-pad) py-2">
              <MetricRow
                label={`Grid distance (${preset.requiredKv} kV+)`}
                value={gridDistance}
                hint={`Distance to the nearest mapped ${preset.requiredKv} kV or higher line assumed for ${mw} MW. Distance does not indicate available interconnection capacity.`}
              />
              <MetricRow
                label="Annual power cost"
                value={cost ? fmtUsd(cost.annualElectricityUsd) : "—"}
                hint={
                  scenario
                    ? `Modeled annual electricity spend for ${scenario.itMw} MW IT load at PUE ${scenario.pue.toFixed(2)}. Adjust assumptions in the Cost tab.`
                    : "Modeled annual electricity cost."
                }
              />
              <MetricRow
                label="Flood classification"
                value={floodLabel}
                descriptive
                tone={
                  selected.flood_100yr
                    ? "bad"
                    : selected.flood_500yr
                      ? "warn"
                      : undefined
                }
              />
              {!r.excluded && (
                <>
                  <MetricRow
                    label="Buildability"
                    value={
                      r.buildability === null
                        ? "No data"
                        : `${r.buildability.toFixed(1)} / 10`
                    }
                    missing={r.buildability === null}
                    onClick={() => showGroup("buildability")}
                  />
                  <MetricRow
                    label="Community"
                    value={
                      r.community === null
                        ? "No data"
                        : `${r.community.toFixed(1)} / 10`
                    }
                    missing={r.community === null}
                    onClick={() => showGroup("community")}
                  />
                </>
              )}
              {!r.excluded && r.bonuses.length > 0 && (
                <div className="pt-0.5">
                  <InspectorDisclosure
                    label={
                      <span className="flex flex-1 items-baseline justify-between gap-2">
                        <span className="text-[12px] text-muted">Bonuses</span>
                        <span className="num text-[12px] text-ok">
                          +{r.bonusTotal.toFixed(1)}
                        </span>
                      </span>
                    }
                  >
                    <ul className="space-y-1 pb-1 pl-[15px] pt-0.5">
                      {r.bonuses.map((b) => (
                        <li
                          key={b.key}
                          className="flex items-baseline justify-between gap-2 text-[11px]"
                        >
                          <span className="min-w-0 text-subtle">{b.label}</span>
                          <span className="num shrink-0 text-ok">
                            +{b.amount.toFixed(1)}
                          </span>
                        </li>
                      ))}
                      {r.bonusTotal <
                        r.bonuses.reduce((s, b) => s + b.amount, 0) && (
                        <li className="text-[10.5px] text-subtle">
                          Capped at +{r.bonusTotal.toFixed(1)}
                        </li>
                      )}
                    </ul>
                  </InspectorDisclosure>
                </div>
              )}
            </dl>

            {/* SECTION 3: Grouped Site findings (Constraints expanded; others collapsed) */}
            <SiteFindings
              result={r}
              hex={selected}
              evidence={evidence}
              onFactor={showFactor}
            />
          </motion.div>

          {/* SECTION 4: Detailed analysis tabs */}
          <Tabs.Root
            value={tab}
            onValueChange={(value) => {
              setTab(value);
              setTarget(null);
            }}
          >
            <Tabs.List
              aria-label="Site evidence"
              className="inspector-tabs flex h-(--ui-tab) items-stretch justify-between gap-2 border-y border-line bg-panel px-(--ui-pad)"
            >
              <InspectorTab value="factors" active={tab === "factors"}>
                Factors
              </InspectorTab>
              <InspectorTab
                value="measurements"
                active={tab === "measurements"}
              >
                Measurements
              </InspectorTab>
              <InspectorTab value="cost" active={tab === "cost"}>
                Cost
              </InspectorTab>
              <InspectorTab value="eo658" active={tab === "eo658"}>
                EO 658
              </InspectorTab>
            </Tabs.List>

            <Tabs.Content
              value="factors"
              className="px-(--ui-pad) pb-4 pt-2 outline-none"
            >
              <motion.div
                key="factors"
                initial={{ opacity: 0, y: 2 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.14, ease: EASE_OUT }}
              >
                <ScoreBreakdown
                  evidence={evidence}
                  target={target}
                  expandedGroup={expandedGroup}
                />
              </motion.div>
            </Tabs.Content>

            <Tabs.Content
              value="measurements"
              className="px-(--ui-pad) pb-4 pt-2.5 outline-none"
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

            <Tabs.Content
              value="cost"
              className="px-(--ui-pad) pb-4 pt-2.5 outline-none"
            >
              <motion.div
                key="cost"
                initial={{ opacity: 0, y: 2 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.14, ease: EASE_OUT }}
              >
                <CostEstimate />
              </motion.div>
            </Tabs.Content>

            <Tabs.Content
              value="eo658"
              className="px-(--ui-pad) pb-4 pt-2.5 outline-none"
            >
              <motion.div
                key="eo658"
                initial={{ opacity: 0, y: 2 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.14, ease: EASE_OUT }}
              >
                <div className="flex items-baseline justify-between gap-2 border-b border-line pb-1.5">
                  <h3 className="text-[12px] font-medium text-fg">
                    Executive Order 658
                  </h3>
                  <span className="num text-[11px] text-subtle">
                    {eo.applies
                      ? `Engaged (${mw} MW)`
                      : `Below ${eo.thresholdMw} MW`}
                  </span>
                </div>
                <p className="mt-2 text-[11.5px] leading-[1.45] text-muted">
                  {eo.summary}
                </p>
                {eo.items.length > 0 && (
                  <ul className="mt-2 space-y-0.5">
                    {eo.items.map((item) => (
                      <li key={item.section}>
                        <InspectorDisclosure
                          label={
                            <span className="flex min-w-0 items-baseline gap-1.5">
                              <span className="num shrink-0 text-[11px] text-subtle">
                                {item.section.replace("Section ", "§")}
                              </span>
                              <span className="truncate text-[11.5px] text-fg/92">
                                {item.title}
                              </span>
                            </span>
                          }
                        >
                          <div className="space-y-1.5 pb-2 pl-[16px] pr-1 pt-0.5">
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
                <div className="mt-2.5 flex flex-col gap-1.5 border-t border-line pt-2">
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
              className="border-t border-line px-(--ui-pad) pb-4 pt-2.5"
            >
              <h3 className="mb-1.5 text-[12px] font-medium text-fg">
                Higher-scoring nearby cells
              </h3>
              {alternatives.length === 0 ? (
                <p className="text-[11px] text-subtle">
                  No non-excluded cell within 25 km scores higher at {mw} MW
                  under the {LENS_LABEL[lens]} lens.
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {alternatives.map((a) => (
                    <li key={a.h3}>
                      <button
                        type="button"
                        onClick={() => select(a.h3, { fly: true })}
                        className="-mx-1.5 w-[calc(100%+12px)] rounded-[4px] px-1.5 py-1.5 text-left transition-colors hover:bg-hover"
                      >
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-1.5 text-[12px] text-fg">
                            <Navigation
                              size={10}
                              aria-hidden
                              className="shrink-0 text-accent/80"
                            />
                            <span className="truncate font-medium">
                              {titleCase(a.town)}
                            </span>
                            <span className="num shrink-0 text-[11px] text-subtle">
                              {a.distanceKm.toFixed(1)} km
                            </span>
                          </span>
                          <span className="num shrink-0 text-[12px] font-medium text-accent">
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

        {/* Compact fixed footer */}
        <div className="shrink-0 border-t border-line bg-panel px-(--ui-pad) py-1.5">
          <div className="flex gap-1.5">
            <Button
              variant="primary"
              aria-label="Examine"
              aria-keyshortcuts="B"
              onClick={onOpenBrief}
              className="h-9 flex-1 whitespace-nowrap px-2 text-[11.5px] lg:h-[27px]"
            >
              <Sparkles size={12} aria-hidden />
              Examine
              <Kbd className="ml-0.5 border-bg/15 bg-bg/15 text-bg">B</Kbd>
            </Button>
            <Button
              className="h-9 whitespace-nowrap px-2 text-[11.5px] lg:h-[27px]"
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
              <Target size={12} aria-hidden />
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
    <svg viewBox="0 0 180 110" fill="none" aria-hidden className="mx-auto w-32">
      <g strokeLinejoin="round">
        {[24, 12, 0].map((offset, i) => (
          <g
            key={offset}
            transform={`translate(0 ${offset})`}
            opacity={0.35 + i * 0.3}
          >
            <path
              d="M24 52 90 22 156 52 90 82Z"
              fill="#142327"
              stroke="#4ea698"
              strokeWidth="1.4"
            />
            <path
              d="M46 42 112 72 M68 32 134 62 M134 42 68 72 M112 32 46 62"
              stroke="#58bfaf"
              opacity=".4"
            />
          </g>
        ))}
        <ellipse cx="90" cy="52" rx="17" ry="7" stroke="#58bfaf" />
        <path
          d="M90 50C86 46 72 32 72 21a18 18 0 1 1 36 0c0 11-14 25-18 29Z"
          fill="#58bfaf"
          stroke="#11161b"
          strokeWidth="2.5"
        />
        <circle cx="90" cy="21" r="6" fill="#11161b" />
      </g>
    </svg>
  );
}

function Aside({ children }: { children: React.ReactNode }) {
  return (
    <aside
      id="site-inspector"
      data-tour="site-inspector"
      aria-label="Site inspector"
      className="flex min-h-0 shrink-0 flex-col border-l border-line bg-panel"
      tabIndex={-1}
    >
      {children}
    </aside>
  );
}

function MetricRow({
  label,
  value,
  hint,
  tone,
  missing = false,
  descriptive = false,
  onClick,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: "warn" | "bad";
  missing?: boolean;
  descriptive?: boolean;
  onClick?: () => void;
}) {
  return (
    <div className="flex min-h-[25px] items-center justify-between gap-3 py-0.5">
      <dt className="min-w-0 text-[12px] text-muted">
        {hint ? (
          <Hint content={hint} side="left">
            <button
              type="button"
              className="cursor-help truncate text-left underline decoration-white/20 decoration-dotted underline-offset-3 transition-colors hover:text-fg focus-visible:text-fg"
            >
              {label}
            </button>
          </Hint>
        ) : onClick ? (
          <button
            type="button"
            onClick={onClick}
            className="truncate text-left transition-colors hover:text-fg focus-visible:text-fg"
          >
            {label}
          </button>
        ) : (
          <span className="truncate">{label}</span>
        )}
      </dt>
      <dd
        className={cn(
          "max-w-[54%] shrink-0 text-right text-[12px] leading-tight",
          !descriptive && !missing && "num",
          missing
            ? "text-[11px] italic text-unknown"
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

function SiteFindings({
  result,
  hex,
  evidence,
  onFactor,
}: {
  result: ScoreResult;
  hex: HexRecord;
  evidence: ReturnType<typeof scoreEvidence>;
  onFactor: (key: FactorKey) => void;
}) {
  const { limits, missing } = evidence;
  const checks = result.unresolved.filter(
    (item) => item.severity === "critical",
  );

  // Constraints open by default; secondary categories collapsed.
  const [constraintsOpen, setConstraintsOpen] = React.useState(true);
  const [unverifiedOpen, setUnverifiedOpen] = React.useState(false);
  const [opportunitiesOpen, setOpportunitiesOpen] = React.useState(false);

  const constraintCount = result.excluded
    ? result.exclusionReasons.length
    : limits.length;
  const unverifiedCount = checks.length + missing.length;

  const opportunities: string[] = [];
  if (!result.excluded) {
    if (hex.mlp_town) opportunities.push("Municipal light plant town");
    if (hex.brownfield)
      opportunities.push("Previously developed / brownfield site");
    if (hex.developed_frac_1km !== null && hex.developed_frac_1km >= 0.35) {
      opportunities.push("Waste-heat reuse plausible");
    }
  }

  if (
    constraintCount === 0 &&
    unverifiedCount === 0 &&
    opportunities.length === 0
  ) {
    return null;
  }

  return (
    <section
      aria-label="Site findings"
      className="border-t border-line px-(--ui-pad) py-2"
    >
      <h3 className="mb-1 text-[12px] font-medium text-fg">Site findings</h3>

      <div className="space-y-0.5">
        {constraintCount > 0 && (
          <FindingGroup
            title="Constraints"
            count={constraintCount}
            open={constraintsOpen}
            onToggle={() => setConstraintsOpen((v) => !v)}
          >
            <ul className="space-y-0.5 pb-1 pl-[14px]">
              {result.excluded
                ? result.exclusionReasons.map((reason) => (
                    <li
                      key={reason}
                      className="flex items-start gap-2 py-0.5 text-[11.5px] leading-[1.4] text-bad"
                    >
                      <span
                        aria-hidden
                        className="mt-[5px] size-1.5 shrink-0 rounded-full bg-bad"
                      />
                      <span>{reason}</span>
                    </li>
                  ))
                : limits.map((factor) => (
                    <li key={factor.key}>
                      <button
                        type="button"
                        onClick={() => onFactor(factor.key)}
                        title={factor.label}
                        className="-mx-1 flex w-[calc(100%+8px)] items-center gap-2 rounded-[3px] px-1 py-0.5 text-left text-[11.5px] text-fg/92 transition-colors hover:bg-hover"
                      >
                        <span
                          aria-hidden
                          className="size-1.5 shrink-0 rounded-full bg-warn"
                        />
                        <span className="min-w-0 flex-1 truncate">
                          {factor.label} constraint
                        </span>
                      </button>
                    </li>
                  ))}
            </ul>
            {result.excluded && (
              <p className="pb-1 pl-[28px] text-[10.5px] leading-[1.4] text-subtle">
                Hard screen returns zero before bonuses. Preliminary geospatial
                screen from published polygons, not a legal determination.
              </p>
            )}
          </FindingGroup>
        )}

        {unverifiedCount > 0 && (
          <FindingGroup
            title="Unverified or missing data"
            count={unverifiedCount}
            open={unverifiedOpen}
            onToggle={() => setUnverifiedOpen((v) => !v)}
          >
            <ul className="space-y-0.5 pb-1 pl-[14px]">
              {checks.map((check) => (
                <li key={check.key}>
                  <InspectorDisclosure label={check.label}>
                    <p className="pb-1.5 pl-[16px] pr-1 pt-0.5 text-[11px] leading-[1.45] text-subtle">
                      {check.detail}
                    </p>
                  </InspectorDisclosure>
                </li>
              ))}
              {missing.map((factor) => (
                <li key={factor.key}>
                  <button
                    type="button"
                    onClick={() => onFactor(factor.key)}
                    className="-mx-1 flex w-[calc(100%+8px)] items-center gap-1.5 rounded-[3px] px-1 py-0.5 text-left text-[11.5px] text-unknown transition-colors hover:bg-hover hover:text-fg"
                  >
                    <CircleDashed
                      size={11}
                      aria-hidden
                      className="shrink-0 text-unknown/85"
                    />
                    <span className="min-w-0 flex-1 truncate">
                      {factor.label} data unavailable
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </FindingGroup>
        )}

        {opportunities.length > 0 && (
          <FindingGroup
            title="Opportunities"
            count={opportunities.length}
            open={opportunitiesOpen}
            onToggle={() => setOpportunitiesOpen((v) => !v)}
          >
            <ul className="space-y-0.5 pb-1 pl-[14px]">
              {opportunities.map((text) => (
                <li
                  key={text}
                  className="flex items-center gap-2 py-0.5 text-[11.5px] text-muted"
                >
                  <span
                    aria-hidden
                    className="size-1.5 shrink-0 rounded-full bg-ok/85"
                  />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </FindingGroup>
        )}
      </div>
    </section>
  );
}

function FindingGroup({
  title,
  count,
  open,
  onToggle,
  children,
}: {
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const id = React.useId();
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
        className="-mx-1 flex min-h-[25px] w-[calc(100%+8px)] items-center justify-between gap-2 rounded-[3px] px-1 py-0.5 text-left transition-colors hover:bg-hover"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <ChevronRight
            size={10}
            aria-hidden
            className={cn(
              "shrink-0 text-subtle transition-transform duration-150",
              open && "rotate-90 text-muted",
            )}
          />
          <span className="truncate text-[11.5px] font-medium text-muted">
            {title}
          </span>
        </span>
        <span className="num shrink-0 text-[11px] text-subtle">{count}</span>
      </button>
      <Disclosure id={id} open={open}>
        {children}
      </Disclosure>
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
        className="-mx-1 flex min-h-[24px] w-[calc(100%+8px)] items-center gap-1.5 rounded-[3px] px-1 py-0.5 text-left text-[11.5px] text-muted transition-colors hover:bg-hover hover:text-fg"
        aria-controls={id}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <ChevronRight
          size={10}
          aria-hidden
          className={cn(
            "shrink-0 text-subtle transition-transform duration-150",
            open && "rotate-90 text-muted",
          )}
        />
        <span className="min-w-0 flex-1 truncate">{label}</span>
      </button>
      <Disclosure id={id} open={open}>
        {children}
      </Disclosure>
    </>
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
      className="relative flex shrink-0 items-center justify-center whitespace-nowrap px-0.5 text-[11.5px] font-medium text-subtle transition-colors duration-150 hover:text-muted data-[state=active]:text-fg"
      data-tab={value}
    >
      {children}
      {active && (
        <motion.span
          layoutId="inspector-tab-indicator"
          aria-hidden
          transition={{ duration: 0.16, ease: EASE_OUT }}
          className="pointer-events-none absolute inset-x-0 -bottom-px h-[1.5px] bg-accent"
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
          "atlas-action inline-flex size-[28px] items-center justify-center rounded-[4px]",
          "disabled:cursor-not-allowed disabled:opacity-45",
          pressed
            ? "bg-accent-muted text-accent"
            : "text-muted hover:bg-hover hover:text-fg",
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

/** Raw measurements grouped into logical analytical categories (no per-row dividers). */
function MeasurementsTable({ hex }: { hex: HexRecord }) {
  const { meta } = useAtlas();

  const groups: {
    title: string;
    sourceId?: string;
    rows: [string, string | null][];
  }[] = [
    {
      title: "Land & community",
      sourceId: "massgis_lclu2016",
      rows: [
        ["Land use (2016)", hex.land_use_name],
        ["Land cover (2016)", hex.land_cover_name],
        ["Residents within 1 km", fmtInt(hex.pop_1km)],
        ["School or hospital ≤ 500 m", boolLabel(hex.school_or_hospital_500m)],
        [
          "EJ block group",
          hex.in_ej
            ? `Yes — ${hex.ej_criteria ?? "designated"}`
            : hex.near_ej_1mi
              ? `≤ 1 mi (${fmtKm(hex.d_ej_km)})`
              : `Nearest ${fmtKm(hex.d_ej_km)}`,
        ],
        [
          "Developed share (1 km)",
          hex.developed_frac_1km === null
            ? "Not available"
            : `${Math.round(hex.developed_frac_1km * 100)}%`,
        ],
        ["AUL site ≤ 500 m", boolLabel(hex.aul_site_500m)],
      ],
    },
    {
      title: "Grid & energy",
      sourceId: "osm_power_lines",
      rows: [
        ["Nearest 69 kV+ line", fmtKm(hex.d_tx69_km)],
        ["Nearest 115 kV+ line", fmtKm(hex.d_tx115_km)],
        ["Nearest 345 kV+ line", fmtKm(hex.d_tx345_km)],
        ["Clean generator (proxy)", fmtKm(hex.d_clean_km)],
        ["Municipal light plant", boolLabel(hex.mlp_town)],
      ],
    },
    {
      title: "Water & climate",
      sourceId: "fema_nfhl",
      rows: [
        ["Drinking water Zone II", fmtKm(hex.d_dw_zone2_km)],
        ["Surface water watershed", boolLabel(hex.in_sw_supply_watershed)],
        ["Sea level rise (≤ 3 ft)", boolLabel(hex.coastal_slr)],
        ["Basin water stress index", "Not available"],
      ],
    },
    {
      title: "Connectivity",
      rows: [
        ["Nearest major highway", `${fmtKm(hex.d_highway_km)} (road, not fiber)`],
        ["Fiber route", "Not available"],
      ],
    },
  ];

  return (
    <div className="space-y-3">
      {groups.map((group) => {
        const src = group.sourceId ? meta?.sources[group.sourceId] : undefined;
        return (
          <section key={group.title}>
            <div className="mb-1 flex items-baseline justify-between gap-2 border-b border-line pb-1">
              <h4 className="text-[11.5px] font-medium text-fg">
                {group.title}
              </h4>
              {src && (
                <a
                  href={src.landing_page ?? src.url}
                  target="_blank"
                  rel="noreferrer"
                  title={`${src.name} — ${src.vintage}`}
                  className="shrink-0 text-[10.5px] text-sky-400 transition-colors hover:text-sky-300 hover:underline"
                >
                  {formatSourceTag(src.vintage)}
                </a>
              )}
            </div>
            <table className="w-full table-fixed border-collapse text-[11.5px]">
              <colgroup>
                <col />
                <col className="w-[46%]" />
              </colgroup>
              <tbody>
                {group.rows.map(([label, value]) => {
                  const missing =
                    value === null || value.startsWith("Not available");
                  return (
                    <tr key={label}>
                      <th
                        scope="row"
                        className="py-0.5 pr-2 text-left align-top font-normal text-subtle"
                      >
                        {label}
                      </th>
                      <td
                        className={cn(
                          "py-0.5 text-right align-top",
                          missing
                            ? "text-[11px] italic text-unknown"
                            : "num text-fg/92",
                        )}
                      >
                        {value ?? "Not available"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}
    </div>
  );
}

function formatSourceTag(vintage: string): string {
  const year = vintage.match(/\b(19|20)\d{2}\b/)?.[0];
  if (year && vintage.length <= 14) return vintage;
  if (year) return year;
  return "Source";
}
