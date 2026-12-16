import type { Look, Piece, UserState, WearEntry } from "./types";

function escapeCsv(val: unknown): string {
  const s = String(val ?? "");
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function downloadText(filename: string, content: string, mime = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

export function exportCatalogCsv(pieces: Piece[]) {
  const clothes = pieces.filter((p) => !/^[SA]/.test(p.id));
  const headers = [
    "id", "peca", "categoria", "cor", "familia_cor", "padrao",
    "formalidade_1a5", "estacao", "decisao", "obs",
  ];
  const rows = clothes.map((p) =>
    [p.id, p.name, p.cat, p.color, p.fam, p.pat, p.form, p.est, p.decisao, p.obs || p.personal_note]
      .map(escapeCsv)
      .join(",")
  );
  downloadText("catalogo.csv", "\uFEFF" + [headers.join(","), ...rows].join("\r\n") + "\r\n");
}

export function exportShoesCsv(pieces: Piece[]) {
  const shoes = pieces.filter((p) => /^S/.test(p.id));
  const headers = ["id", "calcado", "tipo", "cor", "formalidade_1a5", "estado", "melhor_uso", "decisao", "obs"];
  const rows = shoes.map((p) =>
    [p.id, p.name, p.subcat, p.color, p.form, p.estado, p.melhor_uso, p.decisao, p.obs || p.personal_note]
      .map(escapeCsv)
      .join(",")
  );
  downloadText("calcados.csv", "\uFEFF" + [headers.join(","), ...rows].join("\r\n") + "\r\n");
}

export function exportFullJsonBackup(
  pieces: Piece[],
  looks: Look[],
  history: WearEntry[],
  userState: UserState
) {
  const payload = {
    exported_at: new Date().toISOString(),
    pecas: pieces,
    looks,
    wear_history: history,
    user_state: userState,
  };
  downloadText(
    `armario-backup-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(payload, null, 2),
    "application/json;charset=utf-8"
  );
}
