import type { Outcome } from './progression';
import { toDisplay, type Unit } from './units';

export interface ShareLift {
  name: string;
  weightG: number;
  targetReps: number;
  reps: (number | null)[];
  outcome: Outcome | null;
  nextWeightG: number | null;
}

export interface ShareSession {
  templateId: string;
  startedAt: string;
  finishedAt: string | null;
  note: string | null;
  lifts: ShareLift[];
}

const fmt = (g: number, unit: Unit) => `${toDisplay(g, unit)} ${unit}`;

export const allRepsHit = (l: ShareLift) => l.reps.every((r) => (r ?? 0) >= l.targetReps);

/** Total weight moved (reps × weight) and workout length in minutes, when it is known and sensible. */
export function workoutStats(s: ShareSession): { volumeG: number; minutes: number | null } {
  const volumeG = s.lifts.reduce((sum, l) => sum + l.reps.reduce<number>((a, r) => a + (r ?? 0), 0) * l.weightG, 0);
  let minutes: number | null = null;
  if (s.finishedAt) {
    const m = Math.round((Date.parse(s.finishedAt) - Date.parse(s.startedAt)) / 60000);
    if (m > 0 && m < 600) minutes = m;
  }
  return { volumeG, minutes };
}

/**
 * A plain-text workout summary for messaging apps. Uses *bold* (renders in Slack, WhatsApp and Telegram)
 * and stays readable where it doesn't render.
 */
export function workoutShareText(s: ShareSession, unit: Unit, locale?: string): string {
  const started = new Date(s.startedAt);
  const date = started.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  const lines = [`*Workout ${s.templateId}* · ${date}`];

  for (const l of s.lifts) {
    const done = l.reps.map((r) => r ?? 0);
    const allHit = allRepsHit(l);
    const scheme = allHit ? `${l.reps.length}×${l.targetReps}` : done.join('/');
    const mark = allHit ? '✅' : '❌';
    let line = `${mark} ${l.name}: ${fmt(l.weightG, unit)}, ${scheme}`;
    if (l.outcome === 'success' && l.nextWeightG !== null) line += ` → next ${fmt(l.nextWeightG, unit)}`;
    if (l.outcome === 'deload' && l.nextWeightG !== null) line += ` → deload to ${fmt(l.nextWeightG, unit)}`;
    lines.push(line);
  }

  const { volumeG, minutes } = workoutStats(s);
  const extras: string[] = [];
  if (minutes !== null) extras.push(`${minutes} min`);
  extras.push(`${Math.round(toDisplay(volumeG, unit)).toLocaleString(locale)} ${unit} lifted`);
  lines.push(extras.join(' · '));
  if (s.note) lines.push(`“${s.note}”`);
  lines.push('Logged with Ironlog 🏋️');
  return lines.join('\n');
}
