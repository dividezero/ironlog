import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { getDb } from '../db/database';
import * as repo from '../db/repo';
import type { ExerciseConfig } from '../domain/program';
import { DEFAULT_GEAR, formatWeight, STANDARD_PLATES, toDisplay, type Unit } from '../domain/units';
import { pickAndRestoreBackup, shareBackup, shareCsv } from '../services/backup';
import { Button } from '../ui/Button';
import { Card, Screen } from '../ui/Screen';
import { colors, space, type } from '../ui/theme';
import { WeightDialog } from '../ui/WeightDialog';
import { useData } from './useData';

const REST_GOOD = [90, 120, 180, 240];
const REST_MISS = [180, 300, 420];
const fmtRest = (s: number) => (s % 60 === 0 ? `${s / 60} min` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);

type Editing = { kind: 'weight' | 'increment'; exercise: ExerciseConfig } | { kind: 'bar' } | { kind: 'plate' } | null;

export function SettingsScreen({ onRestored }: { onRestored: () => void }) {
  const [editing, setEditing] = useState<Editing>(null);
  const { data, reload } = useData(async (db) => ({
    settings: await repo.getSettings(db),
    exercises: await repo.getExercises(db),
    states: await repo.getLiftStates(db),
  }));
  if (!data) return <Screen title="Settings">{null}</Screen>;
  const { settings, exercises, states } = data;
  const step = repo.minStepG(settings);

  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      Alert.alert('Something went wrong', e instanceof Error ? e.message : String(e));
    }
  };

  const setRest = async (key: 'restSuccessS' | 'restFailS', s: number) => {
    const db = await getDb();
    for (const e of exercises) await repo.updateExercise(db, e.id, { [key]: s });
    reload();
  };

  const savePlates = async (platesG: number[]) => {
    if (!platesG.length) {
      Alert.alert('Keep at least one plate', 'The plate math needs at least one plate size.');
      return;
    }
    const changes = await repo.setPlates(await getDb(), platesG, new Date().toISOString());
    reload();
    if (changes.length) {
      Alert.alert(
        'Next weights adjusted',
        changes
          .map((c) => `${c.name}: ${formatWeight(c.fromG, settings.unit)} → ${formatWeight(c.toG, settings.unit)}`)
          .join('\n') + '\n\nYour plates can\'t make the old weights, so they were rounded down.',
      );
    }
  };

  const togglePlate = (g: number) =>
    run(() => savePlates(settings.platesG.includes(g) ? settings.platesG.filter((p) => p !== g) : [...settings.platesG, g]));

  // Standard sizes for this unit plus any custom sizes the lifter added, heaviest first.
  const plateChoices = [...new Set([...STANDARD_PLATES[settings.unit], ...settings.platesG])].sort((a, b) => b - a);
  const smallJumps = exercises.filter((e) => e.incrementG > 0 && e.incrementG < step);

  const switchUnit = async (u: Unit) => {
    if (u === settings.unit) return;
    const db = await getDb();
    await repo.setSetting(db, 'unit', u);
    await repo.setSetting(db, 'bar_g', String(DEFAULT_GEAR[u].barG));
    await repo.setSetting(db, 'plates_g', JSON.stringify(DEFAULT_GEAR[u].platesG));
    reload();
  };

  return (
    <Screen title="Settings">
      <Text style={type.heading}>Lifts</Text>
      <Text style={type.small}>Tap a weight to change what you'll lift next time, or the increment to change how fast it goes up.</Text>
      {exercises.map((e) => (
        <Card key={e.id}>
          <Text style={type.heading}>{e.name}</Text>
          <View style={[styles.row, { marginTop: space(1) }]}>
            <Pressable onPress={() => setEditing({ kind: 'weight', exercise: e })} style={styles.cell} accessibilityRole="button">
              <Text style={type.small}>Next weight</Text>
              <Text style={[type.number, { fontSize: 17 }]}>{formatWeight(states[e.id]?.workingWeightG ?? 0, settings.unit)}</Text>
            </Pressable>
            <Pressable onPress={() => setEditing({ kind: 'increment', exercise: e })} style={styles.cell} accessibilityRole="button">
              <Text style={type.small}>Increment</Text>
              <Text style={[type.number, { fontSize: 17 }]}>+{toDisplay(e.incrementG, settings.unit)}</Text>
            </Pressable>
            <View style={styles.cell}>
              <Text style={type.small}>Misses in a row</Text>
              <Text style={[type.number, { fontSize: 17 }]}>{states[e.id]?.missStreak ?? 0}</Text>
            </View>
          </View>
        </Card>
      ))}

      <Text style={[type.heading, { marginTop: space(1) }]}>Rest timer</Text>
      <Text style={type.small}>After a set with all reps</Text>
      <Choice options={REST_GOOD} value={exercises[0]?.restSuccessS} label={fmtRest} onPick={(s) => setRest('restSuccessS', s)} />
      <Text style={type.small}>After a missed set</Text>
      <Choice options={REST_MISS} value={exercises[0]?.restFailS} label={fmtRest} onPick={(s) => setRest('restFailS', s)} />

      <Text style={[type.heading, { marginTop: space(1) }]}>Units and bar</Text>
      <Choice options={['kg', 'lb'] as Unit[]} value={settings.unit} label={(u) => u} onPick={switchUnit} />
      <Pressable onPress={() => setEditing({ kind: 'bar' })} accessibilityRole="button">
        <Card style={styles.row}>
          <Text style={type.body}>Bar weight</Text>
          <Text style={type.number}>{formatWeight(settings.barG, settings.unit)}</Text>
        </Card>
      </Pressable>

      <Text style={[type.heading, { marginTop: space(1) }]}>Plates at your gym</Text>
      <Text style={type.small}>
        Tap a size to turn it on or off. The plate breakdown and weight changes only use the plates you have.
      </Text>
      <View style={styles.plates}>
        {plateChoices.map((g) => {
          const on = settings.platesG.includes(g);
          return (
            <Pressable
              key={g}
              onPress={() => togglePlate(g)}
              style={[styles.plate, on && styles.optionOn]}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${toDisplay(g, settings.unit)} ${settings.unit} plate`}
            >
              <Text style={[type.body, on ? { color: '#1b1205', fontWeight: '700' } : { color: colors.muted }]}>
                {toDisplay(g, settings.unit)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Button label="Add another plate size" onPress={() => setEditing({ kind: 'plate' })} />
      <Text style={type.small}>Smallest jump you can load: {formatWeight(step, settings.unit)}.</Text>
      {smallJumps.length ? (
        <Text style={[type.small, { color: colors.accent }]}>
          {smallJumps.map((e) => e.name).join(', ')} {smallJumps.length === 1 ? 'goes' : 'go'} up by less than that, so
          the next weight rounds up to {formatWeight(step, settings.unit)} more.
        </Text>
      ) : null}

      <Text style={[type.heading, { marginTop: space(1) }]}>Backup</Text>
      <Text style={type.small}>Everything stays on this phone. Save a backup to Google Drive or email before changing phones.</Text>
      <Button label="Export backup" onPress={() => run(shareBackup)} />
      <Button label="Export sets as CSV" onPress={() => run(shareCsv)} />
      <Button
        label="Restore from backup"
        kind="danger"
        onPress={() =>
          Alert.alert('Restore from backup?', 'This replaces everything on this phone with the backup file.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Choose file',
              style: 'destructive',
              onPress: () =>
                run(async () => {
                  if (await pickAndRestoreBackup()) {
                    Alert.alert('Restored', 'Your workouts are back.');
                    onRestored();
                  }
                }),
            },
          ])
        }
      />
      <Text style={[type.small, { marginTop: space(2), textAlign: 'center' }]}>Ironlog 1.4 · free and offline</Text>

      <WeightDialog
        visible={editing !== null}
        title={
          editing?.kind === 'bar'
            ? 'Bar weight'
            : editing?.kind === 'plate'
              ? 'New plate size'
              : editing?.kind === 'weight'
              ? `${editing.exercise.name}: next weight`
              : editing
                ? `${editing.exercise.name}: increment`
                : ''
        }
        subtitle={editing?.kind === 'plate' ? 'The weight of one plate.' : undefined}
        valueG={
          editing?.kind === 'bar'
            ? settings.barG
            : editing?.kind === 'plate'
              ? Math.min(...settings.platesG, STANDARD_PLATES[settings.unit][0])
              : editing?.kind === 'weight'
              ? (states[editing.exercise.id]?.workingWeightG ?? 0)
              : (editing?.exercise.incrementG ?? 0)
        }
        stepG={editing?.kind === 'increment' || editing?.kind === 'plate' ? step / 2 : step}
        unit={settings.unit}
        allowZero={editing?.kind === 'increment'}
        onCancel={() => setEditing(null)}
        onSave={async (g) => {
          const db = await getDb();
          if (editing?.kind === 'plate') {
            setEditing(null);
            if (!settings.platesG.includes(g)) await run(() => savePlates([...settings.platesG, g]));
            return;
          }
          if (editing?.kind === 'bar') await repo.setSetting(db, 'bar_g', String(g));
          else if (editing?.kind === 'weight') await repo.setWorkingWeight(db, editing.exercise.id, g, new Date().toISOString());
          else if (editing?.kind === 'increment') await repo.updateExercise(db, editing.exercise.id, { incrementG: g });
          setEditing(null);
          reload();
        }}
      />
    </Screen>
  );
}

function Choice<T extends string | number>({
  options,
  value,
  label,
  onPick,
}: {
  options: T[];
  value: T | undefined;
  label: (v: T) => string;
  onPick: (v: T) => void;
}) {
  return (
    <View style={styles.choice}>
      {options.map((o) => (
        <Pressable
          key={String(o)}
          onPress={() => onPick(o)}
          style={[styles.option, value === o && styles.optionOn]}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === o }}
        >
          <Text style={[type.body, value === o && { color: '#1b1205', fontWeight: '700' }]}>{label(o)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cell: { flex: 1, minHeight: 48 },
  choice: { flexDirection: 'row', gap: space(1) },
  option: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plates: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1) },
  plate: {
    minWidth: 64,
    minHeight: 48,
    paddingHorizontal: space(1.5),
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionOn: { backgroundColor: colors.accent, borderColor: colors.accent },
});
