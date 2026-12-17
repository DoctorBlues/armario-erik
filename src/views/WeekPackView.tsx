import { useMemo, useState } from "react";
import {
  Briefcase,
  CalendarDays,
  Check,
  CloudRain,
  Copy,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  Stethoscope,
} from "lucide-react";
import { generatePackingList, generateWeekPlan, recommendDaily } from "../lib/engine";
import {
  CONTEXT_LABELS,
  DEFAULT_WEEK,
  type ContextKey,
  type ForecastDay,
  type OutfitRec,
  type Piece,
  type WeatherBand,
  type WeekDayConfig,
} from "../lib/types";

interface WeekPackViewProps {
  pieces: Piece[];
  photoUrls: Record<string, string>;
  weekConfig: WeekDayConfig[];
  packChecked: Record<string, boolean>;
  forecastDaily: ForecastDay[];
  onUpdateWeekConfig: (next: WeekDayConfig[]) => void;
  onUpdatePackChecked: (next: Record<string, boolean>) => void;
  onMarkWorn: (rec: OutfitRec, ctxLabel: string) => void;
  onEditInBuilder: (rec: OutfitRec) => void;
  onOpenCard: (rec: OutfitRec, subtitle: string, kicker: string) => void;
  onInspectPiece: (id: string) => void;
  onNotify: (msg: string) => void;
}

export function WeekPackView({
  pieces,
  photoUrls,
  weekConfig,
  packChecked,
  forecastDaily,
  onUpdateWeekConfig,
  onUpdatePackChecked,
  onMarkWorn,
  onEditInBuilder,
  onOpenCard,
  onInspectPiece,
  onNotify,
}: WeekPackViewProps) {
  const [subtab, setSubtab] = useState<"week" | "pack">("week");
  const [weekSeed, setWeekSeed] = useState(0);
  const [dayOverrides, setDayOverrides] = useState<Record<number, OutfitRec>>({});

  // Packing state
  const [days, setDays] = useState(4);
  const [climate, setClimate] = useState<WeatherBand>("calor");
  const [tripType, setTripType] = useState<"misto" | "congresso" | "lazer">("misto");

  const activeConfig = weekConfig.length === 7 ? weekConfig : DEFAULT_WEEK;

  const weekPlan = useMemo(() => {
    const base = generateWeekPlan(pieces, activeConfig, {
      cleanOnly: false,
      hideReview: true,
      seedOffset: weekSeed,
    });
    return base.map((item, idx) => ({
      ...item,
      look: dayOverrides[idx] || item.look,
    }));
  }, [pieces, activeConfig, weekSeed, dayOverrides]);

  const capsuleStats = useMemo(() => {
    const tops = new Set<string>();
    const bottoms = new Set<string>();
    const shoes = new Set<string>();
    weekPlan.forEach((d) => {
      if (!d.look) return;
      tops.add(d.look.t.id);
      bottoms.add(d.look.b.id);
      shoes.add(d.look.s.id);
    });
    return { tops: tops.size, bottoms: bottoms.size, shoes: shoes.size };
  }, [weekPlan]);

  const packResult = useMemo(
    () => generatePackingList(pieces, { days, climate, tripType }),
    [pieces, days, climate, tripType]
  );

  const tripKey = `${days}-${climate}-${tripType}`;

  function applyForecast() {
    if (!forecastDaily.length) {
      onNotify("Sem previsão online — ajuste o clima manualmente.");
      return;
    }
    const wdNames = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
    const next = activeConfig.map((cfg, i) => {
      const f = forecastDaily[i];
      if (!f) return cfg;
      const d = new Date(f.dateStr + "T12:00:00");
      return {
        ...cfg,
        day: `${wdNames[d.getDay()]} (${f.min}°/${f.max}°)`,
        weather: f.weather,
        rain: f.rain,
      };
    });
    setDayOverrides({});
    onUpdateWeekConfig(next);
    onNotify("Previsão real de 7 dias de Pelotas aplicada!");
  }

  function rerollDay(idx: number) {
    const d = activeConfig[idx];
    const usedOther = weekPlan
      .filter((_, i) => i !== idx && weekPlan[i].look)
      .map((x) => x.look!.t.id);
    const alt = recommendDaily(
      pieces,
      {
        ctx: d.ctx,
        weather: d.weather,
        rain: Boolean(d.rain),
        cleanOnly: false,
        hideReview: true,
        recentIds: usedOther,
        seedOffset: weekSeed + idx + Math.floor(Math.random() * 40),
      },
      3
    );
    const curId = weekPlan[idx].look?.t.id;
    const picked = alt.find((c) => c.t.id !== curId) || alt[0];
    if (picked) {
      setDayOverrides((prev) => ({ ...prev, [idx]: picked }));
    }
  }

  function copyPackingList() {
    const lines = [
      `Mala Cápsula (${days} dias · ${climate.toUpperCase()}) — ${packResult.totalItems} peças:`,
      "",
      "PARTES DE CIMA:",
      ...packResult.tops.map((p) => `- [${p.id}] ${p.name}`),
      ...(packResult.layers.length
        ? ["", "2ª CAMADA:", ...packResult.layers.map((p) => `- [${p.id}] ${p.name}`)]
        : []),
      "",
      "PARTES DE BAIXO:",
      ...packResult.bottoms.map((p) => `- [${p.id}] ${p.name}`),
      "",
      "CALÇADOS:",
      ...packResult.shoes.map((p) => `- [${p.id}] ${p.name}`),
      "",
      "ACESSÓRIOS:",
      ...packResult.accessories.map((p) => `- [${p.id}] ${p.name}`),
    ];
    navigator.clipboard.writeText(lines.join("\n"));
    onNotify("Checklist copiado para a área de transferência!");
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-serif text-2xl sm:text-3xl font-semibold">Semana &amp; Mala</h2>
        <p className="text-xs sm:text-sm text-[var(--ink-2)]">
          Planeje os 7 dias sem repetir camisas ou monte uma mala cápsula enxuta para viagens.
        </p>
      </div>

      <div className="relative z-10 inline-flex bg-[var(--surface-2)] p-1 rounded-xl gap-1">
          <button
            type="button"
            onClick={() => setSubtab("week")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              subtab === "week"
                ? "bg-[var(--surface-1)] text-[var(--ink)] shadow-xs"
                : "text-[var(--ink-2)]"
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            <span>Semana (Seg–Dom)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubtab("pack")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              subtab === "pack"
                ? "bg-[var(--surface-1)] text-[var(--ink)] shadow-xs"
                : "text-[var(--ink-2)]"
            }`}
          >
            <Briefcase className="w-3.5 h-3.5 pointer-events-none" />
            <span className="pointer-events-none">Mala de Viagem</span>
          </button>
      </div>

      {subtab === "week" ? (
        <>
          <div className="studio-card p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-full bg-[var(--surface-2)] font-semibold tabular-nums">
                7 dias · {capsuleStats.tops} tops · {capsuleStats.bottoms} calças · {capsuleStats.shoes} calçados
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={applyForecast}
                className="h-9 px-3 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CloudRain className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Clima 7 dias (Pelotas)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDayOverrides({});
                  onUpdateWeekConfig(DEFAULT_WEEK);
                  onNotify("Rotina padrão restaurada!");
                }}
                className="h-9 px-3 rounded-xl bg-[var(--surface-2)] hover:bg-[var(--surface-3)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Stethoscope className="w-3.5 h-3.5" />
                <span>Rotina padrão</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDayOverrides({});
                  setWeekSeed((s) => s + 1);
                  onNotify("Semana gerada sem repetir camisas!");
                }}
                className="h-9 px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Gerar semana</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {weekPlan.map((d, idx) => {
              const look = d.look;
              const pcs = look ? [look.t, look.layer, look.b, look.s].filter(Boolean) as Piece[] : [];
              return (
                <div key={idx} className="studio-card p-3.5 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-serif text-base font-semibold truncate">{d.day}</h3>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const next = activeConfig.map((c, i) =>
                            i === idx ? { ...c, rain: !c.rain } : c
                          );
                          setDayOverrides((p) => {
                            const copy = { ...p };
                            delete copy[idx];
                            return copy;
                          });
                          onUpdateWeekConfig(next);
                        }}
                        title="Alternar chuva"
                        aria-label={`Alternar chuva para ${d.day}`}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                          d.rain
                            ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                            : "bg-[var(--surface-2)] text-[var(--ink-2)]"
                        }`}
                      >
                        <CloudRain className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rerollDay(idx)}
                        title="Trocar look deste dia"
                        aria-label={`Trocar look de ${d.day}`}
                        className="w-7 h-7 rounded-lg bg-[var(--surface-2)] text-[var(--ink-2)] hover:text-[var(--ink)] flex items-center justify-center cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={d.ctx}
                      onChange={(e) => {
                        const next = activeConfig.map((c, i) =>
                          i === idx ? { ...c, ctx: e.target.value as ContextKey } : c
                        );
                        setDayOverrides((p) => {
                          const copy = { ...p };
                          delete copy[idx];
                          return copy;
                        });
                        onUpdateWeekConfig(next);
                      }}
                      className="h-8 px-2 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] text-xs font-medium truncate"
                    >
                      {Object.entries(CONTEXT_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <select
                      value={d.weather}
                      onChange={(e) => {
                        const next = activeConfig.map((c, i) =>
                          i === idx ? { ...c, weather: e.target.value as WeatherBand } : c
                        );
                        setDayOverrides((p) => {
                          const copy = { ...p };
                          delete copy[idx];
                          return copy;
                        });
                        onUpdateWeekConfig(next);
                      }}
                      className="h-8 px-2 rounded-lg bg-[var(--surface-2)] border border-[var(--line)] text-xs font-medium"
                    >
                      <option value="calor">Calor</option>
                      <option value="ameno">Ameno</option>
                      <option value="frio">Frio</option>
                    </select>
                  </div>

                  {look ? (
                    <>
                      <div className={`grid gap-1.5 ${pcs.length === 4 ? "grid-cols-4" : "grid-cols-3"}`}>
                        {pcs.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => onInspectPiece(p.id)}
                            className="aspect-[3/4] rounded-lg overflow-hidden studio-mat cursor-pointer"
                            title={`${p.id} · ${p.name}`}
                          >
                            {photoUrls[p.id] ? (
                              <img
                                src={photoUrls[p.id]}
                                alt={p.id}
                                className="w-full h-full object-contain p-1 cutout-img"
                              />
                            ) : (
                              <div className="w-full h-full" style={{ backgroundColor: p.hex }} />
                            )}
                          </button>
                        ))}
                      </div>
                      <p className="text-xs text-[var(--ink-2)] truncate">
                        <strong className="font-mono text-[var(--ink)]">
                          {pcs.map((p) => p.id).join(" + ")}
                        </strong>{" "}
                        · {look.t.name}
                      </p>
                      <div className="flex gap-1.5 mt-auto">
                        <button
                          type="button"
                          onClick={() => onMarkWorn(look, `${d.day} · ${CONTEXT_LABELS[d.ctx]}`)}
                          className="flex-1 h-8 rounded-lg bg-[var(--accent)] text-[var(--accent-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Usei</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditInBuilder(look)}
                          className="h-8 px-2.5 rounded-lg bg-[var(--surface-2)] text-xs font-semibold cursor-pointer"
                          title="Abrir no Montador"
                          aria-label={`Abrir look de ${d.day} no Montador`}
                        >
                          <Layers className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenCard(
                              look,
                              `${d.weather.toUpperCase()} — ${look.t.name}`,
                              `SEMANA / ${d.day}`
                            )
                          }
                          className="h-8 px-2.5 rounded-lg bg-[var(--surface-2)] text-xs font-semibold cursor-pointer"
                          title="Salvar card"
                          aria-label={`Salvar card de ${d.day}`}
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="p-4 text-center text-xs text-[var(--ink-2)] bg-[var(--surface-2)] rounded-xl">
                      Sem opção para este filtro
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <div className="studio-card p-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              {[
                { label: "Goiânia (4 dias · Calor)", d: 4, c: "calor" as const, t: "misto" as const },
                { label: "Congresso (3 dias · Ameno)", d: 3, c: "ameno" as const, t: "congresso" as const },
                { label: "Serra RS (4 dias · Frio)", d: 4, c: "frio" as const, t: "lazer" as const },
              ].map((pr) => {
                const active = days === pr.d && climate === pr.c && tripType === pr.t;
                return (
                  <button
                    key={pr.label}
                    type="button"
                    onClick={() => {
                      setDays(pr.d);
                      setClimate(pr.c);
                      setTripType(pr.t);
                    }}
                    className={`h-8 px-3 rounded-full text-xs font-semibold cursor-pointer ${
                      active
                        ? "bg-[var(--accent)] text-[var(--accent-ink)]"
                        : "bg-[var(--surface-2)] text-[var(--ink-2)]"
                    }`}
                  >
                    {pr.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="text-xs font-semibold">
                Dias de viagem
                <select
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value))}
                  className="mt-1 w-full h-9 px-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs"
                >
                  {[2, 3, 4, 5, 7].map((n) => (
                    <option key={n} value={n}>
                      {n} dias
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold">
                Clima no destino
                <select
                  value={climate}
                  onChange={(e) => setClimate(e.target.value as WeatherBand)}
                  className="mt-1 w-full h-9 px-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs"
                >
                  <option value="calor">Calor</option>
                  <option value="ameno">Ameno / Meia-estação</option>
                  <option value="frio">Frio</option>
                </select>
              </label>
              <label className="text-xs font-semibold">
                Estilo
                <select
                  value={tripType}
                  onChange={(e) => setTripType(e.target.value as typeof tripType)}
                  className="mt-1 w-full h-9 px-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--line)] text-xs"
                >
                  <option value="misto">Misto (casual + noite + arrumado)</option>
                  <option value="congresso">Congresso / Trabalho</option>
                  <option value="lazer">Lazer / Família</option>
                </select>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.2fr] gap-4">
            <div className="studio-card p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                    Checklist da Mala
                  </p>
                  <h3 className="font-serif text-xl font-semibold tabular-nums">
                    {packResult.totalItems} peças · {packResult.totalCombos} combinações
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={copyPackingList}
                  className="h-8 px-3 rounded-xl bg-[var(--surface-2)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar</span>
                </button>
              </div>

              {[
                { title: "Partes de cima", list: packResult.tops },
                { title: "2ª Camada / Frio", list: packResult.layers },
                { title: "Partes de baixo", list: packResult.bottoms },
                { title: "Calçados", list: packResult.shoes },
                { title: "Acessórios", list: packResult.accessories },
              ]
                .filter((g) => g.list.length > 0)
                .map((g) => (
                  <div key={g.title} className="space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                      {g.title} ({g.list.length})
                    </p>
                    {g.list.map((p) => {
                      const key = `${tripKey}:${p.id}`;
                      const checked = Boolean(packChecked[key]);
                      return (
                        <label
                          key={p.id}
                          className={`flex items-center gap-2.5 p-2 rounded-xl bg-[var(--surface-2)] cursor-pointer transition ${
                            checked ? "opacity-55 line-through" : ""
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              onUpdatePackChecked({ ...packChecked, [key]: e.target.checked })
                            }
                            className="w-4 h-4 accent-[var(--accent)]"
                          />
                          {photoUrls[p.id] && (
                            <img
                              src={photoUrls[p.id]}
                              alt={p.id}
                              className="w-8 h-10 object-contain p-0.5 studio-mat rounded-md shrink-0"
                            />
                          )}
                          <span className="text-xs">
                            <strong className="font-mono">{p.id}</strong> · {p.name}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                ))}
            </div>

            <div className="studio-card p-4 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-2)]">
                Looks prontos usando só esta mala
              </p>
              {packResult.dayLooks.map((dl) => {
                const pcs = [dl.t, dl.layer, dl.b, dl.s].filter(Boolean) as Piece[];
                return (
                  <div key={dl.dayNum} className="p-3 rounded-xl bg-[var(--surface-2)] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <strong>
                        Dia {dl.dayNum} · {CONTEXT_LABELS[dl.ctx]}
                      </strong>
                      <span className="font-mono font-semibold text-[var(--ok)]">
                        {pcs.map((x) => x.id).join(" + ")}
                      </span>
                    </div>
                    <div className={`grid gap-1.5 ${pcs.length === 4 ? "grid-cols-4" : "grid-cols-3"}`}>
                      {pcs.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onInspectPiece(p.id)}
                          className="aspect-[3/4] rounded-lg overflow-hidden studio-mat cursor-pointer"
                        >
                          {photoUrls[p.id] && (
                            <img
                              src={photoUrls[p.id]}
                              alt={p.id}
                              className="w-full h-full object-contain p-1 cutout-img"
                            />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
