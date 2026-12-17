export type Decision = "Manter" | "Revisar" | "Doar";
export type Season = "calor" | "ano todo" | "frio";
export type FitMode = "auto" | "cover" | "contain";
export type VideoFlag = "auto" | "moire" | "top";

export type ContextKey =
  | "consultorio"
  | "uti"
  | "video"
  | "dia"
  | "noite"
  | "fimdesemana";

export type WeatherBand = "calor" | "ameno" | "frio";

export type TabKey =
  | "hoje"
  | "montar"
  | "semana"
  | "cesto"
  | "acervo"
  | "compras";

export interface Piece {
  user_id?: string;
  id: string;
  cat: string;
  subcat: string;
  name: string;
  color: string;
  fam: string;
  pat: string;
  form: number;
  est: Season | string;
  decisao: Decision | string;
  estado: string;
  melhor_uso: string;
  obs: string;
  hex: string;
  photo_path: string | null;
  photo_version: number;
  fit_mode: FitMode;
  video_flag: VideoFlag;
  can_layer: boolean;
  personal_note: string;
  is_favorite: boolean;
  in_laundry: boolean;
  wear_count: number;
  updated_at?: string;
  slot?: "T" | "L" | "B" | "S";
}

export interface Look {
  id?: number;
  user_id?: string;
  titulo?: string;
  contexto: string;
  cima: string;
  baixo: string;
  camada: string;
  calcado: string;
  motivo: string;
}

export interface WearEntry {
  id: string;
  user_id?: string;
  worn_at: string;
  ctx: string;
  top_id: string | null;
  layer_id: string | null;
  bottom_id: string | null;
  shoe_id: string | null;
}

export interface SavedFavoriteLook {
  T: string;
  L: string | null;
  B: string;
  S: string;
}

export interface WeekDayConfig {
  day: string;
  ctx: ContextKey;
  weather: WeatherBand;
  rain?: boolean;
}

export interface UserState {
  user_id?: string;
  theme: "light" | "dark";
  favorites: SavedFavoriteLook[];
  week_config: WeekDayConfig[];
  triage_done: Record<string, boolean>;
  bought: Record<string, boolean>;
  pack_checked: Record<string, boolean>;
  wear_since_wash: Record<string, number>;
}

export interface OutfitEvaluation {
  ok: boolean;
  status: "ok" | "warn" | "bad";
  headline: string;
  score: number;
  issues: string[];
  warnings: string[];
  notes: string[];
  belt: { id: string | null; label: string };
  videoSafe: boolean;
  layerTip: string;
}

export interface OutfitRec {
  t: Piece;
  layer: Piece | null;
  b: Piece;
  s: Piece;
  ev: OutfitEvaluation;
  rank?: number;
  tip: string;
  title: string;
}

export interface ForecastDay {
  dateStr: string;
  min: number;
  max: number;
  rainP: number;
  weather: WeatherBand;
  rain: boolean;
}

export interface ColorPreset {
  color: string;
  label: string;
  fam: string;
  hex: string;
}

export const COLOR_PRESETS: ColorPreset[] = [
  { color: "preto", label: "Preto", fam: "neutro escuro", hex: "#1b1b1b" },
  { color: "marinho", label: "Marinho", fam: "neutro escuro", hex: "#1f2a44" },
  { color: "chumbo", label: "Chumbo", fam: "neutro escuro", hex: "#454545" },
  { color: "branco", label: "Branco", fam: "neutro claro", hex: "#f7f7f5" },
  { color: "off-white", label: "Off-white", fam: "neutro claro", hex: "#efe9dc" },
  { color: "cru", label: "Cru", fam: "neutro claro", hex: "#e6dcc6" },
  { color: "bege", label: "Bege / Areia", fam: "neutro claro", hex: "#d9c4a5" },
  { color: "cinza", label: "Cinza", fam: "neutro médio", hex: "#8d8f92" },
  { color: "cinza-claro", label: "Cinza-claro", fam: "neutro claro", hex: "#c8c8c6" },
  { color: "jeans escuro", label: "Jeans escuro", fam: "jeans", hex: "#22324f" },
  { color: "jeans médio", label: "Jeans médio", fam: "jeans", hex: "#43618e" },
  { color: "jeans claro", label: "Jeans claro", fam: "jeans", hex: "#a8c0d8" },
  { color: "azul-claro", label: "Azul-claro", fam: "azul", hex: "#a9c8e8" },
  { color: "azul royal", label: "Azul royal", fam: "azul", hex: "#2b4aa8" },
  { color: "oliva", label: "Oliva", fam: "verde", hex: "#8a8a55" },
  { color: "sálvia", label: "Sálvia", fam: "verde", hex: "#9bab8f" },
  { color: "verde", label: "Verde", fam: "verde", hex: "#1f7a3d" },
  { color: "caramelo", label: "Caramelo", fam: "terroso", hex: "#b5743a" },
  { color: "cáqui", label: "Cáqui", fam: "terroso", hex: "#c4a882" },
  { color: "ferrugem", label: "Ferrugem", fam: "terroso", hex: "#c8553a" },
  { color: "vinho", label: "Vinho / Bordô", fam: "terroso", hex: "#7a1c2e" },
  { color: "coral", label: "Coral", fam: "quente vivo", hex: "#e5604f" },
  { color: "laranja", label: "Laranja", fam: "quente vivo", hex: "#f07a1e" },
  { color: "rosa-claro", label: "Rosa-claro", fam: "pastel", hex: "#ecb7bd" },
  { color: "lilás", label: "Lilás", fam: "pastel", hex: "#cbbde6" },
  { color: "prata-champanhe", label: "Prata", fam: "neutro médio", hex: "#c7c3b8" },
];

export const CATEGORIES = [
  "Camiseta",
  "Camisa MC",
  "Camisa ML",
  "Camisa social",
  "Moletom/Tricô",
  "3ª Camada",
  "Calça",
  "Bermuda",
  "Torcida",
  "Calçado",
  "Acessório",
];

export const PATTERNS = [
  "liso",
  "textura",
  "detalhe pequeno",
  "listrado",
  "xadrez",
  "bicolor",
  "estampa média",
  "estampa texto",
  "estampa grande",
];

export const CONTEXT_LABELS: Record<ContextKey, string> = {
  consultorio: "Consultório",
  uti: "Plantão / Hospital",
  video: "Vídeo",
  dia: "Dia a dia",
  noite: "Noite",
  fimdesemana: "Fim de semana",
};

export const CONTEXT_HINTS: Record<ContextKey, string> = {
  consultorio: "Formalidade >= 3, sem estampa, cinto A01",
  uti: "Casual confortável para plantão ou trajeto hospitalar",
  video: "Sem listras finas nem moiré",
  dia: "Versátil e equilibrado",
  noite: "Tons noturnos e alto contraste",
  fimdesemana: "Inclui bermudas e camisas de jogo",
};

export const DEFAULT_WEEK: WeekDayConfig[] = [
  { day: "Segunda", ctx: "consultorio", weather: "ameno", rain: false },
  { day: "Terça", ctx: "uti", weather: "ameno", rain: false },
  { day: "Quarta", ctx: "consultorio", weather: "ameno", rain: false },
  { day: "Quinta", ctx: "video", weather: "ameno", rain: false },
  { day: "Sexta", ctx: "noite", weather: "ameno", rain: false },
  { day: "Sábado", ctx: "dia", weather: "calor", rain: false },
  { day: "Domingo", ctx: "fimdesemana", weather: "calor", rain: false },
];

export interface GapItem {
  id: string;
  prioridade: number;
  titulo: string;
  categoria: string;
  motivo: string;
  sim: Piece | null;
  prefix?: "C" | "M" | "P" | "B" | "S" | "A";
}

export const LACUNAS: GapItem[] = [
  {
    id: "BUY01",
    prioridade: 1,
    titulo: "Jaqueta Trucker / Bomber (oliva ou marinho)",
    categoria: "3ª Camada",
    motivo: "Lacuna nº 1: o acervo ainda não tem jaquetas estruturadas. Eleva camisetas básicas e protege do vento de Pelotas.",
    prefix: "M",
    sim: {
      id: "SIM_JAQ", cat: "3ª Camada", subcat: "Jaqueta", name: "Jaqueta bomber/trucker oliva ou marinho",
      color: "marinho", fam: "neutro escuro", pat: "liso", form: 3, est: "frio", decisao: "Manter",
      estado: "Novo", melhor_uso: "Dia a dia e noite", obs: "", hex: "#28362c",
      photo_path: null, photo_version: 1, fit_mode: "auto", video_flag: "auto", can_layer: true,
      personal_note: "", is_favorite: false, in_laundry: false, wear_count: 0, slot: "L",
    },
  },
  {
    id: "BUY02",
    prioridade: 2,
    titulo: "Loafer ou Desert Boot Caramelo + Cinto Marrom",
    categoria: "Calçado + Cinto",
    motivo: "Nenhum calçado marrom/caramelo no acervo. Casa diretamente com peças terrosas (C02, C19, C44, C45) e sarja branca.",
    prefix: "S",
    sim: {
      id: "SIM_LOAFER", cat: "Calçado", subcat: "Loafer", name: "Loafer / Desert boot caramelo",
      color: "caramelo", fam: "terroso", pat: "liso", form: 4, est: "ano todo", decisao: "Manter",
      estado: "Novo", melhor_uso: "Consultório e noite", obs: "", hex: "#9b5e2e",
      photo_path: null, photo_version: 1, fit_mode: "contain", video_flag: "auto", can_layer: false,
      personal_note: "", is_favorite: false, in_laundry: false, wear_count: 0, slot: "S",
    },
  },
  {
    id: "BUY03",
    prioridade: 3,
    titulo: "Calça Chino Cáqui / Areia",
    categoria: "Calça",
    motivo: "Você tem 4 jeans escuros muito parecidos (P02, P06, P08, P11). Um chino cáqui/areia abre dezenas de looks com marinho, oliva, vinho e preto.",
    prefix: "P",
    sim: {
      id: "SIM_CHINO_CAQUI", cat: "Calça", subcat: "Chino", name: "Calça chino cáqui/areia",
      color: "cáqui", fam: "terroso", pat: "liso", form: 4, est: "ano todo", decisao: "Manter",
      estado: "Novo", melhor_uso: "Consultório e dia a dia", obs: "", hex: "#c4a882",
      photo_path: null, photo_version: 1, fit_mode: "auto", video_flag: "auto", can_layer: false,
      personal_note: "", is_favorite: false, in_laundry: false, wear_count: 0, slot: "B",
    },
  },
  {
    id: "BUY04",
    prioridade: 4,
    titulo: "Calça Chino Verde-Oliva",
    categoria: "Calça",
    motivo: "Alternativa elegante ao jeans para consultório e noite; combina com camisas brancas, off-white, cinza e azul-claro.",
    prefix: "P",
    sim: {
      id: "SIM_CHINO_OLIVA", cat: "Calça", subcat: "Chino", name: "Calça chino verde-oliva",
      color: "oliva", fam: "verde", pat: "liso", form: 4, est: "ano todo", decisao: "Manter",
      estado: "Novo", melhor_uso: "Consultório e noite", obs: "", hex: "#4e5b43",
      photo_path: null, photo_version: 1, fit_mode: "auto", video_flag: "auto", can_layer: false,
      personal_note: "", is_favorite: false, in_laundry: false, wear_count: 0, slot: "B",
    },
  },
  {
    id: "BUY05",
    prioridade: 5,
    titulo: "Camiseta Lisa Branca (boa gramatura)",
    categoria: "Camiseta",
    motivo: "Todas as camisetas brancas hoje têm estampa grande (C06, C39). Uma branca lisa encorpada funciona sob camisas abertas e tricôs.",
    prefix: "C",
    sim: {
      id: "SIM_TEE_BRANCA", cat: "Camiseta", subcat: "Lisa", name: "Camiseta lisa branca (algodão encorpado)",
      color: "branco", fam: "neutro claro", pat: "liso", form: 2, est: "ano todo", decisao: "Manter",
      estado: "Novo", melhor_uso: "Base universal", obs: "", hex: "#f7f7f5",
      photo_path: null, photo_version: 1, fit_mode: "auto", video_flag: "auto", can_layer: false,
      personal_note: "", is_favorite: false, in_laundry: false, wear_count: 0, slot: "T",
    },
  },
  {
    id: "BUY06",
    prioridade: 6,
    titulo: "Camiseta Lisa Preta (boa gramatura)",
    categoria: "Camiseta",
    motivo: "As pretas atuais são estampadas (C03, C08, C11, C49). Uma preta lisa valoriza seu alto contraste, serve para vídeo e noite.",
    prefix: "C",
    sim: {
      id: "SIM_TEE_PRETA", cat: "Camiseta", subcat: "Lisa", name: "Camiseta lisa preta (algodão encorpado)",
      color: "preto", fam: "neutro escuro", pat: "liso", form: 2, est: "ano todo", decisao: "Manter",
      estado: "Novo", melhor_uso: "Vídeo, noite e base", obs: "", hex: "#181818",
      photo_path: null, photo_version: 1, fit_mode: "auto", video_flag: "top", can_layer: false,
      personal_note: "", is_favorite: false, in_laundry: false, wear_count: 0, slot: "T",
    },
  },
  {
    id: "BUY07",
    prioridade: 7,
    titulo: "Casaco de Lã Cinza ou Marinho (Inverno Pelotas)",
    categoria: "3ª Camada",
    motivo: "Para o frio úmido de Pelotas sobre camisas sociais e tricôs (M04, M05, M08, M09).",
    prefix: "M",
    sim: {
      id: "SIM_CASACO", cat: "3ª Camada", subcat: "Casaco", name: "Casaco de lã cinza ou marinho",
      color: "marinho", fam: "neutro escuro", pat: "liso", form: 4, est: "frio", decisao: "Manter",
      estado: "Novo", melhor_uso: "Inverno e consultório", obs: "", hex: "#222c42",
      photo_path: null, photo_version: 1, fit_mode: "auto", video_flag: "auto", can_layer: true,
      personal_note: "", is_favorite: false, in_laundry: false, wear_count: 0, slot: "L",
    },
  },
  {
    id: "BUY08",
    prioridade: 8,
    titulo: "Relógio Prata / Aço (38–40 mm, mostrador limpo)",
    categoria: "Acessório",
    motivo: "Fecha os looks de consultório e noite; metal prateado conversa direto com o óculos A05 e a fivela A01.",
    prefix: "A",
    sim: null,
  },
];
