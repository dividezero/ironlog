import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Pressable, StyleSheet, Text, TextInput, Vibration, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { randomUUID } from 'expo-crypto';
import { useKeepAwake } from 'expo-keep-awake';
import { getDb } from '../db/database';
import * as repo from '../db/repo';
import { ACCESSORY_REST_S } from '../domain/accessories';
import { cycleSet } from '../domain/progression';
import { formatWeight } from '../domain/units';
import { useNav } from '../nav';
import { cancelRestEnd, prepareRestNotifications, scheduleRestEnd } from '../services/rest';
import { AccessoryDialog } from '../ui/AccessoryDialog';
import { Button } from '../ui/Button';
import { Card, Screen } from '../ui/Screen';
import { SetChip } from '../ui/SetChip';
import { colors, space, type } from '../ui/theme';
import { WeightDialog } from '../ui/WeightDialog';
import { plateHint } from './HomeScreen';

const REST_KEY = 'rest_ends_at';

function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

const mmss = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function WorkoutScreen({ sessionId }: { sessionId: string }) {
  useKeepAwake();
  const nav = useNav();
  const [session, setSession] = useState<repo.SessionDetail | null>(null);
  const [settings, setSettings] = useState<repo.Settings | null>(null);
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  const [editing, setEditing] = useState<repo.SessionLift | null>(null);
  const [editingExtra, setEditingExtra] = useState<repo.SessionAccessory | null>(null);
  const [choices, setChoices] = useState<repo.AccessoryChoice[] | null>(null);
  const [note, setNote] = useState('');
  const buzzed = useRef(false);
  const now = useNow(restEndsAt !== null);

  const load = useCallback(async () => {
    const db = await getDb();
    const [s, st, rows] = await Promise.all([
      repo.getSession(db, sessionId),
      repo.getSettings(db),
      db.getAllAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [REST_KEY]),
    ]);
    setSession(s);
    setSettings(st);
    setNote(s?.note ?? '');
    const ends = rows[0] ? Number(rows[0].value) : 0;
    setRestEndsAt(ends > Date.now() ? ends : null);
  }, [sessionId]);

  useEffect(() => {
    load();
    prepareRestNotifications();
  }, [load]);

  // Buzz once when rest runs out while the screen is open.
  useEffect(() => {
    if (restEndsAt === null) return;
    if (now >= restEndsAt && !buzzed.current) {
      buzzed.current = true;
      if (AppState.currentState === 'active') Vibration.vibrate([0, 400, 200, 400]);
    }
  }, [now, restEndsAt]);

  const startRest = async (seconds: number, body: string) => {
    const ends = Date.now() + seconds * 1000;
    buzzed.current = false;
    setRestEndsAt(ends);
    const db = await getDb();
    await repo.setSetting(db, REST_KEY, String(ends));
    await scheduleRestEnd(seconds, body);
  };

  const stopRest = async () => {
    setRestEndsAt(null);
    await repo.setSetting(await getDb(), REST_KEY, '0');
    await cancelRestEnd();
  };

  const tap = async (lift: repo.SessionLift, set: repo.SetEntry) => {
    if (!session) return;
    const reps = cycleSet(set.repsDone, set.targetReps);
    // Update the screen first, then save; the write is a single row.
    setSession({
      ...session,
      lifts: session.lifts.map((l) =>
        l === lift ? { ...l, sets: l.sets.map((s) => (s.id === set.id ? { ...s, repsDone: reps } : s)) } : l,
      ),
    });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    await repo.setReps(await getDb(), set.id, reps, new Date().toISOString());

    if (reps === null) return;
    const ok = reps >= set.targetReps;
    const isLast =
      lift === session.lifts[session.lifts.length - 1] && set.index === lift.sets.length - 1 && !session.accessories.length;
    if (isLast) return stopRest();
    await startRest(ok ? lift.exercise.restSuccessS : lift.exercise.restFailS, upNext(session, lift, set));
  };

  const tapExtra = async (extra: repo.SessionAccessory, set: repo.SetEntry) => {
    if (!session) return;
    const reps = cycleSet(set.repsDone, set.targetReps);
    setSession({
      ...session,
      accessories: session.accessories.map((a) =>
        a === extra ? { ...a, sets: a.sets.map((s) => (s.id === set.id ? { ...s, repsDone: reps } : s)) } : a,
      ),
    });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    await repo.setAccessoryReps(await getDb(), set.id, reps, new Date().toISOString());

    if (reps === null) return;
    const i = session.accessories.indexOf(extra);
    const lastSet = set.index === extra.sets.length - 1;
    if (lastSet && i === session.accessories.length - 1) return stopRest();
    const next = lastSet ? `${session.accessories[i + 1].name}, set 1` : `${extra.name}, set ${set.index + 2}`;
    await startRest(ACCESSORY_REST_S, next);
  };

  const openAdd = async () => setChoices(await repo.listAccessories(await getDb()));

  const extraOptions = (extra: repo.SessionAccessory) =>
    Alert.alert(extra.name, undefined, [
      { text: 'Change weight', onPress: () => setEditingExtra(extra) },
      {
        text: 'Add a set',
        onPress: async () => {
          await repo.addAccessorySet(await getDb(), randomUUID, extra.id);
          load();
        },
      },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          await repo.removeAccessory(await getDb(), extra.id);
          load();
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const finish = async () => {
    if (!session) return;
    const untapped = session.lifts.reduce((n, l) => n + l.sets.filter((s) => s.repsDone === null).length, 0);
    const go = async () => {
      await stopRest();
      const summary = await repo.finishSession(await getDb(), session.id, new Date().toISOString());
      nav.go({ name: 'home', summary, sessionId: session.id });
    };
    if (untapped === 0) return go();
    Alert.alert(
      'Finish workout?',
      `${untapped} ${untapped === 1 ? 'set is' : 'sets are'} not logged and will count as missed.`,
      [
        { text: 'Keep going', style: 'cancel' },
        { text: 'Finish', onPress: go },
      ],
    );
  };

  if (!session || !settings) return <Screen title="Workout">{null}</Screen>;
  const resting = restEndsAt !== null && now < restEndsAt;

  return (
    <Screen
      title={`Workout ${session.templateId}`}
      right={<Button label="Done for now" onPress={() => nav.back()} style={{ minHeight: 40 }} />}
      footer={
        <View style={styles.footerRow}>
          <Pressable
            style={[styles.rest, resting && { borderColor: colors.accent }]}
            onPress={resting ? stopRest : undefined}
            accessibilityRole="timer"
            accessibilityLabel={resting ? `Rest ${mmss(restEndsAt! - now)}, tap to skip` : 'Not resting'}
          >
            <Text style={type.small}>{resting ? 'Rest · tap to skip' : restEndsAt !== null ? 'Rest over' : 'Rest'}</Text>
            <Text style={[type.number, resting && { color: colors.accent }]}>
              {resting ? mmss(restEndsAt! - now) : restEndsAt !== null ? 'Go' : '–'}
            </Text>
          </Pressable>
          <Button label="Finish" kind="primary" onPress={finish} style={{ flex: 1 }} />
        </View>
      }
    >
      {session.lifts.map((lift) => (
        <Pressable
          key={lift.exercise.id}
          onLongPress={() => setEditing(lift)}
          delayLongPress={400}
          accessibilityHint="Long-press to change today's weight"
        >
          <Card>
            <View style={styles.row}>
              <Text style={type.heading}>{lift.exercise.name}</Text>
              <Text style={type.number}>{formatWeight(lift.weightG, settings.unit)}</Text>
            </View>
            <View style={[styles.row, { marginTop: 2 }]}>
              <Text style={type.small}>
                {lift.exercise.sets}×{lift.exercise.reps}
              </Text>
              <Text style={type.small}>{plateHint(lift.weightG, settings)}</Text>
            </View>
            <View style={styles.chips}>
              {lift.sets.map((set) => (
                <SetChip
                  key={set.id}
                  repsDone={set.repsDone}
                  targetReps={set.targetReps}
                  label={`${lift.exercise.name} set ${set.index + 1}`}
                  onPress={() => tap(lift, set)}
                />
              ))}
            </View>
          </Card>
        </Pressable>
      ))}
      {session.accessories.map((extra) => (
        <Pressable
          key={extra.id}
          onLongPress={() => extraOptions(extra)}
          delayLongPress={400}
          accessibilityHint="Long-press to change the weight, add a set or remove it"
        >
          <Card>
            <View style={styles.row}>
              <Text style={type.heading}>{extra.name}</Text>
              <Text style={type.number}>{extra.weightG ? formatWeight(extra.weightG, settings.unit) : 'BW'}</Text>
            </View>
            <View style={[styles.row, { marginTop: 2 }]}>
              <Text style={type.small}>
                {extra.sets.length}×{extra.targetReps} · extra
              </Text>
            </View>
            <View style={styles.chips}>
              {extra.sets.map((set) => (
                <SetChip
                  key={set.id}
                  repsDone={set.repsDone}
                  targetReps={set.targetReps}
                  label={`${extra.name} set ${set.index + 1}`}
                  onPress={() => tapExtra(extra, set)}
                />
              ))}
            </View>
          </Card>
        </Pressable>
      ))}
      <Button label="+ Add exercise" onPress={openAdd} />
      <Text style={type.small}>
        Tap a set when you finish it. Tap again to lower the reps. Long-press a lift to change its weight. Extra exercises
        are optional and don't change your 5×5 weights.
      </Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        onEndEditing={async () => repo.setSessionNote(await getDb(), session.id, note.trim())}
        placeholder="Add a note (optional)"
        placeholderTextColor={colors.muted}
        multiline
        style={styles.note}
      />
      <AccessoryDialog
        visible={choices !== null}
        choices={choices ?? []}
        stepG={repo.minStepG(settings)}
        unit={settings.unit}
        onCancel={() => setChoices(null)}
        onAdd={async (input) => {
          await repo.addAccessory(await getDb(), randomUUID, session.id, input, new Date().toISOString());
          setChoices(null);
          load();
        }}
      />
      <WeightDialog
        visible={editingExtra !== null}
        title={editingExtra ? `${editingExtra.name}: weight` : ''}
        subtitle="0 means bodyweight."
        valueG={editingExtra?.weightG ?? 0}
        stepG={repo.minStepG(settings)}
        unit={settings.unit}
        allowZero
        onCancel={() => setEditingExtra(null)}
        onSave={async (g) => {
          if (!editingExtra) return;
          await repo.setAccessoryWeight(await getDb(), editingExtra.id, g);
          setEditingExtra(null);
          load();
        }}
      />
      <WeightDialog
        visible={editing !== null}
        title={editing ? `${editing.exercise.name}: today's weight` : ''}
        subtitle="Only this workout. Progression uses what you actually lift."
        valueG={editing?.weightG ?? 0}
        stepG={repo.minStepG(settings)}
        unit={settings.unit}
        onCancel={() => setEditing(null)}
        onSave={async (g) => {
          if (!editing) return;
          await repo.setSessionWeight(await getDb(), session.id, editing.exercise.id, g);
          setEditing(null);
          load();
        }}
      />
    </Screen>
  );
}

function upNext(session: repo.SessionDetail, lift: repo.SessionLift, set: repo.SetEntry): string {
  if (set.index < lift.sets.length - 1) return `${lift.exercise.name}, set ${set.index + 2}`;
  const i = session.lifts.indexOf(lift);
  const next = session.lifts[i + 1];
  if (next) return `${next.exercise.name}, set 1`;
  return session.accessories[0] ? `${session.accessories[0].name}, set 1` : 'Last set done';
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1), marginTop: space(1.5) },
  footerRow: { flexDirection: 'row', gap: space(1.5), alignItems: 'stretch' },
  rest: {
    flex: 1,
    minHeight: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: space(2),
    justifyContent: 'center',
  },
  note: {
    minHeight: 48,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: space(1.5),
    fontSize: 15,
  },
});
