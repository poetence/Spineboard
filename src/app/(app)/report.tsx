import { REPORT_DETAILS_MAX, REPORT_REASONS, type ReportReason } from '@shared/schemas/social';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { useReport } from '@/features/social/queries';
import { useDiscardGuard } from '@/hooks/use-discard-guard';
import { errorMessage } from '@/lib/error-message';
import { radius, space, useColors } from '@/theme';

type Params = { targetType: 'profile' | 'read'; targetId: string; name?: string };

// Report a profile or a review. Nothing is pre-selected; the reporter chooses a reason.
export default function Report() {
  const { t } = useTranslation();
  const colors = useColors();
  const { targetType, targetId, name } = useLocalSearchParams<Params>();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const report = useReport();
  useDiscardGuard(details.trim() !== '' && !report.isSuccess, report.isPending);

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  if (report.isSuccess) {
    return (
      <Screen underHeader>
        <AppText variant="title" accessibilityRole="header">
          {t('report.thanksTitle')}
        </AppText>
        <AppText>{t('report.thanksBody')}</AppText>
        <Button label={t('common.done')} onPress={close} />
      </Screen>
    );
  }

  return (
    <Screen underHeader>
      <AppText variant="title" accessibilityRole="header">
        {targetType === 'read'
          ? t('report.titleReview', { name: name ?? '' })
          : t('report.titleProfile', { name: name ?? '' })}
      </AppText>
      <AppText color="mutedInk">{t('report.intro')}</AppText>
      <View accessibilityRole="radiogroup" style={styles.reasons}>
        {REPORT_REASONS.map((r) => {
          const selected = r === reason;
          return (
            <Pressable
              key={r}
              onPress={() => setReason(r)}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              style={[
                styles.reason,
                {
                  borderColor: selected ? colors.accent : colors.outline,
                  backgroundColor: selected ? colors.surface : 'transparent',
                },
              ]}
            >
              <AppText variant="bodyStrong">{t(`report.reasons.${r}`)}</AppText>
            </Pressable>
          );
        })}
      </View>
      <TextField
        label={t('report.detailsLabel')}
        value={details}
        onChangeText={setDetails}
        multiline
        maxLength={REPORT_DETAILS_MAX}
      />
      {reason === 'self_harm' ? (
        <AppText variant="bodyStrong">{t('report.selfHarmNote')}</AppText>
      ) : null}
      {report.error ? <FormMessage message={errorMessage(t, report.error)} /> : null}
      <Button
        label={t('report.submit')}
        disabled={reason === null || !targetId}
        loading={report.isPending}
        onPress={() =>
          reason &&
          targetId &&
          report.mutate({
            targetType: targetType === 'read' ? 'read' : 'profile',
            targetId,
            reason,
            details: details.trim() || null,
          })
        }
      />
      <Button variant="ghost" label={t('common.cancel')} onPress={close} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  reasons: { gap: space.sm },
  reason: { borderWidth: 1, borderRadius: radius.md, padding: space.md },
});
