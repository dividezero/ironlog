import type { ComponentRef, RefObject } from 'react';
import { Share, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { getDb } from '../db/database';
import { getSession, getSettings } from '../db/repo';
import { workoutShareText, type ShareSession } from '../domain/shareText';
import type { Unit } from '../domain/units';

export interface Shareable {
  session: ShareSession;
  unit: Unit;
}

export async function loadShareable(sessionId: string): Promise<Shareable | null> {
  const db = await getDb();
  const [session, settings] = await Promise.all([getSession(db, sessionId), getSettings(db)]);
  if (!session) return null;
  return {
    unit: settings.unit,
    session: {
      templateId: session.templateId,
      startedAt: session.startedAt,
      finishedAt: session.finishedAt,
      note: session.note,
      lifts: session.lifts.map((l) => ({
        name: l.exercise.name,
        weightG: l.weightG,
        targetReps: l.exercise.reps,
        reps: l.sets.map((s) => s.repsDone),
        outcome: l.outcome,
        nextWeightG: l.nextWeightG,
      })),
      extras: session.accessories.map((a) => ({
        name: a.name,
        weightG: a.weightG,
        targetReps: a.targetReps,
        reps: a.sets.map((s) => s.repsDone),
      })),
    },
  };
}

/** Text summary through the system share sheet (Slack, WhatsApp, Messages...). */
export async function shareAsText(s: Shareable): Promise<void> {
  await Share.share({ message: workoutShareText(s.session, s.unit) }, { dialogTitle: 'Share workout' });
}

/** Captures the on-screen card as a 1080 px wide PNG and opens the share sheet with it. */
export async function shareAsImage(card: RefObject<ComponentRef<typeof View> | null>): Promise<void> {
  if (!card.current) return;
  const uri = await captureRef(card, { format: 'png', result: 'tmpfile', width: 1080, fileName: 'ironlog-workout' });
  await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share workout' });
}
