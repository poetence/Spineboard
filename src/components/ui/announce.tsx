import { useEffect } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text } from 'react-native';

// Tells screen-reader users about a change they can't see happen, such as a new pair of books to
// compare. Native: an announcement each time the message changes. Web: a visually hidden polite
// live region (react-native-web's announceForAccessibility does nothing).
export function Announce({ message }: { message: string }) {
  useEffect(() => {
    if (Platform.OS !== 'web' && message) AccessibilityInfo.announceForAccessibility(message);
  }, [message]);
  if (Platform.OS !== 'web') return null;
  return (
    <Text accessibilityLiveRegion="polite" style={styles.hidden}>
      {message}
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
