import type {
  ContextKey,
  OutfitEvaluation,
  OutfitRec,
  Piece,
  WeatherBand,
} from "./types";

export const PERFIL = {
  nome: "Erik",
  cidade: "Pelotas, RS",
  lat: -31.7654,
  lon: -52.3376,
  cores_fortes: new Set([
    "marinho",
    "preto",
    "vinho",
    "oliva",
    "azul royal",
    "ferrugem",
    "caramelo",
    "branco",
    "off-white",
    "cru",
  ]),
  cores_atencao: new Set([
    "cinza-claro",
    "bege",
    "rosa-claro",
    "lilás",
    "verde-pastel",
    "verde-limão",
    "amarelo claro",
  ]),
};

export const isTop = (p?: Piece | null): boolean =>
  Boolean(p && (/^[CM]/.test(p.id) || p.slot === "T"));

export const isBaseTop = (p?: Piece | null): boolean =>
  Boolean(p && (/^C/.test(p.id) || p.slot === "T" || p.id === "M09"));

export const isLayer = (p?: Piece | null): boolean =>
  Boolean(
    p &&
      (p.can_layer ||
        /^M0[12458]$/.test(p.id) ||
        p.id === "C14" ||
        p.id === "C25" ||
        p.slot === "L")
  );

export const isSweater = (p?: Piece | null): boolean =>
  Boolean(p && p.cat !== "3ª Camada" && (/^M/.test(p.id) || p.cat === "Moletom/Tricô"));

export const isBottom = (p?: Piece | null): boolean =>
  Boolean(p && (/^[PB]/.test(p.id) || p.slot === "B"));

export const isShoe = (p?: Piece | null): boolean =>
  Boolean(p && (/^S/.test(p.id) || p.slot === "S"));

export const isAccessory = (p?: Piece | null): boolean =>
  Boolean(p && /^A/.test(p.id));

export const isBermuda = (p?: Piece | null): boolean =>
  Boolean(p && p.cat === "Bermuda");

export const isButtonShirt = (p?: Piece | null): boolean =>
  Boolean(p && /^Camisa/.test(p.cat));

export const isStamp = (p?: Piece | null): boolean =>
  Boolean(p && /estampa/.test(p.pat || ""));

export const isMoirePiece = (p?: Piece | null): boolean => {
  if (!p) return false;
  if (p.video_flag === "moire") return true;
  if (p.video_flag === "top") return false;
  return ["C15", "C18", "C23"].includes(p.id);
};

export const isTopVideoPiece = (p?: Piece | null): boolean => {
  if (!p) return false;
  if (p.video_flag === "top") return true;
  if (p.video_flag === "moire") return false;
  return ["C22", "C17", "C32", "C16", "C14", "C44"].includes(p.id);
};

const TEXTURED_LIGHT_TOPS = new Set(["C01", "C24", "C47", "M05", "M08"]);

export function evalTB(t?: Piece | null, b?: Piece | null): { ok: boolean; issues: string[] } {
  const issues: string[] = [];
  if (!t || !b) return { ok: false, issues: ["Selecione parte de cima e de baixo."] };

  if (t.fam === "torcida" && b.fam !== "jeans" && b.id !== "P04") {
    issues.push("Camisa de torcida só vai com jeans, bermuda ou chino preta (P04).");
  }
  if (t.est === "frio" && b.est === "calor") {
    issues.push("Peça de frio não combina com parte de baixo de calor (linho, sarja branca ou bermuda).");
  }
  if (Math.abs((t.form || 2) - (b.form || 2)) > 2) {
    issues.push("Diferença de formalidade acima de 2 pontos entre cima e baixo.");
  }
  if (b.fam === "jeans" && t.id === "C25" && b.color !== "jeans escuro") {
    issues.push("Camisa jeans (C25) pede jeans escuro embaixo para dar contraste.");
  }
  if (["branco", "off-white", "cru"].includes(b.color)) {
    if (t.fam === "neutro claro" && !TEXTURED_LIGHT_TOPS.has(t.id) && t.id !== "SIM_TEE_BRANCA") {
      issues.push("Claro sobre claro sem textura perde contraste (prefira linho/textura ou cor escura/média).");
    }
    if (t.color === "amarelo claro") {
      issues.push("Amarelo-claro apaga junto com branco/cru.");
    }
  }
  if (b.color === "preto" && ["verde-limão", "amarelo claro", "marinho", "chumbo"].includes(t.color)) {
    issues.push("Contraste fraco com calça preta (evite marinho, chumbo, verde-limão ou amarelo-claro).");
  }
  if (b.color === "cinza" && ["cinza", "cinza-claro", "chumbo"].includes(t.color)) {
    issues.push("Cinza sobre cinza fica monocromático apagado.");
  }
  if (t.fam === "estampa" && b.pat && b.pat !== "liso") {
    issues.push("Parte de cima estampada pede parte de baixo lisa.");
  }
  return { ok: issues.length === 0, issues };
}

export function evalShoe(
  t?: Piece | null,
  b?: Piece | null,
  s?: Piece | null,
  layer?: Piece | null
): { ok: boolean; issues: string[] } {
  const issues: string[] = [];
  if (!s) return { ok: true, issues };
  const refTop = layer || t;
  const maxForm = Math.max(t ? t.form : 0, layer ? layer.form : 0);

  if (s.id === "S10" || s.id === "S11") {
    if (!isBermuda(b) || maxForm > 2) {
      issues.push("Chinelo só vai com bermuda e parte de cima casual (formalidade <= 2).");
    }
  }
  if (s.id === "S05" || s.id === "S08") {
    if (maxForm > 2 || isButtonShirt(t) || isButtonShirt(layer)) {
      issues.push("Tênis esportivo (S05/S08) pede formalidade <= 2 e nunca camisa de botão.");
    }
  }
  if (s.id === "S06" || s.id === "S07") {
    if (maxForm < 2 || isStamp(t) || (t && t.fam === "torcida")) {
      issues.push("Sapato de couro social (S06/S07) pede cima sem estampa grande/texto e sem torcida.");
    }
    if (isBermuda(b) || (b && b.id === "P13")) {
      issues.push("Sapato de couro não combina com bermuda nem com o jeans claro P13.");
    }
  }
  if (s.id === "S04" && isBermuda(b)) {
    issues.push("Tênis de couro preto Laro's (S04) não vai com bermuda.");
  }
  if (s.id === "S01" && refTop && ["terroso", "quente vivo", "torcida"].includes(refTop.fam)) {
    issues.push("Nike swoosh azul (S01) destoa de terrosos, quentes vivos e camisas de torcida.");
  }
  if (s.id === "SIM_LOAFER" || (s.slot === "S" && (s.color === "caramelo" || s.color === "cáqui"))) {
    if (isBermuda(b) || (b && b.id === "P13") || (t && (t.fam === "torcida" || isStamp(t)))) {
      issues.push("Loafer/desert boot caramelo pede calça alinhada e parte de cima sem estampa grande.");
    }
  }
  return { ok: issues.length === 0, issues };
}

export function evalLayer(
  base?: Piece | null,
  layer?: Piece | null,
  bottom?: Piece | null
): { ok: boolean; issues: string[]; tip: string } {
  const issues: string[] = [];
  if (!layer) return { ok: true, issues, tip: "" };
  if (base && layer.id === base.id) {
    issues.push("A 2ª camada não pode ser a mesma peça da base.");
    return { ok: false, issues, tip: "" };
  }

  let tip = "";
  if (layer.id === "C14" || layer.id === "C25" || (isButtonShirt(layer) && layer.can_layer)) {
    if (base && base.cat !== "Camiseta") {
      issues.push(`${layer.id} aberta como sobrecamisa funciona melhor sobre camiseta.`);
    }
    if (base && base.color === layer.color) {
      issues.push("Sobrecamisa e camiseta da mesma cor perdem profundidade.");
    }
    if (layer.id === "C25" && bottom && bottom.fam === "jeans" && bottom.color !== "jeans escuro") {
      issues.push("Camisa jeans (C25) como sobrecamisa pede calça escura (jeans escuro ou chino preta).");
    }
    tip = `Use ${layer.id} aberta como terceira camada sobre ${base ? base.id : "a camiseta"}.`;
  } else if (isSweater(layer)) {
    if (base && isSweater(base)) {
      issues.push("Não sobreponha dois moletons/tricôs.");
    }
    if (base && base.cat === "Camisa MC") {
      issues.push("Prefira camiseta ou camisa manga longa sob tricô/moletom.");
    }
    if (base && base.fam === "torcida") {
      issues.push("Evite tricô/moletom sobre camisa de torcida.");
    }
    if (bottom && bottom.est === "calor") {
      issues.push("Tricô/moletom de frio não combina com bermuda ou peça de calor.");
    }
    if (base && base.color === layer.color && ["cinza", "cinza-claro"].includes(layer.color)) {
      issues.push("Cinza sobre cinza fica apagado.");
    }
    if (base && (base.cat === "Camisa ML" || base.cat === "Camisa social")) {
      tip = `Deixe a gola de ${base.id} para fora do ${layer.id} para arrumar o look.`;
    } else {
      tip = `${layer.id} por cima de ${base ? base.id : "base"} protege no frio com conforto.`;
    }
  } else if (layer.slot === "L" || layer.cat === "3ª Camada") {
    if (bottom && isBermuda(bottom)) {
      issues.push("Jaqueta/casaco estruturado não combina com bermuda.");
    }
    tip = `${layer.name} cria a 3ª camada estruturada que valoriza seu contraste.`;
  }

  if (bottom) {
    const tbLayer = evalTB(layer, bottom);
    tbLayer.issues.forEach((msg) => {
      if (!issues.includes(msg)) issues.push(msg);
    });
  }

  return { ok: issues.length === 0, issues, tip };
}

export function recommendBelt(
  t?: Piece | null,
  b?: Piece | null,
  s?: Piece | null,
  layer?: Piece | null
): { id: string | null; label: string } {
  if (!b || b.id === "P07") {
    return { id: null, label: "Sem cinto (bermuda de linho com cordão)" };
  }
  const hasElasticWaist = /el[aá]stic|cord[aã]o/i.test(`${b.subcat || ""} ${b.name || ""} ${b.obs || ""}`);
  if (hasElasticWaist) {
    return {
      id: null,
      label: isBermuda(b)
        ? "Sem cinto (bermuda com cós elástico)"
        : "Sem cinto (calça com cós elástico e cordão)",
    };
  }
  if (isBermuda(b)) {
    if (b.id === "P01" || b.id === "B03" || /chino|sarja/i.test(`${b.subcat || ""} ${b.name || ""}`)) {
      return { id: "A03", label: `Opcional na bermuda ${b.id} (sem cinto ou A03 casual)` };
    }
    return { id: null, label: "Sem cinto (bermuda casual)" };
  }
  if (s && (s.id === "SIM_LOAFER" || (s.slot === "S" && (s.color === "caramelo" || s.color === "cáqui")))) {
    return { id: null, label: "Cinto de couro marrom/caramelo (acompanha o calçado — fivela prata)" };
  }
  const form = Math.max(t ? t.form : 0, layer ? layer.form : 0, b ? b.form : 0);
  if ((s && (s.id === "S07" || s.id === "S04" || s.id === "S06")) || form >= 4) {
    return { id: "A01", label: "A01 · Couro preto fivela prata (alinha com óculos A05)" };
  }
  return { id: "A03", label: "A03 · Nylon preto (ou A02 lona cinza em jeans casual)" };
}

export function evaluateOutfit(
  t?: Piece | null,
  b?: Piece | null,
  s?: Piece | null,
  layer?: Piece | null
): OutfitEvaluation {
  const tb = evalTB(t, b);
  const sh = evalShoe(t, b, s, layer);
  const ly = evalLayer(t, layer, b);
  const allIssues = [...tb.issues, ...sh.issues, ...ly.issues];

  const notes: string[] = [];
  const warnings: string[] = [];
  let score = 70;

  if (allIssues.length > 0) {
    score = Math.max(15, 45 - allIssues.length * 12);
  }

  const activeTop = layer || t;
  const darkTop = activeTop && ["neutro escuro", "terroso"].includes(activeTop.fam);
  const darkBot = b && (b.color === "preto" || b.color === "jeans escuro" || b.color === "marinho");
  const lightTop = activeTop && ["neutro claro", "pastel"].includes(activeTop.fam);
  const lightBot = b && ["branco", "off-white", "cru"].includes(b.color);

  if ((darkTop && lightBot) || (lightTop && darkBot)) {
    score += 14;
    notes.push("Alto contraste entre cima e baixo valoriza muito seu perfil.");
  } else if (activeTop && PERFIL.cores_fortes.has(activeTop.color)) {
    score += 10;
    notes.push(`${activeTop.color} (${activeTop.id}) está entre as melhores cores da sua paleta.`);
  }

  if (activeTop && PERFIL.cores_atencao.has(activeTop.color) && !darkBot && !layer) {
    score -= 8;
    warnings.push(`${activeTop.id} (${activeTop.color}) tende a apagar sozinha — combine com calça escura (P04/P08/P11) ou 2ª camada escura.`);
  }

  if (ly.tip) {
    score += 6;
    notes.push(ly.tip);
  }

  [t, layer, b, s].filter(Boolean).forEach((p) => {
    const piece = p as Piece;
    if (piece.decisao === "Doar") {
      score -= 20;
      warnings.push(`${piece.id} está marcado para DOAR (${piece.obs || "revisar substituição"}).`);
    } else if (piece.decisao === "Revisar") {
      score -= 5;
      warnings.push(`${piece.id} está em revisão: ${piece.obs || piece.estado || "verificar estado"}.`);
    }
  });

  const moireHit = [t, layer].filter(Boolean).find((p) => isMoirePiece(p));
  const videoSafe = !moireHit && (!activeTop || (!isStamp(activeTop) && activeTop.fam !== "torcida" && !/listrado|xadrez/.test(activeTop.pat || "")));
  if (moireHit) {
    warnings.push(`Atenção em vídeo: ${moireHit.id} tem padrão fino com risco de moiré na câmera.`);
  } else if (activeTop && isTopVideoPiece(activeTop)) {
    notes.push(`Excelente para gravar vídeos (${activeTop.id}: cor sólida sem moiré).`);
  }

  const belt = recommendBelt(t, b, s, layer);
  score = Math.max(0, Math.min(100, score));

  let status: "ok" | "warn" | "bad" = "ok";
  let headline = score >= 84 ? "Combina muito bem" : "Combina";
  if (allIssues.length > 0) {
    status = "bad";
    headline = "Melhor evitar";
  } else if (warnings.length > 0 && score < 70) {
    status = "warn";
    headline = "Combina com ressalvas";
  }

  return {
    ok: allIssues.length === 0,
    status,
    headline,
    score,
    issues: allIssues,
    warnings,
    notes,
    belt,
    videoSafe,
    layerTip: ly.tip,
  };
}

export function explainIncompatibility(
  t: Piece | null,
  b: Piece | null,
  s: Piece | null,
  layer: Piece | null,
  slot: "T" | "L" | "B" | "S",
  cand: Piece
): string | null {
  if (slot === "T" && b) {
    const r = evalTB(cand, b);
    if (!r.ok) return r.issues[0];
  }
  if (slot === "B" && t) {
    const r = evalTB(t, cand);
    if (!r.ok) return r.issues[0];
  }
  if (slot === "L") {
    const r = evalLayer(t, cand, b);
    if (!r.ok) return r.issues[0];
  }
  if (slot === "S" && t && b) {
    const r = evalShoe(t, b, cand, layer);
    if (!r.ok) return r.issues[0];
  }
  return null;
}

const FEM_COLOR_MAP: Record<string, string> = {
  preto: "preta",
  branco: "branca",
  cru: "crua",
  amarelo: "amarela",
  vermelho: "vermelha",
  roxo: "roxa",
  escuro: "escura",
  claro: "clara",
  "médio": "média",
};

export function inflectColor(color: string, gender: "m" | "f"): string {
  const c = (color || "").trim();
  if (!c || gender === "m") return c;
  if (c.includes("/")) {
    return c
      .split("/")
      .map((part) => inflectColor(part.trim(), "f"))
      .join("/");
  }
  const low = c.toLowerCase();
  if (FEM_COLOR_MAP[low]) return FEM_COLOR_MAP[low];
  // Compound phrases like "azul-claro", "rosa-claro", "amarelo claro", "azul vivo", "off-white", "jeans médio" stay invariable in PT-BR
  return c;
}

export function maxWearsBeforeWash(p?: Piece | null, wornAsLayer = false): number | null {
  if (!p) return null;
  if (isShoe(p) || p.cat === "Acessório") return null;
  if (p.cat === "3ª Camada") return 6;
  if (wornAsLayer) return 3;
  if (p.cat === "Moletom/Tricô" || isSweater(p)) return 3;
  if (isBermuda(p)) return 2;
  if (isBottom(p)) return p.fam === "jeans" ? 4 : 3;
  return 1;
}

export function generateOutfitTitle(t: Piece, b: Piece, layer?: Piece | null): string {
  const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");

  const topIsMasc = isSweater(t) || t.cat === "Moletom/Tricô";
  const topShort = t.cat.startsWith("Camisa")
    ? "Camisa"
    : topIsMasc
      ? /tricô/i.test(t.name)
        ? "Tricô"
        : "Moletom"
      : t.cat === "Torcida"
        ? "Camisa"
        : t.cat;
  const topGender: "m" | "f" = topIsMasc ? "m" : "f";
  const topColor = inflectColor(t.color || t.id, topGender);
  const topLabel = `${topShort} ${topColor}`.trim();

  let botLabel: string;
  if (b.cat === "Bermuda") {
    if (b.fam === "jeans" || /^jeans/i.test(b.color || "")) {
      botLabel = "Bermuda jeans";
    } else {
      botLabel = `Bermuda ${inflectColor(b.color || b.id, "f")}`;
    }
  } else if (b.fam === "jeans") {
    const shade = (b.color || "").replace(/^jeans\s*/i, "").trim();
    botLabel = shade ? `Jeans ${shade}` : "Jeans";
  } else {
    botLabel = `Calça ${inflectColor(b.color || b.id, "f")}`;
  }

  if (layer) {
    const layerIsFem = layer.cat.startsWith("Camisa") || layer.cat === "3ª Camada";
    const layerShort = isSweater(layer)
      ? /moletom/i.test(layer.name)
        ? "Moletom"
        : "Tricô"
      : layer.cat === "3ª Camada"
        ? "Jaqueta"
        : layer.cat.startsWith("Camisa")
          ? "Sobrecamisa"
          : layer.cat;
    const layerLabel = `${layerShort} ${inflectColor(layer.color || layer.id, layerIsFem ? "f" : "m")}`.trim();
    return `${cap(topLabel)} + ${layerLabel}`;
  }
  return `${cap(topLabel)} + ${botLabel}`;
}

export function matchesContext(
  t: Piece | null,
  b: Piece | null,
  s: Piece | null,
  layer: Piece | null,
  ctx: ContextKey,
  weather: WeatherBand,
  rain: boolean,
  jaleco = false
): boolean {
  if (!t || !b || !s) return false;
  const ev = evaluateOutfit(t, b, s, layer);
  if (!ev.ok) return false;

  const activeTop = layer || t;

  if (rain) {
    if (s.id === "S02") return false;
    if (["P14", "P07", "P01"].includes(b.id)) return false;
  }

  if (weather === "calor") {
    if (layer) return false;
    if (t.est === "frio") return false;
    if (ctx !== "consultorio" && t.cat === "Camisa social") return false;
  } else if (weather === "ameno") {
    if (isBermuda(b)) return false;
  } else if (weather === "frio") {
    if (b.est === "calor" || isBermuda(b)) return false;
    if (!layer && t.est !== "frio") return false;
  }

  if (ctx === "consultorio") {
    if (t.form < 3 || isStamp(t) || t.fam === "torcida") return false;
    if (b.form < 2 || isBermuda(b) || b.id === "P13") return false;
    if (s.form < 3) return false;
    if (layer && !["M04", "M05", "M08"].includes(layer.id) && layer.cat !== "3ª Camada") return false;
  } else if (ctx === "uti") {
    if (t.fam === "torcida" || t.form > 3 || isStamp(t)) return false;
    if (b.form > 3 || isBermuda(b) || b.id === "P14") return false;
    if (["S06", "S10", "S11", "S05"].includes(s.id)) return false;
    if (layer && (isStamp(layer) || ["M03", "M06", "M07"].includes(layer.id))) return false;
  } else if (ctx === "video") {
    if (isMoirePiece(t) || (layer && isMoirePiece(layer))) return false;
    if (isStamp(t) || t.fam === "torcida" || /listrado|xadrez/.test(t.pat || "")) return false;
    if (layer && (isStamp(layer) || /listrado|xadrez/.test(layer.pat || ""))) return false;
    if (jaleco && ["branco", "off-white", "cru", "amarelo claro"].includes(activeTop.color)) return false;
    if (t.form < 2 || b.form < 2 || isBermuda(b)) return false;
    if (s.form < 2) return false;
  } else if (ctx === "dia") {
    if (t.fam === "torcida" || t.form > 3) return false;
    if (isStamp(t) && t.form < 2) return false;
    if (["S06", "S10", "S11"].includes(s.id)) return false;
  } else if (ctx === "noite") {
    if (t.fam === "torcida" || isBermuda(b) || b.id === "P13") return false;
    if (activeTop.form < 2 || activeTop.form > 4) return false;
    if (isStamp(t) && t.id !== "C20") return false;
    if (s.form < 2 || s.id === "S06") return false;
    if (layer && !["M04", "M05", "M08", "C14"].includes(layer.id) && layer.cat !== "3ª Camada") return false;
  } else if (ctx === "fimdesemana") {
    if (t.form >= 4 || s.form >= 4) return false;
  }

  return true;
}

export function styleTipForContext(
  t: Piece,
  b: Piece,
  s: Piece,
  layer: Piece | null,
  ctx: ContextKey,
  weather: WeatherBand,
  rain: boolean,
  jaleco = false
): string {
  const tips: string[] = [];
  const belt = recommendBelt(t, b, s, layer);
  if (ctx === "consultorio") {
    if (t.cat === "Camisa social" || t.cat === "Camisa ML") {
      if (weather === "calor") {
        tips.push("Manga dobrada 2x para leveza no consultório.");
      } else if (belt.id === "A01") {
        tips.push("Camisa por dentro com cinto A01 (fivela prata).");
      } else {
        tips.push("Caimento limpo sem cinto (cós elástico alinhado).");
      }
    }
    if (layer) tips.push(`Gola de ${t.id} para fora do ${layer.id}.`);
  } else if (ctx === "uti") {
    tips.push("Trajeto prático e alinhado para o hospital.");
  } else if (ctx === "video") {
    tips.push(
      jaleco
        ? "Zero moiré na lente e ótimo contraste sob o jaleco branco."
        : "Zero risco de moiré na câmera. Cor sólida valoriza seu rosto."
    );
  } else if (ctx === "noite") {
    if (["C14", "C44", "C20"].includes(t.id)) {
      tips.push("Deixe 1–2 botões abertos para um visual noturno mais leve.");
    } else {
      tips.push("Contraste bem resolvido para jantar ou saída à noite.");
    }
  } else if (ctx === "fimdesemana") {
    tips.push(t.fam === "torcida" ? "Look de torcida equilibrado com base neutra." : "Descontraído e confortável para o fim de semana.");
  }
  if (rain) tips.push("Adaptado para chuva: sem camurça (S02) e sem barra clara.");
  if (layer && (layer.id === "C14" || layer.id === "C25")) {
    tips.push(`Use ${layer.id} aberta como sobrecamisa.`);
  }
  return tips.join(" ");
}

export interface RecommendOpts {
  ctx: ContextKey;
  weather: WeatherBand;
  rain?: boolean;
  jaleco?: boolean;
  cleanOnly?: boolean;
  hideReview?: boolean;
  recentIds?: string[];
  seedOffset?: number;
  anchorId?: string | null;
  relaxContextForAnchor?: boolean;
}

export function buildCandidatePool(pieces: Piece[], opts: RecommendOpts): OutfitRec[] {
  const {
    ctx,
    weather,
    rain = false,
    jaleco = false,
    cleanOnly = true,
    hideReview = true,
    recentIds = [],
    seedOffset = 0,
    anchorId = null,
    relaxContextForAnchor = false,
  } = opts;

  const anchor = anchorId ? pieces.find((p) => p.id === anchorId) || null : null;
  const recentSet = new Set(recentIds);
  const allowPiece = (p: Piece) => {
    if (anchor && p.id === anchor.id) return true;
    if (p.decisao === "Doar") return false;
    if (hideReview && p.decisao === "Revisar") return false;
    if (cleanOnly && p.in_laundry) return false;
    if (p.id === "C53" && !p.photo_path) return false;
    return true;
  };

  let tops = pieces.filter((p) => isBaseTop(p) && allowPiece(p));
  let bottoms = pieces.filter((p) => isBottom(p) && allowPiece(p));
  let shoes = pieces.filter((p) => isShoe(p) && allowPiece(p));
  const availLayers = pieces.filter((p) => isLayer(p) && allowPiece(p));
  let layers: (Piece | null)[] =
    weather === "calor" ? [null] : weather === "frio" ? availLayers : [null, ...availLayers];

  if (anchor) {
    if (isBottom(anchor)) {
      bottoms = [anchor];
    } else if (isShoe(anchor)) {
      shoes = [anchor];
    } else if (isLayer(anchor) && !isBaseTop(anchor)) {
      layers = [anchor];
      if (isSweater(anchor) && !tops.some((x) => x.id === anchor.id)) {
        // Also allow wearing the sweater solo if weather permits
        tops = [...tops, anchor];
        layers = [anchor, null];
      }
    } else if (isBaseTop(anchor) && !isLayer(anchor)) {
      tops = [anchor];
    } else if (isBaseTop(anchor) && isLayer(anchor)) {
      // Piece like C14/C25 can be either base top OR 2nd layer
      if (!layers.some((x) => x?.id === anchor.id)) layers = [anchor, ...layers];
    }
  }

  const candidates: OutfitRec[] = [];

  for (const t of tops) {
    const layerChoices = weather === "frio" && isSweater(t) ? [null] : layers;
    for (const layer of layerChoices) {
      if (layer && t.id === layer.id) continue;
      if (anchor) {
        const hasAnchor =
          t.id === anchor.id ||
          layer?.id === anchor.id ||
          (isBottom(anchor) && bottoms[0]?.id === anchor.id) ||
          (isShoe(anchor) && shoes[0]?.id === anchor.id);
        if (!hasAnchor) continue;
      }
      for (const b of bottoms) {
        for (const s of shoes) {
          if (relaxContextForAnchor) {
            const evCheck = evaluateOutfit(t, b, s, layer);
            if (!evCheck.ok) continue;
            if (rain && (s.id === "S02" || ["P14", "P07", "P01"].includes(b.id))) continue;
          } else {
            if (!matchesContext(t, b, s, layer, ctx, weather, rain, jaleco)) continue;
          }
          const ev = evaluateOutfit(t, b, s, layer);
          let rank = ev.score;
          if (ctx === "video" && isTopVideoPiece(t)) rank += 16;
          if (ctx === "video" && jaleco && ["marinho", "vinho", "preto", "oliva", "sálvia"].includes((layer || t).color)) rank += 12;
          if (ctx === "uti" && ["C32", "C28", "C31", "C45", "C51", "C30"].includes(t.id)) rank += 10;
          if (ctx === "noite" && ["C44", "C14", "C20", "C16", "M09"].includes(t.id)) rank += 12;
          if (ctx === "consultorio" && ["C17", "C22", "C23", "C16", "C18", "C09", "C01"].includes(t.id)) rank += 10;
          if (weather === "frio" && layer && ["M04", "M05", "M08", "M01"].includes(layer.id)) rank += 8;
          if (t.is_favorite) rank += 8;
          if (b.is_favorite) rank += 5;
          if (layer?.is_favorite) rank += 6;
          if (recentSet.has(t.id)) rank -= 18;
          if (layer && recentSet.has(layer.id)) rank -= 10;
          if (recentSet.has(b.id)) rank -= 6;
          if (s.id === "S07" && ctx === "consultorio") rank += 6;
          if (s.id === "S04" && ctx === "noite") rank += 5;

          const c1 = t.id.charCodeAt(1) || 65;
          const c2 = b.id.charCodeAt(1) || 66;
          const c3 = s.id.charCodeAt(1) || 67;
          const c4 = layer ? layer.id.charCodeAt(1) || 68 : 0;
          const hash = (c1 * 31 + c2 * 17 + c3 * 13 + c4 * 7 + seedOffset * 53) % 19;

          candidates.push({
            t,
            layer,
            b,
            s,
            ev,
            rank: rank + hash * 0.45,
            tip: styleTipForContext(t, b, s, layer, ctx, weather, rain, jaleco),
            title: generateOutfitTitle(t, b, layer),
          });
        }
      }
    }
  }

  if (candidates.length === 0 && weather === "frio" && !anchor) {
    const sweaters = pieces.filter((p) => isSweater(p) && allowPiece(p));
    for (const t of sweaters) {
      for (const b of bottoms) {
        for (const s of shoes) {
          if (!matchesContext(t, b, s, null, ctx, weather, rain, jaleco)) continue;
          const ev = evaluateOutfit(t, b, s, null);
          candidates.push({
            t,
            layer: null,
            b,
            s,
            ev,
            rank: ev.score,
            tip: styleTipForContext(t, b, s, null, ctx, weather, rain, jaleco),
            title: generateOutfitTitle(t, b, null),
          });
        }
      }
    }
  }

  candidates.sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0));
  return candidates;
}

export function normalizeSearch(text: string): string {
  return (text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function matchesSearchQuery(haystack: string, query: string): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  const hay = normalizeSearch(haystack);
  return q.split(/\s+/).every((token) => hay.includes(token));
}

export function recommendDaily(pieces: Piece[], opts: RecommendOpts, count = 3): OutfitRec[] {
  const pool = buildCandidatePool(pieces, opts);
  if (pool.length === 0) return [];

  const picked: OutfitRec[] = [];
  const usedTops = new Set<string>();
  const usedBottoms = new Set<string>();
  const usedLayers = new Set<string>();
  const usedShoes = new Set<string>();
  const anchorId = opts.anchorId || null;
  const anchor = anchorId ? pieces.find((p) => p.id === anchorId) || null : null;

  const distinctShoesInPool = new Set(pool.map((c) => c.s.id)).size;
  const hasLayerlessInPool = pool.some((c) => !c.layer);
  const anchorForcesLayer = Boolean(anchor && isLayer(anchor) && !isBaseTop(anchor));
  const wantLayerlessSlot =
    opts.weather === "ameno" && hasLayerlessInPool && !anchorForcesLayer && count >= 2;

  const pickBest = (predicate: (c: OutfitRec) => boolean): OutfitRec | null => {
    for (const c of pool) {
      if (
        picked.some(
          (x) =>
            x.t.id === c.t.id &&
            x.b.id === c.b.id &&
            x.s.id === c.s.id &&
            (x.layer?.id || "") === (c.layer?.id || "")
        )
      ) {
        continue;
      }
      if (predicate(c)) return c;
    }
    return null;
  };

  for (let slotIdx = 0; slotIdx < count; slotIdx++) {
    const needNoLayerNow =
      wantLayerlessSlot &&
      slotIdx === 1 &&
      !picked.some((x) => !x.layer);

    const preferFreshShoe =
      distinctShoesInPool >= 2 &&
      (!anchor || !isShoe(anchor)) &&
      usedShoes.size < Math.min(count, distinctShoesInPool);

    const preferFreshTop = !anchor || !isBaseTop(anchor) || isLayer(anchor);
    const preferFreshBottom = !anchor || !isBottom(anchor);

    const checks: Array<(c: OutfitRec) => boolean> = [
      // Tier 1: strict diversity across top, bottom, layer, shoe (+ reserved layerless slot in ameno)
      (c) => {
        if (needNoLayerNow && c.layer) return false;
        if (preferFreshTop && c.t.id !== anchorId && usedTops.has(c.t.id)) return false;
        if (preferFreshShoe && usedShoes.has(c.s.id)) return false;
        const lKey = c.layer ? c.layer.id : "__none__";
        if (c.layer?.id !== anchorId && usedLayers.has(lKey)) return false;
        if (preferFreshBottom && slotIdx < 2 && usedBottoms.has(c.b.id) && pool.length > 12) return false;
        return true;
      },
      // Tier 2: allow reusing bottom/layer if needed, still enforce layerless slot + fresh shoe + fresh top
      (c) => {
        if (needNoLayerNow && c.layer) return false;
        if (preferFreshTop && c.t.id !== anchorId && usedTops.has(c.t.id)) return false;
        if (preferFreshShoe && usedShoes.has(c.s.id)) return false;
        return true;
      },
      // Tier 3: enforce layerless slot + fresh shoe (even if top repeats when anchor is top)
      (c) => {
        if (needNoLayerNow && c.layer) return false;
        if (preferFreshShoe && usedShoes.has(c.s.id)) return false;
        return true;
      },
      // Tier 4: enforce layerless slot alone
      (c) => (needNoLayerNow ? !c.layer : true),
      // Tier 5: any distinct top
      (c) => c.t.id === anchorId || !usedTops.has(c.t.id),
      // Tier 6: any remaining non-duplicate combo
      () => true,
    ];

    let chosen: OutfitRec | null = null;
    for (const pred of checks) {
      chosen = pickBest(pred);
      if (chosen) break;
    }
    if (!chosen) break;

    picked.push(chosen);
    usedTops.add(chosen.t.id);
    usedBottoms.add(chosen.b.id);
    usedLayers.add(chosen.layer ? chosen.layer.id : "__none__");
    usedShoes.add(chosen.s.id);
  }

  return picked;
}

export function recommendWithAnchor(
  pieces: Piece[],
  opts: RecommendOpts,
  count = 3
): { recs: OutfitRec[]; relaxedNotice: string | null } {
  const strict = recommendDaily(pieces, opts, count);
  if (strict.length > 0 || !opts.anchorId) {
    return { recs: strict, relaxedNotice: null };
  }
  const anchor = pieces.find((p) => p.id === opts.anchorId);
  const relaxed = recommendDaily(pieces, { ...opts, relaxContextForAnchor: true }, count);
  if (relaxed.length > 0 && anchor) {
    return {
      recs: relaxed,
      relaxedNotice: `${anchor.id} não entra nos filtros estritos de contexto/clima atual — mostramos as melhores combinações válidas em volta dela.`,
    };
  }
  return { recs: [], relaxedNotice: null };
}

export function quickSwapPiece(
  pieces: Piece[],
  rec: OutfitRec,
  slot: "t" | "layer" | "b" | "s",
  opts: RecommendOpts
): (OutfitRec & { swappedTo: Piece }) | null {
  const allow = (p: Piece) =>
    p.decisao !== "Doar" &&
    (!opts.hideReview || p.decisao !== "Revisar") &&
    (!opts.cleanOnly || !p.in_laundry) &&
    !(p.id === "C53" && !p.photo_path);

  let pool: Piece[] = [];
  if (slot === "t") pool = pieces.filter((p) => isBaseTop(p) && allow(p));
  else if (slot === "layer") pool = pieces.filter((p) => isLayer(p) && allow(p));
  else if (slot === "b") pool = pieces.filter((p) => isBottom(p) && allow(p));
  else if (slot === "s") pool = pieces.filter((p) => isShoe(p) && allow(p));

  const validAlts = pool.filter((cand) => {
    const nt = slot === "t" ? cand : rec.t;
    const nl = slot === "layer" ? cand : rec.layer;
    const nb = slot === "b" ? cand : rec.b;
    const ns = slot === "s" ? cand : rec.s;
    if (nl && nt && nl.id === nt.id) return false;
    return matchesContext(nt, nb, ns, nl, opts.ctx, opts.weather, Boolean(opts.rain), Boolean(opts.jaleco));
  });

  if (validAlts.length <= 1) return null;
  const curId = rec[slot]?.id || "";
  const curIdx = validAlts.findIndex((p) => p.id === curId);
  const nextPiece = validAlts[(curIdx + 1) % validAlts.length];
  const nt = slot === "t" ? nextPiece : rec.t;
  const nl = slot === "layer" ? nextPiece : rec.layer;
  const nb = slot === "b" ? nextPiece : rec.b;
  const ns = slot === "s" ? nextPiece : rec.s;
  const ev = evaluateOutfit(nt, nb, ns, nl);

  return {
    t: nt,
    layer: nl,
    b: nb,
    s: ns,
    ev,
    tip: styleTipForContext(nt, nb, ns, nl, opts.ctx, opts.weather, Boolean(opts.rain), Boolean(opts.jaleco)),
    title: generateOutfitTitle(nt, nb, nl),
    swappedTo: nextPiece,
  };
}

export function generateWeekPlan(
  pieces: Piece[],
  dayConfigs: { day: string; ctx: ContextKey; weather: WeatherBand; rain?: boolean }[],
  opts: { cleanOnly: boolean; hideReview: boolean; seedOffset: number }
) {
  const usedTops = new Set<string>();
  const bottomUsage: Record<string, number> = {};

  return dayConfigs.map((dc, idx) => {
    const pool = buildCandidatePool(pieces, {
      ctx: dc.ctx,
      weather: dc.weather,
      rain: Boolean(dc.rain),
      cleanOnly: opts.cleanOnly,
      hideReview: opts.hideReview,
      seedOffset: opts.seedOffset + idx * 7,
    });

    let best: OutfitRec | null = null;
    for (const c of pool) {
      if (usedTops.has(c.t.id)) continue;
      if ((bottomUsage[c.b.id] || 0) >= 3) continue;
      best = c;
      break;
    }
    if (!best && pool.length > 0) best = pool[0];
    if (best) {
      usedTops.add(best.t.id);
      bottomUsage[best.b.id] = (bottomUsage[best.b.id] || 0) + 1;
    }
    return { ...dc, look: best };
  });
}

export function generatePackingList(
  pieces: Piece[],
  { days, climate, tripType }: { days: number; climate: WeatherBand; tripType: "misto" | "congresso" | "lazer" }
) {
  const byId = Object.fromEntries(pieces.map((p) => [p.id, p]));
  const valid = (p: Piece) =>
    p.decisao !== "Doar" && p.decisao !== "Revisar" && !(p.id === "C53" && !p.photo_path);

  const nBottoms = days <= 3 ? 2 : days <= 6 ? 3 : 4;
  const nShoes = 2;
  const nTops = Math.min(days + 1, 8);
  const nLayers = climate === "frio" ? 2 : climate === "ameno" ? 1 : 0;

  const schedule: ContextKey[] = [];
  for (let i = 0; i < days; i++) {
    if (tripType === "congresso") schedule.push(i === days - 1 ? "noite" : "consultorio");
    else if (tripType === "lazer") schedule.push(i === days - 1 ? "noite" : climate === "calor" ? "fimdesemana" : "dia");
    else schedule.push(i === 0 ? "consultorio" : i === days - 1 ? "noite" : "dia");
  }

  const allShoes = pieces.filter((p) => isShoe(p) && valid(p));
  const shoePrefs =
    tripType === "congresso"
      ? ["S07", "S04", "S03"]
      : climate === "calor"
        ? ["S03", "S04", "S07", "S11"]
        : ["S07", "S04", "S02", "S03"];
  const packedShoes: Piece[] = [];
  for (const id of shoePrefs) {
    const s = allShoes.find((x) => x.id === id);
    if (s && packedShoes.length < nShoes) packedShoes.push(s);
  }
  if (climate === "calor") {
    const chinelo = allShoes.find((x) => x.id === "S11" || x.id === "S10");
    if (chinelo && !packedShoes.includes(chinelo)) packedShoes.push(chinelo);
  }

  const allBottoms = pieces.filter((p) => isBottom(p) && valid(p) && (climate !== "frio" || p.est !== "calor"));
  const bottomPrefs =
    climate === "calor"
      ? tripType === "congresso"
        ? ["P04", "P14", "P05", "P08"]
        : ["P04", "P01", "P07", "P08", "P14"]
      : climate === "frio"
        ? ["P04", "P11", "P05", "P08"]
        : ["P04", "P08", "P05", "P14"];
  const packedBottoms: Piece[] = [];
  for (const id of bottomPrefs) {
    const b = allBottoms.find((x) => x.id === id);
    if (b && packedBottoms.length < nBottoms) packedBottoms.push(b);
  }

  const packedLayers: Piece[] = [];
  if (nLayers > 0) {
    const layerPrefs = climate === "frio" ? ["M05", "M04", "M08", "M01"] : ["M05", "C14", "C25"];
    for (const id of layerPrefs) {
      const l = pieces.find((x) => x.id === id && valid(x));
      if (l && packedLayers.length < nLayers) packedLayers.push(l);
    }
  }

  const allTops = pieces.filter((p) => isBaseTop(p) && valid(p) && !isSweater(p));
  const packedTops: Piece[] = [];
  const dayLooks: Array<OutfitRec & { dayNum: number; ctx: ContextKey }> = [];

  schedule.forEach((ctx, idx) => {
    const candidates: OutfitRec[] = [];
    for (const t of allTops) {
      if (packedTops.some((x) => x.id === t.id)) continue;
      for (const b of packedBottoms) {
        for (const s of packedShoes) {
          const layerOpts: (Piece | null)[] =
            climate === "frio" ? packedLayers : climate === "ameno" ? [null, ...packedLayers] : [null];
          for (const ly of layerOpts) {
            if (!matchesContext(t, b, s, ly, ctx, climate, false)) continue;
            const ev = evaluateOutfit(t, b, s, ly);
            candidates.push({
              t,
              b,
              s,
              layer: ly,
              ev,
              tip: styleTipForContext(t, b, s, ly, ctx, climate, false),
              title: generateOutfitTitle(t, b, ly),
            });
          }
        }
      }
    }
    candidates.sort((a, b) => b.ev.score - a.ev.score);
    if (candidates[0]) {
      packedTops.push(candidates[0].t);
      dayLooks.push({ dayNum: idx + 1, ctx, ...candidates[0] });
    }
  });

  if (packedTops.length < nTops) {
    const extra = allTops.find(
      (t) =>
        !packedTops.includes(t) &&
        t.cat === "Camiseta" &&
        t.pat === "liso" &&
        ["oliva", "sálvia", "marinho", "cinza", "ferrugem"].includes(t.color)
    );
    if (extra) packedTops.push(extra);
  }

  const accessories = [byId["A05"], byId["A01"], byId["A03"]].filter(Boolean);

  let combos = 0;
  for (const t of packedTops) {
    for (const b of packedBottoms) {
      if (!evalTB(t, b).ok) continue;
      for (const s of packedShoes) {
        if (evalShoe(t, b, s, null).ok) combos++;
      }
    }
  }

  return {
    tops: packedTops,
    layers: packedLayers,
    bottoms: packedBottoms,
    shoes: packedShoes,
    accessories,
    dayLooks,
    totalItems: packedTops.length + packedLayers.length + packedBottoms.length + packedShoes.length + accessories.length,
    totalCombos: combos,
  };
}

export function simulatePurchase(pieces: Piece[], simItem: Piece | null) {
  if (!simItem) return { newCombos: 0, samples: [] as OutfitRec[] };
  const keep = (p: Piece) => p.decisao !== "Doar" && !(p.id === "C53" && !p.photo_path);
  const tops = pieces.filter((p) => isBaseTop(p) && keep(p) && !isStamp(p) && p.fam !== "torcida");
  const bottoms = pieces.filter((p) => isBottom(p) && keep(p));
  const shoes = pieces.filter((p) => isShoe(p) && keep(p));

  let count = 0;
  const samples: OutfitRec[] = [];

  if (simItem.slot === "B" || (!simItem.slot && isBottom(simItem))) {
    for (const t of tops) {
      if (!evalTB(t, simItem).ok) continue;
      for (const s of shoes) {
        if (!evalShoe(t, simItem, s, null).ok) continue;
        count++;
        if (samples.length < 4 && !samples.some((x) => x.t.id === t.id)) {
          const ev = evaluateOutfit(t, simItem, s, null);
          if (ev.score >= 76) {
            samples.push({ t, b: simItem, s, layer: null, ev, tip: "", title: generateOutfitTitle(t, simItem, null) });
          }
        }
      }
    }
  } else if (simItem.slot === "T" || (!simItem.slot && isBaseTop(simItem))) {
    for (const b of bottoms) {
      if (!evalTB(simItem, b).ok) continue;
      for (const s of shoes) {
        if (!evalShoe(simItem, b, s, null).ok) continue;
        count++;
        if (samples.length < 4 && !samples.some((x) => x.b.id === b.id)) {
          const ev = evaluateOutfit(simItem, b, s, null);
          if (ev.score >= 74) {
            samples.push({ t: simItem, b, s, layer: null, ev, tip: "", title: generateOutfitTitle(simItem, b, null) });
          }
        }
      }
    }
  } else if (simItem.slot === "S" || (!simItem.slot && isShoe(simItem))) {
    for (const t of tops) {
      for (const b of bottoms) {
        if (!evalTB(t, b).ok || !evalShoe(t, b, simItem, null).ok) continue;
        count++;
        if (samples.length < 4 && !samples.some((x) => x.t.id === t.id) && !samples.some((x) => x.b.id === b.id)) {
          const ev = evaluateOutfit(t, b, simItem, null);
          if (ev.score >= 78) {
            samples.push({ t, b, s: simItem, layer: null, ev, tip: "", title: generateOutfitTitle(t, b, null) });
          }
        }
      }
    }
  } else if (simItem.slot === "L" || simItem.can_layer) {
    for (const t of tops) {
      if (isSweater(t)) continue;
      for (const b of bottoms) {
        if (isBermuda(b)) continue;
        if (!evalTB(t, b).ok || !evalLayer(t, simItem, b).ok) continue;
        for (const s of shoes) {
          if (!evalShoe(t, b, s, simItem).ok) continue;
          count++;
          if (samples.length < 4 && !samples.some((x) => x.t.id === t.id)) {
            const ev = evaluateOutfit(t, b, s, simItem);
            if (ev.score >= 78) {
              samples.push({ t, b, s, layer: simItem, ev, tip: "", title: generateOutfitTitle(t, b, simItem) });
            }
          }
        }
      }
    }
  }

  return { newCombos: count, samples };
}

export function evaluateStoreCandidate(
  pieces: Piece[],
  { kind, color, pat, form }: { kind: string; color: string; pat: string; form: number }
) {
  const colorMap: Record<string, { fam: string; hex: string }> = {
    preto: { fam: "neutro escuro", hex: "#1b1b1b" },
    marinho: { fam: "neutro escuro", hex: "#1f2a44" },
    branco: { fam: "neutro claro", hex: "#f7f7f5" },
    "off-white": { fam: "neutro claro", hex: "#efe9dc" },
    "cáqui": { fam: "terroso", hex: "#c4a882" },
    caramelo: { fam: "terroso", hex: "#9b5e2e" },
    oliva: { fam: "verde", hex: "#4e5b43" },
    vinho: { fam: "terroso", hex: "#7a1c2e" },
    cinza: { fam: "neutro médio", hex: "#8d8f92" },
    "jeans escuro": { fam: "jeans", hex: "#22324f" },
    "azul-claro": { fam: "azul", hex: "#a9c8e8" },
    ferrugem: { fam: "terroso", hex: "#c8553a" },
    bege: { fam: "neutro claro", hex: "#d9c4a5" },
  };
  const info = colorMap[color] || { fam: "neutro médio", hex: "#888" };
  const slotMap: Record<string, "T" | "L" | "B" | "S"> = {
    "3ª Camada": "L",
    "Camisa ML": "T",
    Camiseta: "T",
    "Calça": "B",
    Bermuda: "B",
    "Calçado": "S",
  };
  const slot = slotMap[kind] || "T";
  const simItem: Piece = {
    id: slot === "S" && (color === "caramelo" || color === "cáqui") ? "SIM_LOAFER" : "SIM_LOJA",
    cat: kind,
    subcat: "",
    name: `${kind} ${color}${pat !== "liso" ? " " + pat : ""}`,
    color,
    fam: info.fam,
    pat,
    form,
    est: kind === "Bermuda" ? "calor" : kind === "3ª Camada" ? "frio" : "ano todo",
    decisao: "Manter",
    estado: "Novo",
    melhor_uso: "",
    obs: "",
    hex: info.hex,
    photo_path: null,
    photo_version: 1,
    fit_mode: slot === "S" ? "contain" : "auto",
    video_flag: "auto",
    can_layer: slot === "L",
    personal_note: "",
    is_favorite: false,
    in_laundry: false,
    wear_count: 0,
    slot,
  };

  const simRes = simulatePurchase(pieces, simItem);
  const similar = pieces.filter((p) => {
    if (p.decisao === "Doar" || kind === "3ª Camada") return false;
    const sameCat = (kind === "Camisa ML" && /^Camisa/.test(p.cat)) || p.cat === kind;
    if (!sameCat) return false;
    return p.color === color;
  });

  let paletteVerdict = "Cor neutra e fácil de combinar.";
  let paletteLevel: "ok" | "warn" = "ok";
  if (PERFIL.cores_fortes.has(color) || color === "cáqui") {
    paletteVerdict = `Excelente para seu alto contraste! ${color} está entre as melhores cores da sua paleta.`;
  } else if (PERFIL.cores_atencao.has(color) && (slot === "T" || slot === "L")) {
    paletteVerdict = `Atenção perto do rosto: ${color} tende a apagar sozinho; funciona melhor com peça escura.`;
    paletteLevel = "warn";
  }

  let redundancyNote = "Nenhuma duplicata direta no armário.";
  let redundancyLevel: "ok" | "warn" | "neutral" = "ok";
  if (kind === "3ª Camada") {
    redundancyNote = "Lacuna nº 1 do armário! Você ainda não tem nenhuma jaqueta estruturada.";
  } else if (kind === "Calçado" && (color === "caramelo" || color === "cáqui")) {
    redundancyNote = "Lacuna nº 2 do armário! Você não tem nenhum calçado marrom/caramelo.";
  } else if (similar.length >= 2) {
    redundancyNote = `Atenção à repetição: você já tem ${similar.length} peças bem parecidas (${similar.map((x) => x.id).join(", ")}).`;
    redundancyLevel = "warn";
  } else if (similar.length === 1) {
    redundancyNote = `Você já tem 1 peça parecida (${similar[0].id} — ${similar[0].name}).`;
    redundancyLevel = "neutral";
  }

  let buyVerdict = "Vale muito a pena!";
  let buyLevel: "ok" | "warn" = "ok";
  if (redundancyLevel === "warn" || simRes.newCombos < 40) {
    buyVerdict = "Pense duas vezes (baixo ganho ou repetido)";
    buyLevel = "warn";
  } else if (simRes.newCombos >= 180) {
    buyVerdict = "Compra estratégica (alto impacto!)";
  }

  return {
    simItem,
    newCombos: simRes.newCombos,
    samples: simRes.samples,
    paletteVerdict,
    paletteLevel,
    redundancyNote,
    redundancyLevel,
    buyVerdict,
    buyLevel,
    similar,
  };
}

export function countValidCombinations(pieces: Piece[]): number {
  const tops = pieces.filter((p) => isTop(p) && p.decisao !== "Doar");
  const bottoms = pieces.filter((p) => isBottom(p) && p.decisao !== "Doar");
  const shoes = pieces.filter((p) => isShoe(p) && p.decisao !== "Doar");
  let n = 0;
  for (const t of tops) {
    for (const b of bottoms) {
      if (!evalTB(t, b).ok) continue;
      for (const s of shoes) {
        if (evalShoe(t, b, s, null).ok) n++;
      }
    }
  }
  return n;
}

export function countPairingsFor(pieces: Piece[], piece: Piece): number | null {
  if (isTop(piece)) return pieces.filter((b) => isBottom(b) && b.decisao !== "Doar" && evalTB(piece, b).ok).length;
  if (isBottom(piece)) return pieces.filter((t) => isTop(t) && t.decisao !== "Doar" && evalTB(t, piece).ok).length;
  if (isShoe(piece)) return pieces.filter((b) => isBottom(b) && b.decisao !== "Doar" && evalShoe(null, b, piece, null).ok).length;
  return null;
}

export function getBestMatchesForPiece(pieces: Piece[], piece: Piece, limit = 6): Piece[] {
  const active = pieces.filter((p) => p.id !== piece.id && p.decisao !== "Doar");
  const defaultShoe = active.find((p) => p.id === "S07") || active.find(isShoe) || null;

  if (isBaseTop(piece)) {
    return active
      .filter((b) => isBottom(b) && evalTB(piece, b).ok)
      .map((b) => ({
        piece: b,
        score: evaluateOutfit(piece, b, defaultShoe, null).score + (b.decisao === "Manter" ? 6 : 0),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((x) => x.piece);
  }

  if (isLayer(piece)) {
    const defaultBottom = active.find((p) => p.id === "P04") || active.find(isBottom) || null;
    return active
      .filter((t) => isBaseTop(t) && !isSweater(t) && t.fam !== "torcida" && evalLayer(t, piece, defaultBottom).ok)
      .map((t) => ({
        piece: t,
        score: evaluateOutfit(t, defaultBottom, defaultShoe, piece).score + (t.decisao === "Manter" ? 6 : 0),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((x) => x.piece);
  }

  if (isBottom(piece)) {
    return active
      .filter((t) => isBaseTop(t) && t.fam !== "torcida" && evalTB(t, piece).ok)
      .map((t) => ({
        piece: t,
        score:
          evaluateOutfit(t, piece, defaultShoe, null).score +
          (t.decisao === "Manter" ? 6 : 0) +
          (t.pat === "liso" ? 3 : 0),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((x) => x.piece);
  }

  if (isShoe(piece)) {
    return active
      .filter((b) => isBottom(b) && evalShoe(null, b, piece, null).ok)
      .map((b) => ({
        piece: b,
        score: (b.decisao === "Manter" ? 10 : 0) + (5 - Math.abs(b.form - piece.form)) * 4,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((x) => x.piece);
  }

  return [];
}

export interface OutfitABComparison {
  identical: boolean;
  diffSlots: ("T" | "L" | "B" | "S")[];
  diffLabels: string[];
  formA: number;
  formB: number;
  registerA: string;
  registerB: string;
  vibeTagA: string;
  vibeTagB: string;
  contextsA: string;
  contextsB: string;
  takeaway: string;
}

export function outfitFormalityScore(rec: OutfitRec): number {
  const topForm = rec.layer ? Math.max(rec.t.form, rec.layer.form) : rec.t.form;
  return Number((topForm * 0.4 + rec.b.form * 0.3 + rec.s.form * 0.3).toFixed(2));
}

export function formalityRegisterLabel(score: number): string {
  if (score >= 4.0) return "Social / Formal";
  if (score >= 3.25) return "Arrumado";
  if (score >= 2.55) return "Smart casual";
  if (score >= 1.95) return "Casual";
  return "Descontraído";
}

function contextsForFormality(rec: OutfitRec, form: number): string {
  if (isBermuda(rec.b)) return "Calor · Fim de semana";
  if (form >= 3.6) return "Consultório · Noite";
  if (form >= 2.85) return rec.ev.videoSafe ? "Consultório · Vídeo · Dia a dia" : "Consultório · Dia a dia";
  if (form >= 2.2) return "Dia a dia · Plantão / Hospital";
  return "Fim de semana · Trajeto leve";
}

function shortPieceLabel(p: Piece): string {
  const trimmed = p.name.length > 26 ? p.name.slice(0, 26).trim() + "…" : p.name;
  return `${p.id} (${trimmed})`;
}

export function compareOutfitsAB(a: OutfitRec, b: OutfitRec): OutfitABComparison {
  const diffSlots: ("T" | "L" | "B" | "S")[] = [];
  const diffLabels: string[] = [];
  if (a.t.id !== b.t.id) {
    diffSlots.push("T");
    diffLabels.push(`Base: ${a.t.id} vs ${b.t.id}`);
  }
  if ((a.layer?.id || null) !== (b.layer?.id || null)) {
    diffSlots.push("L");
    diffLabels.push(`2ª Camada: ${a.layer?.id || "nenhuma"} vs ${b.layer?.id || "nenhuma"}`);
  }
  if (a.b.id !== b.b.id) {
    diffSlots.push("B");
    diffLabels.push(`Baixo: ${a.b.id} vs ${b.b.id}`);
  }
  if (a.s.id !== b.s.id) {
    diffSlots.push("S");
    diffLabels.push(`Calçado: ${a.s.id} vs ${b.s.id}`);
  }

  const formA = outfitFormalityScore(a);
  const formB = outfitFormalityScore(b);
  const registerA = formalityRegisterLabel(formA);
  const registerB = formalityRegisterLabel(formB);
  const contextsA = contextsForFormality(a, formA);
  const contextsB = contextsForFormality(b, formB);

  if (diffSlots.length === 0) {
    return {
      identical: true,
      diffSlots,
      diffLabels,
      formA,
      formB,
      registerA,
      registerB,
      vibeTagA: registerA,
      vibeTagB: registerB,
      contextsA,
      contextsB,
      takeaway: "As opções A e B estão idênticas. Toque em qualquer peça nos carrosséis abaixo para testar uma alternativa na Opção B mantendo A fixa.",
    };
  }

  let vibeTagA = registerA;
  let vibeTagB = registerB;
  const formDelta = formA - formB;
  const scoreDelta = a.ev.score - b.ev.score;

  if (formDelta >= 0.25) {
    vibeTagA = "Mais arrumado";
    vibeTagB = "Mais casual";
  } else if (formDelta <= -0.25) {
    vibeTagA = "Mais casual";
    vibeTagB = "Mais arrumado";
  } else if (a.layer && !b.layer) {
    vibeTagA = "Mais aquecido (c/ camada)";
    vibeTagB = "Mais leve (sem camada)";
  } else if (!a.layer && b.layer) {
    vibeTagA = "Mais leve (sem camada)";
    vibeTagB = "Mais aquecido (c/ camada)";
  } else if (a.ev.videoSafe && !b.ev.videoSafe) {
    vibeTagA = "Melhor p/ Vídeo";
    vibeTagB = "Atenção na câmera";
  } else if (!a.ev.videoSafe && b.ev.videoSafe) {
    vibeTagA = "Atenção na câmera";
    vibeTagB = "Melhor p/ Vídeo";
  } else if (scoreDelta >= 5) {
    vibeTagA = "Maior contraste";
    vibeTagB = "Mais discreto";
  } else if (scoreDelta <= -5) {
    vibeTagA = "Mais discreto";
    vibeTagB = "Maior contraste";
  }

  const parts: string[] = [];
  if (Math.abs(scoreDelta) <= 2) {
    parts.push(`Empate técnico na nota (${a.ev.score} vs ${b.ev.score}) — a escolha é de proposta:`);
  } else if (scoreDelta > 2) {
    parts.push(`Opção A pontua mais (${a.ev.score} vs ${b.ev.score}):`);
  } else {
    parts.push(`Opção B pontua mais (${b.ev.score} vs ${a.ev.score}):`);
  }

  if (diffSlots.length === 1 && diffSlots[0] === "S") {
    parts.push(
      `${shortPieceLabel(a.s)} = ${vibeTagA.toLowerCase()} (${contextsA}); ${shortPieceLabel(b.s)} = ${vibeTagB.toLowerCase()} (${contextsB}).`
    );
  } else if (diffSlots.length === 1 && diffSlots[0] === "L") {
    const descA = a.layer ? `com ${shortPieceLabel(a.layer)}` : "sem 2ª camada";
    const descB = b.layer ? `com ${shortPieceLabel(b.layer)}` : "sem 2ª camada";
    parts.push(`A (${descA}) fica ${vibeTagA.toLowerCase()}; B (${descB}) fica ${vibeTagB.toLowerCase()}.`);
  } else if (diffSlots.length === 1 && diffSlots[0] === "T") {
    parts.push(
      `${shortPieceLabel(a.t)} fica ${vibeTagA.toLowerCase()} (${contextsA}); ${shortPieceLabel(b.t)} fica ${vibeTagB.toLowerCase()} (${contextsB}).`
    );
  } else if (diffSlots.length === 1 && diffSlots[0] === "B") {
    parts.push(
      `${shortPieceLabel(a.b)} fica ${vibeTagA.toLowerCase()} (${contextsA}); ${shortPieceLabel(b.b)} fica ${vibeTagB.toLowerCase()} (${contextsB}).`
    );
  } else {
    parts.push(`A tende a ${vibeTagA.toLowerCase()} (${contextsA}), enquanto B tende a ${vibeTagB.toLowerCase()} (${contextsB}).`);
  }

  return {
    identical: false,
    diffSlots,
    diffLabels,
    formA,
    formB,
    registerA,
    registerB,
    vibeTagA,
    vibeTagB,
    contextsA,
    contextsB,
    takeaway: parts.join(" "),
  };
}

export function suggestAlternativeForSlot(
  pieces: Piece[],
  base: { t: Piece; layer: Piece | null; b: Piece; s: Piece },
  slot: "T" | "L" | "B" | "S",
  currentBId?: string | null
): Piece | null {
  const valid = (p: Piece) => p.decisao !== "Doar" && !(p.id === "C53" && !p.photo_path);
  let cands: Piece[] = [];
  if (slot === "S") cands = pieces.filter((p) => isShoe(p) && valid(p));
  else if (slot === "T") cands = pieces.filter((p) => isBaseTop(p) && valid(p) && p.fam !== "torcida");
  else if (slot === "B") cands = pieces.filter((p) => isBottom(p) && valid(p));
  else if (slot === "L") cands = pieces.filter((p) => isLayer(p) && valid(p));

  const baseId =
    slot === "S" ? base.s.id : slot === "T" ? base.t.id : slot === "B" ? base.b.id : base.layer?.id || null;

  const scored = cands
    .filter((cand) => cand.id !== baseId)
    .map((cand) => {
      const nt = slot === "T" ? cand : base.t;
      const nl = slot === "L" ? cand : base.layer;
      const nb = slot === "B" ? cand : base.b;
      const ns = slot === "S" ? cand : base.s;
      if (nl && nt.id === nl.id) return null;
      const ev = evaluateOutfit(nt, nb, ns, nl);
      if (!ev.ok) return null;
      // Prefer an alternative that gives a meaningful formality/vibe contrast (e.g. derby <-> sneaker)
      const baseForm =
        slot === "S" ? base.s.form : slot === "T" ? base.t.form : slot === "B" ? base.b.form : base.layer?.form || 2;
      const contrastBonus = Math.abs(cand.form - baseForm) >= 1 ? 10 : 0;
      const cleanBonus = !cand.in_laundry ? 4 : 0;
      return { cand, rank: ev.score + contrastBonus + cleanBonus };
    })
    .filter(Boolean) as { cand: Piece; rank: number }[];

  scored.sort((x, y) => y.rank - x.rank);
  if (scored.length === 0) return null;

  if (currentBId) {
    const idx = scored.findIndex((x) => x.cand.id === currentBId);
    if (idx >= 0 && scored.length > 1) {
      return scored[(idx + 1) % scored.length].cand;
    }
  }
  return scored[0].cand;
}

export interface BuilderSelectionLocks {
  T: string | null;
  L: string | null;
  B: string | null;
  S: string | null;
}

export interface RankedComplement {
  piece: Piece;
  compatible: boolean;
  score: number;
  badge: string | null;
  reason: string | null;
}

export interface SuggestedDynamicLook extends OutfitRec {
  vibeLabel: string;
}

function isUsablePiece(p: Piece, hideReview = false): boolean {
  if (p.decisao === "Doar") return false;
  if (hideReview && p.decisao === "Revisar") return false;
  if (p.id === "C53" && !p.photo_path) return false;
  return true;
}

function hasHighContrastPair(a?: Piece | null, b?: Piece | null): boolean {
  if (!a || !b) return false;
  const isDark = (p: Piece) =>
    ["neutro escuro", "terroso"].includes(p.fam) ||
    p.color === "preto" ||
    p.color === "jeans escuro" ||
    p.color === "marinho";
  const isLight = (p: Piece) =>
    ["neutro claro", "pastel"].includes(p.fam) ||
    ["branco", "off-white", "cru", "bege"].includes(p.color);
  return (isDark(a) && isLight(b)) || (isLight(a) && isDark(b));
}

/**
 * Ranks all candidate pieces for `targetSlot` given ANY partial or full set of locked selections.
 * Strictly respects all evalTB, evalLayer, evalShoe and evaluateOutfit rules.
 */
export function rankComplementsForSelection(
  pieces: Piece[],
  locks: BuilderSelectionLocks,
  targetSlot: "T" | "L" | "B" | "S",
  opts: { cleanOnly?: boolean; hideReview?: boolean } = {}
): RankedComplement[] {
  const { cleanOnly = false, hideReview = false } = opts;
  const byId = new Map(pieces.map((p) => [p.id, p]));

  const lockT = targetSlot === "T" ? null : locks.T ? byId.get(locks.T) || null : null;
  const lockL = targetSlot === "L" ? null : locks.L ? byId.get(locks.L) || null : null;
  const lockB = targetSlot === "B" ? null : locks.B ? byId.get(locks.B) || null : null;
  const lockS = targetSlot === "S" ? null : locks.S ? byId.get(locks.S) || null : null;

  const activeAll = pieces.filter((p) => isUsablePiece(p, hideReview));
  const fallbackTops = activeAll.filter((p) => isBaseTop(p) && !p.in_laundry && p.fam !== "torcida").slice(0, 12);
  const fallbackBottoms = activeAll.filter((p) => isBottom(p) && !p.in_laundry).slice(0, 10);
  const fallbackShoes = activeAll.filter((p) => isShoe(p)).slice(0, 8);

  let pool: Piece[] = [];
  if (targetSlot === "T") {
    pool = activeAll.filter((p) => isBaseTop(p) && p.id !== lockL?.id);
  } else if (targetSlot === "L") {
    pool = activeAll.filter((p) => isLayer(p) && p.id !== lockT?.id);
  } else if (targetSlot === "B") {
    pool = activeAll.filter((p) => isBottom(p));
  } else {
    pool = activeAll.filter((p) => isShoe(p));
  }

  if (cleanOnly) {
    pool = pool.filter((p) => !p.in_laundry);
  }

  const results: RankedComplement[] = pool.map((cand) => {
    const t = targetSlot === "T" ? cand : lockT;
    const l = targetSlot === "L" ? cand : lockL;
    const b = targetSlot === "B" ? cand : lockB;
    const s = targetSlot === "S" ? cand : lockS;

    // 1. Validate direct pairwise/triple rules against all locked slots
    const issues: string[] = [];
    if (t && b) {
      const r = evalTB(t, b);
      if (!r.ok) issues.push(...r.issues);
    }
    if (l) {
      const r = evalLayer(t, l, b);
      if (!r.ok) issues.push(...r.issues);
    }
    if (s) {
      const r = evalShoe(t, b, s, l);
      if (!r.ok) issues.push(...r.issues);
    }

    if (issues.length > 0) {
      return {
        piece: cand,
        compatible: false,
        score: 20,
        badge: null,
        reason: issues[0],
      };
    }

    // 2. Score candidate with real engine harmony
    let bestScore = 72;
    if (t && b) {
      const refS = s || fallbackShoes.find((sh) => evalShoe(t, b, sh, l).ok) || null;
      bestScore = evaluateOutfit(t, b, refS, l).score;
    } else if (t && !b) {
      // Top (+ maybe layer/shoe) selected: evaluate against best compatible bottom
      let best = 0;
      for (const fb of fallbackBottoms) {
        if (!evalTB(t, fb).ok) continue;
        if (l && !evalLayer(t, l, fb).ok) continue;
        if (s && !evalShoe(t, fb, s, l).ok) continue;
        const sc = evaluateOutfit(t, fb, s || fallbackShoes[0] || null, l).score;
        if (sc > best) best = sc;
      }
      bestScore = best > 0 ? best : 68;
    } else if (!t && b) {
      // Bottom (+ maybe layer/shoe) selected: evaluate against best compatible top
      let best = 0;
      for (const ft of fallbackTops) {
        if (l && ft.id === l.id) continue;
        if (!evalTB(ft, b).ok) continue;
        if (l && !evalLayer(ft, l, b).ok) continue;
        if (s && !evalShoe(ft, b, s, l).ok) continue;
        const sc = evaluateOutfit(ft, b, s || fallbackShoes[0] || null, l).score;
        if (sc > best) best = sc;
      }
      bestScore = best > 0 ? best : 68;
    } else if (!t && !b) {
      // Starting fresh or only Layer/Shoe locked: favor versatile, strong-palette pieces
      bestScore = 74;
      if (PERFIL.cores_fortes.has(cand.color)) bestScore += 8;
      if (cand.pat === "liso") bestScore += 4;
      if (l && s) {
        const refB = fallbackBottoms.find((fb) => evalLayer(null, l, fb).ok && evalShoe(null, fb, s, l).ok);
        if (!refB) {
          return {
            piece: cand,
            compatible: false,
            score: 20,
            badge: null,
            reason: "Sem combinação compatível com a peça já selecionada.",
          };
        }
      }
    }

    // Subtle practical tie-breakers (preserves engine harmony priority)
    let rank = bestScore;
    if (!cand.in_laundry) rank += 6;
    if (cand.decisao === "Manter") rank += 4;
    if (cand.is_favorite) rank += 4;
    if (cand.fam === "torcida" && targetSlot === "T" && !lockB) rank -= 10;
    if (s && (t || b)) {
      // Align shoe formality nicely with locked top/bottom
      const refForm = Math.max(t?.form || 0, l?.form || 0, b?.form || 0);
      rank += Math.max(0, 4 - Math.abs(s.form - refForm) * 2);
    }

    // Crisp 1-2 word badge explaining WHY this piece stands out
    let badge: string | null = null;
    if (cand.in_laundry) {
      badge = "Cesto";
    } else if ((targetSlot === "B" && hasHighContrastPair(lockL || lockT, cand)) ||
               (targetSlot === "T" && hasHighContrastPair(cand, lockB)) ||
               (targetSlot === "L" && hasHighContrastPair(cand, lockB))) {
      badge = "Contraste";
    } else if (targetSlot === "S" && cand.form >= 4) {
      badge = "Arrumado";
    } else if (targetSlot === "S" && cand.form <= 2 && cand.id !== "S10" && cand.id !== "S11") {
      badge = "Casual";
    } else if (targetSlot === "T" && isTopVideoPiece(cand)) {
      badge = "Vídeo";
    } else if (cand.is_favorite) {
      badge = "Favorita";
    }

    return {
      piece: cand,
      compatible: true,
      score: Math.max(0, Math.min(100, Math.round(bestScore))),
      badge,
      reason: null,
      _rank: rank,
    } as RankedComplement & { _rank: number };
  });

  results.sort((a, b) => {
    if (a.compatible !== b.compatible) return a.compatible ? -1 : 1;
    if (a.piece.in_laundry !== b.piece.in_laundry) return a.piece.in_laundry ? 1 : -1;
    const ra = (a as RankedComplement & { _rank?: number })._rank ?? a.score;
    const rb = (b as RankedComplement & { _rank?: number })._rank ?? b.score;
    if (rb !== ra) return rb - ra;
    return a.piece.id.localeCompare(b.piece.id);
  });

  return results;
}

/**
 * Generates up to `count` diverse, high-scoring complete look proposals strictly preserving
 * every locked slot in `locks`, automatically suggesting the best complements for open slots.
 */
export function suggestLooksForSelection(
  pieces: Piece[],
  locks: BuilderSelectionLocks,
  opts: { cleanOnly?: boolean; hideReview?: boolean; includeLayerOption?: boolean } = {},
  count = 4
): SuggestedDynamicLook[] {
  const { cleanOnly = true, hideReview = true, includeLayerOption = true } = opts;
  const byId = new Map(pieces.map((p) => [p.id, p]));

  const lockT = locks.T ? byId.get(locks.T) || null : null;
  const lockL = locks.L ? byId.get(locks.L) || null : null;
  const lockB = locks.B ? byId.get(locks.B) || null : null;
  const lockS = locks.S ? byId.get(locks.S) || null : null;

  const allow = (p: Piece) => {
    if (p.id === lockT?.id || p.id === lockL?.id || p.id === lockB?.id || p.id === lockS?.id) {
      return true;
    }
    if (!isUsablePiece(p, hideReview)) return false;
    if (cleanOnly && p.in_laundry) return false;
    return true;
  };

  const tops = lockT
    ? [lockT]
    : pieces.filter((p) => isBaseTop(p) && allow(p) && p.fam !== "torcida");
  const bottoms = lockB ? [lockB] : pieces.filter((p) => isBottom(p) && allow(p));
  const shoes = lockS ? [lockS] : pieces.filter((p) => isShoe(p) && allow(p));

  const availLayers = pieces.filter((p) => isLayer(p) && allow(p));
  const layers: (Piece | null)[] = lockL
    ? [lockL]
    : includeLayerOption
      ? [null, ...availLayers]
      : [null];

  const pool: OutfitRec[] = [];

  for (const t of tops) {
    for (const layer of layers) {
      if (layer && layer.id === t.id) continue;
      for (const b of bottoms) {
        if (!evalTB(t, b).ok) continue;
        if (layer && !evalLayer(t, layer, b).ok) continue;
        for (const s of shoes) {
          if (!evalShoe(t, b, s, layer).ok) continue;
          const ev = evaluateOutfit(t, b, s, layer);
          if (!ev.ok) continue;

          let rank = ev.score;
          if (!t.in_laundry) rank += 4;
          if (!b.in_laundry) rank += 3;
          if (layer && !layer.in_laundry) rank += 3;
          if (t.is_favorite) rank += 5;
          if (b.is_favorite) rank += 4;
          if (layer?.is_favorite) rank += 4;
          if (t.decisao === "Manter") rank += 3;
          if (b.decisao === "Manter") rank += 3;
          // Prefer trousers over bermudas as the #1 auto-suggestion for long-sleeve button shirts (bermudas still appear as casual variants)
          if (!lockB && (t.cat === "Camisa ML" || t.cat === "Camisa social") && !isBermuda(b)) {
            rank += 6;
          }
          // Keep clean layerless slightly ahead as primary default when layer wasn't locked
          if (!lockL && layer) rank -= 2;

          pool.push({
            t,
            layer,
            b,
            s,
            ev,
            rank,
            tip: ev.layerTip || ev.notes[0] || "",
            title: generateOutfitTitle(t, b, layer),
          });
        }
      }
    }
  }

  // Fallback if cleanOnly/hideReview yielded 0 results for a tricky locked piece
  if (pool.length === 0 && (cleanOnly || hideReview)) {
    return suggestLooksForSelection(
      pieces,
      locks,
      { cleanOnly: false, hideReview: false, includeLayerOption },
      count
    );
  }

  pool.sort((a, b) => (b.rank ?? 0) - (a.rank ?? 0));
  if (pool.length === 0) return [];

  const picked: OutfitRec[] = [];
  const keyOf = (r: OutfitRec) => `${r.t.id}|${r.layer?.id || ""}|${r.b.id}|${r.s.id}`;
  const usedKeys = new Set<string>();
  const usedTops = new Set<string>();
  const usedBottoms = new Set<string>();
  const usedShoes = new Set<string>();

  const takeFirst = (pred: (r: OutfitRec) => boolean): OutfitRec | null => {
    for (const cand of pool) {
      if (usedKeys.has(keyOf(cand))) continue;
      if (pred(cand)) return cand;
    }
    return null;
  };

  for (let i = 0; i < count; i++) {
    const wantLayerCard = !lockL && includeLayerOption && i === count - 1 && !picked.some((x) => Boolean(x.layer));
    const wantNoLayerFirst = !lockL && i === 0;
    const firstForm = picked[0] ? outfitFormalityScore(picked[0]) : null;

    const tiers: Array<(r: OutfitRec) => boolean> = [
      // Tier 1: Targeted editorial variety
      (r) => {
        if (wantNoLayerFirst && r.layer) return false;
        if (wantLayerCard && !r.layer) return false;
        if (!wantLayerCard && !lockL && i > 0 && r.layer) return false;
        if (!lockT && usedTops.has(r.t.id)) return false;
        if (!lockB && usedBottoms.has(r.b.id)) return false;
        if (!lockS && usedShoes.has(r.s.id)) return false;
        if (i === 1 && firstForm !== null && Math.abs(outfitFormalityScore(r) - firstForm) < 0.3) return false;
        return true;
      },
      // Tier 2: Vary at least the most visible unlocked slots (shoe/bottom/top)
      (r) => {
        if (wantNoLayerFirst && r.layer) return false;
        if (wantLayerCard && !r.layer) return false;
        if (!lockS && usedShoes.has(r.s.id)) return false;
        if (!lockB && !lockT && usedTops.has(r.t.id) && usedBottoms.has(r.b.id)) return false;
        if (lockT && !lockB && usedBottoms.has(r.b.id)) return false;
        if (lockB && !lockT && usedTops.has(r.t.id)) return false;
        return true;
      },
      // Tier 3: Keep layer preference + fresh shoe or fresh top/bottom
      (r) => {
        if (wantLayerCard && !r.layer) return false;
        if (!lockS && usedShoes.has(r.s.id)) return false;
        return true;
      },
      // Tier 4: Any distinct non-duplicate combo
      () => true,
    ];

    let chosen: OutfitRec | null = null;
    for (const pred of tiers) {
      chosen = takeFirst(pred);
      if (chosen) break;
    }
    if (!chosen) break;

    picked.push(chosen);
    usedKeys.add(keyOf(chosen));
    usedTops.add(chosen.t.id);
    usedBottoms.add(chosen.b.id);
    usedShoes.add(chosen.s.id);
  }

  // Assign crisp comparative vibe labels across the picked suggestions
  const forms = picked.map((r) => outfitFormalityScore(r));
  const maxF = Math.max(...forms);
  const minF = Math.min(...forms);

  return picked.map((r, idx) => {
    const f = forms[idx];
    let vibeLabel = formalityRegisterLabel(f);
    if (r.layer && !lockL) {
      vibeLabel = `c/ ${r.layer.id}`;
    } else if (maxF - minF >= 0.35) {
      if (f === maxF) vibeLabel = "Mais arrumado";
      else if (f === minF) vibeLabel = "Mais casual";
    } else if (hasHighContrastPair(r.layer || r.t, r.b)) {
      vibeLabel = "Alto contraste";
    }
    return { ...r, vibeLabel };
  });
}

export function autoCompleteFromSelection(
  pieces: Piece[],
  locks: BuilderSelectionLocks,
  opts: { cleanOnly?: boolean; hideReview?: boolean } = {}
): OutfitRec | null {
  const list = suggestLooksForSelection(
    pieces,
    locks,
    { ...opts, includeLayerOption: Boolean(locks.L) },
    1
  );
  return list[0] || null;
}
