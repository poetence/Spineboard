import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { ExpandableText } from '@/components/ui/expandable-text';
import { radius, space, useColors } from '@/theme';

// Review text. Spoilers are hidden by default (CLAUDE.md): the reader has to choose to see them,
// and the choice applies to this one review only.
export function ReviewText({ review, hasSpoilers }: { review: string; hasSpoilers: boolean }) {
  const { t } = useTranslation();
  const colors = useColors();
  const [revealed, setRevealed] = useState(false);

  if (hasSpoilers && !revealed) {
    return (
      <Pressable
        onPress={() => setRevealed(true)}
        accessibilityRole="button"
        accessibilityLabel={t('library.spoilerReveal')}
        accessibilityHint={t('library.spoilerHint')}
        style={[styles.veil, { backgroundColor: colors.surface, borderColor: colors.rule }]}
      >
        <AppText variant="label">{t('library.spoilerWarning')}</AppText>
        <AppText variant="caption" color="accent">
          {t('library.spoilerReveal')}
        </AppText>
      </Pressable>
    );
  }
  return (
    <View>
      <ExpandableText text={review} collapsedLines={5} minLengthToCollapse={280} />
    </View>
  );
}

const styles = StyleSheet.create({
  veil: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: radius.md,
    padding: space.md,
    gap: space.xs,
  },
});
