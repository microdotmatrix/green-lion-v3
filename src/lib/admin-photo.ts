import type { PercentCrop } from "react-image-crop";

export const photoAccept =
  "image/jpeg,image/png,image/webp,image/avif,image/gif,image/heic,image/heif,.heic,.heif";
export const maxPhotoSourceBytes = 30 * 1024 * 1024;
const maxUploadBytes = 4 * 1024 * 1024;
const maxPreviewDimension = 2560;
const maxOutputDimension = 1600;

export interface PreparedPhoto {
  url: string;
  name: string;
  width: number;
  height: number;
}

export function validatePhoto(file: File) {
  if (!file.size) throw new Error("This photo is empty. Choose another file.");
  if (file.size > maxPhotoSourceBytes)
    throw new Error("Choose a photo no larger than 30 MB.");
  if (
    !/^image\/(jpeg|png|webp|avif|gif|hei[cf](?:-sequence)?)$/i.test(
      file.type,
    ) &&
    !/\.(jpe?g|png|webp|avif|gif|heic|heif)$/i.test(file.name)
  )
    throw new Error("Choose a JPEG, PNG, WebP, AVIF, GIF, or HEIC photo.");
}

export function fitPhoto(
  width: number,
  height: number,
  maximum = maxOutputDimension,
) {
  const scale = Math.min(1, maximum / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function photoCropPixels(
  crop: PercentCrop,
  width: number,
  height: number,
) {
  if (![crop.x, crop.y, crop.width, crop.height].every(Number.isFinite))
    throw new Error("Select an area to crop.");
  const x = Math.max(
    0,
    Math.min(width - 1, Math.round((crop.x * width) / 100)),
  );
  const y = Math.max(
    0,
    Math.min(height - 1, Math.round((crop.y * height) / 100)),
  );
  const cropWidth = Math.min(width - x, Math.round((crop.width * width) / 100));
  const cropHeight = Math.min(
    height - y,
    Math.round((crop.height * height) / 100),
  );
  if (cropWidth < 1 || cropHeight < 1)
    throw new Error("Select an area to crop.");
  return { x, y, width: cropWidth, height: cropHeight };
}

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(
              new Error("Could not process this photo. Try a smaller image."),
            ),
      type,
      quality,
    );
  });
}

export async function loadPhotoImage(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

async function isHeicPhoto(file: File) {
  if (/\.hei[cf]$/i.test(file.name) || /^image\/hei[cf]/i.test(file.type))
    return true;
  const header = new TextDecoder().decode(
    await file.slice(0, 32).arrayBuffer(),
  );
  return (
    header.slice(4, 8) === "ftyp" &&
    /heic|heix|hevc|hevx|mif1|msf1/.test(header.slice(8))
  );
}

export async function preparePhoto(
  source: File | string,
): Promise<PreparedPhoto> {
  let file: File;
  if (typeof source === "string") {
    try {
      const response = await fetch(source);
      if (!response.ok) throw new Error("Image request failed");
      if (Number(response.headers.get("content-length")) > maxPhotoSourceBytes)
        throw new Error("Image is too large");
      const blob = await response.blob();
      const name =
        new URL(source, window.location.href).pathname.split("/").pop() ||
        "photo";
      file = new File([blob], name, { type: blob.type });
    } catch {
      throw new Error(
        "Could not open this hosted image for editing. Download it and choose the file from your device.",
      );
    }
  } else file = source;
  validatePhoto(file);

  let bitmap: ImageBitmap;
  try {
    // Native decoding applies camera orientation, and supports HEIC in some browsers.
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    if (!(await isHeicPhoto(file)))
      throw new Error(
        "Could not read this photo. Try another image or export it as JPEG.",
      );
    try {
      // Keep the large decoder out of the initial admin bundle and off the UI thread.
      const { heicTo } = await import("heic-to/csp");
      bitmap = await heicTo({ blob: file, type: "bitmap" });
    } catch {
      throw new Error(
        "Could not convert this HEIC photo. Try again or export it as JPEG from Photos.",
      );
    }
  }
  const canvas = document.createElement("canvas");
  try {
    if (bitmap.width * bitmap.height > 64_000_000)
      throw new Error(
        "This photo is too large to edit. Choose one under 64 megapixels.",
      );
    const size = fitPhoto(bitmap.width, bitmap.height, maxPreviewDimension);
    canvas.width = size.width;
    canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context)
      throw new Error("Photo editing is unavailable in this browser.");
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, size.width, size.height);
    const blob = await canvasBlob(canvas, "image/png");
    return { url: URL.createObjectURL(blob), name: file.name, ...size };
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 1;
  }
}

export async function exportPhoto(
  photo: PreparedPhoto,
  crop: PercentCrop,
): Promise<File> {
  const image = await loadPhotoImage(photo.url);
  const area = photoCropPixels(crop, photo.width, photo.height);
  const size = fitPhoto(area.width, area.height);
  const canvas = document.createElement("canvas");
  canvas.width = size.width;
  canvas.height = size.height;
  try {
    const context = canvas.getContext("2d");
    if (!context)
      throw new Error("Photo editing is unavailable in this browser.");
    context.imageSmoothingQuality = "high";
    context.drawImage(
      image,
      area.x,
      area.y,
      area.width,
      area.height,
      0,
      0,
      size.width,
      size.height,
    );
    let blob = await canvasBlob(canvas, "image/webp", 0.84);
    if (blob.type !== "image/webp") {
      // Some browsers decode WebP but cannot encode it. Flatten alpha for JPEG.
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = "white";
      context.fillRect(0, 0, canvas.width, canvas.height);
      blob = await canvasBlob(canvas, "image/jpeg", 0.84);
    }
    if (blob.size > maxUploadBytes)
      blob = await canvasBlob(canvas, blob.type, 0.65);
    if (blob.size > maxUploadBytes)
      throw new Error(
        "The optimized photo is still over 4 MB. Select a smaller crop.",
      );
    const extension = blob.type === "image/webp" ? "webp" : "jpg";
    const name = photo.name.replace(/\.[^.]+$/, "") || "photo";
    return new File([blob], `${name}.${extension}`, { type: blob.type });
  } finally {
    canvas.width = canvas.height = 1;
  }
}
