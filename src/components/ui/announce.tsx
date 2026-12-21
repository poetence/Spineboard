import { useEffect, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text } from 'react-native';

// Tells screen-reader users about a change they can't see happen, such as a new pair of books to
// compare. Native: an announcement. Web: react-native-web's announceForAccessibility does
// nothing, and a live region is only read when text changes inside one that was already on the
// page (not when a new region arrives with its text), so one persistent region, <LiveRegion />
// in the root layout, holds the latest message.

let message = '';
const listeners = new Set<() => void>();
let pending: ReturnType<typeof setTimeout> | undefined;

function setMessage(next: string) {
  message = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function announce(text: string) {
  if (!text) return;
  if (Platform.OS !== 'web') {
    AccessibilityInfo.announceForAccessibility(text);
    return;
  }
  // Empty the region first, so the same words said twice in a row are still a change.
  clearTimeout(pending);
  setMessage('');
  pending = setTimeout(() => setMessage(text), 50);
}

// Announces `message` when it mounts and whenever it changes.
export function Announce({ message: text }: { message: string }) {
  useEffect(() => announce(text), [text]);
  return null;
}

// Render once, in the root layout. Nothing on native.
export function LiveRegion() {
  const text = useSyncExternalStore(
    subscribe,
    () => message,
    () => '',
  );
  if (Platform.OS !== 'web') return null;
  return (
    <Text accessibilityLiveRegion="polite" style={styles.hidden}>
      {text}
    </Text>
  );
}

// The usual visually-hidden pattern: present for assistive tech, invisible and unclickable.
const styles = StyleSheet.create({
  hidden: {
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
    opacity: 0,
    pointerEvents: 'none',
  },
});
