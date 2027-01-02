"use client";

import * as React from "react";
import { cellToBoundary } from "h3-js";
import { motion, useReducedMotion } from "motion/react";
import type { FeatureCollection } from "geojson";
import { useAtlas } from "../atlas-provider";
import type { HexIndex } from "@/lib/hexes";
import type { HexRecord, ScoreResult } from "@/lib/types";
import { useGeoJson } from "../use-geojson";
import { BANDS, FATAL_BAND } from "@/lib/weights";

// Local equirectangular projection, with longitude scaled at 42° N.
// All layers, including the graticule and town labels, use this same frame.
const width = 1000;
const height = 640;
const x = (lng: number) => 50 + (lng + 73.5) * 250;
const y = (lat: number) => 38 + (42.89 - lat) * 337;

function landPath(towns: FeatureCollection) {
  const land = new Path2D();
  for (const { geometry } of towns.features) {
    if (geometry.type !== "Polygon" && geometry.type !== "MultiPolygon")
      continue;
    const polygons =
      geometry.type === "Polygon"
        ? [geometry.coordinates]
        : geometry.coordinates;
    for (const polygon of polygons) {
      for (const ring of polygon) {
        ring.forEach(([lng, lat], i) => {
          if (i === 0) land.moveTo(x(lng), y(lat));
          else land.lineTo(x(lng), y(lat));
        });
        land.closePath();
      }
    }
  }
  return land;
}

function boundaryPath(boundary: FeatureCollection | null) {
  const geometry = boundary?.features[0]?.geometry;
  if (geometry?.type !== "Polygon") return "";
  return geometry.coordinates[0]
    .map(([lng, lat]) => `${x(lng)},${y(lat)}`)
    .join(" ");
}

// Draw once per scenario. The reveal composites the finished canvas, so no
// scoring, geometry generation or React updates run on animation frames.
function paintGrid(
  canvas: HTMLCanvasElement,
  towns: FeatureCollection,
  index: HexIndex,
  scoreFor: (cell: HexRecord) => ScoreResult,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const scale = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = width * scale;
  canvas.height = height * scale;
  ctx.scale(scale, scale);
  const land = landPath(towns);
  ctx.fillStyle = "#162a36";
  ctx.fill(land, "evenodd");
  ctx.save();
  ctx.clip(land, "evenodd");
  for (const cell of index.all) {
    // Match the full map's treatment of offshore cells.
    if (cell.excluded && !cell.land_cover_name) continue;
    const { band, excluded, score } = scoreFor(cell);
    ctx.fillStyle = band.color;
    ctx.globalAlpha = excluded || score === null ? 0.22 : 0.92;
    ctx.beginPath();
    for (const [lat, lng] of cellToBoundary(cell.h3)) {
      ctx.lineTo(x(lng), y(lat));
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(9, 21, 32, .5)";
  ctx.lineWidth = 0.9;
  ctx.stroke(land);
  // Clip the stroke to the ocean side to pick out the coastline and islands.
  const outside = new Path2D(land);
  outside.rect(0, 0, width, height);
  ctx.clip(outside, "evenodd");
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = "#74cbbf";
  ctx.stroke(land);
}

const places = [
  { name: "Pittsfield", dx: 0, dy: -103 },
  { name: "Springfield", dx: 0, dy: 87 },
  { name: "Worcester", dx: 0, dy: -145 },
  { name: "Boston", dx: 84, dy: -44 },
];

function TownLabels({ towns }: { towns: FeatureCollection }) {
  const reduced = useReducedMotion();
  return places.map(({ name, dx, dy }, i) => {
    const point = towns.features.find(
      (f) => f.properties?.town === name,
    )?.properties;
    if (!point) return null;
    return (
      <motion.g
        key={name}
        transform={`translate(${x(point.lng)} ${y(point.lat)})`}
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.35, delay: 1.15 + 0.09 * i }}
      >
        <path
          d={`M0 0 L${dx ? dx / 2 : 0} ${dy} H${dx}`}
          stroke="#c5e5e3"
          strokeWidth="1.3"
          fill="none"
        />
        <circle r="8" fill="#0c1820" stroke="#7aebd6" strokeWidth="1.8" />
        <circle r="3.5" fill="#e8fffa" />
        {!reduced && (
          <motion.circle
            fill="none"
            stroke="#7aebd6"
            strokeWidth="2"
            initial={{ r: 8, opacity: 0.9 }}
            animate={{ r: 29, opacity: 0 }}
            transition={{
              delay: 1.28 + 0.09 * i,
              duration: 0.85,
              ease: "easeOut",
            }}
          />
        )}
        <text
          x={dx ? dx + 10 : 0}
          y={dy + (dx ? 6 : dy < 0 ? -12 : 27)}
          textAnchor={dx ? "start" : "middle"}
        >
          {name}
        </text>
      </motion.g>
    );
  });
}

function Graticule() {
  return (
    <g className="intro-graticule">
      {[-73, -72.5, -72, -71.5, -71, -70.5, -70].map((lng) => (
        <g key={lng} transform={`translate(${x(lng)} 0)`}>
          <path d="M0 30V640" />
          <text textAnchor="middle" y="17">
            {-lng}° W
          </text>
        </g>
      ))}
      {[42.5, 42, 41.5].map((lat) => (
        <g key={lat} transform={`translate(0 ${y(lat)})`}>
          <path d="M0 0H949" />
          <text x="997" y="5" textAnchor="end">
            {lat}° N
          </text>
        </g>
      ))}
      <g transform="translate(905 92)" className="intro-north">
        <text y="-34" textAnchor="middle">
          N
        </text>
        <path d="M0 -22L-10 14L0 6L10 14Z" />
        <path d="M0 -22L-10 14L0 6Z" fill="currentColor" />
      </g>
      <g transform="translate(50 479)">
        <path d="M0 -7V0H151V-7 M75.5 0V-4" />
        <text x="75.5" y="-13" textAnchor="middle">
          50 km
        </text>
      </g>
    </g>
  );
}

export function IntroMap() {
  const { index, scoreFor } = useAtlas();
  const towns = useGeoJson("/data/layers/towns.geojson", true).data;
  const boundary = useGeoJson("/data/layers/ma-boundary.geojson", true).data;
  const reduced = useReducedMotion();
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const outline = React.useMemo(() => boundaryPath(boundary), [boundary]);
  React.useEffect(() => {
    if (canvas.current && towns && index)
      paintGrid(canvas.current, towns, index, scoreFor);
  }, [index, towns, scoreFor]);

  return (
    <figure className="intro-map" aria-label="Massachusetts screening map">
      <svg viewBox="0 0 1000 640" aria-hidden="true">
        <Graticule />
        {outline && (
          <motion.polygon
            points={outline}
            stroke="var(--color-accent)"
            strokeWidth="1.3"
            fill="#183841"
            fillOpacity="0.38"
            initial={reduced ? false : { pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 0.7 }}
            transition={{ duration: 0.95, ease: "easeInOut" }}
          />
        )}
      </svg>
      {towns && index && (
        <>
          <motion.canvas
            ref={canvas}
            aria-hidden="true"
            initial={
              reduced ? false : { clipPath: "inset(0 100% 0 0)", opacity: 0 }
            }
            animate={{ clipPath: "inset(0 0% 0 0)", opacity: 1 }}
            transition={{
              duration: 1.05,
              delay: 0.42,
              ease: [0.25, 0.6, 0.25, 1],
            }}
          />
          <svg
            viewBox="0 0 1000 640"
            className="intro-towns"
            aria-hidden="true"
          >
            <TownLabels towns={towns} />
          </svg>
          <motion.figcaption
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45, delay: 1.15 }}
          >
            Site suitability
            <div className="intro-scale">
              <span>0</span>
              <span className="intro-ramp">
                {[...BANDS].reverse().map((band) => (
                  <span
                    key={band.key}
                    style={{
                      background: band.color,
                      flex: band.key === "avoid" ? 2 : 1,
                    }}
                  />
                ))}
              </span>
              <span>10</span>
              <span
                className="intro-excluded"
                style={{ background: FATAL_BAND.color }}
              />{" "}
              Excluded
            </div>
          </motion.figcaption>
        </>
      )}
    </figure>
  );
}
