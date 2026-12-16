import { sb } from "../lib";

export type OfflineMutationType = "workout_log" | "run" | "weigh_in" | "meal_log" | "schedule_override";

export interface OfflineQueueItem {
  clientId: string;
  userId: string;
  type: OfflineMutationType;
  payload: Record<string, any>;
  createdAt: string;
  attempts: number;
  lastError?: string;
}

const QUEUE_KEY = "fc-offline-queue-v1";

export function createClientId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `fc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function readOfflineQueue(userId?: string): OfflineQueueItem[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OfflineQueueItem[];
    if (!Array.isArray(parsed)) return [];
    return userId ? parsed.filter((i) => i.userId === userId) : parsed;
  } catch {
    return [];
  }
}

function writeOfflineQueue(items: OfflineQueueItem[]): void {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
}

export function enqueueOfflineItem(
  item: Omit<OfflineQueueItem, "clientId" | "createdAt" | "attempts"> & { clientId?: string }
): OfflineQueueItem {
  const current = readOfflineQueue();
  const clientId = item.clientId ?? createClientId();
  // Deduplicate by clientId so repeated clicks or retries never create duplicates.
  if (current.some((x) => x.clientId === clientId)) {
    return current.find((x) => x.clientId === clientId)!;
  }
  const entry: OfflineQueueItem = {
    ...item,
    clientId,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };
  writeOfflineQueue([...current, entry]);
  return entry;
}

async function persistItemToSupabase(item: OfflineQueueItem): Promise<{ ok: boolean; error?: string }> {
  const { type, payload, clientId, userId } = item;

  if (type === "workout_log") {
    const rows = Array.isArray(payload.rows) ? payload.rows : [payload];
    for (let idx = 0; idx < rows.length; idx++) {
      const r = rows[idx];
      const rowClientId = `${clientId}-${idx}`;
      const fullRow = { ...r, user_id: userId, client_id: rowClientId };
      let { error } = await sb
        .from("workout_logs")
        .upsert(fullRow, { onConflict: "user_id,client_id", ignoreDuplicates: true });

      // Fallback if v2 migration hasn't been applied yet
      if (error && /column|constraint|conflict/i.test(error.message ?? "")) {
        const baseInsert = await sb.from("workout_logs").insert({
          user_id: userId,
          day: r.day,
          exercise: r.exercise,
          sets: r.sets,
          note: r.note ?? null,
        });
        error = baseInsert.error;
      }
      if (error) return { ok: false, error: error.message };
    }
    return { ok: true };
  }

  if (type === "run") {
    const fullRow = { ...payload, user_id: userId, client_id: clientId };
    let { error } = await sb
      .from("runs")
      .upsert(fullRow, { onConflict: "user_id,client_id", ignoreDuplicates: true });
    if (error && /column|constraint|conflict/i.test(error.message ?? "")) {
      const baseInsert = await sb.from("runs").insert({
        user_id: userId,
        day: payload.day,
        km: payload.km,
        minutes: payload.minutes,
      });
      error = baseInsert.error;
    }
    return error ? { ok: false, error: error.message } : { ok: true };
  }

  if (type === "weigh_in") {
    const fullRow = { ...payload, user_id: userId, client_id: clientId };
    let { error } = await sb
      .from("weigh_ins")
      .upsert(fullRow, { onConflict: "user_id,client_id", ignoreDuplicates: true });
    if (error && /column|constraint|conflict/i.test(error.message ?? "")) {
      const baseInsert = await sb.from("weigh_ins").insert({
        user_id: userId,
        day: payload.day,
        kg: payload.kg,
      });
      error = baseInsert.error;
    }
    return error ? { ok: false, error: error.message } : { ok: true };
  }

  if (type === "meal_log") {
    const fullRow = { ...payload, user_id: userId, client_id: clientId };
    const { error } = await sb
      .from("meal_logs")
      .upsert(fullRow, { onConflict: "user_id,client_id", ignoreDuplicates: true });
    return error ? { ok: false, error: error.message } : { ok: true };
  }

  if (type === "schedule_override") {
    const { error } = await sb
      .from("schedule_overrides")
      .upsert({ ...payload, user_id: userId, updated_at: new Date().toISOString() }, { onConflict: "user_id,day_date" });
    return error ? { ok: false, error: error.message } : { ok: true };
  }

  return { ok: false, error: "Unknown queue item type" };
}

/**
 * Safely saves an action online immediately if connected, or queues it locally without ever losing user data.
 */
export async function saveWithOfflineFallback(
  item: Omit<OfflineQueueItem, "clientId" | "createdAt" | "attempts">
): Promise<{ synced: boolean; queued: boolean; clientId: string; error?: string }> {
  const entry = enqueueOfflineItem(item);
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { synced: false, queued: true, clientId: entry.clientId };
  }
  const res = await syncOfflineQueue(item.userId);
  const stillQueued = readOfflineQueue(item.userId).some((q) => q.clientId === entry.clientId);
  return {
    synced: !stillQueued,
    queued: stillQueued,
    clientId: entry.clientId,
    error: res.lastError,
  };
}

export async function syncOfflineQueue(userId: string): Promise<{
  syncedCount: number;
  remainingCount: number;
  lastError?: string;
}> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    const rem = readOfflineQueue(userId).length;
    return { syncedCount: 0, remainingCount: rem };
  }

  const all = readOfflineQueue();
  const remaining: OfflineQueueItem[] = [];
  let syncedCount = 0;
  let lastError: string | undefined;

  for (const item of all) {
    if (item.userId !== userId) {
      remaining.push(item);
      continue;
    }
    try {
      const result = await persistItemToSupabase(item);
      if (result.ok) {
        syncedCount += 1;
      } else {
        lastError = result.error;
        remaining.push({
          ...item,
          attempts: item.attempts + 1,
          lastError: result.error,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error";
      lastError = msg;
      remaining.push({
        ...item,
        attempts: item.attempts + 1,
        lastError: msg,
      });
    }
  }

  writeOfflineQueue(remaining);
  return {
    syncedCount,
    remainingCount: remaining.filter((i) => i.userId === userId).length,
    lastError,
  };
}
