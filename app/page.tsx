"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { AnimatePresence } from "motion/react";
import {
  ChevronUp,
  ListOrdered,
  Map as MapIcon,
  MapPin,
  X,
} from "lucide-react";
import { fmtScore, titleCase } from "@/lib/format";
import { toast } from "sonner";
import { AtlasProvider, useAtlas } from "@/components/atlas-provider";
import { TooltipProvider } from "@/components/ui/info";
import { TopBar } from "@/components/top-bar";
import { SiteExplorer } from "@/components/site-explorer";
import { SiteInspector } from "@/components/site-inspector";
import { BriefPanel } from "@/components/brief-panel";
import { SiteCompare } from "@/components/site-compare";
import { DataProvenance } from "@/components/data-provenance";
import { CommandMenu, type Command } from "@/components/command-menu";
import { ShortcutsDialog } from "@/components/shortcuts-dialog";
import { useHotkeys } from "@/components/use-hotkeys";
import { Introduction } from "@/components/onboarding/introduction";
import { useOnboarding } from "@/components/onboarding/use-onboarding";
import { eo658Checklist } from "@/lib/eo658";
import { COOLING_LABEL, LENS_LABEL, MW_PRESETS } from "@/lib/weights";
import type { Cooling } from "@/lib/types";

const GuidedTour = dynamic(
  () => import("@/components/onboarding/guided-tour").then((m) => m.GuidedTour),
  { ssr: false },
);

// MapLibre and deck.gl touch the DOM and WebGL on import.
const AtlasMap = dynamic(
  () => import("@/components/atlas-map").then((m) => m.AtlasMap),
  {
    ssr: false,
    loading: () => (
      <div className="relative min-w-0 flex-1 bg-bg">
        <div
          role="status"
          className="atlas-loading absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-[12px] text-subtle"
        >
          Preparing the map…
        </div>
      </div>
    ),
  },
);

export default function Page() {
  return (
    <AtlasProvider>
      <TooltipProvider>
        <Shell />
      </TooltipProvider>
    </AtlasProvider>
  );
}

function Shell() {
  const atlas = useAtlas();
  const onboarding = useOnboarding();
  const { step, covered } = onboarding;
  const { error, selected, selectedScore, meta, mw, cooling, lens, scenario } =
    atlas;
  const [panel, setPanel] = React.useState<"map" | "explorer" | "inspector">(
    "map",
  );
  const [desktopExplorer, setDesktopExplorer] = React.useState(false);
  const [mobile, setMobile] = React.useState(false);
  const inspecting =
    step === "inspector" || (step === "legend" && !onboarding.mapReady);
  const tourPanel =
    step === "ranked" ? "explorer" : inspecting ? "inspector" : "map";
  const activePanel = step ? tourPanel : panel;
  const showExplorer = step ? step === "ranked" : desktopExplorer;
  const explorerOpen = mobile ? activePanel === "explorer" : showExplorer;
  const toggleExplorer = () => {
    if (mobile) setPanel(explorerOpen ? "map" : "explorer");
    else setDesktopExplorer((v) => !v);
  };
  const showInspector = () => {
    const overlayExplorer = !window.matchMedia("(width >= 72rem)").matches;
    if (step && overlayExplorer) onboarding.move(null, true);
    if (mobile) setPanel("inspector");
    else if (overlayExplorer) setDesktopExplorer(false);
  };
  const [briefOpen, setBriefOpen] = React.useState(false);
  const [compareOpen, setCompareOpen] = React.useState(false);
  const [sourcesOpen, setSourcesOpen] = React.useState(false);
  const [commandOpen, setCommandOpen] = React.useState(false);
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);
  // Bumped to ask a panel to do something it owns: run "Find better" in the
  // inspector, or focus the explorer's town search.
  const [findBetterSignal, setFindBetterSignal] = React.useState(0);
  const [searchSignal, setSearchSignal] = React.useState(0);

  // Reset panel defaults only when crossing layout breakpoints. Browser
  // chrome and the on-screen keyboard also trigger ordinary resize events.
  React.useEffect(() => {
    const small = matchMedia("(width < 64rem)");
    const check = () => {
      setMobile(small.matches);
    };
    check();
    small.addEventListener("change", check);
    return () => {
      small.removeEventListener("change", check);
    };
  }, []);

  const onExport = () => {
    if (!selected || !selectedScore) {
      toast("Select a site first", {
        description:
          "Export writes the selected cell's evidence and its sources.",
      });
      return;
    }
    const payload = {
      exported_at: new Date().toISOString(),
      disclaimer:
        "Atlas screening output. Preliminary geospatial screens, not legal or engineering determinations.",
      settings: { mw, cooling, lens },
      cell: selected,
      score: selectedScore,
      cost_scenario: scenario,
      eo658: eo658Checklist(mw),
      data_vintage: meta
        ? {
            generated_at: meta.generated_at,
            sources: meta.sources,
            fields: meta.fields,
          }
        : null,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `atlas-${selected.town?.toLowerCase().replace(/\s+/g, "-") ?? "site"}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Evidence exported", {
      description: "Includes every source and vintage.",
    });
  };

  /* ---------------------------------------------------------- actions */
  const focusSearch = () => {
    if (!explorerOpen) toggleExplorer();
    // After the explorer has mounted, so the input exists.
    setTimeout(() => setSearchSignal((n) => n + 1), 0);
  };
  const need = (fn: () => void) => () => {
    if (selected) fn();
    else
      toast("Select a site first", {
        description: "Click a cell on the map or a row in the explorer.",
      });
  };
  const zoomToSelected = need(() => {
    showMap();
    atlas.select(selected!.h3, { fly: true });
  });
  const pinSelected = need(() => atlas.togglePin(selected!.h3));
  const findBetter = need(() => {
    showInspector();
    setFindBetterSignal((n) => n + 1);
  });
  const showMap = () => {
    if (step) onboarding.move(null, true);
    setPanel("map");
    if (!window.matchMedia("(width >= 72rem)").matches)
      setDesktopExplorer(false);
  };
  const resetMap = () => {
    showMap();
    atlas.resetView();
  };
  const openBrief = need(() => {
    if (step) onboarding.move(null, true);
    setBriefOpen(true);
  });
  const openSources = () => {
    if (step) onboarding.move(null, true);
    setSourcesOpen(true);
  };
  const openCompare = () => {
    if (step) onboarding.move(null);
    if (atlas.pinned.length >= 2) setCompareOpen(true);
    else
      toast("Pin at least two sites", {
        description: "Press P on a selected site to pin it.",
      });
  };
  const closeExplorer = () => {
    if (step) onboarding.move(null);
    else toggleExplorer();
  };
  const toggle3d = () => {
    showMap();
    atlas.setLayer("mode3d", !atlas.layers.mode3d);
  };
  const toggleGrid = () => atlas.setLayer("hexes", !atlas.layers.hexes);

  useHotkeys(
    covered || step
      ? {}
      : {
          "mod+k": () => setCommandOpen((v) => !v),
          "/": focusSearch,
          "?": () => setShortcutsOpen(true),
          "[": toggleExplorer,
          escape: () => atlas.select(null),
          "1": () => atlas.setMw(MW_PRESETS[0].mw),
          "2": () => atlas.setMw(MW_PRESETS[1].mw),
          "3": () => atlas.setMw(MW_PRESETS[2].mw),
          "4": () => atlas.setMw(MW_PRESETS[3].mw),
          v: toggle3d,
          g: toggleGrid,
          r: resetMap,
          z: zoomToSelected,
          p: pinSelected,
          f: findBetter,
          b: openBrief,
          c: openCompare,
          e: onExport,
        },
  );

  const noSite = selected ? undefined : "Select a site first";
  const commands: Command[] = [
    {
      id: "search",
      group: "General",
      label: "Search towns in the explorer",
      keys: ["/"],
      run: focusSearch,
    },
    {
      id: "explorer",
      group: "General",
      label: explorerOpen ? "Hide the site explorer" : "Show the site explorer",
      keys: ["["],
      run: toggleExplorer,
    },
    {
      id: "sources",
      group: "General",
      label: "Open data sources and vintages",
      keywords: "provenance",
      run: openSources,
    },
    {
      id: "shortcuts",
      group: "General",
      label: "Show keyboard shortcuts",
      keys: ["?"],
      run: () => setShortcutsOpen(true),
    },

    ...MW_PRESETS.map((p, i) => ({
      id: `mw-${p.mw}`,
      group: "Scenario",
      label: `Size: ${p.mw} MW ${p.name.toLowerCase()}${p.mw === mw ? " (current)" : ""}`,
      keywords: "mw size preset demand",
      keys: [String(i + 1)],
      run: () => atlas.setMw(p.mw),
    })),
    ...(["resident", "developer"] as const).map((l) => ({
      id: `lens-${l}`,
      group: "Scenario",
      label: `Lens: ${LENS_LABEL[l]}${l === lens ? " (current)" : ""}`,
      keywords: "scoring lens weighting",
      run: () => atlas.setLens(l),
    })),
    ...(Object.keys(COOLING_LABEL) as Cooling[]).map((c) => ({
      id: `cooling-${c}`,
      group: "Scenario",
      label: `Cooling: ${COOLING_LABEL[c]}${c === cooling ? " (current)" : ""}`,
      keywords: "cooling water design",
      run: () => atlas.setCooling(c),
    })),

    {
      id: "view",
      group: "Map",
      label: atlas.layers.mode3d
        ? "Switch to the 2D plan view"
        : "Switch to the 3D street view",
      keywords: "buildings streets tilt",
      keys: ["V"],
      run: toggle3d,
    },
    {
      id: "grid",
      group: "Map",
      label: atlas.layers.hexes
        ? "Hide the suitability grid"
        : "Show the suitability grid",
      keywords: "hex layer",
      keys: ["G"],
      run: toggleGrid,
    },
    {
      id: "extrude",
      group: "Map",
      label: atlas.layers.extrude
        ? "Flatten the grid"
        : "Extrude the grid by score",
      keywords: "3d columns height",
      run: () => atlas.setLayer("extrude", !atlas.layers.extrude),
    },
    ...(
      [
        ["transmission", "transmission lines"],
        ["ej", "EJ block groups"],
        ["protected", "protected open space"],
        ["flood", "FEMA 1% floodplain"],
      ] as const
    ).map(([k, label]) => ({
      id: `layer-${k}`,
      group: "Map",
      label: `${atlas.layers[k] ? "Hide" : "Show"} the ${label} overlay`,
      keywords: "layer overlay",
      run: () => atlas.setLayer(k, !atlas.layers[k]),
    })),
    {
      id: "reset",
      group: "Map",
      label: "Reset to the statewide view",
      keys: ["R"],
      run: resetMap,
    },

    {
      id: "zoom",
      group: "Selected site",
      label: "Zoom to the selected cell",
      keys: ["Z"],
      disabledReason: noSite,
      run: zoomToSelected,
    },
    {
      id: "pin",
      group: "Selected site",
      label:
        selected && atlas.pinned.includes(selected.h3)
          ? "Unpin the selected site"
          : "Pin the selected site",
      keys: ["P"],
      disabledReason: noSite,
      run: pinSelected,
    },
    {
      id: "better",
      group: "Selected site",
      label: "Find better cells within 25 km",
      keys: ["F"],
      disabledReason: noSite,
      run: findBetter,
    },
    {
      id: "brief",
      group: "Selected site",
      label: "Generate the town-meeting brief",
      keys: ["B"],
      disabledReason: noSite,
      run: openBrief,
    },
    {
      id: "export",
      group: "Selected site",
      label: "Export the evidence as JSON",
      keys: ["E"],
      disabledReason: noSite,
      run: onExport,
    },
    {
      id: "compare",
      group: "Selected site",
      label: `Compare pinned sites (${atlas.pinned.length})`,
      keys: ["C"],
      disabledReason:
        atlas.pinned.length < 2 ? "Pin at least two sites" : undefined,
      run: openCompare,
    },
    ...(atlas.pinned.length
      ? [
          {
            id: "clear-pins",
            group: "Selected site",
            label: "Clear all pinned sites",
            run: atlas.clearPins,
          },
        ]
      : []),
    ...(selected
      ? [
          {
            id: "deselect",
            group: "Selected site",
            label: "Clear the selection",
            keys: ["Esc"],
            run: () => atlas.select(null),
          },
        ]
      : []),
  ];

  if (error && !covered) {
    return (
      <main className="flex h-dvh items-center justify-center p-6">
        <div className="panel max-w-[460px] p-4">
          <h1 className="text-[15px] font-semibold text-fg">
            The screening grid did not load
          </h1>
          <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
            {error}
          </p>
          <button
            className="mt-3 rounded-md bg-accent px-3 py-2 font-medium text-bg"
            onClick={() => location.reload()}
          >
            Retry
          </button>
        </div>
      </main>
    );
  }

  const workspace = (
    <main
      className="flex h-dvh flex-col overflow-hidden"
      inert={covered}
      data-tour-step={step ?? undefined}
    >
      <a
        href="#site-inspector"
        className="hidden lg:block sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-[4px] focus:border focus:border-accent focus:bg-panel focus:px-3 focus:py-2 focus:text-fg"
      >
        Skip to site inspector
      </a>
      <TopBar
        explorerOpen={explorerOpen}
        onToggleExplorer={toggleExplorer}
        onOpenCompare={() => setCompareOpen(true)}
        onExport={onExport}
        onOpenCommand={() => setCommandOpen(true)}
        onHelp={() => setShortcutsOpen(true)}
        tourSelector={
          step === "demand" || step === "cooling" || step === "lens"
            ? step
            : undefined
        }
      />

      <div
        className="workspace relative flex min-h-0 flex-1"
        data-panel={activePanel}
        data-explorer={showExplorer}
      >
        <SiteExplorer
          onOpenCompare={openCompare}
          searchSignal={searchSignal}
          onInspect={showInspector}
          onClose={closeExplorer}
        />
        <div className="map-frame flex min-w-0 flex-1 flex-col">
          <AtlasMap
            onOpenSources={openSources}
            onReady={onboarding.setMapReady}
          />
          {selected && selectedScore && (
            <div className="atlas-reveal flex shrink-0 items-center gap-3 border-t border-line bg-panel px-4 lg:hidden">
              <button
                className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left"
                onClick={showInspector}
              >
                <span
                  className="num text-2xl font-semibold"
                  style={{ color: selectedScore.band.color }}
                >
                  {fmtScore(selectedScore.score)}
                </span>
                <span className="min-w-0 flex-1">
                  <strong className="block truncate text-sm">
                    {titleCase(selected.town)}
                  </strong>
                  <span className="block truncate text-xs text-muted">
                    {selectedScore.band.label}
                  </span>
                </span>
                <ChevronUp size={18} aria-hidden />
              </button>
              <button
                className="grid size-10 place-items-center"
                aria-label="Clear selection"
                onClick={() => atlas.select(null)}
              >
                <X size={18} />
              </button>
            </div>
          )}
        </div>
        <SiteInspector
          onOpenBrief={openBrief}
          onShowMap={showMap}
          onOpenSources={openSources}
          findBetterSignal={findBetterSignal}
        />
      </div>
      <nav
        aria-label="Workspace"
        className="flex shrink-0 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {(
          [
            ["map", "Map", MapIcon],
            ["explorer", "Sites", ListOrdered],
            ["inspector", "Inspector", MapPin],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setPanel(id)}
            aria-current={panel === id ? "page" : undefined}
            className="flex h-15 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium text-muted aria-current:text-accent"
          >
            <Icon size={19} aria-hidden />
            {label}
          </button>
        ))}
      </nav>

      <BriefPanel open={briefOpen} onOpenChange={setBriefOpen} />
      <SiteCompare
        open={compareOpen}
        onOpenChange={setCompareOpen}
        onInspect={showInspector}
      />
      <DataProvenance open={sourcesOpen} onOpenChange={setSourcesOpen} />
      <CommandMenu
        open={commandOpen}
        onOpenChange={setCommandOpen}
        commands={commands}
        onInspect={showInspector}
      />
      <ShortcutsDialog
        open={shortcutsOpen}
        onOpenChange={setShortcutsOpen}
        onIntroduction={() => {
          setShortcutsOpen(false);
          onboarding.setIntro(true);
        }}
        onTour={() => {
          setShortcutsOpen(false);
          onboarding.move("map");
        }}
      />
    </main>
  );

  return (
    <>
      {workspace}
      {covered && (
        <AnimatePresence onExitComplete={onboarding.afterIntro}>
          {onboarding.intro && (
            <Introduction
              pending={onboarding.pending}
              onEnter={onboarding.enter}
            />
          )}
        </AnimatePresence>
      )}
      {step && onboarding.mapReady !== undefined && atlas.index && (
        <GuidedTour
          step={step}
          onMove={onboarding.move}
          mapAvailable={onboarding.mapReady}
        />
      )}
    </>
  );
}
