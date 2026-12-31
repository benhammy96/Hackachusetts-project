"use client";

import * as React from "react";
import { ChevronRight, ExternalLink } from "lucide-react";
import { useAtlas } from "./atlas-provider";
import { describeStatus } from "./ui/primitives";
import { Disclosure } from "./ui/motion";
import { Hint } from "./ui/info";
import { prefersReducedMotion } from "./use-geojson";
import { STATUS_LABEL } from "@/lib/format";
import type { scoreEvidence } from "@/lib/score";
import type { FactorKey, LensGroup, ScoreResult } from "@/lib/types";
import { cn } from "@/lib/utils";

type Evidence = ReturnType<typeof scoreEvidence>;
type Entry = Evidence["buildability"][number];

export function ScoreBreakdown({
  evidence,
  target,
  expandedGroup,
}: {
  evidence: Evidence;
  target: { key: FactorKey } | null;
  expandedGroup?: { group: LensGroup; nonce: number } | null;
}) {
  return (
    <div className="space-y-1.5">
      <Group
        group="buildability"
        title="Buildability"
        rows={evidence.buildability}
        target={target}
        expandedGroup={expandedGroup}
      />
      <Group
        group="community"
        title="Community"
        rows={evidence.community}
        target={target}
        expandedGroup={expandedGroup}
      />
      <div className="pt-1.5">
        <Hint
          side="top"
          content="Each group is scored on a 0–10 scale. Missing factors are normalized proportionally across the remaining measured factors in that group. Displayed allocations are rounded to two decimal places. Both group scores combine under the active lens weighting, apply eligible bonuses, and are bounded at 10.0."
        >
          <button
            type="button"
            className="text-[11px] text-subtle underline decoration-white/20 decoration-dotted underline-offset-3 transition-colors hover:text-muted focus-visible:text-fg"
          >
            Scoring methodology
          </button>
        </Hint>
      </div>
    </div>
  );
}

function Group({
  group,
  title,
  rows,
  target,
  expandedGroup,
}: {
  group: LensGroup;
  title: string;
  rows: Entry[];
  target: { key: FactorKey } | null;
  expandedGroup?: { group: LensGroup; nonce: number } | null;
}) {
  // Collapsed by default per user preference; auto-opens on deep-link click.
  const [groupOpen, setGroupOpen] = React.useState(false);
  const groupId = React.useId();
  const measuredCount = rows.filter((r) => r.points !== null).length;

  React.useEffect(() => {
    if (target && rows.some((r) => r.factor.key === target.key)) {
      setGroupOpen(true);
    }
  }, [target, rows]);

  React.useEffect(() => {
    if (expandedGroup?.group === group) {
      setGroupOpen(true);
    }
  }, [expandedGroup, group]);

  return (
    <section className="factor-group">
      <button
        type="button"
        onClick={() => setGroupOpen((v) => !v)}
        aria-expanded={groupOpen}
        aria-controls={groupId}
        className="-mx-1 flex w-[calc(100%+8px)] items-center justify-between gap-2 rounded-[3px] px-1 py-1.5 text-left transition-colors hover:bg-hover"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <ChevronRight
            size={10}
            aria-hidden
            className={cn(
              "shrink-0 text-subtle transition-transform duration-150",
              groupOpen && "rotate-90 text-muted",
            )}
          />
          <span className="text-[12px] font-medium text-fg">{title}</span>
        </span>
        <span className="num shrink-0 text-[11px] text-subtle">
          {measuredCount} / {rows.length} measured
        </span>
      </button>

      <Disclosure open={groupOpen} id={groupId}>
        <ul className="pl-[14px] pt-0.5">
          {rows.map((entry) => (
            <FactorRow
              key={entry.factor.key}
              entry={entry}
              target={target?.key === entry.factor.key ? target : null}
            />
          ))}
        </ul>
      </Disclosure>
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
  const isMissing = points === null;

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
        (tabs instanceof HTMLElement ? tabs.offsetHeight : 32) + 8;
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
    const timer = window.setTimeout(() => scrollToTarget(true), reduced ? 0 : 240);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [target]);

  return (
    <li className="rounded-[3px] transition-colors duration-120 hover:bg-hover/70 has-[[aria-expanded=true]]:bg-raised/60">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={id}
        className="factor-row flex min-h-[30px] w-full items-center justify-between gap-2 px-1 py-0.5 text-left lg:min-h-[26px]"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <ChevronRight
            size={10}
            aria-hidden
            className={cn(
              "shrink-0 text-subtle/80 transition-transform duration-150",
              open && "rotate-90 text-muted",
            )}
          />
          <span
            className={cn(
              "truncate text-[12px] leading-tight",
              isMissing ? "text-unknown" : "text-fg/92",
            )}
          >
            {f.label}
          </span>
        </span>
        <span className="shrink-0 text-right leading-none">
          {points ? (
            <span className="num whitespace-nowrap text-[11.5px]">
              <span className={isZero ? "text-bad" : "text-fg"}>
                {points.earned.toFixed(2)}
              </span>
              <span className="text-subtle"> / {points.possible.toFixed(2)}</span>
              {isZero && <span className="sr-only"> (zero score)</span>}
            </span>
          ) : (
            <span className="text-[11px] italic text-unknown">No data</span>
          )}
        </span>
      </button>

      <Disclosure open={open} id={id}>
        <div className="space-y-1.5 pb-2 pl-[19px] pr-1.5 pt-0.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <p className="min-w-0 flex-1 basis-40 text-[11.5px] leading-[1.4] text-muted">
              {f.raw}
            </p>
            {f.status !== "verified" && (
              <Hint content={describeStatus(f.status)}>
                <span
                  tabIndex={0}
                  className={cn(
                    "cursor-help text-[10.5px]",
                    f.status === "proxy"
                      ? "text-warn/85"
                      : f.status === "unavailable"
                        ? "text-unknown"
                        : "text-subtle",
                  )}
                >
                  {formatStatus(f.status)}
                </span>
              </Hint>
            )}
          </div>
          {f.note && (
            <p className="text-[11px] leading-[1.4] text-subtle">{f.note}</p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-subtle">
            <span className="num">Base weight: {f.weight}</span>
            {source && (
              <a
                href={source.landing_page ?? source.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-sans text-[11px] text-sky-400 transition-colors hover:text-sky-300 hover:underline"
              >
                {source.name} · {source.vintage}
                <ExternalLink size={9} aria-hidden />
              </a>
            )}
          </div>
        </div>
      </Disclosure>
    </li>
  );
}

function formatStatus(status: Entry["factor"]["status"]): string {
  const raw = STATUS_LABEL[status] ?? status;
  return raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
}
