import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "../app/api/brief/route";
import { rankSites } from "../lib/alternatives";
import { readCostInputs, defaultScenario, sensitivity } from "../lib/economics";
import { getServerData } from "../lib/server-data";

describe("screening settings", () => {
  it.each([
    [5, 69],
    [25, 69],
    [100, 115],
    [300, 345],
  ] as const)(
    "uses the same qualifying grid as the score at %i MW",
    async (mw, kv) => {
      const { index } = await getServerData();
      const rows = rankSites(index, {
        mw,
        lens: "resident",
        cooling: "air",
        maxGridKm: 1,
        limit: Infinity,
      });
      const distances = index.all.filter(
        (h) => !h.excluded && (h[`d_tx${kv}_km`] ?? Infinity) <= 1,
      );
      expect(rows.length).toBeGreaterThan(0);
      expect(rows.map((r) => r.hex.h3).sort()).toEqual(
        distances.map((h) => h.h3).sort(),
      );
    },
  );
  it("accepts only editable cost inputs and keeps sensitivity bounds ordered", async () => {
    const { assumptions } = await getServerData();
    const scenario = defaultScenario(assumptions, 100, true);
    expect(readCostInputs(scenario)).toEqual({
      pue: scenario.pue,
      hours: scenario.hours,
      priceUsdPerKwh: scenario.priceUsdPerKwh,
    });
    expect(readCostInputs({ ...scenario, hours: 0 })).toBeNull();
    expect(readCostInputs({ ...scenario, priceUsdPerKwh: "0.1" })).toBeNull();
    for (const pue of [1.05, 1.8]) {
      const { low, central, high } = sensitivity(
        { ...scenario, pue },
        assumptions,
      );
      expect(low.annualElectricityUsd).toBeLessThan(
        central.annualElectricityUsd,
      );
      expect(central.annualElectricityUsd).toBeLessThan(
        high.annualElectricityUsd,
      );
    }
  });
  it.each([
    "null",
    "[]",
    "{",
    "{}",
    '{"h3":"bad"}',
    '{"h3":"882a107289fffff","mw":-1}',
    '{"h3":"882a107289fffff","costInputs":{}}',
  ])("handles invalid brief input %s", async (body) => {
    const response = await POST(
      new NextRequest("http://localhost/api/brief", { method: "POST", body }),
    );
    expect(response.status).toBe(400);
  });
});
