import { usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform } from 'react-native';

// Asks before leaving a screen throws away what was typed on it: swiping a sheet down, the back
// button or gesture, or closing the page on web. Call the returned function just before leaving
// on purpose (after saving, say), so that doesn't ask.
//
// While `saving`, the screen stays until the request settles: it can't be called back, so neither
// "discard" nor "not saved" would be true, and a failure still has the text to try again with.
export function useDiscardGuard(dirty: boolean, saving: boolean): () => void {
  const { t } = useTranslation();
  const [leaving, setLeaving] = useState(false);
  const disable = usePreventRemove((dirty || saving) && !leaving, ({ repeat }) => {
    if (saving) return;
    const discard = () => {
      setLeaving(true);
      repeat();
    };
    // react-native-web has no Alert.
    if (Platform.OS === 'web') {
      if (window.confirm(`${t('discard.title')}\n${t('discard.body')}`)) discard();
      return;
    }
    Alert.alert(t('discard.title'), t('discard.body'), [
      { text: t('discard.keep'), style: 'cancel' },
      { text: t('discard.confirm'), style: 'destructive', onPress: discard },
    ]);
  });
  return () => {
    setLeaving(true);
    disable();
  };
}
