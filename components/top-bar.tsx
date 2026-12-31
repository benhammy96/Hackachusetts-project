"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ChevronDown,
  Columns2,
  Database,
  Download,
  Droplets,
  Keyboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ScanEye,
  SlidersHorizontal,
  X,
  Zap,
} from "lucide-react";
import { useAtlas } from "./atlas-provider";
import { Button, Kbd, Select } from "./ui/primitives";
import { Hint, InfoDot } from "./ui/info";
import { COOLING_LABEL, LENS_LABEL, MW_PRESETS } from "@/lib/weights";
import type { Cooling, Lens } from "@/lib/types";

interface TopBarProps {
  explorerOpen: boolean;
  onToggleExplorer: () => void;
  onOpenCompare: () => void;
  onOpenProvenance: () => void;
  onExport: () => void;
  onOpenCommand: () => void;
  onOpenShortcuts: () => void;
}

function ScenarioControls() {
  const { mw, setMw, cooling, setCooling, lens, setLens } = useAtlas();
  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:gap-3 xl:gap-5 2xl:gap-6">
      <div className="scenario-control shrink-0">
        <div className="flex items-center gap-1">
          Demand
          <InfoDot
            side="bottom"
            label="About peak demand"
            content="Peak demand sets the assumed transmission voltage, population threshold and EO 658 screening criteria. Use keys 1–4 to switch presets."
          />
        </div>
        <Select
          icon={<Zap size={15} className="text-muted" aria-hidden />}
          label="Peak demand preset"
          value={String(mw)}
          onChange={(value) => setMw(Number(value))}
          options={MW_PRESETS.map((p, i) => ({
            value: String(p.mw),
            label: `${p.mw} MW`,
            hint: `${p.name} · ${p.requiredKv} kV+ assumed · Shortcut ${i + 1}`,
          }))}
        />
      </div>
      <div className="scenario-control shrink-0">
        <div className="flex items-center gap-1">
          Cooling
          <InfoDot
            side="bottom"
            label="About cooling design"
            content="The cooling design affects the site score. Closed-loop and air cooling earn a bonus. Evaporative cooling lowers the water score as demand rises when local water stress data is available."
          />
        </div>
        <Select<Cooling>
          icon={<Droplets size={15} className="text-muted" aria-hidden />}
          label="Cooling design"
          value={cooling}
          onChange={setCooling}
          options={(Object.keys(COOLING_LABEL) as Cooling[]).map((c) => ({
            value: c,
            label: COOLING_LABEL[c],
          }))}
        />
      </div>
      <div className="scenario-control shrink-0">
        <div className="flex items-center gap-1">
          Lens
          <InfoDot
            side="bottom"
            label="About scoring lens"
            content="The lens changes how Atlas ranks sites. Resident gives more weight to community impacts like nearby residents and water stress. Developer gives more weight to buildability, including grid access, fiber and land readiness."
          />
        </div>
        <Select<Lens>
          icon={<ScanEye size={15} className="text-muted" aria-hidden />}
          label="Scoring lens"
          value={lens}
          onChange={setLens}
          options={(["resident", "developer"] as const).map((l) => ({
            value: l,
            label: LENS_LABEL[l],
            hint:
              l === "resident"
                ? "Emphasize community impact"
                : "Emphasize buildability",
          }))}
        />
      </div>
    </div>
  );
}

export function TopBar({
  explorerOpen,
  onToggleExplorer,
  onOpenCompare,
  onOpenProvenance,
  onExport,
  onOpenCommand,
  onOpenShortcuts,
}: TopBarProps) {
  const { pinned, selected, mw, lens, meta } = useAtlas();
  const [settings, setSettings] = React.useState(false);
  const explorerLabel = explorerOpen
    ? "Hide the site explorer"
    : "Show the site explorer";

  const actions = (
    <>
      <Button
        variant="ghost"
        aria-label="Sources"
        title="Data sources"
        onClick={onOpenProvenance}
      >
        <Database size={15} aria-hidden />
        <span className="lg:hidden workspace:inline">Sources</span>
      </Button>
      <Hint
        side="bottom"
        content={
          pinned.length < 2
            ? "Pin at least two sites to compare"
            : "Compare pinned sites (C)"
        }
      >
        <span className="inline-flex has-disabled:cursor-not-allowed">
          <Button
            variant={pinned.length >= 2 ? "primary" : "default"}
            onClick={onOpenCompare}
            disabled={pinned.length < 2}
            aria-label="Compare"
            className="disabled:pointer-events-none"
          >
            <Columns2 size={15} aria-hidden />
            <span className="lg:hidden workspace:inline">Compare</span>
            {pinned.length > 0 && <span className="num">{pinned.length}</span>}
          </Button>
        </span>
      </Hint>
      <Button
        aria-label="Export"
        onClick={onExport}
        disabled={!selected || !meta}
        title={
          selected
            ? "Export evidence as JSON (E)"
            : "Select a site to export its evidence"
        }
      >
        <Download size={15} aria-hidden />
        <span className="lg:hidden workspace:inline">Export</span>
      </Button>
    </>
  );

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-panel px-3 lg:h-(--ui-header) lg:gap-3 xl:gap-4 xl:px-4">
      <div className="flex items-center gap-2">
        <img src="/icon.svg" width="31" height="31" className="lg:size-6" alt="" />
        <h1 className="text-[22px] lg:text-lg font-semibold tracking-[-0.04em]">Atlas</h1>
        <Button
          variant="ghost"
          onClick={onToggleExplorer}
          title={explorerLabel + " ([)"}
          aria-label={explorerLabel}
          aria-expanded={explorerOpen}
          className="ml-1 hidden size-(--ui-control) px-0 lg:flex lg:px-0"
        >
          {explorerOpen ? (
            <PanelLeftClose size={18} />
          ) : (
            <PanelLeftOpen size={18} />
          )}
        </Button>
      </div>
      <div className="hidden shrink-0 border-l border-line pl-2 lg:block xl:pl-4">
        <ScenarioControls />
      </div>
      <div className="atlas-header-actions ml-auto hidden items-center gap-1 lg:flex xl:gap-1.5">
        <Button
          variant="ghost"
          aria-label="Open the command menu"
          title="Open the command menu"
          onClick={onOpenCommand}
          className="gap-1 px-1 lg:px-1 xl:px-2"
        >
          <span className="mr-1 hidden min-[90rem]:inline">Commands</span>
          <Kbd>mod</Kbd>
          <Kbd>K</Kbd>
        </Button>
        <Button
          variant="ghost"
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
          className="hidden w-(--ui-control) px-0 xl:flex lg:px-0"
          onClick={onOpenShortcuts}
        >
          <Keyboard size={17} aria-hidden />
        </Button>
        <div className="mx-1 hidden h-5 w-px bg-line xl:block" />
        {actions}
      </div>
      <Dialog.Root open={settings} onOpenChange={setSettings}>
        <Dialog.Trigger asChild>
          <Button
            className="ml-auto h-10 min-w-0 px-2.5 lg:hidden"
            aria-label="Scenario and tools"
          >
            <SlidersHorizontal size={15} aria-hidden />
            <span className="truncate">
              {mw} MW{" "}
              <span className="max-[360px]:hidden">· {LENS_LABEL[lens]}</span>
            </span>
            <ChevronDown size={14} aria-hidden />
          </Button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="atlas-overlay fixed inset-0 z-40 bg-black/60" />
          <Dialog.Content
            className="atlas-sheet fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[95dvh] max-w-lg overflow-y-auto rounded-t-2xl border border-line bg-panel p-5 pb-[max(24px,env(safe-area-inset-bottom))]"
            aria-describedby={undefined}
          >
            <div className="mb-5 flex items-center justify-between">
              <Dialog.Title className="text-base font-semibold">
                Scenario and tools
              </Dialog.Title>
              <Dialog.Close asChild>
                <Button
                  variant="ghost"
                  aria-label="Close"
                  className="size-10 px-0"
                >
                  <X size={18} />
                </Button>
              </Dialog.Close>
            </div>
            <ScenarioControls />
            <div
              className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4 [&_button]:h-11 [&_button]:grow"
              onClick={(e) => {
                if ((e.target as Element).closest("button:enabled"))
                  setSettings(false);
              }}
            >
              {actions}
            </div>
            {pinned.length < 2 && (
              <p className="mt-3 text-xs text-subtle">
                Pin two or three sites in the inspector to compare them.
              </p>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <Button
        variant="ghost"
        onClick={onOpenCommand}
        aria-label="Open the command menu"
        className="size-10 px-0 lg:hidden"
      >
        <Menu size={20} />
      </Button>
    </header>
  );
}
