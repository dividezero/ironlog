import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, space, type } from './theme';

interface Props {
  title: string;
  right?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
}

/** Page frame: title at the top, scrolling content, optional footer pinned at the bottom (thumb reach). */
export function Screen({ title, right, children, footer, scroll = true }: Props) {
  const insets = useSafeAreaInsets();
  const Body = scroll ? ScrollView : View;
  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Text style={type.title} accessibilityRole="header">
          {title}
        </Text>
        {right}
      </View>
      <Body style={{ flex: 1 }} {...(scroll ? { contentContainerStyle: styles.content, keyboardShouldPersistTaps: 'handled' as const } : {})}>
        {scroll ? children : <View style={[styles.content, { flex: 1 }]}>{children}</View>}
      </Body>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: object }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space(2),
    paddingTop: space(2),
    paddingBottom: space(1),
  },
  content: { padding: space(2), gap: space(1.5) },
  footer: { padding: space(2), paddingTop: space(1), gap: space(1), borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg },
  card: { backgroundColor: colors.surface, borderRadius: 14, padding: space(2), borderWidth: 1, borderColor: colors.border },
});
