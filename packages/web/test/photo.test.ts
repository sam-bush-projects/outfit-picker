import { describe, expect, it, onTestFinished, vi } from "vitest";
import { fitSize, readPhoto } from "../src/photo.js";

describe("first-outfit", () => {
  it.each([
    [4000, 3000, 1600, 1200],
    [3000, 4000, 1200, 1600],
    [800, 600, 800, 600],
    [1600, 1200, 1600, 1200],
    [1601, 1200, 1600, 1199],
    [4001, 3000, 1600, 1200],
    [8000, 2, 1600, 1],
  ])("AC-14: a %i × %i photo is stored at %i × %i", (width, height, toWidth, toHeight) => {
    expect(fitSize(width, height)).toEqual({ width: toWidth, height: toHeight });
  });

  it("AC-14: a 4000 × 3000 photo is drawn smoothly at 1600 × 1200", async () => {
    onTestFinished(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });
    const image = { width: 4000, height: 3000, close: vi.fn() };
    vi.stubGlobal("createImageBitmap", async () => image);
    const context = { drawImage: vi.fn(), imageSmoothingQuality: "low" };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, "toBlob")
      .mockImplementation((done) => done(new Blob(["small"], { type: "image/jpeg" })));

    await readPhoto(new File(["big"], "big.jpg", { type: "image/jpeg" }));

    expect(toBlob.mock.contexts[0]).toMatchObject({ width: 1600, height: 1200 });
    expect(context.drawImage).toHaveBeenCalledWith(image, 0, 0, 1600, 1200);
    expect(context.imageSmoothingQuality).toBe("high");
  });
});
