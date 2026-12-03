export function parseNumber(input: string): number | null {
  const s = input.trim();
  if (!/^(\d+([.,]\d*)?|[.,]\d+)$/.test(s)) return null;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Number with decimal comma, e.g. 62.5 -> "62,5". */
export function formatDecimal(n: number): string {
  return String(Math.round(n * 1000) / 1000).replace('.', ',');
}

export function formatKg(kg: number): string {
  return `${formatDecimal(kg)} kg`;
}

export function parseDuration(input: string): number | null {
  const s = input.trim();
  if (!/^\d+(:\d+){0,2}$/.test(s)) return null;
  const parts = s.split(':').map(Number);
  if (parts.length === 1) return parts[0] * 60;
  if (parts.length === 2) {
    const [m, sec] = parts;
    return sec > 59 ? null : m * 60 + sec;
  }
  const [h, m, sec] = parts;
  return m > 59 || sec > 59 ? null : h * 3600 + m * 60 + sec;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export function formatDuration(sec: number): string {
  const total = Math.round(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
}

export function pacePerKm(distanceKm: number, durationSec: number): string {
  if (!(distanceKm > 0)) return '–';
  const pace = Math.round(durationSec / distanceKm);
  return `${Math.floor(pace / 60)}:${pad2(pace % 60)} /km`;
}
