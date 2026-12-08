import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { openDatabase } from './src/db/database';

export default function App() {
  const [status, setStatus] = useState('Opening database…');

  useEffect(() => {
    openDatabase()
      .then(async (db) => {
        const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM exercise');
        setStatus(`Database ready: ${row?.n ?? 0} lifts`);
      })
      .catch((e: unknown) => setStatus(`Database error: ${String(e)}`));
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Ironlog</Text>
      <Text style={styles.status}>{status}</Text>
      <StatusBar style="light" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1c1d20', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#f2f2f2', fontSize: 32, fontWeight: '700' },
  status: { color: '#a0a3a8', fontSize: 14, marginTop: 8 },
});
