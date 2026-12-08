import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { fromDisplay, toDisplay, type Unit } from '../domain/units';
import { Button } from './Button';
import { colors, space, type } from './theme';

interface Props {
  visible: boolean;
  title: string;
  subtitle?: string;
  valueG: number;
  stepG: number;
  unit: Unit;
  allowZero?: boolean;
  onCancel: () => void;
  onSave: (grams: number) => void;
}

/** Number entry with big -/+ step buttons, for weights and increments. */
export function WeightDialog({ visible, title, subtitle, valueG, stepG, unit, allowZero, onCancel, onSave }: Props) {
  const [text, setText] = useState(String(toDisplay(valueG, unit)));
  useEffect(() => {
    if (visible) setText(String(toDisplay(valueG, unit)));
  }, [visible, valueG, unit]);

  const parsed = Number(text.replace(',', '.'));
  const valid = Number.isFinite(parsed) && (allowZero ? parsed >= 0 : parsed > 0) && parsed < 2000;
  const bump = (dir: 1 | -1) => {
    const g = Math.max(0, fromDisplay(valid ? parsed : 0, unit) + dir * stepG);
    setText(String(toDisplay(g, unit)));
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable style={styles.card} onPress={() => undefined}>
          <Text style={type.heading}>{title}</Text>
          {subtitle ? <Text style={[type.small, { marginTop: 4 }]}>{subtitle}</Text> : null}
          <View style={styles.row}>
            <Button label="−" onPress={() => bump(-1)} style={styles.step} />
            <View style={styles.inputWrap}>
              <TextInput
                value={text}
                onChangeText={setText}
                keyboardType="decimal-pad"
                selectTextOnFocus
                style={styles.input}
                accessibilityLabel={`${title} in ${unit}`}
              />
              <Text style={type.small}>{unit}</Text>
            </View>
            <Button label="+" onPress={() => bump(1)} style={styles.step} />
          </View>
          <View style={styles.actions}>
            <Button label="Cancel" onPress={onCancel} style={{ flex: 1 }} />
            <Button
              label="Save"
              kind="primary"
              disabled={!valid}
              onPress={() => onSave(fromDisplay(parsed, unit))}
              style={{ flex: 1 }}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: space(3) },
  card: { backgroundColor: colors.surface, borderRadius: 16, padding: space(3), borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', marginTop: space(3), gap: space(1.5) },
  step: { width: 64 },
  inputWrap: { flex: 1, alignItems: 'center' },
  input: {
    width: '100%',
    textAlign: 'center',
    fontSize: 32,
    fontWeight: '700',
    color: colors.text,
    borderBottomWidth: 2,
    borderBottomColor: colors.accent,
    paddingVertical: 4,
  },
  actions: { flexDirection: 'row', gap: space(1.5), marginTop: space(3) },
});
