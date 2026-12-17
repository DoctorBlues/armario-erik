import type { Area } from "react-easy-crop";

export interface PhotoAdjustParams {
  croppedAreaPixels: Area | null;
  rotation: number;
  brightness: number; // 0.7 - 1.45
  contrast: number;   // 0.8 - 1.35
  preserveAlpha?: boolean;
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
  const preserveAlpha = Boolean(params.preserveAlpha);
  const { width: bBoxW, height: bBoxH } = rotatedBoxSize(image.width, image.height, rot);

  // Step 1: draw rotated + filtered source onto staging canvas
  const stage = document.createElement("canvas");
  stage.width = Math.round(bBoxW);
  stage.height = Math.round(bBoxH);
  const sctx = stage.getContext("2d")!;
  if (!preserveAlpha) {
    sctx.fillStyle = "#f4f1ea";
    sctx.fillRect(0, 0, stage.width, stage.height);
  }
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
  if (!preserveAlpha) {
    octx.fillStyle = "#f4f1ea";
    octx.fillRect(0, 0, outW, outH);
  }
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

  const mime = preserveAlpha ? "image/webp" : "image/jpeg";
  const quality = preserveAlpha ? 0.88 : 0.86;

  return await new Promise((resolve, reject) => {
    out.toBlob(
      (b) => {
        if (b) {
          resolve(b);
        } else if (preserveAlpha) {
          out.toBlob(
            (png) => (png ? resolve(png) : reject(new Error("Falha ao gerar imagem"))),
            "image/png"
          );
        } else {
          reject(new Error("Falha ao gerar JPEG"));
        }
      },
      mime,
      quality
    );
  });
}

async function frameTransparentCutout(blob: Blob, targetW = 750, targetH = 1000): Promise<Blob> {
  const objUrl = URL.createObjectURL(blob);
  try {
    const img = await loadImageForCanvas(objUrl);
    const tmp = document.createElement("canvas");
    tmp.width = img.width;
    tmp.height = img.height;
    const tctx = tmp.getContext("2d")!;
    tctx.drawImage(img, 0, 0);

    const { data, width, height } = tctx.getImageData(0, 0, tmp.width, tmp.height);
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    let found = false;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const a = data[(y * width + x) * 4 + 3];
        if (a > 24) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          found = true;
        }
      }
    }

    const sx = found ? minX : 0;
    const sy = found ? minY : 0;
    const sw = found ? Math.max(1, maxX - minX + 1) : width;
    const sh = found ? Math.max(1, maxY - minY + 1) : height;

    const padX = Math.round(targetW * 0.065);
    const padY = Math.round(targetH * 0.065);
    const cw = targetW - padX * 2;
    const ch = targetH - padY * 2;
    const scale = Math.min(cw / sw, ch / sh);
    const dw = Math.max(1, Math.round(sw * scale));
    const dh = Math.max(1, Math.round(sh * scale));

    const out = document.createElement("canvas");
    out.width = targetW;
    out.height = targetH;
    const octx = out.getContext("2d")!;
    octx.drawImage(tmp, sx, sy, sw, sh, Math.round((targetW - dw) / 2), Math.round((targetH - dh) / 2), dw, dh);

    return await new Promise<Blob>((resolve, reject) => {
      out.toBlob(
        (b) => {
          if (b) resolve(b);
          else out.toBlob((p) => (p ? resolve(p) : reject(new Error("Falha ao salvar recorte"))), "image/png");
        },
        "image/webp",
        0.88
      );
    });
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

export async function removePhotoBackgroundClient(
  imageSrc: string,
  onProgress?: (label: string) => void
): Promise<{ blob: Blob; dataUrl: string }> {
  onProgress?.("Carregando IA de recorte…");
  const resp = await fetch(imageSrc);
  if (!resp.ok) throw new Error("Não foi possível ler a imagem.");
  const inputBlob = await resp.blob();

  const { removeBackground } = await import("@imgly/background-removal");
  const rawCutout = await removeBackground(inputBlob, {
    model: "isnet_quint8",
    output: { format: "image/png", quality: 0.9 },
    progress: (key: string, cur: number, total: number) => {
      if (!onProgress) return;
      if (key.includes("fetch") && total > 0) {
        const pct = Math.min(100, Math.round((cur / total) * 100));
        onProgress(`Baixando modelo (${pct}%)…`);
      } else if (key.includes("compute")) {
        onProgress("Recortando fundo…");
      }
    },
  });

  onProgress?.("Centralizando no estúdio…");
  const framedBlob = await frameTransparentCutout(rawCutout);
  const dataUrl = await blobToDataUrl(framedBlob);
  return { blob: framedBlob, dataUrl };
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return blobToDataUrl(file);
}
