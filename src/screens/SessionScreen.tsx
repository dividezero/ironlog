import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { getDb } from '../db/database';
import * as repo from '../db/repo';
import { cycleSet } from '../domain/progression';
import { formatWeight } from '../domain/units';
import { useNav } from '../nav';
import { ShareDialog } from '../ui/ShareDialog';
import { Button } from '../ui/Button';
import { Card, Screen } from '../ui/Screen';
import { SetChip } from '../ui/SetChip';
import { colors, space, type } from '../ui/theme';
import { useData } from './useData';

/** A finished workout. Tapping a set corrects it and re-works the weights that followed. */
export function SessionScreen({ sessionId }: { sessionId: string }) {
  const nav = useNav();
  const [sharing, setSharing] = useState<string | null>(null);
  const { data, reload } = useData(
    async (db) => ({ session: await repo.getSession(db, sessionId), settings: await repo.getSettings(db) }),
    [sessionId],
  );
  const session = data?.session;

  return (
    <Screen title={session ? `Workout ${session.templateId}` : 'Workout'} right={<Button label="Back" onPress={nav.back} style={{ minHeight: 40 }} />}>
      {session && data ? (
        <>
          <Text style={type.small}>
            {new Date(session.startedAt).toLocaleString()}. Tap a set to correct it; later weights update to match.
          </Text>
          {session.lifts.map((lift) => (
            <Card key={lift.exercise.id}>
              <View style={styles.row}>
                <Text style={type.heading}>{lift.exercise.name}</Text>
                <Text style={type.number}>{formatWeight(lift.weightG, data.settings.unit)}</Text>
              </View>
              <View style={styles.chips}>
                {lift.sets.map((set) => (
                  <SetChip
                    key={set.id}
                    repsDone={set.repsDone}
                    targetReps={set.targetReps}
                    label={`${lift.exercise.name} set ${set.index + 1}`}
                    onPress={async () => {
                      await repo.editPastSet(await getDb(), set.id, cycleSet(set.repsDone, set.targetReps), new Date().toISOString());
                      reload();
                    }}
                  />
                ))}
              </View>
              {lift.outcome ? (
                <Text style={[type.small, { marginTop: space(1), color: lift.outcome === 'success' ? colors.good : colors.muted }]}>
                  {lift.outcome === 'success' ? 'All reps hit' : lift.outcome === 'deload' ? 'Missed, deloaded' : 'Missed, weight repeated'}
                  {lift.nextWeightG !== null ? `; next: ${formatWeight(lift.nextWeightG, data.settings.unit)}` : ''}
                </Text>
              ) : null}
            </Card>
          ))}
          {session.accessories.map((extra) => (
            <Card key={extra.id}>
              <View style={styles.row}>
                <Text style={type.heading}>{extra.name}</Text>
                <Text style={type.number}>{extra.weightG ? formatWeight(extra.weightG, data.settings.unit) : 'BW'}</Text>
              </View>
              <View style={styles.chips}>
                {extra.sets.map((set) => (
                  <SetChip
                    key={set.id}
                    repsDone={set.repsDone}
                    targetReps={set.targetReps}
                    label={`${extra.name} set ${set.index + 1}`}
                    onPress={async () => {
                      await repo.setAccessoryReps(await getDb(), set.id, cycleSet(set.repsDone, set.targetReps), new Date().toISOString());
                      reload();
                    }}
                  />
                ))}
              </View>
              <Text style={[type.small, { marginTop: space(1) }]}>Extra exercise</Text>
            </Card>
          ))}
          {session.note ? (
            <Card>
              <Text style={type.small}>Note</Text>
              <Text style={type.body}>{session.note}</Text>
            </Card>
          ) : null}
          <Button label="Share workout" onPress={() => setSharing(session.id)} />
          <Button
            label="Delete this workout"
            kind="danger"
            onPress={() =>
              Alert.alert('Delete this workout?', 'This removes it from history. Current weights are not changed.', [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: async () => {
                    await repo.discardSession(await getDb(), session.id);
                    nav.back();
                  },
                },
              ])
            }
          />
          <ShareDialog sessionId={sharing} onClose={() => setSharing(null)} />
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1), marginTop: space(1.5) },
});
