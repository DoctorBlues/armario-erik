import type { Area } from "react-easy-crop";

export interface PhotoAdjustParams {
  croppedAreaPixels: Area | null;
  rotation: number;
  brightness: number; // 0.7 - 1.45
  contrast: number;   // 0.8 - 1.35
}

async function loadImageForCanvas(src: string): Promise<HTMLImageElement> {
  if (src.startsWith("data:") || src.startsWith("blob:")) {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }
  const resp = await fetch(src);
  if (!resp.ok) throw new Error("Falha ao carregar imagem");
  const blob = await resp.blob();
  const objUrl = URL.createObjectURL(blob);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = objUrl;
    });
  } finally {
    // Revoked after draw by caller or GC; small delay avoids premature revoke
    setTimeout(() => URL.revokeObjectURL(objUrl), 5000);
  }
}

function getRadianAngle(deg: number) {
  return (deg * Math.PI) / 180;
}

function rotatedBoxSize(width: number, height: number, rotation: number) {
  const rotRad = getRadianAngle(rotation);
  return {
    width: Math.abs(Math.cos(rotRad) * width) + Math.abs(Math.sin(rotRad) * height),
    height: Math.abs(Math.sin(rotRad) * width) + Math.abs(Math.cos(rotRad) * height),
  };
}

export async function renderEditedPhotoBlob(
  imageSrc: string,
  params: PhotoAdjustParams,
  maxWidth = 840
): Promise<Blob> {
  const image = await loadImageForCanvas(imageSrc);
  const rot = params.rotation || 0;
  const { width: bBoxW, height: bBoxH } = rotatedBoxSize(image.width, image.height, rot);

  // Step 1: draw rotated + filtered source onto staging canvas
  const stage = document.createElement("canvas");
  stage.width = Math.round(bBoxW);
  stage.height = Math.round(bBoxH);
  const sctx = stage.getContext("2d")!;
  sctx.fillStyle = "#f4f1ea";
  sctx.fillRect(0, 0, stage.width, stage.height);
  sctx.filter = `brightness(${params.brightness}) contrast(${params.contrast})`;
  sctx.translate(stage.width / 2, stage.height / 2);
  sctx.rotate(getRadianAngle(rot));
  sctx.drawImage(image, -image.width / 2, -image.height / 2);

  // Step 2: crop & resize cleanly
  const crop = params.croppedAreaPixels || {
    x: 0,
    y: 0,
    width: stage.width,
    height: stage.height,
  };
  const scale = crop.width > maxWidth ? maxWidth / crop.width : 1;
  const outW = Math.max(1, Math.round(crop.width * scale));
  const outH = Math.max(1, Math.round(crop.height * scale));

  const out = document.createElement("canvas");
  out.width = outW;
  out.height = outH;
  const octx = out.getContext("2d")!;
  octx.fillStyle = "#f4f1ea";
  octx.fillRect(0, 0, outW, outH);
  octx.drawImage(
    stage,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    outW,
    outH
  );

  return await new Promise((resolve, reject) => {
    out.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Falha ao gerar JPEG"))),
      "image/jpeg",
      0.86
    );
  });
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
