/** Today's weather: where the phone is, one request to Open-Meteo, and the warmth it means. */
import type { Warmth } from "./pick.js";

/** Below 10 °C is cold and from 21 °C warm. */
export function warmthFor(value: unknown): Warmth | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < 10) return "cold";
  return value < 21 ? "mild" : "warm";
}

/** One decimal place, about 11 km, is all of the position that leaves the phone. */
export function forecastUrl(lat: number, lon: number): string {
  return `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(1)}&longitude=${lon.toFixed(1)}&daily=apparent_temperature_max&timezone=auto&forecast_days=1`;
}

type Forecast = { daily?: { apparent_temperature_max?: unknown[] } } | null;

/** Today's highest "feels like" temperature in °C, or null on any failure. */
export async function todaysHigh(deps: {
  geolocation: Geolocation;
  fetch: typeof fetch;
}): Promise<number | null> {
  // Called bare below: a browser's `fetch` throws when called as a method of `deps`.
  const { geolocation, fetch: request } = deps;
  try {
    // The browser starts this timeout once permission is given.
    const { coords } = await new Promise<GeolocationPosition>((found, failed) =>
      geolocation.getCurrentPosition(found, failed, { timeout: 5000, maximumAge: 3_600_000 }),
    );
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 5000);
    try {
      const url = forecastUrl(coords.latitude, coords.longitude);
      const response = await request(url, { signal: abort.signal });
      if (!response.ok) return null;
      const body = (await response.json()) as Forecast;
      const high = body?.daily?.apparent_temperature_max?.[0];
      return warmthFor(high) === null ? null : (high as number);
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}
