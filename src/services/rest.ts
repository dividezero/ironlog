import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL = 'rest-timer';
let scheduledId: string | null = null;
let ready: Promise<boolean> | null = null;

// While the app is open the in-app timer handles the end of rest, so don't also pop a banner.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

/** Creates the Android channel and asks for notification permission once. */
export function prepareRestNotifications(): Promise<boolean> {
  if (!ready) {
    ready = (async () => {
      try {
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync(CHANNEL, {
            name: 'Rest timer',
            importance: Notifications.AndroidImportance.HIGH,
            vibrationPattern: [0, 400, 200, 400],
            enableVibrate: true,
          });
        }
        const current = await Notifications.getPermissionsAsync();
        if (current.granted) return true;
        const asked = await Notifications.requestPermissionsAsync();
        return asked.granted;
      } catch {
        return false;
      }
    })();
  }
  return ready;
}

/** Replaces any pending rest alert with one that fires in `seconds`. */
export async function scheduleRestEnd(seconds: number, body: string): Promise<void> {
  await cancelRestEnd();
  if (!(await prepareRestNotifications())) return;
  try {
    scheduledId = await Notifications.scheduleNotificationAsync({
      content: { title: 'Rest is over', body, sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(1, seconds), channelId: CHANNEL },
    });
  } catch {
    scheduledId = null;
  }
}

export async function cancelRestEnd(): Promise<void> {
  if (scheduledId) {
    const id = scheduledId;
    scheduledId = null;
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      // already fired or gone
    }
  }
}
