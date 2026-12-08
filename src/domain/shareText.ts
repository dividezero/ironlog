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

/**
 * A plain-text workout summary for messaging apps. Uses *bold* (renders in Slack, WhatsApp and Telegram)
 * and stays readable where it doesn't render.
 */
export function workoutShareText(s: ShareSession, unit: Unit, locale?: string): string {
  const started = new Date(s.startedAt);
  const date = started.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  const lines = [`*Workout ${s.templateId}* · ${date}`];

  let volumeG = 0;
  for (const l of s.lifts) {
    const done = l.reps.map((r) => r ?? 0);
    volumeG += done.reduce((a, r) => a + r, 0) * l.weightG;
    const allHit = done.every((r) => r >= l.targetReps);
    const scheme = allHit ? `${l.reps.length}×${l.targetReps}` : done.join('/');
    const mark = allHit ? '✅' : '❌';
    let line = `${mark} ${l.name}: ${fmt(l.weightG, unit)}, ${scheme}`;
    if (l.outcome === 'success' && l.nextWeightG !== null) line += ` → next ${fmt(l.nextWeightG, unit)}`;
    if (l.outcome === 'deload' && l.nextWeightG !== null) line += ` → deload to ${fmt(l.nextWeightG, unit)}`;
    lines.push(line);
  }

  const extras: string[] = [];
  if (s.finishedAt) {
    const mins = Math.round((Date.parse(s.finishedAt) - started.getTime()) / 60000);
    if (mins > 0 && mins < 600) extras.push(`${mins} min`);
  }
  extras.push(`${Math.round(toDisplay(volumeG, unit)).toLocaleString(locale)} ${unit} lifted`);
  lines.push(extras.join(' · '));
  if (s.note) lines.push(`“${s.note}”`);
  lines.push('Logged with Ironlog 🏋️');
  return lines.join('\n');
}
