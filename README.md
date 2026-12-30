# Atlas

[Open the live map](https://hackachusetts-project.vercel.app) · [Site inspector](verification/inspector.png) · [Phone view](verification/mobile.png) · [Scoring notes](ATLAS.md)

Atlas screens possible data center locations across Massachusetts. Select a site to see how grid access, land use and community impact shape its score. Change the demand, cooling system or scoring lens to see which tradeoffs matter.

Built for the Hackachusetts 2026 Climate Tech track.

![Atlas showing ranked sites, the statewide suitability map and example locations](verification/overview.png)

## Try a screening

1. Open **Holyoke** in the inspector. Compare the buildability and community scores, then expand a factor to inspect its measurement and source.
2. Switch from **Resident** to **Developer**. Atlas changes the weighting and reranks the eligible sites. The underlying measurements stay the same.
3. **Pin** the site and use **Find better** to look for higher-scoring cells within 25 km. Pin another site and open **Compare**.
4. Change the electricity price in **Cost**, then generate a developer report or export the site evidence as JSON.
5. Reset the map and open **Quabbin Reservoir** to see how a hard exclusion overrides the score.

On phones, use **Map**, **Sites** and **Inspector** to move between views. Tap the demand control to change the scenario, compare sites, inspect data sources or export evidence. On desktop, press `/` for town search, `⌘ K` or `Ctrl K` for commands, and `?` for shortcuts.

## How it works

The Python pipeline combines public GIS layers into a columnar dataset of **36,055 H3 cells**. The October 2026 snapshot covers 351 municipalities. Each resolution 8 cell represents roughly 0.74 km². The browser indexes the records by H3 ID and scores them locally. MapLibre and deck.gl render the map and optional overlays.

Of the shipped cells, 19,662 trigger a hard exclusion and 16,393 enter the ranked list. An exclusion returns zero and shows the reason. For other cells the model normalizes each available factor to a value between zero and one, then calculates two weighted scores out of ten.

| Buildability | Weight | Community | Weight |
| --- | ---: | --- | ---: |
| Grid access | 35 | Residents nearby | 30 |
| Clean power proximity | 25 | Environmental justice | 30 |
| Fiber and latency | 20 | Water | 20 |
| Land readiness | 20 | Climate risk | 20 |

Missing factors drop out of the weighted average. The resident lens gives community a 65% exponent in the geometric mean. The developer lens gives buildability the 65% exponent. Site and design bonuses add up to one point, with a final cap of ten. See the [scoring engine](lib/score.ts), [weights](lib/weights.ts) and [calibration tests](tests/calibration.test.ts).

**Interpretation matters.** A cell can cover several parcels. Atlas does not establish land availability, zoning approval or utility capacity. Distance to a transmission line measures proximity only. The EO 658 checklist links to the primary text for follow-up. Review sources and data gaps before using a screening result for a decision.

## Run locally

Use Node.js 22.12 or later and npm. Prebuilt data ships in [public/data](public/data), so the web app needs no Python environment or API key.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The 2D map, scoring data and fonts are served locally. The optional 3D basemap uses OpenFreeMap tiles and falls back to local geometry when unavailable. The interactive map requires WebGL 2.

## Verification

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

Vitest and fast-check exercise model invariants, the shipped grid, cost scenarios and API validation. Playwright launches the production build on port 3072 and checks desktop and touch workflows, exports, comparisons, responsive layouts and network failures. To use Chrome already installed on your machine, skip the browser download and run `PLAYWRIGHT_CHANNEL=chrome npm run test:browser`.

Run `npm start` after building to preview the production app.

## Optional integrations

### Brief generation

The [streaming route](app/api/brief/route.ts) calculates the score, alternatives, checklist and costs on the server. A deterministic composer writes the brief by default. If the service disconnects, the browser can compose the report from the loaded data and current inputs.

To use Amazon Bedrock, configure AWS credentials in the server environment and set `BEDROCK_MODEL_ID` and `AWS_REGION`. Keep credentials out of the repository.

### Data rebuild

The [pipeline](pipeline) downloads GIS inputs and generates the grid, map layers and metadata. These commands require network access and can replace the tracked data snapshot.

```sh
npm run setup:pipeline
npm run pipeline
npm run assumptions
```
