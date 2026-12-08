import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import * as repo from '../db/repo';
import type { ExerciseId } from '../domain/program';
import { formatWeight, toDisplay } from '../domain/units';
import { Card, Screen } from '../ui/Screen';
import { colors, space, type } from '../ui/theme';
import { useData } from './useData';

export function ProgressScreen() {
  const [lift, setLift] = useState<ExerciseId>('squat');
  const { width } = useWindowDimensions();
  const { data } = useData(
    async (db) => ({
      exercises: await repo.getExercises(db),
      points: await repo.weightHistory(db, lift),
      settings: await repo.getSettings(db),
      states: await repo.getLiftStates(db),
    }),
    [lift],
  );

  const chartW = width - space(4) - space(4);
  const chartH = 220;

  return (
    <Screen title="Progress">
      <View style={styles.pills}>
        {data?.exercises.map((e) => (
          <Pressable
            key={e.id}
            onPress={() => setLift(e.id)}
            style={[styles.pill, lift === e.id && styles.pillOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: lift === e.id }}
          >
            <Text style={[type.body, { fontSize: 14 }, lift === e.id && { color: '#1b1205', fontWeight: '700' }]}>{e.name}</Text>
          </Pressable>
        ))}
      </View>
      {data ? (
        <Card>
          <Text style={type.small}>Current working weight</Text>
          <Text style={type.title}>{formatWeight(data.states[lift]?.workingWeightG ?? 0, data.settings.unit)}</Text>
          {data.points.length < 2 ? (
            <Text style={[type.small, { marginTop: space(2) }]}>
              The chart appears after two finished workouts with this lift.
            </Text>
          ) : (
            <Chart points={data.points} unit={data.settings.unit} w={chartW} h={chartH} />
          )}
          {data.points.length ? (
            <Text style={[type.small, { marginTop: space(1) }]}>
              {data.points.length} workouts · solid dot = all reps, hollow = missed
            </Text>
          ) : null}
        </Card>
      ) : null}
    </Screen>
  );
}

function Chart({ points, unit, w, h }: { points: repo.WeightPoint[]; unit: 'kg' | 'lb'; w: number; h: number }) {
  const padL = 44;
  const padR = 8;
  const padT = 12;
  const padB = 24;
  const ys = points.map((p) => p.weightG);
  let lo = Math.min(...ys);
  let hi = Math.max(...ys);
  if (hi === lo) {
    lo -= 5000;
    hi += 5000;
  }
  const x = (i: number) => padL + (i / (points.length - 1)) * (w - padL - padR);
  const y = (g: number) => padT + (1 - (g - lo) / (hi - lo)) * (h - padT - padB);
  const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

  return (
    <Svg width={w} height={h} style={{ marginTop: space(2) }} accessibilityLabel="Working weight over time">
      <Line x1={padL} x2={w - padR} y1={y(hi)} y2={y(hi)} stroke={colors.border} strokeWidth={1} />
      <Line x1={padL} x2={w - padR} y1={y(lo)} y2={y(lo)} stroke={colors.border} strokeWidth={1} />
      <SvgText x={padL - 6} y={y(hi) + 4} fill={colors.muted} fontSize={11} textAnchor="end">
        {String(toDisplay(hi, unit))}
      </SvgText>
      <SvgText x={padL - 6} y={y(lo) + 4} fill={colors.muted} fontSize={11} textAnchor="end">
        {String(toDisplay(lo, unit))}
      </SvgText>
      <Polyline
        points={points.map((p, i) => `${x(i)},${y(p.weightG)}`).join(' ')}
        fill="none"
        stroke={colors.accent}
        strokeWidth={2}
      />
      {points.map((p, i) => (
        <Circle
          key={i}
          cx={x(i)}
          cy={y(p.weightG)}
          r={4}
          fill={p.outcome === 'success' ? colors.accent : colors.bg}
          stroke={colors.accent}
          strokeWidth={2}
        />
      ))}
      <SvgText x={padL} y={h - 6} fill={colors.muted} fontSize={11}>
        {day(points[0].date)}
      </SvgText>
      <SvgText x={w - padR} y={h - 6} fill={colors.muted} fontSize={11} textAnchor="end">
        {day(points[points.length - 1].date)}
      </SvgText>
    </Svg>
  );
}

const styles = StyleSheet.create({
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1) },
  pill: {
    paddingHorizontal: space(1.5),
    paddingVertical: space(1),
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 40,
    justifyContent: 'center',
  },
  pillOn: { backgroundColor: colors.accent, borderColor: colors.accent },
});
