import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { AccessoryChoice, NewAccessory } from '../db/repo';
import { cleanAccessoryName, DEFAULT_ACCESSORY, SUGGESTED_ACCESSORIES } from '../domain/accessories';
import { fromDisplay, toDisplay, type Unit } from '../domain/units';
import { Button } from './Button';
import { colors, space, type } from './theme';

interface Props {
  visible: boolean;
  /** Accessories logged before, most recent first. */
  choices: AccessoryChoice[];
  stepG: number;
  unit: Unit;
  onCancel: () => void;
  onAdd: (input: NewAccessory) => void;
}

/** Picks or types an accessory exercise and its sets, reps and weight. Prefills from the last time it was done. */
export function AccessoryDialog({ visible, choices, stepG, unit, onCancel, onAdd }: Props) {
  const [name, setName] = useState('');
  const [sets, setSets] = useState(DEFAULT_ACCESSORY.sets);
  const [reps, setReps] = useState(DEFAULT_ACCESSORY.reps);
  const [weight, setWeight] = useState('0');

  useEffect(() => {
    if (!visible) return;
    setName('');
    setSets(DEFAULT_ACCESSORY.sets);
    setReps(DEFAULT_ACCESSORY.reps);
    setWeight('0');
  }, [visible]);

  const known = choices.map((c) => c.name);
  const pool = [...known, ...SUGGESTED_ACCESSORIES.filter((n) => !known.some((k) => k.toLowerCase() === n.toLowerCase()))];
  const typed = name.trim().toLowerCase();
  const shown = pool.filter((n) => !typed || (n.toLowerCase().includes(typed) && n.toLowerCase() !== typed)).slice(0, 8);

  const pick = (n: string) => {
    setName(n);
    const last = choices.find((c) => c.name === n)?.last;
    if (last) {
      setSets(last.sets || DEFAULT_ACCESSORY.sets);
      setReps(last.reps);
      setWeight(String(toDisplay(last.weightG, unit)));
    }
  };

  const parsed = Number(weight.replace(',', '.'));
  const weightOk = Number.isFinite(parsed) && parsed >= 0 && parsed < 2000;
  const valid = cleanAccessoryName(name) !== '' && weightOk;
  const bumpWeight = (dir: 1 | -1) => {
    const g = Math.max(0, fromDisplay(weightOk ? parsed : 0, unit) + dir * stepG);
    setWeight(String(toDisplay(g, unit)));
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable style={styles.card} onPress={() => undefined}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={type.heading}>Add exercise</Text>
            <Text style={[type.small, { marginTop: 4 }]}>Optional extra. It doesn't change your 5×5 weights.</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Exercise name, e.g. Lat pulldown"
              placeholderTextColor={colors.muted}
              autoCapitalize="sentences"
              style={styles.name}
              accessibilityLabel="Exercise name"
            />
            {shown.length ? (
              <View style={styles.suggestions}>
                {shown.map((n) => (
                  <Pressable key={n} onPress={() => pick(n)} style={styles.suggestion} accessibilityRole="button" accessibilityLabel={`Pick ${n}`}>
                    <Text style={type.body}>{n}</Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            <Stepper label="Sets" value={sets} min={1} max={20} onChange={setSets} />
            <Stepper label="Reps" value={reps} min={1} max={100} onChange={setReps} />
            <View style={styles.stepRow}>
              <Text style={[type.body, styles.stepLabel]}>Weight</Text>
              <Button label="−" onPress={() => bumpWeight(-1)} style={styles.step} />
              <View style={styles.weightWrap}>
                <TextInput
                  value={weight}
                  onChangeText={setWeight}
                  keyboardType="decimal-pad"
                  selectTextOnFocus
                  style={styles.weight}
                  accessibilityLabel={`Weight in ${unit}`}
                />
                <Text style={type.small}>{weightOk && parsed === 0 ? 'bodyweight' : unit}</Text>
              </View>
              <Button label="+" onPress={() => bumpWeight(1)} style={styles.step} />
            </View>

            <View style={styles.actions}>
              <Button label="Cancel" onPress={onCancel} style={{ flex: 1 }} />
              <Button
                label="Add"
                kind="primary"
                disabled={!valid}
                onPress={() => onAdd({ name: cleanAccessoryName(name), sets, reps, weightG: fromDisplay(parsed, unit) })}
                style={{ flex: 1 }}
              />
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <View style={styles.stepRow}>
      <Text style={[type.body, styles.stepLabel]}>{label}</Text>
      <Button label="−" onPress={() => onChange(Math.max(min, value - 1))} style={styles.step} />
      <Text style={[type.number, styles.stepValue]} accessibilityLabel={`${label}: ${value}`}>
        {value}
      </Text>
      <Button label="+" onPress={() => onChange(Math.min(max, value + 1))} style={styles.step} />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: space(2) },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: space(2.5),
    borderWidth: 1,
    borderColor: colors.border,
    maxHeight: '90%',
  },
  name: {
    marginTop: space(2),
    color: colors.text,
    fontSize: 18,
    borderBottomWidth: 2,
    borderBottomColor: colors.accent,
    paddingVertical: 6,
  },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1), marginTop: space(1.5) },
  suggestion: {
    paddingHorizontal: space(1.5),
    paddingVertical: space(1),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), marginTop: space(2) },
  stepLabel: { width: 60 },
  step: { width: 56, minHeight: 48 },
  stepValue: { flex: 1, textAlign: 'center' },
  weightWrap: { flex: 1, alignItems: 'center' },
  weight: {
    width: '100%',
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
    borderBottomWidth: 2,
    borderBottomColor: colors.accent,
    paddingVertical: 2,
  },
  actions: { flexDirection: 'row', gap: space(1.5), marginTop: space(3) },
});
