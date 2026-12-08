import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { getDb } from '../db/database';
import * as repo from '../db/repo';
import { DEFAULT_EXERCISES, type ExerciseId } from '../domain/program';
import { DEFAULT_GEAR, formatWeight, type Unit } from '../domain/units';
import { Button } from '../ui/Button';
import { Card, Screen } from '../ui/Screen';
import { colors, space, type } from '../ui/theme';
import { WeightDialog } from '../ui/WeightDialog';

function defaults(unit: Unit): Record<ExerciseId, number> {
  const bar = DEFAULT_GEAR[unit].barG;
  const dead = unit === 'kg' ? 40000 : 43091; // 40 kg or 95 lb
  return { squat: bar, bench: bar, row: bar, ohp: bar, deadlift: dead };
}

/** First run: choose units and starting weights. */
export function SetupScreen({ onDone }: { onDone: () => void }) {
  const [unit, setUnit] = useState<Unit>('kg');
  const [weights, setWeights] = useState(defaults('kg'));
  const [editing, setEditing] = useState<ExerciseId | null>(null);
  const step = 2 * Math.min(...DEFAULT_GEAR[unit].platesG);

  const pickUnit = (u: Unit) => {
    setUnit(u);
    setWeights(defaults(u));
  };

  return (
    <Screen
      title="Welcome"
      footer={
        <Button
          label="Save and start"
          kind="primary"
          onPress={async () => {
            await repo.completeSetup(await getDb(), unit, weights, new Date().toISOString());
            onDone();
          }}
        />
      }
    >
      <Text style={type.body}>Two workouts, A and B, alternating. Hit all your reps and the weight goes up next time.</Text>
      <Text style={[type.heading, { marginTop: space(1) }]}>Units</Text>
      <View style={styles.toggle}>
        {(['kg', 'lb'] as const).map((u) => (
          <Pressable
            key={u}
            onPress={() => pickUnit(u)}
            style={[styles.option, unit === u && styles.optionOn]}
            accessibilityRole="radio"
            accessibilityState={{ checked: unit === u }}
          >
            <Text style={[type.heading, unit === u && { color: '#1b1205' }]}>{u}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={[type.heading, { marginTop: space(1) }]}>Starting weights</Text>
      <Text style={type.small}>New to 5x5? Start light, with the empty bar. Tap a lift to change it.</Text>
      {DEFAULT_EXERCISES.map((e) => (
        <Pressable key={e.id} onPress={() => setEditing(e.id)} accessibilityRole="button">
          <Card style={styles.row}>
            <Text style={type.body}>{e.name}</Text>
            <Text style={type.number}>{formatWeight(weights[e.id], unit)}</Text>
          </Card>
        </Pressable>
      ))}
      <WeightDialog
        visible={editing !== null}
        title={editing ? DEFAULT_EXERCISES.find((e) => e.id === editing)!.name : ''}
        subtitle="Starting working weight"
        valueG={editing ? weights[editing] : 0}
        stepG={step}
        unit={unit}
        onCancel={() => setEditing(null)}
        onSave={(g) => {
          if (editing) setWeights({ ...weights, [editing]: g });
          setEditing(null);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  toggle: { flexDirection: 'row', gap: space(1.5) },
  option: {
    flex: 1,
    minHeight: 56,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
