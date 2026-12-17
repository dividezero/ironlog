/**
 * End-to-end smoke test of the screens against a real (in-memory) SQLite database:
 * first run -> start workout A -> tap sets -> finish -> history -> progress -> settings.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, Share } from 'react-native';

jest.mock('../db/database', () => {
  const { memoryDb: make } = jest.requireActual('../test/nodeDb');
  const { migrate } = jest.requireActual('../db/migrate');
  let db: Promise<unknown> | null = null;
  return {
    getDb: () => (db ??= (async () => { const d = make(); await migrate(d); return d; })()),
  };
});
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  scheduleNotificationAsync: jest.fn(async () => 'n1'),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  AndroidImportance: { HIGH: 5 },
  SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
}));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(async () => 'file:///tmp/card.png') }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn(async () => undefined) }));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(async () => undefined), ImpactFeedbackStyle: { Light: 'light' } }));

jest.mock('expo-crypto', () => { let n = 0; return { randomUUID: () => `u${++n}` }; });
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaProvider: ({ children }: { children: unknown }) => children,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    SafeAreaView: View,
  };
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const App = require('../../App').default;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { captureRef } = require('react-native-view-shot');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { shareAsync } = require('expo-sharing');

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
async function settle() { for (let i = 0; i < 8; i++) await flush(); }

test('first run through a full workout', async () => {
  await render(<App />);
  await settle();

  // First run
  expect(screen.getByText('Welcome')).toBeTruthy();
  await fireEvent.press(screen.getByText('Save and start'));
  await settle();

  // Home shows workout A at the empty bar
  expect(screen.getByText('Workout A')).toBeTruthy();
  expect(screen.getAllByText('20 kg').length).toBe(3);
  await fireEvent.press(screen.getByText('Start workout A'));
  await settle();

  // Tap every squat set once (5 reps), bench sets once, row sets once
  const chips = screen.getAllByLabelText(/set \d, not done/);
  expect(chips.length).toBe(15);
  for (const c of chips) {
    await fireEvent.press(c);
    await settle();
  }
  // Lower one bench set to 4
  await fireEvent.press(screen.getByLabelText('Bench press set 5, 5 of 5 reps'));
  await settle();
  expect(screen.getByLabelText('Bench press set 5, 4 of 5 reps')).toBeTruthy();

  // Add an optional extra exercise after the main lifts
  await fireEvent.press(screen.getByText('+ Add exercise'));
  await settle();
  expect(screen.getByText('Add exercise')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Pick Lat pulldown'));
  await fireEvent.changeText(screen.getByLabelText('Weight in kg'), '40');
  await fireEvent.press(screen.getByText('Add'));
  await settle();
  expect(screen.getByText('Lat pulldown')).toBeTruthy();
  expect(screen.getByText('40 kg')).toBeTruthy();
  const extraSets = screen.getAllByLabelText(/Lat pulldown set \d, not done/);
  expect(extraSets).toHaveLength(3);
  await fireEvent.press(extraSets[0]);
  await settle();
  expect(screen.getByLabelText('Lat pulldown set 1, 10 of 10 reps')).toBeTruthy();

  // Finish (all logged, no confirm needed)
  await fireEvent.press(screen.getByText('Finish'));
  await settle();
  expect(screen.getByText('Workout saved')).toBeTruthy();
  expect(screen.getByText(/Squat: 22.5 kg next time/)).toBeTruthy();
  expect(screen.getByText(/Bench press: 20 kg next time/)).toBeTruthy();
  expect(screen.getByText('Workout B')).toBeTruthy();

  // Share the finished workout: preview card, then image and text
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  await fireEvent.press(screen.getByText('Share workout'));
  await settle();
  expect(screen.getByText('IRONLOG')).toBeTruthy();
  expect(screen.getByText('2/3')).toBeTruthy();
  expect(screen.getAllByText('next 22.5 kg')).toHaveLength(2); // squat and row
  await fireEvent.press(screen.getByText('Share image'));
  await settle();
  expect(captureRef).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ format: 'png', width: 1080 }));
  expect(shareAsync).toHaveBeenCalledWith('file:///tmp/card.png', expect.objectContaining({ mimeType: 'image/png' }));
  await fireEvent.press(screen.getByText('Share as text'));
  await settle();
  const message = (share.mock.calls[0][0] as { message: string }).message;
  expect(message).toContain('*Workout A*');
  expect(message).toContain('✅ Squat: 20 kg, 5×5 → next 22.5 kg');
  expect(message).toContain('❌ Bench press: 20 kg, 5/5/5/5/4');
  expect(message).toContain('➕ Lat pulldown: 40 kg, 10');
  await fireEvent.press(screen.getByText('Close'));
  await settle();

  // History
  await fireEvent.press(screen.getByText('History'));
  await settle();
  expect(screen.getByText('Workout A')).toBeTruthy();
  expect(screen.getByText('+ Lat pulldown')).toBeTruthy();
  await fireEvent.press(screen.getByText('Workout A'));
  await settle();
  expect(screen.getByText(/Missed, weight repeated/)).toBeTruthy();
  expect(screen.getByText('Extra exercise')).toBeTruthy();

  // Progress and Settings render
  await fireEvent.press(screen.getByText('Back'));
  await settle();
  await fireEvent.press(screen.getByText('Progress'));
  await settle();
  expect(screen.getByText('Current working weight')).toBeTruthy();
  await fireEvent.press(screen.getByText('Settings'));
  await settle();
  expect(screen.getByText('Export backup')).toBeTruthy();

  // Turn off the 25 kg and 1.25 kg plates: the smallest jump becomes 5 kg.
  expect(screen.getByText('Smallest jump you can load: 2.5 kg.')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('25 kg plate'));
  await settle();
  await fireEvent.press(screen.getByLabelText('1.25 kg plate'));
  await settle();
  expect(screen.getByLabelText('25 kg plate').props.accessibilityState).toEqual({ checked: false });
  expect(screen.getByText('Smallest jump you can load: 5 kg.')).toBeTruthy();
});

test('finishing with unlogged sets asks first', async () => {
  const spy = jest.spyOn(Alert, 'alert');
  await render(<App />);
  await settle();
  await fireEvent.press(screen.getByText('Start workout B'));
  await settle();
  await fireEvent.press(screen.getByText('Finish'));
  await settle();
  expect(spy).toHaveBeenCalledWith('Finish workout?', '11 sets are not logged and will count as missed.', expect.any(Array));
});
