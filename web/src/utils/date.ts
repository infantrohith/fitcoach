import { DAYS, type DayKey } from "../types";

export function localIsoDate(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function dayKeyForDate(d: Date | string): DayKey {
  const dt = typeof d === "string" ? parseLocalDate(d) : d;
  return DAYS[(dt.getDay() + 6) % 7];
}

export function formatShortDate(iso: string): string {
  const dt = parseLocalDate(iso);
  return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function addDays(iso: string, delta: number): string {
  const dt = parseLocalDate(iso);
  dt.setDate(dt.getDate() + delta);
  return localIsoDate(dt);
}

export function getMonthCalendarDays(year: number, monthIndex: number): Array<{ iso: string; inMonth: boolean; dayNum: number }> {
  const first = new Date(year, monthIndex, 1);
  const startOffset = (first.getDay() + 6) % 7; // Monday = 0
  const startDate = new Date(year, monthIndex, 1 - startOffset);
  const cells: Array<{ iso: string; inMonth: boolean; dayNum: number }> = [];
  for (let i = 0; i < 42; i++) {
    const cur = new Date(startDate);
    cur.setDate(startDate.getDate() + i);
    cells.push({
      iso: localIsoDate(cur),
      inMonth: cur.getMonth() === monthIndex,
      dayNum: cur.getDate(),
    });
  }
  return cells;
}

export function daysBetween(startIso: string, endIso: string): number {
  const a = parseLocalDate(startIso).getTime();
  const b = parseLocalDate(endIso).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}
