// Scanning a book's barcode: camera permission, then the viewfinder, then the book's page.
// The camera only runs while this screen is the one on top (not under another screen, and not
// while the app is in the background), and nothing is recorded.
import { type BarcodeScanningResult, CameraView, useCameraPermissions } from 'expo-camera';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, AppState, Linking, StyleSheet, View } from 'react-native';

import { Announce } from '@/components/ui/announce';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { Screen } from '@/components/ui/screen';
import { useResolveBook } from '@/features/books/queries';
import { ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/error-message';
import { haptics } from '@/lib/haptics';
import { radius, space, useColors } from '@/theme';

import { isbnFromBarcode } from './isbn';

type Status =
  | { kind: 'scanning'; rejected: boolean }
  | { kind: 'looking'; isbn: string }
  | { kind: 'failed'; message: string };

export function IsbnScanner() {
  const { t } = useTranslation();
  const colors = useColors();
  const [permission, requestPermission] = useCameraPermissions();
  const focused = useIsFocused();
  const active = useSyncExternalStore(
    subscribeAppState,
    () => !HIDDEN_STATES.has(AppState.currentState),
  );
  const resolve = useResolveBook();
  const [status, setStatus] = useState<Status>({ kind: 'scanning', rejected: false });
  // The camera reports a barcode many times a second, often before the screen re-renders.
  const looking = useRef(false);
  // A lookup that finishes after the scanner was left (or covered) mustn't navigate.
  const onScreen = useRef(true);
  useEffect(() => {
    onScreen.current = focused;
  }, [focused]);
  useEffect(
    () => () => {
      onScreen.current = false;
    },
    [],
  );

  async function scanned({ data }: BarcodeScanningResult) {
    const isbn = isbnFromBarcode(data);
    if (!isbn) {
      if (status.kind === 'scanning' && !status.rejected)
        setStatus({ kind: 'scanning', rejected: true });
      return;
    }
    if (looking.current) return;
    looking.current = true;
    setStatus({ kind: 'looking', isbn });
    haptics.select();
    try {
      const workId = await resolve.mutateAsync({ source: 'isbn', id: isbn });
      if (!onScreen.current) {
        setStatus({ kind: 'scanning', rejected: false });
        return;
      }
      haptics.success();
      router.replace({ pathname: '/book/[id]', params: { id: workId } });
    } catch (err) {
      if (!onScreen.current) {
        setStatus({ kind: 'scanning', rejected: false });
        return;
      }
      setStatus({
        kind: 'failed',
        message:
          err instanceof ApiError && err.code === 'book_not_found'
            ? t('scan.notFound', { isbn })
            : errorMessage(t, err),
      });
    } finally {
      looking.current = false;
    }
  }

  if (!permission) {
    return (
      <Screen centered underHeader>
        <ActivityIndicator color={colors.oxblood} accessibilityLabel={t('common.loading')} />
      </Screen>
    );
  }

  if (!permission.granted) {
    return (
      <Screen centered underHeader>
        <View style={styles.gap}>
          <AppText>
            {permission.canAskAgain ? t('scan.permissionBody') : t('scan.deniedBody')}
          </AppText>
          {permission.canAskAgain ? (
            <Button label={t('scan.allow')} onPress={() => void requestPermission()} />
          ) : (
            <Button label={t('scan.openSettings')} onPress={() => void Linking.openSettings()} />
          )}
          <Button variant="ghost" label={t('scan.searchInstead')} onPress={() => router.back()} />
        </View>
      </Screen>
    );
  }

  const message =
    status.kind === 'looking'
      ? t('scan.looking', { isbn: status.isbn })
      : status.kind === 'scanning' && status.rejected
        ? t('scan.notIsbn')
        : null;

  return (
    <Screen underHeader>
      <AppText>{t('scan.instructions')}</AppText>
      <View style={[styles.viewfinder, { borderColor: colors.outline }]}>
        {focused && active ? (
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['ean13'] }}
            onBarcodeScanned={status.kind === 'scanning' ? (r) => void scanned(r) : undefined}
            accessibilityLabel={t('scan.viewfinder')}
          />
        ) : null}
      </View>
      {message ? (
        <View style={styles.row}>
          {status.kind === 'looking' ? <ActivityIndicator color={colors.oxblood} /> : null}
          <AppText color="fadedInk" style={styles.flex}>
            {message}
          </AppText>
          <Announce message={message} />
        </View>
      ) : null}
      {status.kind === 'failed' ? (
        <>
          <FormMessage message={status.message} />
          <Button
            label={t('scan.again')}
            onPress={() => setStatus({ kind: 'scanning', rejected: false })}
          />
        </>
      ) : null}
      <Button variant="ghost" label={t('scan.searchInstead')} onPress={() => router.back()} />
    </Screen>
  );
}

// 'unknown' (before the first report) counts as on screen.
const HIDDEN_STATES = new Set<string | null | undefined>(['background', 'inactive']);

function subscribeAppState(onChange: () => void) {
  const subscription = AppState.addEventListener('change', onChange);
  return () => subscription.remove();
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  viewfinder: {
    aspectRatio: 4 / 3,
    width: '100%',
    borderWidth: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
});
