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
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useAtlas } from "./atlas-provider";
import { Button, Kbd, SegmentedControl, Select } from "./ui/primitives";
import { InfoDot } from "./ui/info";
import { COOLING_LABEL, LENS_LABEL, MW_PRESETS } from "@/lib/weights";
import type { Cooling } from "@/lib/types";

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
    <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:gap-3 xl:gap-5">
      <div className="scenario-control shrink-0">
        <div className="flex items-center gap-1 lg:hidden 2xl:flex">
          Demand
          <InfoDot
            side="bottom"
            label="About peak demand"
            content="Peak demand sets the assumed transmission voltage, population threshold and EO 658 screening criteria. Use keys 1–4 to switch presets."
          />
        </div>
        <SegmentedControl
          label="Peak demand preset"
          value={mw}
          onChange={setMw}
          options={MW_PRESETS.map((p, i) => ({
            value: p.mw,
            label: `${p.mw} MW`,
            hint: `${p.name} · ${p.requiredKv} kV+ assumed · Shortcut ${i + 1}`,
          }))}
        />
      </div>
      <div className="scenario-control shrink-0">
        <span className="lg:hidden 2xl:inline">Cooling</span>
        <div className="relative lg:w-[144px]">
          <Droplets
            aria-hidden
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-muted"
          />
          <Select<Cooling>
            className="w-full [&_select]:w-full [&_select]:pl-9"
            label="Cooling design"
            value={cooling}
            onChange={setCooling}
            options={(Object.keys(COOLING_LABEL) as Cooling[]).map((c) => ({
              value: c,
              label: COOLING_LABEL[c],
            }))}
          />
        </div>
      </div>
      <div className="scenario-control shrink-0">
        <span className="lg:hidden 2xl:inline">Lens</span>
        <SegmentedControl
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
        <span className="lg:hidden xl:inline">Sources</span>
      </Button>
      <Button
        variant={pinned.length >= 2 ? "primary" : "default"}
        onClick={onOpenCompare}
        disabled={pinned.length < 2}
        aria-label="Compare"
        title={
          pinned.length < 2
            ? "Pin at least two sites to compare"
            : "Compare pinned sites (C)"
        }
      >
        <Columns2 size={15} aria-hidden />
        <span className="lg:hidden xl:inline">Compare</span>
        {pinned.length > 0 && <span className="num">{pinned.length}</span>}
      </Button>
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
        <span className="lg:hidden xl:inline">Export</span>
      </Button>
    </>
  );

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line bg-panel px-3 lg:h-16 lg:gap-2 xl:gap-5 xl:px-5">
      <div className="flex items-center gap-2">
        <img src="/icon.svg" width="31" height="31" alt="" />
        <h1 className="text-[22px] font-semibold tracking-[-0.04em]">Atlas</h1>
        <Button
          variant="ghost"
          onClick={onToggleExplorer}
          title={explorerLabel + " ([)"}
          aria-label={explorerLabel}
          aria-expanded={explorerOpen}
          className="ml-2 hidden size-9 px-0 lg:flex"
        >
          {explorerOpen ? (
            <PanelLeftClose size={18} />
          ) : (
            <PanelLeftOpen size={18} />
          )}
        </Button>
      </div>
      <div className="hidden shrink-0 border-l border-line pl-2 lg:block xl:pl-5">
        <ScenarioControls />
      </div>
      <div className="ml-auto hidden items-center gap-1 lg:flex xl:gap-2">
        <Button
          variant="ghost"
          aria-label="Open the command menu"
          title="Open the command menu"
          onClick={onOpenCommand}
          className="gap-1 px-1 xl:px-2"
        >
          <span className="mr-1 hidden min-[1660px]:inline">Commands</span>
          <Kbd>mod</Kbd>
          <Kbd>K</Kbd>
        </Button>
        <Button
          variant="ghost"
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
          className="hidden w-8 px-0 min-[1420px]:flex"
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
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
          <Dialog.Content
            className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[95dvh] max-w-lg overflow-y-auto rounded-t-2xl border border-line bg-panel p-5 pb-[max(24px,env(safe-area-inset-bottom))]"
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
