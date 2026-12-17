import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { getDb } from '../db/database';
import * as repo from '../db/repo';
import { TEMPLATES } from '../domain/program';
import { formatWeight, platesPerSide, roundToLoadable, toDisplay } from '../domain/units';
import { useNav } from '../nav';
import { ShareDialog } from '../ui/ShareDialog';
import { Button } from '../ui/Button';
import { Card, Screen } from '../ui/Screen';
import { colors, space, type } from '../ui/theme';
import { useData } from './useData';

const STALE_MS = 6 * 60 * 60 * 1000;

export function plateHint(totalG: number, settings: repo.Settings): string {
  const plates = platesPerSide(totalG, settings.barG, settings.platesG);
  if (!plates) {
    const down = roundToLoadable(totalG, settings.barG, settings.platesG, 'down');
    const up = roundToLoadable(totalG, settings.barG, settings.platesG, 'up');
    const options = [...new Set([down, up])].map((g) => toDisplay(g, settings.unit));
    return `can't load with your plates: ${options.join(' or ')} ${settings.unit}`;
  }
  if (!plates.length) return 'empty bar';
  return `each side: ${plates.map((p) => toDisplay(p, settings.unit)).join(' + ')}`;
}

export function HomeScreen({ summary, finishedId }: { summary?: repo.FinishSummary[]; finishedId?: string }) {
  const nav = useNav();
  const [sharing, setSharing] = useState<string | null>(null);
  const { data, reload } = useData(async (db) => {
    const [settings, exercises, states, active, history] = await Promise.all([
      repo.getSettings(db),
      repo.getExercises(db),
      repo.getLiftStates(db),
      repo.getActiveSession(db),
      repo.listHistory(db),
    ]);
    return { settings, exercises, states, active, last: history[0] ?? null };
  });

  if (!data) return <Screen title="Today">{null}</Screen>;
  const { settings, exercises, states, active, last } = data;
  const lifts = TEMPLATES[settings.nextTemplate].map((id) => exercises.find((e) => e.id === id)!).filter(Boolean);

  const start = async () => {
    const db = await getDb();
    const id = await repo.startSession(db, randomUUID, new Date().toISOString());
    nav.go({ name: 'workout', sessionId: id });
  };

  const stale = active && Date.now() - Date.parse(active.started_at) > STALE_MS;

  return (
    <Screen
      title="Today"
      footer={
        active ? (
          stale ? (
            <View style={{ flexDirection: 'row', gap: space(1.5) }}>
              <Button
                label="Discard"
                kind="danger"
                style={{ flex: 1 }}
                onPress={() =>
                  Alert.alert('Discard this workout?', 'Its sets will be deleted and weights stay the same.', [
                    { text: 'Keep', style: 'cancel' },
                    {
                      text: 'Discard',
                      style: 'destructive',
                      onPress: async () => {
                        await repo.discardSession(await getDb(), active.id);
                        reload();
                      },
                    },
                  ])
                }
              />
              <Button
                label="Finish it"
                kind="primary"
                style={{ flex: 1 }}
                onPress={async () => {
                  const s = await repo.finishSession(await getDb(), active.id, new Date().toISOString());
                  nav.go({ name: 'home', summary: s, sessionId: active.id });
                  reload();
                }}
              />
            </View>
          ) : (
            <Button label="Resume workout" kind="primary" onPress={() => nav.go({ name: 'workout', sessionId: active.id })} />
          )
        ) : (
          <Button label={`Start workout ${settings.nextTemplate}`} kind="primary" onPress={start} />
        )
      }
    >
      {summary?.length ? (
        <Card style={{ borderColor: colors.accent }}>
          <Text style={type.heading}>Workout saved</Text>
          {summary.map((s) => (
            <Text key={s.exerciseId} style={[type.body, { marginTop: 6 }]}>
              {s.name}: {formatWeight(s.nextWeightG, settings.unit)} next time{' '}
              <Text style={{ color: s.outcome === 'success' ? colors.good : s.outcome === 'deload' ? colors.bad : colors.muted }}>
                {s.outcome === 'success'
                  ? `(+${toDisplay(s.nextWeightG - s.weightG, settings.unit)})`
                  : s.outcome === 'deload'
                    ? '(deload)'
                    : '(repeat)'}
              </Text>
            </Text>
          ))}
          {finishedId ? (
            <Button label="Share workout" onPress={() => setSharing(finishedId)} style={{ marginTop: space(2) }} />
          ) : null}
        </Card>
      ) : null}

      {active ? (
        <Card>
          <Text style={type.heading}>{stale ? 'Unfinished workout' : 'Workout in progress'}</Text>
          <Text style={[type.small, { marginTop: 4 }]}>
            Started {new Date(active.started_at).toLocaleString()}
            {stale ? '. Finish it to save progress, or discard it.' : ''}
          </Text>
        </Card>
      ) : (
        <>
          <Text style={type.small}>Next up</Text>
          <Text style={type.title}>Workout {settings.nextTemplate}</Text>
          {lifts.map((e) => {
            const w = states[e.id]?.workingWeightG ?? 0;
            return (
              <Card key={e.id}>
                <View style={styles.row}>
                  <Text style={type.heading}>{e.name}</Text>
                  <Text style={type.number}>{formatWeight(w, settings.unit)}</Text>
                </View>
                <View style={[styles.row, { marginTop: 4 }]}>
                  <Text style={type.small}>
                    {e.sets}×{e.reps}
                  </Text>
                  <Text style={type.small}>{plateHint(w, settings)}</Text>
                </View>
              </Card>
            );
          })}
          {last ? <Text style={type.small}>Last workout: {new Date(last.startedAt).toLocaleDateString()}</Text> : null}
        </>
      )}
      <ShareDialog sessionId={sharing} onClose={() => setSharing(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
});
