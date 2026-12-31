"use client";

import * as React from "react";
import { animate } from "motion";
import { fmtScore } from "@/lib/format";
import { prefersReducedMotion } from "../use-geojson";

const easing = [0.22, 1, 0.36, 1] as const;

/** Only interpolate between two real results. The first render and the
 * reduced-motion path display the formatted result immediately. */
export function AnimatedNumber({
  value,
  format = fmtScore,
}: {
  value: number | null;
  format?: (value: number) => string;
}) {
  const output = React.useRef<HTMLSpanElement>(null);
  const displayed = React.useRef(value);
  const text = value === null ? "—" : format(value);

  React.useLayoutEffect(() => {
    const node = output.current;
    const from = displayed.current;
    displayed.current = value;
    if (
      !node ||
      value === null ||
      from === null ||
      value === from ||
      !Number.isFinite(value) ||
      !Number.isFinite(from) ||
      prefersReducedMotion()
    ) {
      return;
    }

    const render = (current: number) => {
      displayed.current = current;
      const next = format(current);
      if (node.textContent !== next) node.textContent = next;
    };
    if (format(from) === text) return;
    render(from);
    const animation = animate(from, value, {
      duration: 0.2,
      ease: easing,
      onUpdate: render,
    });
    return () => animation.stop();
  }, [value, format, text]);

  return <span ref={output}>{text}</span>;
}

/** Keep the disclosure in the layout during collapse, but remove its
 * controls from the focus order as soon as it closes. */
export function Disclosure({
  open,
  id,
  children,
}: {
  open: boolean;
  id?: string;
  children: React.ReactNode;
}) {
  return (
    <div id={id} className="atlas-disclosure" inert={!open} data-open={open}>
      <div>{children}</div>
    </div>
  );
}

export function PinFeedback({
  pinned,
  children,
}: {
  pinned: boolean;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const previous = React.useRef(pinned);
  React.useLayoutEffect(() => {
    const changed = previous.current !== pinned;
    previous.current = pinned;
    if (!changed || !ref.current || prefersReducedMotion()) return;
    const animation = animate(
      ref.current,
      { scale: [0.82, 1] },
      {
        type: "spring",
        visualDuration: 0.18,
        bounce: 0.15,
      },
    );
    return () => animation.cancel();
  }, [pinned]);

  return (
    <span ref={ref} className="inline-flex">
      {children}
    </span>
  );
}

/** A ranked page has at most 25 rows. Read positions once per result set,
 * then move only retained rows. Selection and map hover skip this work. */
export function useRankedRows(results: readonly unknown[]) {
  const body = React.useRef<HTMLTableSectionElement>(null);
  const positions = React.useRef(new Map<HTMLTableRowElement, number>());

  React.useLayoutEffect(() => {
    if (!body.current || !results.length || prefersReducedMotion()) {
      positions.current.clear();
      return;
    }
    const previous = positions.current;
    const rows = Array.from(body.current.rows);
    const next = new Map(rows.map((row) => [row, row.offsetTop]));
    positions.current = next;
    const animations: Animation[] = [];
    for (const [row, top] of next) {
      const before = previous.get(row);
      if (before === undefined || top === before) continue;
      // A distant result should enter locally instead of crossing the table.
      const offset = Math.max(-88, Math.min(88, before - top));
      animations.push(
        row.animate(
          [{ transform: `translateY(${offset}px)` }, { transform: "none" }],
          { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        ),
      );
    }
    return () => animations.forEach((animation) => animation.cancel());
  }, [results]);

  return body;
}
