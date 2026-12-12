import { visitorHash, type CheckError } from "./checks";
import { wakeTime } from "./offline";

export const VISITOR_CAP = 12;
export const COUNTER_TTL_SECONDS = 172_800;

export interface KvStore {
  get(key: string): Promise<string | null>;
  put(
    key: string,
    value: string,
    options?: { expiration?: number; expirationTtl?: number },
  ): Promise<void>;
}

export interface LimitsState {
  readonly visitorKey: string;
  readonly siteKey: string;
  readonly vCount: number;
  readonly sCount: number;
  readonly deadModels: ReadonlySet<string>;
}

const parseCount = (raw: string | null) =>
  raw === null ? 0 : /^\d+$/.test(raw) ? Number(raw) : Number.MAX_SAFE_INTEGER;

/** Read daily visitor/site counters and dead-model flags from KV; fail closed on any error. */
export async function readLimits(opts: {
  kv: KvStore;
  ip: string;
  hmacSecret: string;
  models: readonly string[];
  siteCap: number;
  nowMs: number;
}): Promise<
  { ok: true; limits: LimitsState } | { ok: false; error: CheckError }
> {
  const utcDay = new Date(opts.nowMs).toISOString().slice(0, 10);
  const vHash = await visitorHash(opts.ip, opts.hmacSecret);
  const [visitorKey, siteKey] = [`v:${vHash}:${utcDay}`, `site:${utcDay}`];

  let [vCount, sCount] = [0, 0];
  const deadModels = new Set<string>();
  try {
    const [vRaw, sRaw, ...deadRaws] = await Promise.all([
      opts.kv.get(visitorKey),
      opts.kv.get(siteKey),
      ...opts.models.map((m) => opts.kv.get(`dead:${m}`)),
    ]);
    vCount = parseCount(vRaw);
    sCount = parseCount(sRaw);
    opts.models.forEach((m, i) => {
      if (deadRaws[i] !== null && deadRaws[i] !== undefined) deadModels.add(m);
    });
  } catch {
    return {
      ok: false,
      error: {
        status: 429,
        code: "daily_limit",
        message: "Daily limit reached.",
      },
    };
  }

  if (vCount >= VISITOR_CAP || sCount >= opts.siteCap) {
    return {
      ok: false,
      error: {
        status: 429,
        code: "daily_limit",
        message: "Daily limit reached.",
      },
    };
  }

  return {
    ok: true,
    limits: { visitorKey, siteKey, vCount, sCount, deadModels },
  };
}

/** Persist real model call counts and dead-model markers inside waitUntil; swallow KV errors. */
export async function persistUsage(
  kv: KvStore,
  limits: LimitsState,
  calls: number,
  quotaModels: readonly string[],
  nowMs: number,
): Promise<void> {
  const writes: Promise<void>[] = [];
  const safePut = (
    key: string,
    val: string,
    opts: { expiration?: number; expirationTtl?: number },
  ) => {
    try {
      writes.push(kv.put(key, val, opts).catch(() => undefined));
    } catch {
      // Ignore synchronous KV errors in waitUntil.
    }
  };
  if (calls > 0) {
    safePut(limits.visitorKey, String(limits.vCount + calls), {
      expirationTtl: COUNTER_TTL_SECONDS,
    });
    safePut(limits.siteKey, String(limits.sCount + calls), {
      expirationTtl: COUNTER_TTL_SECONDS,
    });
  }
  if (quotaModels.length > 0) {
    const wakeSec = Math.floor(
      wakeTime("quota", new Date(nowMs)).getTime() / 1000,
    );
    const expiration = Math.max(wakeSec, Math.floor(nowMs / 1000) + 60);
    for (const model of new Set(quotaModels)) {
      safePut(`dead:${model}`, "1", { expiration });
    }
  }
  await Promise.allSettled(writes);
}
