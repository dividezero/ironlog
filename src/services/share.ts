import { Share } from 'react-native';
import { getDb } from '../db/database';
import { getSession, getSettings } from '../db/repo';
import { workoutShareText } from '../domain/shareText';

/** Opens the system share sheet (Slack, WhatsApp, Messages...) with a text summary of a finished workout. */
export async function shareWorkout(sessionId: string): Promise<void> {
  const db = await getDb();
  const [session, settings] = await Promise.all([getSession(db, sessionId), getSettings(db)]);
  if (!session) return;
  const message = workoutShareText(
    {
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
    },
    settings.unit,
  );
  await Share.share({ message }, { dialogTitle: 'Share workout' });
}
