import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "./supabase";

export interface SimpleLookIds {
  T: string;
  L: string | null;
  B: string;
  S: string;
}

export type TvCastPayload =
  | {
      version: 1;
      kind: "look";
      sentAt: number;
      source: "hoje" | "montador" | "lookbook";
      title?: string;
      kicker?: string;
      subtitle?: string;
      contexto?: string;
      look: SimpleLookIds;
    }
  | {
      version: 1;
      kind: "ab";
      sentAt: number;
      source: "montador";
      lookA: SimpleLookIds;
      lookB: SimpleLookIds;
    }
  | {
      version: 1;
      kind: "clear";
      sentAt: number;
    };

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

let activeChannelUid: string | null = null;
let activeChannel: RealtimeChannel | null = null;
let channelReadyPromise: Promise<RealtimeChannel | null> | null = null;

function ensureCastChannel(uid: string): Promise<RealtimeChannel | null> {
  if (activeChannel && activeChannelUid === uid && channelReadyPromise) {
    return channelReadyPromise;
  }
  if (activeChannel) {
    void supabase.removeChannel(activeChannel);
    activeChannel = null;
  }
  activeChannelUid = uid;
  const ch = supabase.channel(`armario-tv:${uid}`, {
    config: { broadcast: { self: false } },
  });
  activeChannel = ch;

  channelReadyPromise = new Promise<RealtimeChannel | null>((resolve) => {
    let settled = false;
    const finish = (val: RealtimeChannel | null) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const timer = window.setTimeout(() => finish(ch), 1600);
    ch.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        window.clearTimeout(timer);
        finish(ch);
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        window.clearTimeout(timer);
        finish(null);
      }
    });
  });

  return channelReadyPromise;
}

export function disconnectTvCastChannel(): void {
  if (activeChannel) {
    void supabase.removeChannel(activeChannel);
    activeChannel = null;
  }
  activeChannelUid = null;
  channelReadyPromise = null;
}

export async function sendTvCast(
  uid: string,
  payload: TvCastPayload
): Promise<{ ok: boolean; error?: string }> {
  const stamped: TvCastPayload = { ...payload, sentAt: Date.now() };
  try {
    const persistPromise = supabase.from("tv_cast_state").upsert(
      {
        user_id: uid,
        payload: stamped,
        updated_at: new Date(stamped.sentAt).toISOString(),
      },
      { onConflict: "user_id" }
    );

    const ch = await ensureCastChannel(uid);
    const broadcastPromise = ch
      ? ch.send({
          type: "broadcast",
          event: "cast",
          payload: stamped,
        })
      : Promise.resolve("ok");

    const [persistRes] = await Promise.all([persistPromise, broadcastPromise]);
    if (persistRes.error) {
      return { ok: false, error: persistRes.error.message };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Erro ao projetar na TV." };
  }
}

export async function approveTvPairingCode(
  rawCode: string
): Promise<{ ok: boolean; error?: string }> {
  const code = rawCode.replace(/\D/g, "");
  if (code.length !== 6) {
    return { ok: false, error: "Digite os 6 números exibidos na tela da TV." };
  }
  try {
    const { data: sessData } = await supabase.auth.getSession();
    const token = sessData?.session?.access_token;
    if (!token) {
      return { ok: false, error: "Sessão expirada. Faça login novamente." };
    }

    const resp = await fetch(`${SUPABASE_URL}/functions/v1/tv-pair`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        apikey: SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ action: "approve", code }),
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok || !data?.ok) {
      return {
        ok: false,
        error: data?.error || `Falha ao conectar TV (HTTP ${resp.status}).`,
      };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Sem conexão para aprovar a TV.",
    };
  }
}
