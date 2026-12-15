import type { ComponentRef, Ref } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { allRepsHit, extraScheme, extraWeight, workoutStats, type ShareSession } from '../domain/shareText';
import { toDisplay, type Unit } from '../domain/units';
import { colors } from './theme';

/** The image people see in Slack: dark card, one row per lift with its five set squares. */
export function ShareCard({ session, unit, ref }: { session: ShareSession; unit: Unit; ref?: Ref<ComponentRef<typeof View>> }) {
  const { volumeG, minutes } = workoutStats(session);
  const date = new Date(session.startedAt).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const w = (g: number) => `${toDisplay(g, unit)} ${unit}`;

  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <View style={styles.top}>
        <Text style={styles.brand}>IRONLOG</Text>
        <Text style={styles.date}>{date}</Text>
      </View>
      <Text style={styles.title}>Workout {session.templateId}</Text>

      {session.lifts.map((l) => {
        const hit = allRepsHit(l);
        return (
          <View key={l.name} style={styles.lift}>
            <View style={styles.liftHead}>
              <Text style={styles.liftName}>{l.name}</Text>
              <Text style={styles.liftWeight}>{w(l.weightG)}</Text>
            </View>
            <View style={styles.sets}>
              {l.reps.map((r, i) => {
                const full = r !== null && r >= l.targetReps;
                const partial = r !== null && !full;
                return (
                  <View key={i} style={[styles.set, full && styles.setFull, partial && styles.setPartial]}>
                    <Text style={[styles.setText, full && { color: '#1b1205' }]}>{r ?? ''}</Text>
                  </View>
                );
              })}
              <Text style={[styles.result, { color: hit ? colors.good : colors.muted }]}>
                {hit && l.outcome === 'success' && l.nextWeightG !== null
                  ? `next ${w(l.nextWeightG)}`
                  : l.outcome === 'deload' && l.nextWeightG !== null
                    ? `deload to ${w(l.nextWeightG)}`
                    : hit
                      ? 'all reps'
                      : 'repeat'}
              </Text>
            </View>
          </View>
        );
      })}

      {session.extras?.length ? (
        <View style={styles.extras}>
          {session.extras.map((e, i) => (
            <View key={`${e.name}-${i}`} style={styles.extra}>
              <Text style={styles.extraName}>+ {e.name}</Text>
              <Text style={styles.extraDetail}>
                {extraWeight(e, unit)} · {extraScheme(e)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.stats}>
        {minutes !== null ? (
          <View style={styles.stat}>
            <Text style={styles.statValue}>{minutes} min</Text>
            <Text style={styles.statLabel}>duration</Text>
          </View>
        ) : null}
        <View style={styles.stat}>
          <Text style={styles.statValue}>
            {Math.round(toDisplay(volumeG, unit)).toLocaleString()} {unit}
          </Text>
          <Text style={styles.statLabel}>total lifted</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>
            {session.lifts.filter(allRepsHit).length}/{session.lifts.length}
          </Text>
          <Text style={styles.statLabel}>lifts complete</Text>
        </View>
      </View>
      {session.note ? <Text style={styles.note}>“{session.note}”</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: 340, backgroundColor: colors.bg, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: colors.border },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { color: colors.accent, fontSize: 12, fontWeight: '800', letterSpacing: 2 },
  date: { color: colors.muted, fontSize: 12 },
  title: { color: colors.text, fontSize: 28, fontWeight: '800', marginTop: 6, marginBottom: 6 },
  lift: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.border },
  liftHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  liftName: { color: colors.text, fontSize: 16, fontWeight: '700' },
  liftWeight: { color: colors.text, fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  sets: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  set: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setFull: { backgroundColor: colors.accent, borderColor: colors.accent },
  setPartial: { backgroundColor: colors.accentDim, borderColor: colors.accent },
  setText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  result: { marginLeft: 'auto', fontSize: 12, fontWeight: '600' },
  extras: { paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border, gap: 4 },
  extra: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  extraName: { color: colors.text, fontSize: 13, fontWeight: '600' },
  extraDetail: { color: colors.muted, fontSize: 13, fontVariant: ['tabular-nums'] },
  stats: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, marginTop: 2 },
  stat: { flex: 1 },
  statValue: { color: colors.text, fontSize: 16, fontWeight: '800' },
  statLabel: { color: colors.muted, fontSize: 11, marginTop: 2 },
  note: { color: colors.muted, fontSize: 13, fontStyle: 'italic', marginTop: 12 },
});
