"use client";

import * as React from "react";
import * as Slider from "@radix-ui/react-slider";
import { ChevronRight, ExternalLink } from "lucide-react";
import { useAtlas } from "./atlas-provider";
import { InfoDot } from "./ui/info";
import { COST_LIMITS, estimate, sensitivity } from "@/lib/economics";
import { AnimatedNumber, Disclosure } from "./ui/motion";
import { fmtMwh, fmtTonnes, fmtUsd, fmtUsdPerKwh } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Modeled operating cost and footprint. Every figure here is derived, so the
 * panel states its inputs inline and separates a measured price from a scenario
 * assumption.
 */
export function CostEstimate() {
  const {
    assumptions,
    scenario,
    setScenarioOverride,
    resetScenario,
    mw,
    cooling,
  } = useAtlas();
  const [assumptionsOpen, setAssumptionsOpen] = React.useState(false);
  const assumptionsId = React.useId();

  if (!assumptions || !scenario) return null;

  const band = sensitivity(scenario, assumptions);
  const central = band.central;
  const price = assumptions.electricity_price;
  const carbon = assumptions.grid_carbon;

  const chartData = [
    { name: "Low", usd: band.low.annualElectricityUsd },
    { name: "Central", usd: central.annualElectricityUsd },
    { name: "High", usd: band.high.annualElectricityUsd },
  ];
  const maxUsd = Math.max(...chartData.map((d) => d.usd));

  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between border-b border-line/70 pb-1.5">
        <h4 className="text-[11.5px] font-medium text-fg">Operating scenario</h4>
        <span className="text-[11px] text-subtle">Modeled</span>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5">
        <Metric
          label="Annual electricity"
          value={<AnimatedNumber value={central.annualElectricityUsd} format={fmtUsd} />}
          sub={`${fmtUsd(band.low.annualElectricityUsd)} – ${fmtUsd(band.high.annualElectricityUsd)}`}
        />
        <Metric
          label="Facility energy"
          value={<AnimatedNumber value={central.annualFacilityMwh} format={fmtMwh} />}
          sub={`at PUE ${scenario.pue.toFixed(2)}`}
        />
        <Metric
          label="Location-based CO2e"
          value={<AnimatedNumber value={central.annualTco2e} format={fmtTonnes} />}
          sub={`${carbon.value} kg/MWh, eGRID`}
        />
        <Metric
          label="Water draw"
          value={
            central.annualWaterLiters > 0
              ? `${central.annualWaterMillionGal.toFixed(0)}M gal`
              : "Negligible"
          }
          sub={
            cooling === "evaporative"
              ? `WUE ${scenario.wueLitersPerKwh} L/kWh`
              : "Closed-loop / air"
          }
        />
      </dl>

      <div className="space-y-1.5 border-t border-line/60 pt-2.5">
        {chartData.map(({ name, usd }) => (
          <div className="flex items-center gap-2 text-[11.5px]" key={name}>
            <span className="w-12 text-subtle">{name}</span>
            <div className="h-[4px] flex-1 overflow-hidden rounded-full bg-[#1c2834]">
              <div
                className={`atlas-bar h-full rounded-full ${
                  name === "Central" ? "bg-accent/82" : "bg-subtle/45"
                }`}
                style={{ transform: `scaleX(${usd / maxUsd})` }}
              />
            </div>
            <span className="tabular-nums w-14 text-right font-medium text-fg">
              <AnimatedNumber value={usd} format={fmtUsd} />
            </span>
          </div>
        ))}
        <p className="pt-0.5 text-[11px] leading-[1.4] text-subtle">
          Annual electricity spend, USD. Range spans PUE {band.pueRange[0]}–
          {band.pueRange[1]} and price ±20%.
        </p>
      </div>

      <div className="space-y-1 border-t border-line/60 pt-2">
        <ScenarioSlider
          label="PUE"
          value={scenario.pue}
          {...COST_LIMITS.pue}
          format={(v) => v.toFixed(2)}
          onChange={(pue) => setScenarioOverride({ pue })}
        />
        <ScenarioSlider
          label="Price"
          value={scenario.priceUsdPerKwh}
          {...COST_LIMITS.priceUsdPerKwh}
          format={(v) => fmtUsdPerKwh(v)}
          onChange={(priceUsdPerKwh) => setScenarioOverride({ priceUsdPerKwh })}
        />
        <ScenarioSlider
          label="Hours/yr"
          value={scenario.hours}
          {...COST_LIMITS.hours}
          format={(v) => v.toLocaleString("en-US")}
          onChange={(hours) => setScenarioOverride({ hours })}
        />
        <div className="pt-1">
          <button
            type="button"
            onClick={resetScenario}
            className="text-[11.5px] font-medium text-sky-400 transition-colors hover:text-sky-300 hover:underline"
          >
            Reset cost inputs
          </button>
        </div>
      </div>

      <div className="border-t border-line/60 pt-1.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={assumptionsOpen}
            aria-controls={assumptionsId}
            onClick={() => setAssumptionsOpen((v) => !v)}
            className="-mx-1.5 flex min-h-[28px] flex-1 items-center gap-1.5 rounded-[4px] px-1.5 text-left text-[11.5px] font-medium text-muted transition-colors hover:bg-raised/70 hover:text-fg"
          >
            <ChevronRight
              size={11}
              aria-hidden
              className={cn(
                "shrink-0 text-subtle/85 transition-transform duration-150",
                assumptionsOpen && "rotate-90 text-muted",
              )}
            />
            <span>Assumptions</span>
          </button>
          <InfoDot
            side="left"
            label="About cost assumptions"
            content="Adjusting scenario inputs updates the modeled cost outputs above and does not alter measured site evidence."
          />
        </div>

        <Disclosure id={assumptionsId} open={assumptionsOpen}>
          <div className="space-y-2 pb-1 pl-[18px] pr-0.5 pt-1.5 text-[11px] leading-[1.45]">
            <dl className="divide-y divide-line/40">
              <div className="flex items-baseline justify-between gap-3 py-1 first:pt-0">
                <dt className="text-subtle">IT load</dt>
                <dd className="tabular-nums text-right text-muted">
                  {mw} MW · {scenario.hours.toLocaleString("en-US")} h/yr
                </dd>
              </div>
              <div className="py-1">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-subtle">Price baseline</dt>
                  <dd className="tabular-nums text-right text-muted">
                    {fmtUsdPerKwh(price.value)}
                  </dd>
                </div>
                <p className="mt-0.5 text-subtle">
                  {price.label}
                  {price.period ? `, ${price.period}` : ""}.{" "}
                  <a
                    href={price.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-sky-400 transition-colors hover:text-sky-300 hover:underline"
                  >
                    {price.source}
                    <ExternalLink size={8} aria-hidden />
                  </a>
                </p>
              </div>
              <div className="py-1">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-subtle">Grid carbon</dt>
                  <dd className="tabular-nums text-right text-muted">
                    {carbon.value} kg/MWh
                  </dd>
                </div>
                <p className="mt-0.5 text-subtle">
                  {carbon.label}.{" "}
                  <a
                    href={carbon.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-sky-400 transition-colors hover:text-sky-300 hover:underline"
                  >
                    {carbon.source}
                    <ExternalLink size={8} aria-hidden />
                  </a>
                </p>
              </div>
              <div className="py-1">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-subtle">Illustrative build</dt>
                  <dd className="tabular-nums text-right text-muted">
                    {fmtUsd(estimate(scenario).constructionUsd)}
                  </dd>
                </div>
                <p className="mt-0.5 text-subtle">
                  {fmtUsd(scenario.constructionUsdPerMw)}/MW benchmark for
                  comparison only; excludes land and interconnection.
                </p>
              </div>
            </dl>
            <div className="space-y-1 border-t border-line/40 pt-1.5 text-subtle">
              <p>{price.caveat}</p>
              <p>{carbon.caveat}</p>
            </div>
          </div>
        </Disclosure>
      </div>
    </div>
  );
}

function Metric({
  label,
  value,
  sub,
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-subtle">{label}</dt>
      <dd className="tabular-nums mt-0.5 text-[13px] font-medium leading-tight text-fg">
        {value}
      </dd>
      {sub && <dd className="mt-0.5 text-[11px] text-subtle/90">{sub}</dd>}
    </div>
  );
}

function ScenarioSlider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-[54px] shrink-0 text-[11.5px] text-muted">{label}</span>
      <Slider.Root
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => onChange(v)}
        className="relative flex h-7 min-w-0 flex-1 touch-none items-center lg:h-7"
      >
        <Slider.Track className="relative h-[3px] w-full grow rounded-full bg-[#1c2834]">
          <Slider.Range className="absolute h-full rounded-full bg-accent/75" />
        </Slider.Track>
        <Slider.Thumb
          aria-label={label}
          className="block size-3.5 rounded-full border border-accent bg-panel transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-accent"
        />
      </Slider.Root>
      <span className="tabular-nums w-[72px] shrink-0 text-right text-[11.5px] text-fg">
        {format(value)}
      </span>
    </div>
  );
}
