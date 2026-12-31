"use client";

import * as React from "react";
import * as Slider from "@radix-ui/react-slider";
import { ChevronRight, ExternalLink } from "lucide-react";
import { useAtlas } from "./atlas-provider";
import { InfoDot } from "./ui/info";
import { COST_LIMITS, estimate, sensitivity } from "@/lib/economics";
import { Disclosure } from "./ui/motion";
import { fmtMwh, fmtTonnes, fmtUsd, fmtUsdPerKwh } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Modeled operating cost and footprint. Compact tabular layout with
 * collapsible assumptions and neutral caveat text.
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
    <div className="space-y-2.5">
      {/* Primary financial breakdown */}
      <dl className="space-y-1.5">
        <CostRow
          label="Annual electricity"
          value={fmtUsd(central.annualElectricityUsd)}
          sub={`${fmtUsd(band.low.annualElectricityUsd)}–${fmtUsd(band.high.annualElectricityUsd)}`}
          emphasis
        />
        <CostRow
          label="Facility energy"
          value={fmtMwh(central.annualFacilityMwh)}
          sub={`PUE ${scenario.pue.toFixed(2)}`}
        />
        <CostRow
          label="Location-based CO2e"
          value={fmtTonnes(central.annualTco2e)}
          sub={`${carbon.value} kg/MWh, eGRID`}
        />
        <CostRow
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

      {/* Sensitivity range */}
      <div className="space-y-1 border-t border-line pt-2">
        {chartData.map(({ name, usd }) => (
          <div className="flex items-center gap-2 text-[11px]" key={name}>
            <span className="w-11 text-subtle">{name}</span>
            <div className="h-[3px] flex-1 overflow-hidden rounded-[1px] bg-raised">
              <div
                className={cn(
                  "atlas-bar h-full",
                  name === "Central" ? "bg-accent/85" : "bg-subtle/40",
                )}
                style={{ transform: `scaleX(${usd / maxUsd})` }}
              />
            </div>
            <span className="num w-14 text-right text-fg">{fmtUsd(usd)}</span>
          </div>
        ))}
        <p className="pt-0.5 text-[10.5px] leading-snug text-subtle">
          Range spans PUE {band.pueRange[0]}–{band.pueRange[1]} and price ±20%.
        </p>
      </div>

      {/* Scenario inputs */}
      <div className="space-y-0.5 border-t border-line pt-2">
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
            className="text-[11px] font-medium text-sky-400 transition-colors hover:text-sky-300 hover:underline"
          >
            Reset cost inputs
          </button>
        </div>
      </div>

      {/* Collapsible assumptions */}
      <div className="border-t border-line pt-1">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={assumptionsOpen}
            aria-controls={assumptionsId}
            onClick={() => setAssumptionsOpen((v) => !v)}
            className="-mx-1 flex min-h-[26px] flex-1 items-center gap-1 rounded-[3px] px-1 text-left text-[11.5px] font-medium text-muted transition-colors hover:bg-hover hover:text-fg"
          >
            <ChevronRight
              size={10}
              aria-hidden
              className={cn(
                "shrink-0 text-subtle transition-transform duration-150",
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
          <div className="space-y-1.5 pb-1 pl-[15px] pr-0.5 pt-1 text-[11px] leading-[1.4]">
            <dl className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-3 py-1 first:pt-0">
                <dt className="text-subtle">IT load</dt>
                <dd className="num text-right text-muted">
                  {mw} MW · {scenario.hours.toLocaleString("en-US")} h/yr
                </dd>
              </div>
              <div className="py-1">
                <div className="flex items-baseline justify-between gap-3">
                  <dt className="text-subtle">Price baseline</dt>
                  <dd className="num text-right text-muted">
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
                  <dd className="num text-right text-muted">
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
                  <dd className="num text-right text-muted">
                    {fmtUsd(estimate(scenario).constructionUsd)}
                  </dd>
                </div>
                <p className="mt-0.5 text-subtle">
                  {fmtUsd(scenario.constructionUsdPerMw)}/MW benchmark for
                  comparison only; excludes land and interconnection.
                </p>
              </div>
            </dl>
            <div className="space-y-1 border-t border-line/50 pt-1.5 text-subtle">
              <p>{price.caveat}</p>
              <p>{carbon.caveat}</p>
            </div>
          </div>
        </Disclosure>
      </div>
    </div>
  );
}

function CostRow({
  label,
  value,
  sub,
  emphasis = false,
}: {
  label: string;
  value: string;
  sub: string;
  emphasis?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5">
      <dt className="min-w-0">
        <span
          className={cn(
            "block text-[12px]",
            emphasis ? "font-medium text-fg" : "text-muted",
          )}
        >
          {label}
        </span>
        <span className="block text-[10.5px] text-subtle">{sub}</span>
      </dt>
      <dd
        className={cn(
          "num shrink-0 text-right",
          emphasis
            ? "text-[13px] font-medium text-fg"
            : "text-[12px] text-fg/92",
        )}
      >
        {value}
      </dd>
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
  const [draft, setDraft] = React.useState(value);
  React.useEffect(() => {
    setDraft(value);
  }, [value]);

  return (
    <div className="flex items-center gap-2">
      <span className="w-[50px] shrink-0 text-[11px] text-muted">{label}</span>
      <Slider.Root
        value={[draft]}
        min={min}
        max={max}
        step={step}
        onValueChange={([v]) => setDraft(v)}
        onValueCommit={([v]) => onChange(v)}
        className="relative flex h-6 min-w-0 flex-1 touch-none items-center"
      >
        <Slider.Track className="relative h-[2px] w-full grow rounded-full bg-raised">
          <Slider.Range className="absolute h-full rounded-full bg-accent/80" />
        </Slider.Track>
        <Slider.Thumb
          aria-label={label}
          className="block size-3 cursor-grab rounded-full border border-accent bg-panel active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-accent"
        />
      </Slider.Root>
      <span className="num w-[68px] shrink-0 text-right text-[11px] text-fg">
        {format(draft)}
      </span>
    </div>
  );
}
