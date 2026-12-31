"use client";

import * as React from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Copy, Loader2, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { useAtlas } from "./atlas-provider";
import { Button } from "./ui/primitives";
import { findAlternatives } from "@/lib/alternatives";
import { estimate, readCostInputs } from "@/lib/economics";
import { composeBrief, type Audience } from "@/lib/brief";
import { Markdown } from "./markdown";

export function BriefPanel({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { selected, selectedScore, scenario, index, mw, cooling, lens } =
    useAtlas();
  const lang = "en" as const;
  const [audience, setAudience] = React.useState<Audience>("community");
  const [text, setText] = React.useState("");
  const [source, setSource] = React.useState<"bedrock" | "offline" | null>(
    null,
  );
  const [notice, setNotice] = React.useState<string | null>(null);
  const [streaming, setStreaming] = React.useState(false);
  const abort = React.useRef<AbortController | null>(null);

  const generate = React.useCallback(async () => {
    if (!selected || !selectedScore || !index || !scenario) return;
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setText("");
    setSource(null);
    setNotice(null);
    setStreaming(true);
    try {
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
            setText((t) => t + data);
          } else if (ev === "meta") {
            const mode = (data as { source: "bedrock" | "offline" }).source;
            // A failed model may have streamed a partial answer already.
            if (mode === "offline") setText("");
            setSource(mode);
          } else if (ev === "done") {
            complete = true;
          } else if (ev === "notice") {
            setNotice((data as { message: string }).message);
          }
        }
      }
      if (!complete) throw new Error("Incomplete brief");
    } catch {
      if (ac.signal.aborted) return;
      // The screen already has all the evidence. Recompose for this exact
      // scenario even when the API drops midstream or the user goes offline.
      const alternatives = findAlternatives(index, selected, {
        mw,
        cooling,
        lens,
      });
      setText(
        composeBrief(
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
        ),
      );
      setSource("offline");
      setNotice(
        "The brief service is unavailable. This report uses the data already loaded in Atlas.",
      );
    } finally {
      if (!ac.signal.aborted) setStreaming(false);
    }
  }, [
    selected,
    selectedScore,
    scenario,
    index,
    mw,
    cooling,
    lens,
    lang,
    audience,
  ]);

  React.useEffect(() => {
    if (open) void generate();
    return () => abort.current?.abort();
  }, [open, generate]);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="atlas-overlay fixed inset-0 z-40 bg-black/50" />
        <Dialog.Content
          className="atlas-drawer fixed right-0 top-0 z-50 flex h-full w-full max-w-[520px] flex-col border-l border-line bg-panel shadow-2xl outline-none"
          aria-describedby="brief-desc"
        >
          <div className="shrink-0 border-b border-line px-4 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <Dialog.Title className="text-[14px] font-semibold text-fg">
                  {audience === "developer"
                    ? "Developer screening report"
                    : "Town-meeting brief"}
                </Dialog.Title>
                <Dialog.Description
                  id="brief-desc"
                  className="mt-0.5 text-[11px] text-subtle"
                >
                  {mw} MW ·{" "}
                  {source === "bedrock"
                    ? "Amazon Bedrock"
                    : source === "offline"
                      ? "Atlas scoring engine"
                      : "Preparing report…"}
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 shrink-0 px-0"
                  aria-label="Close"
                >
                  <X size={14} aria-hidden />
                </Button>
              </Dialog.Close>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1">
              {(["community", "developer"] as Audience[]).map((a) => (
                <button
                  key={a}
                  onClick={() => setAudience(a)}
                  aria-pressed={audience === a}
                  className={`rounded-full border px-2.5 py-[3px] text-[11px] transition-colors ${
                    audience === a
                      ? "border-accent/60 bg-accent-muted text-accent"
                      : "border-line bg-raised/50 text-muted hover:border-subtle"
                  }`}
                >
                  {a === "community" ? "For residents" : "For developers"}
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            {notice && (
              <p className="mb-2 rounded-[6px] border border-warn/35 bg-warn/5 px-2.5 py-1.5 text-[11px] text-warn">
                {notice}
              </p>
            )}
            {streaming && text.length === 0 && (
              <p className="flex items-center gap-2 text-[12px] text-muted">
                <Loader2 size={13} className="animate-spin" aria-hidden />
                Reading the score card and the order…
              </p>
            )}
            <Markdown source={text} />
          </div>

          <div className="flex shrink-0 items-center gap-2 border-t border-line px-4 py-2.5">
            <div className="ml-auto flex gap-1.5">
              <Button
                size="sm"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(text);
                    toast.success("Brief copied");
                  } catch {
                    toast.error(
                      "Clipboard unavailable. Select the text to copy it manually.",
                    );
                  }
                }}
                disabled={!text || streaming}
              >
                <Copy size={12} aria-hidden />
                Copy
              </Button>
              <Button
                size="sm"
                onClick={() => void generate()}
                disabled={streaming}
              >
                <RefreshCw
                  size={12}
                  aria-hidden
                  className={streaming ? "animate-spin" : ""}
                />
                Regenerate
              </Button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
