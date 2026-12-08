import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { getDb } from './src/db/database';
import { getActiveSession, getSettings } from './src/db/repo';
import { NavContext, TABS, type Nav, type Route } from './src/nav';
import { HistoryScreen } from './src/screens/HistoryScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { ProgressScreen } from './src/screens/ProgressScreen';
import { SessionScreen } from './src/screens/SessionScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { SetupScreen } from './src/screens/SetupScreen';
import { WorkoutScreen } from './src/screens/WorkoutScreen';
import { colors, type } from './src/ui/theme';

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Root />
    </SafeAreaProvider>
  );
}

function Root() {
  const [stack, setStack] = useState<Route[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [epoch, setEpoch] = useState(0);

  // On launch: first-run setup, or straight back into an unfinished workout.
  const boot = useCallback(async () => {
    try {
      const db = await getDb();
      const settings = await getSettings(db);
      if (!settings.setupDone) return setStack([{ name: 'setup' }]);
      const active = await getActiveSession(db);
      const fresh = active && Date.now() - Date.parse(active.started_at) < 6 * 60 * 60 * 1000;
      setStack(fresh ? [{ name: 'home' }, { name: 'workout', sessionId: active.id }] : [{ name: 'home' }]);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    boot();
  }, [boot]);

  const nav: Nav | null = useMemo(() => {
    if (!stack) return null;
    const route = stack[stack.length - 1];
    return {
      route,
      go: (r) =>
        setStack((s) => {
          const isTab = TABS.some((t) => t.name === r.name);
          // Tabs replace the whole stack; detail screens push on top.
          return isTab ? [r] : [...(s ?? []), r];
        }),
      back: () => setStack((s) => (s && s.length > 1 ? s.slice(0, -1) : [{ name: 'home' }])),
    };
  }, [stack]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!stack || stack.length <= 1) {
        if (stack?.[0]?.name && stack[0].name !== 'home' && stack[0].name !== 'setup') {
          setStack([{ name: 'home' }]);
          return true;
        }
        return false; // leave the app
      }
      setStack(stack.slice(0, -1));
      return true;
    });
    return () => sub.remove();
  }, [stack]);

  if (error) {
    return (
      <View style={[styles.root, { justifyContent: 'center', padding: 24 }]}>
        <Text style={type.heading}>Couldn't open the database</Text>
        <Text style={[type.small, { marginTop: 8 }]}>{error}</Text>
      </View>
    );
  }
  if (!nav) return <View style={styles.root} />;

  const r = nav.route;
  const showTabs = r.name === 'home' || r.name === 'history' || r.name === 'progress' || r.name === 'settings';

  return (
    <NavContext.Provider value={nav}>
      <View style={styles.root} key={epoch}>
        <View style={{ flex: 1 }}>
          {r.name === 'setup' && <SetupScreen onDone={() => setStack([{ name: 'home' }])} />}
          {r.name === 'home' && <HomeScreen summary={r.summary} finishedId={r.sessionId} />}
          {r.name === 'history' && <HistoryScreen />}
          {r.name === 'progress' && <ProgressScreen />}
          {r.name === 'settings' && (
            <SettingsScreen
              onRestored={() => {
                setEpoch((n) => n + 1);
                boot();
              }}
            />
          )}
          {r.name === 'workout' && <WorkoutScreen sessionId={r.sessionId} />}
          {r.name === 'session' && <SessionScreen sessionId={r.sessionId} />}
        </View>
        {showTabs && <TabBar current={r.name} go={nav.go} />}
      </View>
    </NavContext.Provider>
  );
}

function TabBar({ current, go }: { current: string; go: Nav['go'] }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabs, { paddingBottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = current === t.name;
        return (
          <Pressable
            key={t.name}
            onPress={() => go({ name: t.name })}
            style={styles.tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
          >
            <View style={[styles.tabMark, on && { backgroundColor: colors.accent }]} />
            <Text style={[styles.tabLabel, on && { color: colors.text, fontWeight: '700' }]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  tabs: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  tab: { flex: 1, alignItems: 'center', paddingTop: 8, minHeight: 56, justifyContent: 'center' },
  tabMark: { width: 24, height: 4, borderRadius: 2, marginBottom: 6, backgroundColor: 'transparent' },
  tabLabel: { color: colors.muted, fontSize: 13 },
});
