import type { Photo } from "./pick.js";

/** An upright JPEG copy. The canvas drops details such as where it was taken. */
export async function readPhoto(file: File): Promise<Photo> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext("2d")!.drawImage(image, 0, 0);
  image.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
  if (!blob) throw new Error("the photo could not be converted");
  return { bytes: await blob.arrayBuffer(), type: blob.type };
}
