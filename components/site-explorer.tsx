"use client";

import * as React from "react";
import * as Slider from "@radix-ui/react-slider";
import * as Tabs from "@radix-ui/react-tabs";
import { MotionConfig, motion } from "motion/react";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Columns3,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { useAtlas } from "./atlas-provider";
import { Button, Kbd, Skeleton, Toggle } from "./ui/primitives";
import { Disclosure } from "./ui/motion";
import { Hint, InfoDot } from "./ui/info";
import { gridKm, rankSites, type RankedSite } from "@/lib/alternatives";
import { fmtKm, fmtScore, titleCase } from "@/lib/format";
import { LAND_CLASS_LABEL, presetFor } from "@/lib/weights";
import type { Band, HexRecord, LandClass } from "@/lib/types";
import { cn } from "@/lib/utils";

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const LAND_FILTERS: LandClass[] = [
  "industrial",
  "commercial",
  "other_developed",
  "open_land",
  "agriculture",
];

/** Column-width labels; full label is always in the cell's title attribute. */
const LAND_SHORT: Record<LandClass, string> = {
  industrial: "Ind.",
  commercial: "Comm.",
  other_developed: "Dev.",
  open_land: "Open",
  agriculture: "Agri.",
  forest: "For.",
  residential: "Res.",
};

const LAND_ORDER: LandClass[] = [
  "industrial",
  "commercial",
  "other_developed",
  "open_land",
  "agriculture",
  "forest",
  "residential",
];

const LAND_FILTER_LABEL: Record<LandClass, string> = {
  industrial: "Industrial",
  commercial: "Commercial",
  other_developed: "Other dev.",
  open_land: "Open land",
  agriculture: "Agriculture",
  forest: "Forest",
  residential: "Residential",
};

const PAGE_SIZE = 15;

type SortKey = "rank" | "town" | "land" | "grid" | "score";
type SortDir = "asc" | "desc";

interface Row extends RankedSite {
  rank: number;
  gridKm: number | null;
}

function compareRows(a: Row, b: Row, key: SortKey): number {
  switch (key) {
    case "rank":
      return a.rank - b.rank;
    case "score":
      return (a.result.score ?? 0) - (b.result.score ?? 0) || b.rank - a.rank;
    case "town":
      return (
        (a.hex.town ?? "").localeCompare(b.hex.town ?? "") || a.rank - b.rank
      );
    case "land": {
      const ia = a.hex.land_class ? LAND_ORDER.indexOf(a.hex.land_class) : 99;
      const ib = b.hex.land_class ? LAND_ORDER.indexOf(b.hex.land_class) : 99;
      return ia - ib || a.rank - b.rank;
    }
    case "grid":
      return (a.gridKm ?? Infinity) - (b.gridKm ?? Infinity) || a.rank - b.rank;
  }
}

function scoreColor(key: Band["key"], color: string): string {
  return key === "fatal" ? "var(--color-unknown)" : color;
}

export function SiteExplorer({
  onOpenCompare,
  onInspect,
  onClose,
  searchSignal = 0,
}: {
  onOpenCompare: () => void;
  onInspect: () => void;
  onClose: () => void;
  /** Bumped by the `/` shortcut and the command menu to focus the town search. */
  searchSignal?: number;
}) {
  const { pinned } = useAtlas();
  const [tab, setTab] = React.useState<"ranked" | "pinned">("ranked");

  const lastSignal = React.useRef(searchSignal);
  React.useEffect(() => {
    if (searchSignal === lastSignal.current) return;
    lastSignal.current = searchSignal;
    setTab("ranked");
    setTimeout(() => {
      const input = document.getElementById(
        "explorer-search",
      ) as HTMLInputElement | null;
      input?.focus();
      input?.select();
    }, 0);
  }, [searchSignal]);

  return (
    <MotionConfig reducedMotion="user">
      <aside
        data-tour="ranked-sites"
        aria-label="Site explorer"
        className="site-explorer flex shrink-0 flex-col border-r border-line bg-panel"
      >
        <Tabs.Root
          value={tab}
          onValueChange={(v) => setTab(v as "ranked" | "pinned")}
          className="flex min-h-0 flex-1 flex-col"
        >
          <Tabs.List
            aria-label="Explorer views"
            className="flex h-11 shrink-0 items-stretch gap-4 border-b border-line px-3 lg:h-[36px] lg:px-2.5"
          >
            <TabTrigger value="ranked" active={tab === "ranked"}>
              Ranked sites
            </TabTrigger>
            <TabTrigger value="pinned" active={tab === "pinned"}>
              <span>Pinned</span>
              <span className="num ml-1 text-[11px] font-normal text-subtle">
                {pinned.length}/3
              </span>
            </TabTrigger>
            <Button
              variant="ghost"
              aria-label="Close explorer"
              className="ml-auto hidden size-7 self-center px-0 lg:flex workspace:hidden"
              onClick={onClose}
            >
              <X size={14} aria-hidden />
            </Button>
          </Tabs.List>

          <Tabs.Content
            value="ranked"
            className="flex min-h-0 flex-1 flex-col outline-none"
          >
            <RankedView onInspect={onInspect} />
          </Tabs.Content>
          <Tabs.Content
            value="pinned"
            className="flex min-h-0 flex-1 flex-col outline-none"
          >
            <PinnedView onInspect={onInspect} onOpenCompare={onOpenCompare} />
          </Tabs.Content>
        </Tabs.Root>
      </aside>
    </MotionConfig>
  );
}

function TabTrigger({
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
      className="relative flex items-center whitespace-nowrap px-0.5 text-[12.5px] font-medium text-subtle transition-colors duration-150 hover:text-muted data-[state=active]:text-fg"
    >
      {children}
      {active && (
        <motion.span
          layoutId="explorer-tab-indicator"
          aria-hidden
          transition={{ duration: 0.16, ease: EASE_OUT }}
          className="pointer-events-none absolute inset-x-0 -bottom-px h-[1.5px] bg-accent"
        />
      )}
    </Tabs.Trigger>
  );
}

/* ------------------------------------------------------------ ranked view */

function RankedView({ onInspect }: { onInspect: () => void }) {
  const {
    index,
    loading,
    mw,
    cooling,
    lens,
    filters,
    setFilters,
    select,
    selected,
  } = useAtlas();

  const [showFilters, setShowFilters] = React.useState(false);
  const [showColumns, setShowColumns] = React.useState(false);
  const [landPreference, setLandPreference] = React.useState<
    "auto" | "show" | "hide"
  >("auto");
  const [debounced, setDebounced] = React.useState(filters.query);
  const [sort, setSort] = React.useState<{ key: SortKey; dir: SortDir }>({
    key: "rank",
    dir: "asc",
  });
  const [page, setPage] = React.useState(0);

  // Local draft values keep slider dragging at 60fps without recomputing
  // rankSites across 36k cells on every pointer-move pixel.
  const [scoreDraft, setScoreDraft] = React.useState<[number, number]>([
    filters.minScore,
    filters.maxScore,
  ]);
  const [gridDraft, setGridDraft] = React.useState<number>(
    filters.maxGridKm ?? 15,
  );

  React.useEffect(() => {
    setScoreDraft([filters.minScore, filters.maxScore]);
  }, [filters.minScore, filters.maxScore]);

  React.useEffect(() => {
    setGridDraft(filters.maxGridKm ?? 15);
  }, [filters.maxGridKm]);

  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(filters.query), 180);
    return () => clearTimeout(t);
  }, [filters.query]);

  const {
    landClasses,
    excludeFloodplain,
    excludeEj,
    maxGridKm,
    minScore,
    maxScore,
  } = filters;

  const ranked = React.useMemo<Row[]>(() => {
    if (!index) return [];
    const base = rankSites(index, {
      mw,
      cooling,
      lens,
      town: debounced || undefined,
      landClasses: landClasses.length ? landClasses : undefined,
      excludeFloodplain,
      excludeEj,
      maxGridKm: maxGridKm ?? undefined,
      limit: Number.POSITIVE_INFINITY,
    });

    const filtered =
      minScore <= 0 && maxScore >= 10
        ? base
        : base.filter((row) => {
            const s = row.result.score;
            if (s === null) return false;
            return s >= minScore && s <= maxScore;
          });

    return filtered.map((r, i) => ({
      ...r,
      rank: i + 1,
      gridKm: gridKm(r.hex, mw),
    }));
  }, [
    index,
    mw,
    cooling,
    lens,
    debounced,
    landClasses,
    excludeFloodplain,
    excludeEj,
    maxGridKm,
    minScore,
    maxScore,
  ]);

  const sorted = React.useMemo(() => {
    if (sort.key === "rank" && sort.dir === "asc") return ranked;
    const out = [...ranked].sort((a, b) => compareRows(a, b, sort.key));
    return sort.dir === "desc" ? out.reverse() : out;
  }, [ranked, sort]);

  React.useEffect(() => setPage(0), [ranked, sort]);

  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const rows = React.useMemo(
    () => sorted.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE),
    [sorted, current],
  );

  // If Land class is identical across most visible rows, hide it by default
  // while keeping it available through column settings.
  const landMostlySame = React.useMemo(() => {
    if (rows.length < 5) return false;
    const counts = new Map<string, number>();
    for (const r of rows) {
      const key = r.hex.land_class ?? "none";
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const max = Math.max(...counts.values());
    return max / rows.length >= 0.8;
  }, [rows]);

  const showLand =
    landPreference === "show"
      ? true
      : landPreference === "hide"
        ? false
        : !landMostlySame;

  const scroller = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    if (scroller.current && rows.length) scroller.current.scrollTop = 0;
  }, [rows]);

  React.useEffect(() => {
    if (!selected || !scroller.current?.clientHeight) return;
    const active = scroller.current.querySelector<HTMLElement>(
      '[aria-current="true"]',
    );
    active?.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [selected]);

  const toggleSort = (key: SortKey) =>
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === "asc" ? "desc" : "asc" }
        : { key, dir: key === "score" ? "desc" : "asc" },
    );

  const toggleLand = (c: LandClass) => {
    setFilters({
      landClasses: filters.landClasses.includes(c)
        ? filters.landClasses.filter((x) => x !== c)
        : [...filters.landClasses, c],
    });
  };

  const kv = presetFor(mw).requiredKv;

  const hasScoreDraft = scoreDraft[0] > 0 || scoreDraft[1] < 10;
  const scoreDraftLabel = !hasScoreDraft
    ? "any"
    : scoreDraft[1] >= 10
      ? `≥ ${scoreDraft[0].toFixed(1)}`
      : scoreDraft[0] <= 0
        ? `≤ ${scoreDraft[1].toFixed(1)}`
        : `${scoreDraft[0].toFixed(1)}–${scoreDraft[1].toFixed(1)}`;
  const gridDraftLabel = gridDraft >= 15 ? "any" : `≤ ${gridDraft} km`;

  const hasScoreFilter = minScore > 0 || maxScore < 10;
  const scoreRangeLabel = !hasScoreFilter
    ? "any"
    : maxScore >= 10
      ? `≥ ${minScore.toFixed(1)}`
      : minScore <= 0
        ? `≤ ${maxScore.toFixed(1)}`
        : `${minScore.toFixed(1)}–${maxScore.toFixed(1)}`;

  const chips: { key: string; label: string; clear: () => void }[] = [
    ...(hasScoreFilter
      ? [
          {
            key: "score",
            label: `Score ${scoreRangeLabel}`,
            clear: () => setFilters({ minScore: 0, maxScore: 10 }),
          },
        ]
      : []),
    ...filters.landClasses.map((c) => ({
      key: `land-${c}`,
      label: LAND_CLASS_LABEL[c as LandClass],
      clear: () => toggleLand(c as LandClass),
    })),
    ...(filters.excludeFloodplain
      ? [
          {
            key: "flood",
            label: "No floodplain",
            clear: () => setFilters({ excludeFloodplain: false }),
          },
        ]
      : []),
    ...(filters.excludeEj
      ? [
          {
            key: "ej",
            label: "No EJ areas",
            clear: () => setFilters({ excludeEj: false }),
          },
        ]
      : []),
    ...(filters.maxGridKm !== null
      ? [
          {
            key: "grid",
            label: `${kv} kV+ ≤ ${filters.maxGridKm} km`,
            clear: () => setFilters({ maxGridKm: null }),
          },
        ]
      : []),
  ];

  const clearAll = () =>
    setFilters({
      landClasses: [],
      excludeFloodplain: false,
      excludeEj: false,
      maxGridKm: null,
      minScore: 0,
      maxScore: 10,
    });

  const excludedCount = React.useMemo(
    () => index?.all.filter((h) => h.excluded).length ?? 0,
    [index],
  );

  const colCount = showLand ? 5 : 4;

  return (
    <>
      {/* Search, filter & column controls */}
      <div className="flex shrink-0 items-center gap-1.5 px-2.5 py-2">
        <label className="relative block min-w-0 flex-1">
          <span className="sr-only">Search by municipality</span>
          <Search
            size={13}
            aria-hidden
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-subtle"
          />
          <input
            id="explorer-search"
            value={filters.query}
            onChange={(e) => setFilters({ query: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setFilters({ query: "" });
                (e.target as HTMLInputElement).blur();
              }
            }}
            placeholder="Search by town"
            className="atlas-focus h-9 w-full rounded-[4px] border border-line bg-bg/80 pl-8 pr-7 text-[12px] text-fg placeholder:text-subtle hover:border-white/15 focus-visible:border-accent lg:h-[30px]"
          />
          {filters.query ? (
            <button
              type="button"
              onClick={() => setFilters({ query: "" })}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-subtle hover:text-fg"
            >
              <X size={12} aria-hidden />
            </button>
          ) : (
            <Kbd className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 border-line/80 bg-transparent text-subtle">
              /
            </Kbd>
          )}
        </label>
        <button
          type="button"
          onClick={() => {
            setShowFilters((v) => !v);
            setShowColumns(false);
          }}
          aria-label="Filters"
          title="Filter by land, flood risk, EJ and grid distance"
          aria-expanded={showFilters}
          aria-controls="explorer-filters"
          className="atlas-action relative grid size-9 shrink-0 place-items-center rounded-[4px] border border-line bg-raised/60 text-muted transition-colors hover:bg-hover hover:text-fg aria-expanded:border-accent/60 aria-expanded:bg-accent-muted aria-expanded:text-accent lg:size-[30px]"
        >
          <SlidersHorizontal size={13} aria-hidden />
          {chips.length > 0 && (
            <span
              aria-hidden
              className="absolute right-1 top-1 size-1.5 rounded-full bg-accent"
            />
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            setShowColumns((v) => !v);
            setShowFilters(false);
          }}
          aria-label="Columns"
          title="Column visibility"
          aria-expanded={showColumns}
          aria-controls="explorer-columns"
          className="atlas-action hidden size-[30px] shrink-0 place-items-center rounded-[4px] border border-line bg-raised/60 text-muted transition-colors hover:bg-hover hover:text-fg aria-expanded:border-accent/60 aria-expanded:bg-accent-muted aria-expanded:text-accent lg:grid"
        >
          <Columns3 size={13} aria-hidden />
        </button>
      </div>

      {/* Active filters & disclosures */}
      <div className="max-h-[55%] shrink-0 overflow-y-auto">
        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 px-2.5 pb-2">
            <ul
              aria-label="Active filters"
              className="flex min-w-0 flex-1 flex-wrap gap-1"
            >
              {chips.map((c) => (
                <li key={c.key}>
                  <button
                    type="button"
                    onClick={c.clear}
                    aria-label={`Remove filter: ${c.label}`}
                    className="inline-flex h-5 items-center gap-1 rounded-[3px] border border-line bg-raised px-1.5 text-[10.5px] text-muted transition-colors hover:border-white/20 hover:text-fg"
                  >
                    {c.label}
                    <X size={9} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={clearAll}
              className="shrink-0 text-[11px] text-subtle hover:text-fg"
            >
              Clear
            </button>
          </div>
        )}

        <Disclosure id="explorer-columns" open={showColumns}>
          <div className="border-t border-line px-2.5 py-2">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-medium text-muted">
                Columns
              </span>
              {landMostlySame && landPreference === "auto" && (
                <span className="text-[10.5px] text-subtle">
                  Land auto-hidden
                </span>
              )}
            </div>
            <Toggle
              label="Land class (2016)"
              checked={showLand}
              onChange={(checked) => setLandPreference(checked ? "show" : "hide")}
            />
          </div>
        </Disclosure>

        <Disclosure id="explorer-filters" open={showFilters}>
          <div className="divide-y divide-line border-t border-line bg-bg/35 px-2.5">
            {/* Score range & Grid distance */}
            <div className="space-y-2.5 py-2.5">
              <div className="min-w-0">
                <div className="mb-1.5 flex items-baseline justify-between gap-1">
                  <span className="truncate text-[11px] font-medium text-muted">
                    Score
                  </span>
                  <span
                    className={cn(
                      "num shrink-0 text-[10.5px]",
                      hasScoreDraft ? "text-fg" : "text-subtle",
                    )}
                  >
                    {scoreDraftLabel}
                  </span>
                </div>
                <Slider.Root
                  value={scoreDraft}
                  min={0}
                  max={10}
                  step={0.5}
                  minStepsBetweenThumbs={1}
                  onValueChange={(v) => setScoreDraft([v[0], v[1]])}
                  onValueCommit={([lo, hi]) =>
                    setFilters({ minScore: lo, maxScore: hi })
                  }
                  aria-label="Filter by suitability score range"
                  className="relative flex h-5 w-full touch-none items-center"
                >
                  <Slider.Track className="relative h-[2px] w-full grow rounded-full bg-white/12">
                    <Slider.Range className="absolute h-full rounded-full bg-accent/85" />
                  </Slider.Track>
                  <Slider.Thumb
                    aria-label="Minimum score"
                    className="block size-3 cursor-grab rounded-full border border-accent bg-panel active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-accent"
                  />
                  <Slider.Thumb
                    aria-label="Maximum score"
                    className="block size-3 cursor-grab rounded-full border border-accent bg-panel active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-accent"
                  />
                </Slider.Root>
              </div>

              <div className="min-w-0">
                <div className="mb-1.5 flex items-baseline justify-between gap-1">
                  <span className="num truncate text-[11px] font-medium text-muted">
                    {kv} kV+
                  </span>
                  <span
                    className={cn(
                      "num shrink-0 text-[10.5px]",
                      gridDraft < 15 ? "text-fg" : "text-subtle",
                    )}
                  >
                    {gridDraftLabel}
                  </span>
                </div>
                <Slider.Root
                  value={[gridDraft]}
                  min={0.5}
                  max={15}
                  step={0.5}
                  onValueChange={([v]) => setGridDraft(v)}
                  onValueCommit={([v]) =>
                    setFilters({ maxGridKm: v >= 15 ? null : v })
                  }
                  className="relative flex h-5 w-full touch-none items-center"
                >
                  <Slider.Track className="relative h-[2px] w-full grow rounded-full bg-white/12">
                    <Slider.Range className="absolute h-full rounded-full bg-accent/85" />
                  </Slider.Track>
                  <Slider.Thumb
                    aria-label={`Maximum distance to a mapped ${kv} kV line`}
                    className="block size-3 cursor-grab rounded-full border border-accent bg-panel active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-accent"
                  />
                </Slider.Root>
              </div>
            </div>

            {/* Land class */}
            <div className="py-2.5">
              <div className="mb-1.5 flex items-center gap-1.5">
                <span className="text-[11px] font-medium text-muted">
                  Land class, 2016
                </span>
                <InfoDot
                  content={
                    <>
                      MassGIS 2016 Land Cover / Land Use at the cell center.
                      Land class does not indicate zoning or parcel
                      availability.
                    </>
                  }
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {LAND_FILTERS.map((c) => {
                  const on = filters.landClasses.includes(c);
                  return (
                    <button
                      key={c}
                      type="button"
                      title={LAND_CLASS_LABEL[c]}
                      onClick={() => toggleLand(c)}
                      aria-pressed={on}
                      className={cn(
                        "atlas-action h-[24px] rounded-[3px] border px-2 text-[11px] transition-colors",
                        on
                          ? "border-accent/60 bg-accent-muted text-accent"
                          : "border-line bg-raised/60 text-muted hover:border-white/18 hover:bg-hover hover:text-fg",
                      )}
                    >
                      {LAND_FILTER_LABEL[c]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Exclusions */}
            <div className="py-1.5">
              <Toggle
                label="Exclude mapped floodplain"
                checked={filters.excludeFloodplain}
                onChange={(v) => setFilters({ excludeFloodplain: v })}
              />
              <Toggle
                label="Exclude EJ areas"
                checked={filters.excludeEj}
                onChange={(v) => setFilters({ excludeEj: v })}
              />
              {filters.excludeEj && (
                <p className="px-1.5 pb-1 pt-0.5 text-[10.5px] leading-snug text-warn/85">
                  Excluding EJ areas from search results does not address
                  statutory community-benefit requirements under EO 658.
                </p>
              )}
            </div>
          </div>
        </Disclosure>
      </div>

      {/* Data table */}
      <div className="flex min-h-0 flex-1 flex-col border-t border-line">
        <div
          ref={scroller}
          className="atlas-scroll min-h-0 flex-1 overflow-y-auto"
        >
          <table className="w-full table-fixed border-collapse text-[12px]">
            <caption className="sr-only">
              Screening cells that pass hard exclusions, ranked by suitability
              at {mw} MW
            </caption>
            <colgroup>
              <col className="w-[34px] lg:w-[30px]" />
              <col />
              {showLand && (
                <col className="explorer-col-land w-[44px] lg:w-[40px]" />
              )}
              <col className="w-[62px] lg:w-[58px]" />
              <col className="w-[52px] lg:w-[50px]" />
            </colgroup>
            <thead className="sticky top-0 z-10 bg-panel">
              <tr className="border-b border-line">
                <SortHeader
                  label="#"
                  k="rank"
                  sort={sort}
                  onSort={toggleSort}
                />
                <SortHeader
                  label="Town"
                  k="town"
                  sort={sort}
                  onSort={toggleSort}
                  align="left"
                />
                {showLand && (
                  <SortHeader
                    label="Land"
                    k="land"
                    sort={sort}
                    onSort={toggleSort}
                    className="explorer-col-land"
                    hint="MassGIS 2016 land class at the cell center. Not zoning or availability."
                  />
                )}
                <SortHeader
                  label="Grid"
                  k="grid"
                  sort={sort}
                  onSort={toggleSort}
                  hint={`Distance to the nearest mapped ${kv} kV+ line assumed for ${mw} MW. Distance does not indicate available capacity.`}
                />
                <SortHeader
                  label="Score"
                  k="score"
                  sort={sort}
                  onSort={toggleSort}
                />
              </tr>
            </thead>
            <tbody className="atlas-results">
              {loading &&
                Array.from({ length: PAGE_SIZE }).map((_, i) => (
                  <tr key={i} className="h-[46px] border-b border-line/60 lg:h-[42px]">
                    <td colSpan={colCount} className="px-2">
                      <Skeleton className="h-3 w-full rounded-[2px]" />
                    </td>
                  </tr>
                ))}

              {!loading && sorted.length === 0 && (
                <tr>
                  <td
                    colSpan={colCount}
                    className="px-2.5 py-5 text-[11.5px] leading-snug text-subtle"
                  >
                    No cell matches these filters. Hard exclusions remove{" "}
                    {excludedCount.toLocaleString()} of{" "}
                    {index ? index.size.toLocaleString() : "—"} cells before
                    ranking.
                  </td>
                </tr>
              )}

              {!loading &&
                rows.map((row) => {
                  const isSel = selected?.h3 === row.hex.h3;
                  const go = () => {
                    select(row.hex.h3, { fly: true });
                    onInspect();
                  };
                  return (
                    <tr
                      key={row.hex.h3}
                      onClick={go}
                      aria-current={isSel ? "true" : undefined}
                      className={cn(
                        "h-[46px] cursor-pointer border-b border-line/60 transition-colors duration-120 lg:h-[42px]",
                        isSel ? "bg-accent-muted" : "hover:bg-hover",
                      )}
                    >
                      <td className="num px-1.5 text-right text-[12px] text-subtle">
                        {row.rank}
                      </td>
                      <td className="min-w-0 px-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            go();
                          }}
                          title={`${titleCase(row.hex.town)} · cell ${row.hex.h3}`}
                          className="flex w-full min-w-0 items-center gap-1.5 rounded-[3px] text-left"
                        >
                          <span
                            className={cn(
                              "min-w-0 truncate text-[13px]",
                              isSel ? "font-medium text-accent" : "text-fg",
                            )}
                          >
                            {titleCase(row.hex.town)}
                          </span>
                          <RowFlags hex={row.hex} />
                        </button>
                      </td>
                      {showLand && (
                        <td
                          className="explorer-col-land px-1 text-right text-[11.5px] text-subtle"
                          title={
                            row.hex.land_class
                              ? LAND_CLASS_LABEL[row.hex.land_class]
                              : "Not available"
                          }
                        >
                          {row.hex.land_class
                            ? LAND_SHORT[row.hex.land_class]
                            : "—"}
                        </td>
                      )}
                      <td className="num whitespace-nowrap px-1 text-right text-[12px] text-muted">
                        {row.gridKm === null ? "—" : fmtKm(row.gridKm)}
                      </td>
                      <td
                        className="num whitespace-nowrap px-2 text-right text-[13.5px] font-medium"
                        style={{
                          color: scoreColor(
                            row.result.band.key,
                            row.result.band.color,
                          ),
                        }}
                        title={row.result.band.label}
                      >
                        {fmtScore(row.result.score)}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex h-[32px] shrink-0 items-center justify-between border-t border-line px-2.5 text-[11px] text-subtle">
          <span className="num truncate">
            {sorted.length === 0
              ? "0 cells"
              : `${(current * PAGE_SIZE + 1).toLocaleString()}–${Math.min(
                  (current + 1) * PAGE_SIZE,
                  sorted.length,
                ).toLocaleString()} of ${sorted.length.toLocaleString()}`}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              className="size-6 px-0 lg:size-6 lg:px-0"
              onClick={() => setPage(current - 1)}
              disabled={current === 0}
              aria-label="Previous page"
            >
              <ChevronLeft size={12} aria-hidden />
            </Button>
            <span className="num min-w-[44px] text-center text-[11px] text-muted">
              {current + 1} / {pages.toLocaleString()}
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="size-6 px-0 lg:size-6 lg:px-0"
              onClick={() => setPage(current + 1)}
              disabled={current >= pages - 1}
              aria-label="Next page"
            >
              <ChevronRight size={12} aria-hidden />
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}

function SortHeader({
  label,
  k,
  sort,
  onSort,
  align = "right",
  hint,
  className,
}: {
  label: string;
  k: SortKey;
  sort: { key: SortKey; dir: SortDir };
  onSort: (k: SortKey) => void;
  align?: "left" | "right";
  hint?: string;
  className?: string;
}) {
  const active = sort.key === k;
  const button = (
    <button
      type="button"
      onClick={() => onSort(k)}
      className={cn(
        "inline-flex h-[28px] w-full items-center gap-[2px] rounded-[3px] text-[11px] font-medium transition-colors",
        align === "left" ? "justify-start" : "justify-end",
        active ? "text-fg" : "text-subtle hover:text-muted",
      )}
    >
      <span>{label}</span>
      {active &&
        (sort.dir === "asc" ? (
          <ArrowUp size={9} aria-hidden />
        ) : (
          <ArrowDown size={9} aria-hidden />
        ))}
    </button>
  );
  return (
    <th
      scope="col"
      aria-sort={
        active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"
      }
      className={cn(
        "px-1.5 font-normal",
        label === "Score" && "pr-2",
        className,
      )}
    >
      {hint ? <Hint content={hint}>{button}</Hint> : button}
    </th>
  );
}

function RowFlags({ hex }: { hex: HexRecord }) {
  const flags: { label: string; title: string }[] = [];
  if (hex.in_ej) {
    flags.push({
      label: "EJ",
      title: "Inside an Environmental Justice block group",
    });
  }
  if (hex.flood_500yr) {
    flags.push({
      label: "0.2%",
      title: "Inside the FEMA 0.2% annual chance floodplain",
    });
  }
  if (hex.coastal_slr) {
    flags.push({
      label: "SLR",
      title: "Inside the ≤3 ft sea level rise inundation extent",
    });
  }
  if (flags.length === 0) return null;
  return (
    <span className="shrink-0 text-[10px] font-normal text-warn/80">
      {flags.map((f, i) => (
        <span key={f.label} title={f.title}>
          {i > 0 ? "·" : ""}
          {f.label}
        </span>
      ))}
    </span>
  );
}

/* ------------------------------------------------------------ pinned view */

function PinnedView({
  onOpenCompare,
  onInspect,
}: {
  onOpenCompare: () => void;
  onInspect: () => void;
}) {
  const {
    index,
    pinned,
    togglePin,
    clearPins,
    scoreFor,
    select,
    selected,
    mw,
  } = useAtlas();

  const rows = React.useMemo(
    () =>
      index
        ? pinned
            .map((h3) => index.get(h3))
            .filter((h): h is HexRecord => Boolean(h))
            .map((hex) => ({
              hex,
              result: scoreFor(hex),
              gridKm: gridKm(hex, mw),
            }))
        : [],
    [index, pinned, scoreFor, mw],
  );

  if (rows.length === 0) {
    return (
      <div className="px-3 py-4 text-[12px] leading-snug text-muted">
        <p>No pinned sites.</p>
        <p className="mt-1.5 text-[11px] text-subtle">
          Select a cell and press <Kbd>P</Kbd> or click Pin in the inspector.
          Pin two or three sites to compare them side by side.
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <table className="w-full table-fixed border-collapse text-[12px]">
          <caption className="sr-only">Pinned sites for comparison</caption>
          <colgroup>
            <col />
            <col className="w-[56px]" />
            <col className="w-[46px]" />
            <col className="w-[28px]" />
          </colgroup>
          <thead className="sticky top-0 z-10 bg-panel">
            <tr className="h-[28px] border-b border-line">
              <th
                scope="col"
                className="px-2.5 text-left text-[11px] font-medium text-subtle"
              >
                Site
              </th>
              <th
                scope="col"
                className="px-1 text-right text-[11px] font-medium text-subtle"
              >
                Grid
              </th>
              <th
                scope="col"
                className="px-1.5 text-right text-[11px] font-medium text-subtle"
              >
                Score
              </th>
              <th scope="col">
                <span className="sr-only">Unpin</span>
              </th>
            </tr>
          </thead>
          <tbody className="atlas-results">
            {rows.map(({ hex, result, gridKm: g }) => {
              const isSel = selected?.h3 === hex.h3;
              return (
                <tr
                  key={hex.h3}
                  aria-current={isSel ? "true" : undefined}
                  className={cn(
                    "border-b border-line/60 transition-colors duration-120",
                    isSel ? "bg-accent-muted" : "hover:bg-hover",
                  )}
                >
                  <td className="px-2.5 py-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        select(hex.h3, { fly: true });
                        onInspect();
                      }}
                      className="block w-full min-w-0 rounded-[3px] text-left"
                    >
                      <span
                        className={cn(
                          "block truncate text-[12px]",
                          isSel ? "font-medium text-accent" : "text-fg",
                        )}
                      >
                        {titleCase(hex.town)}
                      </span>
                      <span className="num block truncate text-[10px] text-subtle">
                        {hex.h3}
                      </span>
                    </button>
                  </td>
                  <td className="num whitespace-nowrap px-1 text-right text-[11px] text-muted">
                    {g === null ? "—" : fmtKm(g)}
                  </td>
                  <td
                    className="num px-1.5 text-right text-[13px] font-medium"
                    style={{
                      color: scoreColor(result.band.key, result.band.color),
                    }}
                    title={result.band.label}
                  >
                    {result.excluded ? "0.0" : fmtScore(result.score)}
                  </td>
                  <td className="px-1 text-center">
                    <button
                      type="button"
                      onClick={() => togglePin(hex.h3)}
                      aria-label={`Unpin ${titleCase(hex.town)}`}
                      className="inline-flex size-6 items-center justify-center rounded-[3px] text-subtle transition-colors hover:bg-hover hover:text-bad"
                    >
                      <X size={11} aria-hidden />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 border-t border-line p-2">
        <Button
          variant={rows.length >= 2 ? "primary" : "default"}
          size="sm"
          className="flex-1"
          onClick={onOpenCompare}
          disabled={rows.length < 2}
          title={
            rows.length < 2
              ? "Pin at least two sites to compare"
              : "Compare pinned sites (C)"
          }
        >
          <Columns2 size={12} aria-hidden />
          Compare {rows.length}
          <Kbd className="ml-1">C</Kbd>
        </Button>
        <Button variant="ghost" size="sm" onClick={clearPins}>
          <Trash2 size={12} aria-hidden />
          Clear
        </Button>
      </div>
      {rows.length < 2 && (
        <p className="px-2.5 pb-2 text-[10.5px] text-subtle">
          Pin one more site to compare.
        </p>
      )}
    </div>
  );
}
