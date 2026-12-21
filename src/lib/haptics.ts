import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

// Light, sparing haptics: a tick when you choose something, a success when something you made
// lands. Never for errors or nudges. Phones only (web has no equivalent worth the noise), and a
// failure (no motor, haptics off in system settings) is silently ignored.
function fire(effect: () => Promise<void>): void {
  if (Platform.OS === 'web') return;
  try {
    void Promise.resolve(effect()).catch(() => {});
  } catch {
    // Not available on this device.
  }
}

export const haptics = {
  // Picking between options: a comparison, a bucket, a star rating step.
  select: () => fire(() => Haptics.selectionAsync()),
  // A small physical press: follow, shelve.
  tap: () => fire(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  // Something you made was saved: a read logged, a book placed.
  success: () => fire(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
};
