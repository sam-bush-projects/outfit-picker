import { readFileSync } from "node:fs";
import { join } from "node:path";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Occasion, Warmth } from "../src/pick.js";
import { openStore } from "../src/store.js";
import { mountSuggest } from "../src/suggest-page.js";
import { forecastUrl, todaysHigh, warmthFor } from "../src/weather.js";
import { tap } from "./tap.js";

const CHECKING = "Checking today's weather";
const FAILED = "Couldn't get today's weather. Tap how warm it is.";

/** The part of an Open-Meteo answer that the app reads. */
const forecast = (...highs: unknown[]) => ({ daily: { apparent_temperature_max: highs } });

/** A response with only what a caller may read from it. */
const response = (body: () => Promise<unknown>, status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: body,
    text: async () => JSON.stringify(await body()),
  }) as Response;

/** A network that answers with this text, which may not be JSON. */
const sends = (text: string, status = 200) =>
  vi.fn<typeof fetch>(async () => response(async () => JSON.parse(text) as unknown, status));

const answers = (body: unknown, status = 200) => sends(JSON.stringify(body), status);

/** Never settles, until the request is aborted. */
const untilAborted = (signal?: AbortSignal | null) =>
  new Promise<never>((_, reject) => {
    signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
  });

/** A phone that gives this position at once. */
function located() {
  const coords = { latitude: 52.5237, longitude: 13.4142 };
  const getCurrentPosition = vi.fn<Geolocation["getCurrentPosition"]>((found) =>
    found({ coords } as GeolocationPosition),
  );
  return { getCurrentPosition } as unknown as Geolocation;
}

type Weather = { allowed(): Promise<boolean>; high(): Promise<number | null> };

/** A weather source whose answers arrive when the test says so. */
function heldWeather(granted = false) {
  const held: ((high: number | null) => void)[] = [];
  const weather = {
    allowed: vi.fn(async () => granted),
    high: vi.fn(() => new Promise<number | null>((resolve) => held.push(resolve))),
  };
  return { weather, answer: (high: number | null, call = 0) => held[call]!(high) };
}

const knownWeather = (high: number | null, granted = false) => ({
  allowed: vi.fn(async () => granted),
  high: vi.fn(async () => high),
});

/** Lets the page react to whatever has just resolved. */
const settle = () => new Promise((done) => setTimeout(done, 20));

const WARDROBE: [type: string, occasion: Occasion, warmth: Warmth][] = [
  ["image/cold-a", "work", "cold"],
  ["image/cold-b", "work", "cold"],
  ["image/mild", "work", "mild"],
  ["image/warm", "work", "warm"],
  ["image/casual-cold", "casual", "cold"],
  ["image/casual-warm", "casual", "warm"],
];

/** What the page shows, read from `root`. Each photo's type stands in for its picture. */
function reader(root: HTMLElement) {
  const text = () => (root.textContent ?? "").replace(/\s+/g, " ");
  const src = () => root.querySelector("img")?.getAttribute("src");
  const visible = () => [...root.querySelectorAll("button")].filter((b) => !b.closest("[hidden]"));
  const buttons = () => visible().map((b) => b.textContent);
  const pressed = () =>
    visible()
      .filter((b) => b.getAttribute("aria-pressed") === "true")
      .map((b) => b.textContent);
  const shows = (type: string) => vi.waitFor(() => expect(src()).toBe(`blob:${type}`));
  const says = (words: string) => vi.waitFor(() => expect(text()).toContain(words));
  const snapshot = () => ({ text: text(), src: src(), pressed: pressed(), buttons: buttons() });
  return { text, src, buttons, pressed, shows, says, snapshot };
}

function fakePhotoUrls() {
  vi.spyOn(URL, "createObjectURL").mockImplementation((b) => `blob:${(b as Blob).type}`);
}

async function page(weather: Weather, today: () => string = () => "2027-03-08") {
  fakePhotoUrls();
  const store = await openStore(new IDBFactory());
  for (const [type, occasion, warmth] of WARDROBE) {
    const photo = { bytes: new ArrayBuffer(1), type };
    await store.add({ photo, occasion, warmth, worn: null });
  }
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  mountSuggest(root, { store, today, weather });
  return { root, ...reader(root) };
}

/** A page wired to the real `todaysHigh()`, over a fake phone and network. */
const realPage = (geolocation: Geolocation, request: typeof fetch) =>
  page({
    allowed: async () => false,
    high: () => todaysHigh({ geolocation, fetch: request }),
  });

/** The whole app, started by `main.ts`, on a phone with these permissions. */
async function app(permissions: unknown, storage?: unknown) {
  vi.resetModules();
  fakePhotoUrls();
  const geolocation = located();
  const request = vi.fn();
  // A browser's `fetch` throws when it is called as a method of another object.
  vi.stubGlobal("fetch", async function (this: unknown, url: string) {
    if (this !== undefined && this !== globalThis) throw new TypeError("Illegal invocation");
    request(url);
    return response(async () => forecast(8));
  });
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("navigator", { geolocation, permissions, storage });
  document.body.innerHTML = '<div id="suggest"></div><div id="save"></div>';
  const root = document.querySelector<HTMLElement>("#suggest")!;
  await import("../src/main.js");
  return { root, geolocation, request, ...reader(root) };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("first-outfit", () => {
  it.each<[unknown, string | null]>([
    ...[-15, 0, 9.9].map((high): [number, string] => [high, "cold"]),
    ...[10, 20.9].map((high): [number, string] => [high, "mild"]),
    ...[21, 35].map((high): [number, string] => [high, "warm"]),
    ...[undefined, null, NaN, Infinity, -Infinity, "15", "", {}, [15]].map(
      (value): [unknown, null] => [value, null],
    ),
  ])("AC-9: a high of %o gives %o", (high, warmth) => {
    expect(warmthFor(high)).toBe(warmth);
  });

  it("AC-10: the request that is sent holds only the position to one decimal place", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const request = answers(forecast(8.4));
    await expect(todaysHigh({ geolocation: located(), fetch: request })).resolves.toBe(8.4);
    expect(vi.getTimerCount()).toBe(0); // The answer's own 5 second timer is cleared.
    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]![0]).toBe(
      "https://api.open-meteo.com/v1/forecast?latitude=52.5&longitude=13.4" +
        "&daily=apparent_temperature_max&timezone=auto&forecast_days=1",
    );
    expect(JSON.stringify(request.mock.calls[0])).not.toMatch(/52\.52|13\.41/);
  });

  it("AC-10: the published headers allow connections to the app and Open-Meteo only", () => {
    const headers = readFileSync(join(import.meta.dirname, "../public/_headers"), "utf8");
    expect(headers.match(/Content-Security-Policy:/g)).toHaveLength(1);
    expect(headers.match(/connect-src[^;\n]*/g)).toEqual([
      "connect-src 'self' https://api.open-meteo.com",
    ]);
  });

  const offline = vi.fn<typeof fetch>(async () => {
    throw new TypeError("Failed to fetch");
  });
  const refused = {
    getCurrentPosition: (_: unknown, failed: PositionErrorCallback) =>
      failed({ code: 1, message: "User denied Geolocation" } as GeolocationPositionError),
  } as unknown as Geolocation;
  const noTemperature = [
    "{}",
    "null",
    JSON.stringify(forecast()),
    JSON.stringify(forecast(null)),
    JSON.stringify(forecast("8")),
    '{ "error": true, "reason": "Out of allowed range" }',
    "<html>",
  ];

  it.each<[string, typeof fetch, Geolocation?]>([
    ["location is refused", answers(forecast(8)), refused],
    ["there is no connection", offline],
    ["the answer is a 400", answers(forecast(8), 400)],
    ...noTemperature.map((text): [string, typeof fetch] => [
      `a 200 answer is ${text}`,
      sends(text),
    ]),
  ])(
    "AC-11: when %s, it asks how warm it is and suggests on a tap",
    async (_, request, geolocation = located()) => {
      const { root, shows, says, buttons, pressed, text } = await realPage(geolocation, request);
      await tap(root, "Work");
      await tap(root, "Use my location");
      await says(FAILED);
      expect(text()).toContain("How warm is it today?");
      expect(buttons()).toEqual(
        expect.arrayContaining(["Warm", "Mild", "Cold", "Use my location"]),
      );
      expect(pressed()).toEqual(["Work"]);
      expect(text()).not.toContain(CHECKING);
      await tap(root, "Mild");
      await shows("image/mild");
    },
  );

  it.each<[string, typeof fetch]>([
    ["no answer", (_, init) => untilAborted(init?.signal)],
    ["no body", async (_, init) => response(() => untilAborted(init?.signal))],
  ])(
    "AC-11: with %s in 5 seconds, it asks how warm it is and suggests on a tap",
    async (_, request) => {
      const { root, shows, says, buttons, text } = await realPage(located(), request);
      await tap(root, "Work");
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      await tap(root, "Use my location");
      await vi.advanceTimersByTimeAsync(4999);
      expect(text()).toContain(CHECKING);
      expect(text()).not.toContain(FAILED);
      expect(buttons()).toEqual(expect.arrayContaining(["Warm", "Mild", "Cold"]));
      await vi.advanceTimersByTimeAsync(1);
      vi.useRealTimers();
      await says(FAILED);
      expect(text()).not.toContain(CHECKING);
      expect(text()).toContain("How warm is it today?");
      await tap(root, "Cold");
      await shows("image/cold-a");
    },
  );

  it("AC-11: the 5 seconds do not run while the permission question is open", async () => {
    let allow = () => {};
    const getCurrentPosition = vi.fn<Geolocation["getCurrentPosition"]>((found) => {
      allow = () =>
        found({ coords: { latitude: 52.5237, longitude: 13.4142 } } as GeolocationPosition);
    });
    const geolocation = { getCurrentPosition } as unknown as Geolocation;
    const { root, says, text } = await realPage(geolocation, answers(forecast(8)));
    await tap(root, "Work");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await tap(root, "Use my location");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(text()).toContain(CHECKING);
    expect(text()).not.toContain(FAILED);
    vi.useRealTimers();
    allow();
    await says("Feels like up to 8 °C (46 °F) today");
    const options = { timeout: 5000, maximumAge: 3_600_000 };
    expect(getCurrentPosition.mock.calls[0]![2]).toMatchObject(options);
  });

  it.each<[string, unknown]>([
    ["is not yet given", { query: async () => ({ state: "prompt" }) }],
    ["was refused", { query: async () => ({ state: "denied" }) }],
    ["cannot be read", { query: async () => Promise.reject(new TypeError("not supported")) }],
    ["has no Permissions API", undefined],
  ])(
    "AC-11: the app asks for location only on a tap when permission %s",
    async (_, permissions) => {
      const { root, geolocation, says, buttons } = await app(permissions);
      await settle();
      expect(geolocation.getCurrentPosition).not.toHaveBeenCalled();
      await tap(root, "Work");
      await vi.waitFor(() => expect(buttons()).toContain("Use my location"));
      await settle();
      expect(geolocation.getCurrentPosition).not.toHaveBeenCalled();
      await tap(root, "Use my location");
      await says("Feels like up to 8 °C (46 °F) today");
    },
  );

  it("AC-11: with permission already given, the app gets the weather on an occasion tap", async () => {
    const query = vi.fn(async () => ({ state: "granted" }));
    const { root, geolocation, request, says } = await app({ query });
    await settle();
    expect(query).not.toHaveBeenCalled();
    expect(geolocation.getCurrentPosition).not.toHaveBeenCalled();
    await tap(root, "Work");
    await says("Feels like up to 8 °C (46 °F) today");
    expect(query).toHaveBeenCalledWith({ name: "geolocation" });
    expect(request).toHaveBeenCalledWith(forecastUrl(52.5237, 13.4142));
  });

  it.each([
    [7.9, "8 °C (46 °F)", "Cold", "image/cold-a"],
    [15, "15 °C (59 °F)", "Mild", "image/mild"],
    [24, "24 °C (75 °F)", "Warm", "image/warm"],
  ])(
    "AC-11: a high of %s shows the temperature, presses the warmth, suggests and credits",
    async (high, degrees, warmth, photo) => {
      const { root, shows, says, buttons, pressed, text } = await page(knownWeather(high));
      await tap(root, "Work");
      await tap(root, "Use my location");
      await shows(photo);
      await says(`Feels like up to ${degrees} today`);
      expect(pressed()).toEqual(["Work", warmth]);
      expect(text()).toContain("How warm is it today?");
      expect(text()).not.toContain(CHECKING);
      expect(buttons()).toEqual(expect.arrayContaining(["Warm", "Mild", "Cold"]));
      expect(buttons()).not.toContain("Use my location");
      const link = root.querySelector('a[href="https://open-meteo.com/"]');
      expect(link?.textContent?.trim()).toBe("Weather data by Open-Meteo.com");
      expect(link?.closest("[hidden]")).toBeNull();
    },
  );

  // 0 °C is a temperature, not a missing one.
  it.each([
    [8, "8 °C (46 °F)", true],
    [8, "8 °C (46 °F)", false],
    [0, "0 °C (32 °F)", true],
    [0, "0 °C (32 °F)", false],
  ])(
    "AC-11: the same day, another occasion uses the %s °C (%s) already fetched, permission %s",
    async (high, degrees, granted) => {
      const weather = knownWeather(high, granted);
      const { root, shows, says, pressed } = await page(weather);
      await tap(root, "Work");
      if (!granted) await tap(root, "Use my location");
      await shows("image/cold-a");
      await tap(root, "Warm");
      await shows("image/warm");
      await tap(root, "Casual");
      await says(`Feels like up to ${degrees} today`);
      await vi.waitFor(() => expect(pressed()).toEqual(["Casual", "Cold"]));
      await shows("image/casual-cold");
      expect(weather.high).toHaveBeenCalledTimes(1);
    },
  );

  it.each([true, false])(
    "AC-11: on a new day yesterday's temperature goes, and with permission %s it is asked again",
    async (granted) => {
      let day = "2027-03-08";
      const weather = knownWeather(8, granted);
      const { root, shows, says, buttons, pressed, text } = await page(weather, () => day);
      await tap(root, "Work");
      if (!granted) await tap(root, "Use my location");
      await shows("image/cold-a");
      day = "2027-03-09";
      weather.high.mockResolvedValue(24);
      await tap(root, "Casual");
      if (granted) {
        await shows("image/casual-warm");
        await says("Feels like up to 24 °C (75 °F) today");
        expect(text()).not.toContain("8 °C");
      } else {
        await vi.waitFor(() => expect(buttons()).toContain("Use my location"));
        await settle();
        expect(text()).not.toContain("Feels like");
        expect(pressed()).toEqual(["Casual"]);
      }
      expect(weather.high).toHaveBeenCalledTimes(granted ? 2 : 1);
    },
  );

  it("AC-11: with permission given, only the last occasion tapped is answered", async () => {
    const { weather, answer } = heldWeather(true);
    const { root, shows, snapshot } = await page(weather);
    await tap(root, "Work");
    await vi.waitFor(() => expect(weather.high).toHaveBeenCalledTimes(1));
    await tap(root, "Casual");
    await vi.waitFor(() => expect(weather.high).toHaveBeenCalledTimes(2));
    answer(24, 1);
    await shows("image/casual-warm");
    const before = snapshot();
    answer(8, 0);
    await settle();
    expect(snapshot()).toEqual(before);
  });

  it("AC-11: tapping Use my location does not cancel an answer already on its way", async () => {
    const { weather, answer } = heldWeather(true);
    const { root, shows, says, pressed } = await page(weather);
    await tap(root, "Work");
    await says(CHECKING);
    await tap(root, "Use my location");
    answer(8);
    await shows("image/cold-a");
    expect(pressed()).toEqual(["Work", "Cold"]);
  });

  const has = (...labels: string[]) => ({ buttons: expect.arrayContaining(labels) as unknown });
  const photo = (type: string) => ({ src: `blob:${type}` });

  // Tap Work, then `first`, then ask for the weather, then tap `then` before it answers.
  it.each<[then: string, first: string[], high: number | null, shown: object]>([
    ["Warm", [], 8, photo("image/warm")],
    ["Warm", [], null, photo("image/warm")],
    ["Casual", [], 8, {}],
    ["Wear it", ["Cold"], 24, has("Undo")],
    ["Show another", ["Cold"], 24, photo("image/cold-b")],
    ["Undo", ["Cold", "Wear it"], 24, has("Wear it")],
    ["Start again", ["Cold", "Show another", "Show another"], 24, has("Wear it")],
  ])(
    "AC-11: a late answer is ignored after %s (taps first: %j, answer: %s)",
    async (then, first, high, shown) => {
      const { weather, answer } = heldWeather();
      const { root, says, snapshot } = await page(weather);
      for (const label of ["Work", ...first, "Use my location"]) await tap(root, label);
      await says(CHECKING);
      await tap(root, then);
      await vi.waitFor(() => expect(snapshot()).toMatchObject(shown));
      await settle();
      const before = snapshot();
      expect(before.text).not.toContain(CHECKING);
      answer(high);
      await settle();
      expect(snapshot()).toEqual(before);
    },
  );

  it("AC-17: the started app asks for protection after a save and not on opening", async () => {
    vi.stubGlobal("createImageBitmap", async () => ({ width: 1, height: 1, close: () => {} }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage: () => {},
    } as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) =>
      done(new Blob(["small"], { type: "image/jpeg" })),
    );
    const persist = vi.fn(async () => true);
    await app(undefined, { persist });
    await settle();
    expect(persist).not.toHaveBeenCalled();
    const root = document.querySelector<HTMLElement>("#save")!;
    const input = root.querySelector<HTMLInputElement>("#choose-photos")!;
    Object.defineProperty(input, "files", { value: [new File(["shirt"], "shirt.jpg")] });
    input.dispatchEvent(new Event("change"));
    await tap(root, "Work");
    await tap(root, "Cold");
    await vi.waitFor(() => expect(persist).toHaveBeenCalled());
    await settle();
    expect(persist).toHaveBeenCalledTimes(1);
  });
});
