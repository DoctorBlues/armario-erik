import type { Piece } from "./types";

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

async function loadBitmapViaFetch(url?: string): Promise<HTMLImageElement | null> {
  if (!url) return null;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    const objUrl = URL.createObjectURL(blob);
    return await new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(objUrl);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        resolve(null);
      };
      img.src = objUrl;
    });
  } catch {
    return null;
  }
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  contain = false
) {
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.clip();
  ctx.fillStyle = "#efeae0";
  ctx.fillRect(x, y, w, h);

  const ir = img.width / img.height;
  const br = w / h;
  let dw: number, dh: number, dx: number, dy: number;

  if (contain) {
    const pad = 16;
    const cw = w - pad * 2;
    const ch = h - pad * 2;
    const cr = cw / ch;
    if (ir > cr) {
      dw = cw;
      dh = cw / ir;
    } else {
      dh = ch;
      dw = ch * ir;
    }
    dx = x + (w - dw) / 2;
    dy = y + (h - dh) / 2;
    ctx.shadowColor = "rgba(23, 26, 22, 0.14)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
  } else if (ir > br) {
    dh = h;
    dw = h * ir;
    dx = x - (dw - w) / 2;
    dy = y;
  } else {
    dw = w;
    dh = w / ir;
    dx = x;
    dy = y - (dh - h) * 0.25;
  }
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxW: number,
  lineH: number,
  maxLines = 2
) {
  const words = String(text || "").split(/\s+/);
  let line = "";
  let lines = 0;
  for (let i = 0; i < words.length; i++) {
    const test = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      lines++;
      if (lines >= maxLines) {
        ctx.fillText(line + "…", x, y);
        return y + lineH;
      }
      ctx.fillText(line, x, y);
      line = words[i];
      y += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, y);
  return y + lineH;
}

export async function renderEditorialLookCard({
  kicker,
  title,
  subtitle,
  items,
  photoUrls,
  beltText,
  tipText,
}: {
  kicker: string;
  title: string;
  subtitle: string;
  items: { label: string; piece: Piece }[];
  photoUrls: Record<string, string>;
  beltText: string;
  tipText: string;
}) {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#f6f3ec";
  ctx.fillRect(0, 0, W, H);

  const pad = 64;
  ctx.fillStyle = "#274438";
  ctx.font = "700 21px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(kicker.toUpperCase(), pad, 92);

  ctx.fillStyle = "#171a16";
  ctx.font = "600 60px 'Newsreader', Georgia, serif";
  ctx.fillText(title, pad, 166);

  ctx.fillStyle = "#575b52";
  ctx.font = "400 26px 'Plus Jakarta Sans', system-ui, sans-serif";
  wrapText(ctx, subtitle, pad, 212, W - pad * 2, 34, 2);

  ctx.strokeStyle = "#ded8ca";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad, 266);
  ctx.lineTo(W - pad, 266);
  ctx.stroke();

  const loaded = await Promise.all(
    items.map((it) => loadBitmapViaFetch(photoUrls[it.piece.id]))
  );

  const topY = 296;
  const gap = 28;
  const colW = (W - pad * 2 - gap) / 2;

  const slots =
    items.length >= 4
      ? [
          { x: pad, y: topY, w: colW, h: 390 },
          { x: pad + colW + gap, y: topY, w: colW, h: 390 },
          { x: pad, y: topY + 390 + 78, w: colW, h: 350 },
          { x: pad + colW + gap, y: topY + 390 + 78, w: colW, h: 350 },
        ]
      : [
          { x: pad, y: topY, w: colW, h: 455 },
          { x: pad + colW + gap, y: topY, w: colW, h: 455 },
          { x: pad, y: topY + 455 + 84, w: colW, h: 280 },
        ];

  for (let i = 0; i < Math.min(items.length, slots.length); i++) {
    const s = slots[i];
    const entry = items[i];
    const p = entry.piece;
    const im = loaded[i];

    ctx.fillStyle = "#fbf9f4";
    ctx.strokeStyle = "#dfd9cb";
    ctx.lineWidth = 2;
    roundRect(ctx, s.x, s.y, s.w, s.h, 20);
    ctx.fill();
    ctx.stroke();

    const inset = 14;
    const isCutout = Boolean(p.photo_path && /\.(webp|png)(\?|$)/i.test(p.photo_path));
    const contain = isCutout || p.fit_mode === "contain" || (p.fit_mode === "auto" && (/^[SA]/.test(p.id)));
    if (im) {
      drawCoverImage(ctx, im, s.x + inset, s.y + inset, s.w - inset * 2, s.h - inset * 2, 12, contain);
    } else {
      ctx.fillStyle = p.hex || "#c8c4ba";
      roundRect(ctx, s.x + inset, s.y + inset, s.w - inset * 2, s.h - inset * 2, 12);
      ctx.fill();
    }

    ctx.fillStyle = "rgba(23, 26, 22, 0.78)";
    roundRect(ctx, s.x + 24, s.y + 24, 154, 34, 10);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 16px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(entry.label.toUpperCase(), s.x + 36, s.y + 47);

    const capY = s.y + s.h + 34;
    ctx.fillStyle = "#171a16";
    ctx.font = "700 23px 'Plus Jakarta Sans', system-ui, sans-serif";
    const shortTitle = p.name.length > 32 ? p.name.slice(0, 31) + "…" : p.name;
    ctx.fillText(shortTitle, s.x + 2, capY);

    ctx.fillStyle = "#575b52";
    ctx.font = "500 19px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(`${p.id}  ·  ${p.cat}${p.color ? " · " + p.color : ""}`, s.x + 2, capY + 28);
  }

  if (items.length === 3) {
    const rx = pad + colW + gap;
    const ry = topY + 455 + 84;
    ctx.fillStyle = "#efeae0";
    ctx.strokeStyle = "#ded8ca";
    ctx.lineWidth = 2;
    roundRect(ctx, rx, ry, colW, 280, 20);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#274438";
    ctx.font = "700 18px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText("DETALHES & ACABAMENTO", rx + 26, ry + 48);

    ctx.fillStyle = "#171a16";
    ctx.font = "600 21px 'Plus Jakarta Sans', system-ui, sans-serif";
    const nextY = wrapText(ctx, beltText || "Cinto alinhado com o calçado e fivela prata.", rx + 26, ry + 90, colW - 52, 29, 3);

    if (tipText) {
      ctx.fillStyle = "#575b52";
      ctx.font = "400 19px 'Plus Jakarta Sans', system-ui, sans-serif";
      wrapText(ctx, tipText, rx + 26, nextY + 18, colW - 52, 27, 4);
    }
  } else {
    const by = 1192;
    ctx.fillStyle = "#efeae0";
    roundRect(ctx, pad, by, W - pad * 2, 74, 14);
    ctx.fill();
    ctx.fillStyle = "#171a16";
    ctx.font = "600 20px 'Plus Jakarta Sans', system-ui, sans-serif";
    wrapText(ctx, [beltText, tipText].filter(Boolean).join("  ·  "), pad + 22, by + 33, W - pad * 2 - 44, 26, 2);
  }

  ctx.strokeStyle = "#ded8ca";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad, 1288);
  ctx.lineTo(W - pad, 1288);
  ctx.stroke();

  ctx.fillStyle = "#575b52";
  ctx.font = "500 19px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("Fotos do seu próprio armário · Armário do Erik (Pelotas, RS)", pad, 1322);

  const safeName = title.toLowerCase().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
  const filename = `look-${safeName || "erik"}.png`;
  const dataUrl = canvas.toDataURL("image/png");
  const toBlob = () => new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
  return { dataUrl, filename, toBlob };
}
