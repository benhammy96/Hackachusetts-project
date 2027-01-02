"use client";

import * as React from "react";
import { useAtlas } from "../atlas-provider";
import { EXAMPLES } from "../site-inspector";
import type { Entry } from "./introduction";
import { introKey } from "./storage";

export const tourSteps = [
  "map",
  "demand",
  "cooling",
  "lens",
  "legend",
  "inspector",
  "ranked",
] as const;
export type TourStep = (typeof tourSteps)[number];

export function useOnboarding() {
  const { index, selected, select, pinned, error } = useAtlas();
  const [intro, setIntro] = React.useState(true);
  const [pending, setPending] = React.useState<Entry | null>(null);
  const [mapReady, setMapReady] = React.useState<boolean>();
  const [step, setStep] = React.useState<TourStep | null>(null);
  const example = React.useRef<string | null>(null);
  const covered = intro || pending !== null;

  React.useLayoutEffect(() => {
    const root = document.documentElement;
    if (root.dataset.atlasReturning) {
      setIntro(false);
      delete root.dataset.atlasReturning;
    }
  }, []);

  function enter(entry: Entry) {
    try {
      localStorage.setItem(introKey, "1");
    } catch {
      // Storage can be disabled. The current visit still works.
    }
    setPending(entry);
  }

  React.useEffect(() => {
    if (!pending || (!error && (!index || mapReady === undefined))) return;
    setIntro(false);
  }, [pending, index, mapReady, error]);

  function afterIntro() {
    if (pending === "tour" && !error) setStep("map");
    setPending(null);
  }

  function move(next: TourStep | null, keepSelection = false) {
    // Keep a site picked on the map. Only supply an inspector example if the
    // visitor has no selection, and leave the map camera where they put it.
    if (next === "inspector" && !selected && index) {
      const site = EXAMPLES.map(({ lat, lng }) => index.at(lat, lng)).find(
        Boolean,
      );
      if (site) {
        example.current = site.h3;
        select(site.h3);
      }
    }
    if (example.current && next !== "inspector" && next !== "ranked") {
      if (
        !keepSelection &&
        selected?.h3 === example.current &&
        !pinned.includes(example.current)
      ) {
        select(null);
      }
      example.current = null;
    }
    setStep(next);
  }

  const wasActive = React.useRef(true);
  React.useLayoutEffect(() => {
    if (intro && !wasActive.current) {
      document
        .querySelector<HTMLButtonElement>(".intro-actions button")
        ?.focus({ preventScroll: true });
    }
    if (wasActive.current && !covered && !step) {
      document
        .querySelector<HTMLButtonElement>('[data-tour="help"]')
        ?.focus({ preventScroll: true });
    }
    wasActive.current = covered || !!step;
  }, [covered, intro, step]);

  return {
    intro,
    covered,
    pending,
    enter,
    afterIntro,
    setIntro,
    setMapReady,
    step,
    move,
    mapReady,
  };
}
