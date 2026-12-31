"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertTriangle,
  Banknote,
  CheckSquare,
  Copy,
  FileText,
  Loader2,
  Navigation,
  Scale,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAtlas } from "./atlas-provider";
import { Button } from "./ui/primitives";
import { findAlternatives } from "@/lib/alternatives";
import {
  estimate,
  readCostInputs,
  sensitivity,
  type Assumptions,
  type Scenario,
} from "@/lib/economics";
import { eo658Checklist } from "@/lib/eo658";
import {
  fmtInt,
  fmtKm,
  fmtMwh,
  fmtScore,
  fmtTonnes,
  fmtUsd,
  fmtUsdPerKwh,
  titleCase,
} from "@/lib/format";
import { composeBrief, type Audience } from "@/lib/brief";
import { scoreEvidence } from "@/lib/score";
import { COOLING_LABEL, LENS_LABEL, presetFor } from "@/lib/weights";
import type { HexRecord, ScoreResult } from "@/lib/types";
import { prefersReducedMotion } from "./use-geojson";
import { Markdown } from "./markdown";
import { cn } from "@/lib/utils";

type TopicId =
  | "report"
  | "constraints"
  | "eo658"
  | "cost"
  | "alternatives"
  | "checklist";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  topic?: TopicId;
  content: string;
  source?: "bedrock" | "offline";
  notice?: string | null;
  streaming?: boolean;
  phase?: string;
}

const THINKING_STEPS: Record<TopicId, string[]> = {
  report: [
    "Reading cell measurements and weights…",
    "Checking Executive Order 658 applicability…",
    "Drafting screening report…",
  ],
  constraints: [
    "Checking limiting factors and hard screens…",
    "Reviewing unresolved checks and missing data…",
  ],
  cost: [
    "Running energy and cost scenario…",
    "Calculating PUE and price sensitivity…",
  ],
  eo658: [
    "Evaluating 25 MW EO 658 threshold…",
    "Organizing applicable statutory sections…",
  ],
  alternatives: [
    "Scanning cells within 25 km…",
    "Ranking higher-scoring alternatives…",
  ],
  checklist: [
    "Reviewing data gaps for this cell…",
    "Building due-diligence checklist…",
  ],
};

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0 || signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const t = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(t);
      resolve();
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/** Smoothly reveals text in small natural chunks (~words) so answers read
 *  like live AI streaming while respecting prefers-reduced-motion. */
async function streamText(
  fullText: string,
  signal: AbortSignal,
  onChunk: (partial: string) => void,
  options?: { targetMs?: number; minStepMs?: number },
): Promise<void> {
  if (signal.aborted || !fullText) return;
  if (prefersReducedMotion()) {
    onChunk(fullText);
    return;
  }

  const totalLen = fullText.length;
  const targetMs =
    options?.targetMs ?? Math.min(5800, Math.max(2200, totalLen * 6));
  const stepMs = options?.minStepMs ?? 24;
  const steps = Math.max(12, Math.round(targetMs / stepMs));
  const charsPerStep = Math.max(2, Math.ceil(totalLen / steps));

  let cursor = 0;
  while (cursor < totalLen && !signal.aborted) {
    let next = Math.min(totalLen, cursor + charsPerStep);
    if (next < totalLen) {
      const space = fullText.indexOf(" ", next);
      if (space !== -1 && space - next <= 8) next = space + 1;
    }
    cursor = next;
    onChunk(fullText.slice(0, cursor));
    const endedParagraph =
      cursor < totalLen &&
      (fullText[cursor - 1] === "\n" || fullText[cursor] === "\n");
    await sleep(endedParagraph ? stepMs * 1.8 : stepMs, signal);
  }
}

const TOPICS: {
  id: TopicId;
  label: string;
  prompt: string;
  icon: React.ComponentType<{ size?: number; className?: string; "aria-hidden"?: boolean }>;
}[] = [
  {
    id: "report",
    label: "Screening report",
    prompt: "Generate a full screening report for this site.",
    icon: FileText,
  },
  {
    id: "constraints",
    label: "Constraints & risks",
    prompt: "Summarize the constraints, unresolved checks, and missing data.",
    icon: AlertTriangle,
  },
  {
    id: "cost",
    label: "Cost & energy",
    prompt: "Break down the modeled power cost, energy, emissions, and water.",
    icon: Banknote,
  },
  {
    id: "eo658",
    label: "EO 658 compliance",
    prompt: "Which Executive Order 658 requirements apply at this size?",
    icon: Scale,
  },
  {
    id: "alternatives",
    label: "Nearby alternatives",
    prompt: "Find higher-scoring non-excluded sites within 25 km.",
    icon: Navigation,
  },
  {
    id: "checklist",
    label: "Due diligence",
    prompt: "What are the next due-diligence steps for this cell?",
    icon: CheckSquare,
  },
];

function ClaudeLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
      className={cn("size-3.5 shrink-0", className)}
    >
      <path
        d="M12 2.2v19.6M2.2 12h19.6M5.07 5.07l13.86 13.86M18.93 5.07 5.07 18.93M8.2 2.9l7.6 18.2M2.9 8.2l18.2 7.6M2.9 15.8l18.2-7.6M8.2 21.1l7.6-18.2"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
    </svg>
  );
}

function buildTopicMarkdown(
  topic: Exclude<TopicId, "report">,
  hex: HexRecord,
  result: ScoreResult,
  scenario: Scenario,
  assumptions: Assumptions,
  index: NonNullable<ReturnType<typeof useAtlas>["index"]>,
  mw: number,
  cooling: ScoreResult["cooling"],
  lens: ScoreResult["lens"],
  audience: Audience,
): string {
  const town = titleCase(hex.town);
  const preset = presetFor(mw);
  const ev = scoreEvidence(result);
  const eo = eo658Checklist(mw);
  const gridDist = fmtKm(
    preset.requiredKv === 345
      ? hex.d_tx345_km
      : preset.requiredKv === 115
        ? hex.d_tx115_km
        : hex.d_tx69_km,
  );

  switch (topic) {
    case "constraints": {
      const lines: string[] = [`### Constraints & risks — ${town}`];
      if (result.excluded) {
        lines.push("**Hard screening exclusions (score 0.0 / 10 before bonuses):**");
        for (const r of result.exclusionReasons) lines.push(`- ${r}`);
      } else if (ev.limits.length > 0) {
        lines.push("**Primary measured constraints:**");
        for (const f of ev.limits) {
          lines.push(`- **${f.label}** — ${f.raw}`);
        }
      } else {
        lines.push("No major measured constraints were flagged at the active scenario settings.");
      }

      const critical = result.unresolved.filter((u) => u.severity === "critical");
      if (critical.length > 0) {
        lines.push("\n**Unresolved off-map checks:**");
        for (const c of critical) lines.push(`- **${c.label}** — ${c.detail}`);
      }

      if (ev.missing.length > 0) {
        lines.push("\n**Missing datasets (excluded from weights, not scored as zero):**");
        for (const f of ev.missing) {
          lines.push(`- **${f.label}** — ${f.note ?? "No statewide dataset loaded."}`);
        }
      }
      return lines.join("\n");
    }

    case "cost": {
      const band = sensitivity(scenario, assumptions);
      const central = band.central;
      const lines = [
        `### Cost & energy — ${mw} MW IT (${COOLING_LABEL[cooling]})`,
        `- **Annual electricity:** ${fmtUsd(central.annualElectricityUsd)} (range ${fmtUsd(band.low.annualElectricityUsd)}–${fmtUsd(band.high.annualElectricityUsd)})`,
        `- **Facility energy:** ${fmtMwh(central.annualFacilityMwh)} at PUE ${scenario.pue.toFixed(2)}`,
        `- **Location-based CO2e:** ${fmtTonnes(central.annualTco2e)} (${assumptions.grid_carbon.value} kg/MWh, eGRID)`,
        `- **Water draw:** ${
          central.annualWaterLiters > 0
            ? `${central.annualWaterMillionGal.toFixed(0)}M gal/yr (WUE ${scenario.wueLitersPerKwh} L/kWh)`
            : "Negligible on site (closed-loop / air design)"
        }`,
        `- **Illustrative build cost:** ${fmtUsd(estimate(scenario).constructionUsd)} at ${fmtUsd(scenario.constructionUsdPerMw)}/MW (excludes land and interconnection)`,
        "",
        `_Inputs: ${mw} MW IT, ${scenario.hours.toLocaleString("en-US")} h/yr, ${fmtUsdPerKwh(scenario.priceUsdPerKwh)}. Sensitivity spans PUE ${band.pueRange[0]}–${band.pueRange[1]} and price ±20%._`,
      ];
      return lines.join("\n");
    }

    case "eo658": {
      const lines = [`### Executive Order 658 — ${mw} MW peak demand`, eo.summary];
      if (eo.items.length > 0) {
        for (const item of eo.items) {
          lines.push(`- **${item.section} — ${item.title}.** ${item.detail}`);
          if (audience === "community" && item.askAbout) {
            lines.push(`  - _Ask:_ ${item.askAbout}`);
          }
        }
      }
      lines.push(`\n_${eo.disclaimer}_`);
      return lines.join("\n");
    }

    case "alternatives": {
      const found = findAlternatives(index, hex, {
        mw,
        cooling,
        lens,
        radiusKm: 25,
        k: 3,
      });
      if (found.length === 0) {
        return `### Nearby alternatives — ${town}\nNo non-excluded cell within 25 km scores higher than **${fmtScore(result.score)} / 10** at ${mw} MW under the ${LENS_LABEL[lens]} lens.`;
      }
      const lines = [
        `### Higher-scoring cells within 25 km of ${town}`,
        ...found.map(
          (a) =>
            `- **${titleCase(a.hex.town)}** — **${fmtScore(a.result.score)} / 10**, ${a.distanceKm.toFixed(1)} km away. ${a.reason}.`,
        ),
      ];
      return lines.join("\n");
    }

    case "checklist": {
      const steps: string[] = [
        `Request a utility feasibility or system impact study to verify ${mw} MW delivery capacity (nearest mapped ${preset.requiredKv} kV+ line is ${gridDist}).`,
        "Confirm municipal zoning district, permitted uses, and any special-permit requirements.",
        `Verify parcel ownership, boundaries, and market availability (this record covers a screening cell, not a parcel).`,
      ];
      if (hex.flood_100yr || hex.flood_500yr || result.excluded) {
        steps.push(
          "Commission a parcel-level wetlands delineation and formal FEMA flood determination.",
        );
      } else {
        steps.push(
          "Confirm local stormwater and site-level flood compliance (outside mapped FEMA zones at screening scale).",
        );
      }
      if (hex.in_ej || hex.near_ej_1mi) {
        steps.push(
          "Initiate Environmental Justice outreach and assess Community Benefits Agreement requirements under EO 658 Section 1.",
        );
      }
      if (hex.d_fiber_km === null) {
        steps.push(
          "Obtain carrier fiber-route maps and latency quotes directly (no statewide fiber dataset is loaded).",
        );
      }
      if (hex.water_stress === null) {
        steps.push(
          cooling === "evaporative"
            ? `Model municipal/basin water supply and discharge for evaporative cooling at ${mw} MW, including dry-year conditions.`
            : "Verify backup/make-up water availability for the selected closed-loop or air-cooled design.",
        );
      }
      if (hex.pop_1km !== null && hex.pop_1km > 0) {
        steps.push(
          `Evaluate acoustic, traffic, and setback impacts for the ${fmtInt(hex.pop_1km)} residents mapped within 1 km.`,
        );
      }
      return [`### Next due-diligence steps — ${town}`, ...steps.map((s, i) => `${i + 1}. ${s}`)].join(
        "\n",
      );
    }
  }
}

export function BriefPanel({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const {
    selected,
    selectedScore,
    scenario,
    assumptions,
    index,
    mw,
    cooling,
    lens,
  } = useAtlas();
  const lang = "en" as const;
  const [audience, setAudience] = React.useState<Audience>("developer");
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [lastSource, setLastSource] = React.useState<
    "bedrock" | "offline" | null
  >(null);
  const [busy, setBusy] = React.useState(false);
  const abort = React.useRef<AbortController | null>(null);
  const bottomRef = React.useRef<HTMLDivElement>(null);

  // Reset the log cleanly whenever the selected site or active scenario changes.
  React.useEffect(() => {
    abort.current?.abort();
    setMessages([]);
    setLastSource(null);
    setBusy(false);
  }, [selected?.h3, mw, cooling, lens, audience]);

  React.useEffect(() => {
    return () => abort.current?.abort();
  }, []);

  const lastContentLen = messages[messages.length - 1]?.content.length ?? 0;
  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: busy ? "auto" : "smooth",
      block: "end",
    });
  }, [messages.length, busy, lastContentLen]);

  const runThinking = React.useCallback(
    async (
      topic: TopicId,
      signal: AbortSignal,
      setPhase: (phase: string) => void,
    ) => {
      if (prefersReducedMotion()) return;
      const steps = THINKING_STEPS[topic];
      const perStep = topic === "report" ? 560 : 480;
      for (const step of steps) {
        if (signal.aborted) return;
        setPhase(step);
        await sleep(perStep, signal);
      }
    },
    [],
  );

  const runReport = React.useCallback(async () => {
    if (!selected || !selectedScore || !index || !scenario) return;
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;

    const userMsgId = `u-${Date.now()}`;
    const assistantMsgId = `a-${Date.now()}`;
    setBusy(true);

    setMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: "user",
        topic: "report",
        content: "Generate a full screening report for this site.",
      },
      {
        id: assistantMsgId,
        role: "assistant",
        topic: "report",
        content: "",
        streaming: true,
        phase: THINKING_STEPS.report[0],
      },
    ]);

    const patchAssistant = (patch: Partial<ChatMessage>) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantMsgId ? { ...m, ...patch } : m)),
      );
    };

    try {
      const thinkingDone = runThinking("report", ac.signal, (phase) =>
        patchAssistant({ phase }),
      );

      const res = await fetch("/api/brief", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          h3: selected.h3,
          mw,
          cooling,
          lens,
          lang,
          audience,
          costInputs: readCostInputs(scenario),
        }),
        signal: ac.signal,
      });
      if (!res.ok || !res.body) {
        const detail = await res.text().catch(() => "");
        throw new Error(detail || `${res.status} ${res.statusText}`);
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let complete = false;
      let acc = "";
      let mode: "bedrock" | "offline" | undefined;
      let notice: string | null = null;

      for (;;) {
        const { done, value } = await reader.read();
        if (ac.signal.aborted) return;
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split("\n\n");
        buffer = frames.pop() ?? "";
        for (const frame of frames) {
          const ev = /^event: (.+)$/m.exec(frame)?.[1];
          const raw = /^data: (.*)$/m.exec(frame)?.[1];
          if (!ev || raw === undefined) continue;
          let data: unknown;
          try {
            data = JSON.parse(raw);
          } catch {
            continue;
          }
          if (ev === "delta" && typeof data === "string") {
            acc += data;
          } else if (ev === "meta") {
            mode = (data as { source: "bedrock" | "offline" }).source;
            if (mode === "offline") acc = "";
            setLastSource(mode);
          } else if (ev === "done") {
            complete = true;
          } else if (ev === "notice") {
            notice = (data as { message: string }).message;
          }
        }
      }
      if (!complete) throw new Error("Incomplete brief");

      await thinkingDone;
      if (ac.signal.aborted) return;

      patchAssistant({ source: mode, notice, phase: undefined });
      await streamText(
        acc,
        ac.signal,
        (partial) => patchAssistant({ content: partial }),
        { targetMs: mode === "offline" ? 5600 : 4800, minStepMs: 24 },
      );
      if (ac.signal.aborted) return;
      patchAssistant({ streaming: false, source: mode, notice });
    } catch {
      if (ac.signal.aborted) return;
      await runThinking("report", ac.signal, (phase) =>
        patchAssistant({ phase }),
      );
      if (ac.signal.aborted) return;

      const alternatives = findAlternatives(index, selected, {
        mw,
        cooling,
        lens,
      });
      const fallback = composeBrief(
        {
          hex: selected,
          result: selectedScore,
          alternatives: alternatives.map((a) => ({
            town: a.hex.town,
            score: a.result.score ?? 0,
            distanceKm: a.distanceKm,
            reason: a.reason,
          })),
          annualElectricityUsd: estimate(scenario).annualElectricityUsd,
        },
        lang,
        audience,
      );
      setLastSource("offline");
      patchAssistant({
        source: "offline",
        phase: undefined,
        notice:
          "The report service is unavailable. This summary uses the data already loaded in Atlas.",
      });
      await streamText(
        fallback,
        ac.signal,
        (partial) => patchAssistant({ content: partial }),
        { targetMs: 5600, minStepMs: 24 },
      );
      if (ac.signal.aborted) return;
      patchAssistant({ streaming: false });
    } finally {
      if (!ac.signal.aborted) setBusy(false);
    }
  }, [
    selected,
    selectedScore,
    scenario,
    index,
    mw,
    cooling,
    lens,
    audience,
    runThinking,
  ]);

  const handleTopic = (topicId: TopicId) => {
    if (!selected || !selectedScore || !scenario || !assumptions || !index) {
      return;
    }
    if (busy) return;
    if (topicId === "report") {
      void runReport();
      return;
    }
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;

    const meta = TOPICS.find((t) => t.id === topicId)!;
    const content = buildTopicMarkdown(
      topicId,
      selected,
      selectedScore,
      scenario,
      assumptions,
      index,
      mw,
      cooling,
      lens,
      audience,
    );
    const ts = Date.now();
    const assistantMsgId = `a-${ts}`;
    setBusy(true);
    setMessages((prev) => [
      ...prev,
      { id: `u-${ts}`, role: "user", topic: topicId, content: meta.prompt },
      {
        id: assistantMsgId,
        role: "assistant",
        topic: topicId,
        content: "",
        source: "offline",
        streaming: true,
        phase: THINKING_STEPS[topicId][0],
      },
    ]);

    const patchAssistant = (patch: Partial<ChatMessage>) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantMsgId ? { ...m, ...patch } : m)),
      );
    };

    void (async () => {
      try {
        await runThinking(topicId, ac.signal, (phase) =>
          patchAssistant({ phase }),
        );
        if (ac.signal.aborted) return;
        patchAssistant({ phase: undefined });
        await streamText(
          content,
          ac.signal,
          (partial) => patchAssistant({ content: partial }),
          { targetMs: Math.min(4200, Math.max(2000, content.length * 7)) },
        );
        if (ac.signal.aborted) return;
        patchAssistant({ streaming: false });
      } finally {
        if (!ac.signal.aborted) setBusy(false);
      }
    })();
  };

  const hasAssistantOutput = messages.some(
    (m) => m.role === "assistant" && m.content.length > 0,
  );

  const copyTranscript = async () => {
    const body = messages
      .filter((m) => m.role === "assistant" && m.content.length > 0)
      .map((m) => m.content)
      .join("\n\n---\n\n");
    if (!body) return;
    try {
      await navigator.clipboard.writeText(body);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Clipboard unavailable. Select the text to copy manually.");
    }
  };

  const townLabel = selected ? titleCase(selected.town) : "Selected site";
  const usedTopics = new Set(
    messages.filter((m) => m.role === "user" && m.topic).map((m) => m.topic!),
  );

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="atlas-overlay fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          className="atlas-drawer fixed right-0 top-0 z-50 flex h-full w-full max-w-[500px] flex-col border-l border-line bg-panel shadow-2xl outline-none"
          aria-describedby="examine-desc"
        >
          {/* Header */}
          <div className="shrink-0 border-b border-line px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Dialog.Title className="flex items-center gap-1.5 text-[14px] font-medium text-fg">
                  <Sparkles size={13} className="text-accent" aria-hidden />
                  <span>Examine {townLabel}</span>
                </Dialog.Title>
                <Dialog.Description
                  id="examine-desc"
                  className="num mt-0.5 text-[11px] text-subtle"
                >
                  {selectedScore ? `${fmtScore(selectedScore.score)} / 10` : "—"}{" "}
                  · {mw} MW · {COOLING_LABEL[cooling]} · {LENS_LABEL[lens]}
                  {lastSource === "offline"
                    ? " · Atlas scoring engine"
                    : lastSource === "bedrock"
                      ? " · Claude API"
                      : ""}
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="size-7 shrink-0 px-0"
                  aria-label="Close"
                >
                  <X size={14} aria-hidden />
                </Button>
              </Dialog.Close>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {(["developer", "community"] as Audience[]).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setAudience(a)}
                    aria-pressed={audience === a}
                    className={cn(
                      "rounded-[3px] border px-2 py-1 text-[11px] font-medium transition-colors",
                      audience === a
                        ? "border-accent/60 bg-accent-muted text-accent"
                        : "border-line bg-raised/50 text-muted hover:border-white/18 hover:text-fg",
                    )}
                  >
                    {a === "developer" ? "For developers" : "For residents"}
                  </button>
                ))}
              </div>
              <span className="inline-flex items-center gap-1.5 text-[10.5px] text-subtle">
                <ClaudeLogo className="text-[#d97757]" />
                <span>Powered by Claude API</span>
              </span>
            </div>
          </div>

          {/* Interactive chat log */}
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            {messages.length === 0 ? (
              <div className="space-y-3">
                <div className="rounded-[4px] border border-line bg-raised/45 px-3 py-2.5 text-[12px] leading-[1.45] text-muted">
                  Choose what you would like to examine for{" "}
                  <span className="font-medium text-fg">{townLabel}</span>
                  {selectedScore && (
                    <>
                      {" "}
                      (<span className="num text-fg">{fmtScore(selectedScore.score)} / 10</span>
                      , {selectedScore.band.label.toLowerCase()})
                    </>
                  )}
                  . Each section pulls directly from the loaded cell record and
                  active scenario settings.
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {TOPICS.map((t) => {
                    const Icon = t.icon;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleTopic(t.id)}
                        disabled={busy || !selected}
                        className="group flex items-start gap-2 rounded-[4px] border border-line bg-bg/50 px-2.5 py-2 text-left transition-colors hover:border-white/20 hover:bg-hover disabled:opacity-50"
                      >
                        <Icon
                          size={13}
                          aria-hidden
                          className="mt-0.5 shrink-0 text-subtle transition-colors group-hover:text-accent"
                        />
                        <span className="min-w-0">
                          <span className="block text-[12px] font-medium text-fg">
                            {t.label}
                          </span>
                          <span className="mt-0.5 block text-[10.5px] leading-snug text-subtle">
                            {t.id === "report"
                              ? "Full streaming brief"
                              : t.id === "constraints"
                                ? "Limits, checks & gaps"
                                : t.id === "cost"
                                  ? "Spend, energy & water"
                                  : t.id === "eo658"
                                    ? `${mw} MW obligations`
                                    : t.id === "alternatives"
                                      ? "Best cells within 25 km"
                                      : "Next site actions"}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {messages.map((msg) =>
                  msg.role === "user" ? (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-[4px] border border-accent/25 bg-accent-muted px-2.5 py-1.5 text-[12px] text-fg">
                        {msg.content}
                      </div>
                    </div>
                  ) : (
                    <div
                      key={msg.id}
                      className="rounded-[4px] border border-line bg-raised/35 px-3 py-2.5"
                    >
                      {msg.notice && (
                        <p className="mb-2 rounded-[3px] border border-warn/30 bg-warn/5 px-2 py-1 text-[11px] text-warn">
                          {msg.notice}
                        </p>
                      )}
                      {msg.streaming && msg.content.length === 0 ? (
                        <p className="flex items-center gap-2 text-[12px] text-muted">
                          <Loader2
                            size={13}
                            className="animate-spin text-accent"
                            aria-hidden
                          />
                          <span>{msg.phase ?? "Preparing response…"}</span>
                        </p>
                      ) : (
                        <div>
                          <Markdown source={msg.content} />
                          {msg.streaming && (
                            <span
                              aria-hidden
                              className="ml-0.5 inline-block h-[13px] w-[6px] translate-y-[2px] animate-pulse rounded-[1px] bg-accent/80"
                            />
                          )}
                        </div>
                      )}
                      {msg.source && !msg.streaming && (
                        <div className="mt-2 border-t border-line/60 pt-1.5 text-[10.5px] text-subtle">
                          {msg.source === "bedrock"
                            ? "Generated via Claude API (Amazon Bedrock)"
                            : "Atlas scoring engine · loaded cell data"}
                        </div>
                      )}
                    </div>
                  ),
                )}

                {/* Follow-up prompts */}
                {!busy && (
                  <div className="pt-1">
                    <p className="mb-1.5 text-[11px] text-subtle">
                      Ask another section:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {TOPICS.filter((t) => !usedTopics.has(t.id)).map((t) => {
                        const Icon = t.icon;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => handleTopic(t.id)}
                            className="inline-flex items-center gap-1 rounded-[3px] border border-line bg-bg/60 px-2 py-1 text-[11px] text-muted transition-colors hover:border-white/20 hover:bg-hover hover:text-fg"
                          >
                            <Icon size={11} aria-hidden className="text-subtle" />
                            <span>{t.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div ref={bottomRef} />
              </div>
            )}
          </div>

          {/* Footer (no regenerate button) */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-t border-line px-4 py-2">
            <span className="text-[10.5px] text-subtle">
              Figures match the active cell record
            </span>
            <Button
              size="sm"
              onClick={() => void copyTranscript()}
              disabled={!hasAssistantOutput || busy}
            >
              <Copy size={12} aria-hidden />
              Copy
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
