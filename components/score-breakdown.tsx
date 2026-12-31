"use client";

import * as React from "react";
import { ChevronRight, ExternalLink } from "lucide-react";
import { useAtlas } from "./atlas-provider";
import { Bar, describeStatus } from "./ui/primitives";
import { AnimatedNumber, Disclosure } from "./ui/motion";
import { Hint } from "./ui/info";
import { prefersReducedMotion } from "./use-geojson";
import { STATUS_LABEL } from "@/lib/format";
import type { scoreEvidence } from "@/lib/score";
import type { FactorKey, ScoreResult } from "@/lib/types";

type Evidence = ReturnType<typeof scoreEvidence>;
type Entry = Evidence["buildability"][number];

const INSPECTOR_BAR_COLOR = "rgb(89 223 202 / 0.82)";

export function ScoreBreakdown({
  result,
  evidence,
  target,
}: {
  result: ScoreResult;
  evidence: Evidence;
  target: { key: FactorKey } | null;
}) {
  return (
    <div className="mt-2 space-y-3">
      <Group
        title="Buildability"
        value={result.buildability}
        rows={evidence.buildability}
        target={target}
      />
      <Group
        title="Community"
        value={result.community}
        rows={evidence.community}
        target={target}
      />
    </div>
  );
}

function Group({
  title,
  value,
  rows,
  target,
}: {
  title: string;
  value: number | null;
  rows: Entry[];
  target: { key: FactorKey } | null;
}) {
  return (
    <section className="factor-group">
      <div className="flex items-baseline justify-between gap-2 border-b border-line/70 pb-1">
        <h4 className="text-[11.5px] font-medium text-fg">{title}</h4>
        <span className="tabular-nums text-[11.5px] font-medium">
          {value === null ? (
            <span className="text-unknown">No data</span>
          ) : (
            <>
              <span className="text-fg">
                <AnimatedNumber value={value} />
              </span>
              <span className="text-subtle"> / 10</span>
            </>
          )}
        </span>
      </div>
      <ul className="divide-y divide-line/40">
        {rows.map((entry) => (
          <FactorRow
            key={entry.factor.key}
            entry={entry}
            target={target?.key === entry.factor.key ? target : null}
          />
        ))}
      </ul>
    </section>
  );
}

function FactorRow({
  entry,
  target,
}: {
  entry: Entry;
  target: { key: FactorKey } | null;
}) {
  const { factor: f, points } = entry;
  const [open, setOpen] = React.useState(false);
  const button = React.useRef<HTMLButtonElement>(null);
  const id = React.useId();
  const { meta } = useAtlas();
  const source = f.sourceId ? meta?.sources[f.sourceId] : undefined;
  const isZero = f.value === 0;

  React.useLayoutEffect(() => {
    if (!target || !button.current) return;
    setOpen(true);
    const el = button.current;
    const row = el.closest("li");
    el.focus({ preventScroll: true });
    const reduced = prefersReducedMotion();

    const scrollToTarget = (preferFullRow: boolean) => {
      const container = el.closest(".inspector-scroll");
      if (!(container instanceof HTMLElement)) {
        el.scrollIntoView({
          behavior: reduced ? "auto" : "smooth",
          block: "nearest",
        });
        return;
      }
      const tabs = container.querySelector('[role="tablist"]');
      const stickyOffset =
        (tabs instanceof HTMLElement ? tabs.offsetHeight : 36) + 8;
      const containerRect = container.getBoundingClientRect();
      const targetRect = (preferFullRow && row ? row : el).getBoundingClientRect();
      const visibleTop = containerRect.top + stickyOffset;
      const visibleBottom = containerRect.bottom - 8;

      if (targetRect.top < visibleTop) {
        container.scrollTo({
          top: Math.max(0, container.scrollTop + (targetRect.top - visibleTop)),
          behavior: reduced ? "auto" : "smooth",
        });
      } else if (targetRect.bottom > visibleBottom) {
        const nextTop =
          container.scrollTop + (targetRect.bottom - visibleBottom);
        const maxTop = container.scrollTop + (targetRect.top - visibleTop);
        container.scrollTo({
          top: Math.max(0, Math.min(nextTop, maxTop)),
          behavior: reduced ? "auto" : "smooth",
        });
      }
    };

    const frame = requestAnimationFrame(() => scrollToTarget(false));
    const timer = window.setTimeout(() => scrollToTarget(true), reduced ? 0 : 280);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [target]);

  return (
    <li className="transition-colors duration-120 hover:bg-raised/45 has-[[aria-expanded=true]]:bg-raised/40">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={id}
        className="factor-row -mx-1 grid w-[calc(100%+8px)] items-center rounded-[4px] px-1 text-left"
      >
        <ChevronRight
          size={11}
          aria-hidden
          className={`text-subtle/80 transition-transform duration-150 ${open ? "rotate-90 text-muted" : ""}`}
        />
        <span
          className={`min-w-0 truncate text-[12px] leading-tight ${points ? "text-fg/92" : "text-unknown"}`}
        >
          {f.label}
        </span>
        <Bar
          value={f.value}
          color={isZero ? "var(--color-bad)" : INSPECTOR_BAR_COLOR}
          className="h-[3.5px]"
        />
        <span className="tabular-nums text-right text-[11px] leading-none">
          {points ? (
            <span className="whitespace-nowrap">
              <span className={isZero ? "font-medium text-bad" : "font-medium text-fg"}>
                {points.earned.toFixed(2)}
              </span>
              <span className="text-subtle"> / {points.possible.toFixed(2)}</span>
              {isZero && <span className="sr-only"> (zero score)</span>}
            </span>
          ) : (
            <span className="text-unknown">No data</span>
          )}
        </span>
      </button>

      <Disclosure open={open} id={id}>
        <div className="space-y-1.5 pb-2.5 pl-[20px] pr-1 pt-0.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <p className="min-w-0 flex-1 basis-40 text-[11.5px] leading-[1.45] text-muted">
              {f.raw}
            </p>
            {f.status !== "verified" && (
              <Hint content={describeStatus(f.status)}>
                <span
                  tabIndex={0}
                  className={`cursor-help text-[10.5px] font-medium ${
                    f.status === "proxy"
                      ? "text-warn/85"
                      : f.status === "unavailable"
                        ? "text-unknown"
                        : "text-subtle"
                  }`}
                >
                  {formatStatus(f.status)}
                </span>
              </Hint>
            )}
          </div>
          {f.note && (
            <p className="text-[11px] leading-[1.45] text-subtle">{f.note}</p>
          )}
          {source && (
            <a
              href={source.landing_page ?? source.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-accent/85 transition-colors hover:text-accent hover:underline"
            >
              {source.name} · {source.vintage}
              <ExternalLink size={9} aria-hidden />
            </a>
          )}
        </div>
      </Disclosure>
    </li>
  );
}

function formatStatus(status: Entry["factor"]["status"]): string {
  const raw = STATUS_LABEL[status] ?? status;
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}
