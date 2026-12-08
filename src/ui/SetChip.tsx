import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from './theme';

interface Props {
  repsDone: number | null;
  targetReps: number;
  label: string;
  onPress: () => void;
}

/** A rounded-square set button: outline when not done, solid when all reps done, tinted with the count when short. */
export function SetChip({ repsDone, targetReps, label, onPress }: Props) {
  const full = repsDone !== null && repsDone >= targetReps;
  const partial = repsDone !== null && !full;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${repsDone === null ? 'not done' : `${repsDone} of ${targetReps} reps`}`}
      style={({ pressed }) => [styles.chip, full && styles.full, partial && styles.partial, pressed && { transform: [{ scale: 0.94 }] }]}
    >
      {repsDone !== null ? (
        <Text style={[styles.count, full && styles.fullCount]}>{repsDone}</Text>
      ) : (
        <View />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    width: 52,
    height: 52,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  full: { backgroundColor: colors.accent, borderColor: colors.accent },
  partial: { backgroundColor: colors.accentDim, borderColor: colors.accent },
  count: { fontSize: 20, fontWeight: '700', color: colors.text },
  fullCount: { color: '#1b1205' },
});
