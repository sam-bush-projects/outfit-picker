import type { Photo } from "./pick.js";

const LONG_SIDE = 1600;

/** The size a photo is stored at: whole pixels, never enlarged. */
export function fitSize(width: number, height: number) {
  const scale = Math.min(1, LONG_SIDE / Math.max(width, height));
  const fit = (side: number) => Math.max(1, Math.round(side * scale));
  return { width: fit(width), height: fit(height) };
}

/** An upright, smaller JPEG copy. The canvas drops details such as where it was taken. */
export async function readPhoto(file: File): Promise<Photo> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  const canvas = document.createElement("canvas");
  const { width, height } = fitSize(image.width, image.height);
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, width, height);
  image.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
  if (!blob) throw new Error("the photo could not be converted");
  return { bytes: await blob.arrayBuffer(), type: blob.type };
}
