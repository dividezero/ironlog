import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as repo from '../db/repo';
import { formatWeight } from '../domain/units';
import { useNav } from '../nav';
import { Card, Screen } from '../ui/Screen';
import { colors, space, type } from '../ui/theme';
import { useData } from './useData';

export function HistoryScreen() {
  const nav = useNav();
  const { data } = useData(async (db) => ({ items: await repo.listHistory(db), settings: await repo.getSettings(db) }));

  return (
    <Screen title="History">
      {data && data.items.length === 0 ? (
        <Text style={type.small}>No finished workouts yet. They'll show up here, newest first.</Text>
      ) : null}
      {data?.items.map((item) => (
        <Pressable key={item.id} onPress={() => nav.go({ name: 'session', sessionId: item.id })} accessibilityRole="button">
          <Card>
            <View style={styles.row}>
              <Text style={type.heading}>{new Date(item.startedAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</Text>
              <Text style={type.small}>Workout {item.templateId}</Text>
            </View>
            {item.lifts.map((l) => (
              <View key={l.name} style={[styles.row, { marginTop: space(0.75) }]}>
                <Text style={type.body}>{l.name}</Text>
                <Text style={[type.body, { color: l.outcome === 'success' ? colors.good : colors.bad }]}>
                  {formatWeight(l.weightG, data.settings.unit)} {l.outcome === 'success' ? '✓' : '✗'}
                </Text>
              </View>
            ))}
            {item.accessories.length ? (
              <Text style={[type.small, { marginTop: space(0.75) }]}>+ {item.accessories.join(', ')}</Text>
            ) : null}
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
});
