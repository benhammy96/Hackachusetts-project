"use client";

import * as React from "react";
import type { FeatureCollection } from "geojson";

type State = {
  data: FeatureCollection | null;
  loading: boolean;
  error: string | null;
};

const cache = new Map<string, FeatureCollection>();
const pending = new Map<string, Promise<FeatureCollection>>();

// The introduction and the map can request the same geometry before either
// has finished loading. Share the request and the decoded features.
function loadGeometry(url: string) {
  const request = pending.get(url);
  if (request) return request;
  const next = fetch(url)
    .then((r) => {
      if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
      return r.json() as Promise<FeatureCollection>;
    })
    .then((data) => {
      cache.set(url, data);
      return data;
    })
    .finally(() => pending.delete(url));
  pending.set(url, next);
  return next;
}

/**
 * Fetch a map overlay once, only when it is first switched on. Overlays are
 * large enough that loading all of them up front would slow the first paint.
 */
export function useGeoJson(url: string, enabled: boolean): State {
  const [state, setState] = React.useState<State>(() => ({
    data: cache.get(url) ?? null,
    loading: false,
    error: null,
  }));

  React.useEffect(() => {
    if (!enabled) return;
    const hit = cache.get(url);
    if (hit) {
      setState({ data: hit, loading: false, error: null });
      return;
    }
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    loadGeometry(url)
      .then((data) => {
        if (alive) setState({ data, loading: false, error: null });
      })
      .catch((e: unknown) => {
        if (alive)
          setState({
            data: null,
            loading: false,
            error: e instanceof Error ? e.message : String(e),
          });
      });
    return () => {
      alive = false;
    };
  }, [url, enabled]);

  return state;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
