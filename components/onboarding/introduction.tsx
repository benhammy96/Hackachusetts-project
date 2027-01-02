"use client";

import { ArrowRight, Play } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useAtlas } from "../atlas-provider";
import { Button } from "../ui/primitives";
import { COOLING_LABEL, LENS_LABEL } from "@/lib/weights";
import { fmtInt } from "@/lib/format";
import { IntroMap } from "./intro-map";
import "./introduction.css";

export type Entry = "enter" | "tour";

export function Introduction({
  pending,
  onEnter,
}: {
  pending: Entry | null;
  onEnter: (entry: Entry) => void;
}) {
  const { meta, mw, cooling, lens } = useAtlas();
  const reduced = useReducedMotion();
  const reveal = (delay: number) => ({
    initial: { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] as const },
  });

  return (
    <motion.section
      className="atlas-introduction"
      aria-labelledby="intro-heading"
      aria-busy={Boolean(pending)}
      exit={{ opacity: 0 }}
      transition={{ duration: reduced ? 0 : 0.32, ease: "easeInOut" }}
    >
      <header>
        <div className="intro-brand">
          <img src="/icon.svg" width="36" height="36" alt="" />
          Atlas
        </div>
        <div className="intro-label">
          Massachusetts <span>/</span> Site Intelligence
        </div>
      </header>
      <div className="intro-layout">
        <div className="intro-copy">
          <motion.h1 id="intro-heading" {...reveal(0.05)}>
            Find where <br />
            data centers <br />
            <span>should go.</span>
          </motion.h1>
          <motion.p {...reveal(0.2)}>
            Screen and compare potential data center locations across
            Massachusetts using grid access, land use, environmental risks, and
            community impacts.
          </motion.p>
          <motion.div className="intro-actions" {...reveal(0.32)}>
            <Button
              variant="primary"
              disabled={!!pending}
              onClick={() => onEnter("enter")}
            >
              Enter Atlas <ArrowRight size={18} aria-hidden />
            </Button>
            <Button disabled={!!pending} onClick={() => onEnter("tour")}>
              <Play size={15} aria-hidden /> Take a guided tour
            </Button>
            {pending && <span role="status">Preparing Atlas…</span>}
          </motion.div>
        </div>
        <IntroMap />
      </div>
      {meta && (
        <motion.footer {...reveal(1.35)}>
          <span>
            {fmtInt(meta.hex_count)} screening cells <i />{" "}
            {meta.hex_area_km2.toFixed(2)} km² per cell
          </span>
          <span>
            {mw} MW <i /> {COOLING_LABEL[cooling]} cooling <i />{" "}
            {LENS_LABEL[lens]} lens
          </span>
        </motion.footer>
      )}
    </motion.section>
  );
}
