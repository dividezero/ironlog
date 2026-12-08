import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Alert, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { loadShareable, shareAsImage, shareAsText, type Shareable } from '../services/share';
import { Button } from './Button';
import { ShareCard } from './ShareCard';
import { colors, space, type } from './theme';

/** Preview of the workout card with "Share image" and "Share as text". */
export function ShareDialog({ sessionId, onClose }: { sessionId: string | null; onClose: () => void }) {
  const [data, setData] = useState<Shareable | null>(null);
  const [busy, setBusy] = useState(false);
  const card = useRef<ComponentRef<typeof View>>(null);

  useEffect(() => {
    setData(null);
    if (sessionId) loadShareable(sessionId).then(setData);
  }, [sessionId]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert("Couldn't share", e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={sessionId !== null} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <Text style={[type.heading, { textAlign: 'center' }]}>Share workout</Text>
        <ScrollView contentContainerStyle={styles.preview}>
          {data ? <ShareCard ref={card} session={data.session} unit={data.unit} /> : null}
        </ScrollView>
        <View style={styles.actions}>
          <Button label="Share image" kind="primary" disabled={!data || busy} onPress={() => run(() => shareAsImage(card))} />
          <View style={{ flexDirection: 'row', gap: space(1.5) }}>
            <Button label="Share as text" disabled={!data || busy} onPress={() => data && run(() => shareAsText(data))} style={{ flex: 1 }} />
            <Button label="Close" onPress={onClose} style={{ flex: 1 }} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface, paddingTop: space(4) },
  preview: { alignItems: 'center', padding: space(2) },
  actions: { padding: space(2), gap: space(1.5) },
});
