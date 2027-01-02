"use client";

import * as React from "react";
import { driver, type Driver, type DriveStep } from "driver.js";
import { useReducedMotion } from "motion/react";
import { BONUS, LENS_ALPHA, MW_PRESETS } from "@/lib/weights";
import { useAtlas } from "../atlas-provider";
import { tourSteps, type TourStep } from "./use-onboarding";
import "driver.js/dist/driver.css";
import "./guided-tour.css";

const target = (name: string) => `[data-tour="${name}"]`;
const dropdown = "[data-radix-popper-content-wrapper]";

const steps: Record<TourStep, DriveStep> = {
  map: {
    element: target("screening-map"),
    popover: {
      title: "Explore Massachusetts",
      description:
        "Each hexagon represents a screening area. Its color shows how suitable it is for your scenario. Pan, zoom or select a cell to see its score.",
      side: "right",
      align: "center",
    },
  },
  demand: {
    element: target("demand-selector"),
    allowedElements: dropdown,
    popover: {
      title: "Configure demand",
      side: "right",
      description: `Peak demand sets the assumed transmission voltage and nearby population threshold. Try 100 MW (${MW_PRESETS[2].requiredKv} kV) or 300 MW (${MW_PRESETS[3].requiredKv} kV).`,
    },
  },
  cooling: {
    element: target("cooling-selector"),
    allowedElements: dropdown,
    popover: {
      title: "Configure cooling",
      side: "right",
      description: `Cooling changes the estimated water draw in the Cost tab. Closed-loop and air cooling also earn a ${BONUS.closedLoop}-point design bonus, subject to the overall bonus cap.`,
    },
  },
  lens: {
    element: target("lens-selector"),
    allowedElements: dropdown,
    popover: {
      title: "Choose an analytical lens",
      side: "right",
      description: `Resident gives community impacts ${(1 - LENS_ALPHA.resident) * 100}% weight. Developer gives buildability ${LENS_ALPHA.developer * 100}% weight. Switch lenses to see how scores change.`,
    },
  },
  legend: {
    element: () =>
      document.querySelector(target("suitability-legend")) ??
      document.querySelector(target("layer-controls"))!,
    allowedElements: target("layer-controls"),
    popover: {
      title: "Understand suitability",
      description:
        "Green cells score highest on the 0–10 scale. Gray marks excluded areas. Use Layers to show the grid, transmission lines, floodplains and other overlays.",
      side: "right",
      align: "end",
    },
  },
  inspector: {
    element: target("site-inspector"),
    popover: {
      title: "Inspect a location",
      description:
        "Select a cell on the map to inspect it here. Review its buildability, community score and missing evidence. Pin a site to compare it with others.",
      side: "left",
    },
  },
  ranked: {
    element: target("ranked-sites"),
    popover: {
      title: "Rank and compare",
      description:
        "Search by town or filter the ranked cells. Select a row to inspect it. Pin two or three sites, then choose Compare. You’re ready to explore Atlas.",
      side: "right",
    },
  },
};

export function GuidedTour({
  step,
  onMove,
  mapAvailable,
}: {
  step: TourStep;
  onMove: (next: TourStep | null) => void;
  mapAvailable: boolean;
}) {
  const reduced = useReducedMotion();
  const { layers } = useAtlas();
  const gridVisible = step === "legend" && layers.hexes;
  const instance = React.useRef<Driver | null>(null);
  const move = React.useRef(onMove);
  move.current = onMove;

  React.useLayoutEffect(() => {
    const root = document.documentElement;
    const observer = new ResizeObserver(([entry]) => {
      root.style.setProperty(
        "--tour-height",
        `${entry.target.getBoundingClientRect().height}px`,
      );
    });
    const tour = driver({
      steps: tourSteps.map((name) => {
        if (!mapAvailable && name === "map") {
          return {
            element: target("map-fallback"),
            popover: {
              title: "Explore Massachusetts",
              description:
                "The map needs WebGL. You can still change the scenario, inspect example sites and compare ranked locations.",
            },
          };
        }
        if (!mapAvailable && name === "legend") {
          return {
            element: target("site-inspector"),
            popover: {
              title: "Understand suitability",
              description:
                "Atlas scores each screening cell from 0 to 10. Example sites show a range of scores. A hard exclusion overrides the score.",
            },
          };
        }
        return steps[name];
      }),
      animate: !reduced,
      duration: 200,
      allowClose: true,
      overlayClickBehavior: "none",
      overlayColor: "#030910",
      overlayOpacity: 0.76,
      popoverClass: "atlas-tour",
      popoverOffset: 12,
      stagePadding: 4,
      stageRadius: 6,
      scrollIntoView: false,
      showProgress: true,
      progressText: "{{current}} of {{total}}",
      prevBtnText: "Back",
      doneBtnText: "Finish",
      closeBtnLabel: "Exit tour",
      onNextClick: (_, __, { index }) =>
        move.current(tourSteps[(index ?? 0) + 1] ?? null),
      onPrevClick: (_, __, { index }) =>
        move.current(tourSteps[(index ?? 0) - 1] ?? null),
      onDestroyed: () => {
        if (instance.current === tour) move.current(null);
      },
      onPopoverRender: ({
        wrapper,
        progress,
        footer,
        closeButton,
        nextButton,
      }) => {
        const skip = document.createElement("button");
        skip.type = "button";
        skip.className = "atlas-tour-skip";
        skip.textContent = "Skip tour";
        skip.onclick = () => tour.destroy();
        footer.prepend(skip);
        wrapper.prepend(progress);
        closeButton.title = "Exit tour";
        nextButton.focus({ preventScroll: true });
        observer.disconnect();
        observer.observe(wrapper);
      },
    });
    // Driver reserves shortcuts for focused widgets. Escape still exits
    // from a closed selector or the town search. An open listbox owns Escape.
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || document.querySelector('[role="listbox"]'))
        return;
      event.preventDefault();
      event.stopPropagation();
      tour.destroy();
    }
    window.addEventListener("keydown", escape, true);
    instance.current = tour;
    return () => {
      window.removeEventListener("keydown", escape, true);
      observer.disconnect();
      root.style.removeProperty("--tour-height");
      instance.current = null;
      tour.destroy();
    };
  }, [reduced, mapAvailable]);

  // React commits the visible panel and example selection before Driver
  // measures its target. A missing feature falls back to a centered popover.
  React.useLayoutEffect(() => {
    const tour = instance.current!;
    const index = tourSteps.indexOf(step);
    if (tour.isActive()) tour.moveTo(index);
    else tour.drive(index);
  }, [step, reduced, mapAvailable, gridVisible]);

  return null;
}
