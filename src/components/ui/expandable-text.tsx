import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { space } from '@/theme';

import { AppText } from './app-text';

type Props = {
  text: string;
  collapsedLines?: number;
  // Below this length the text is shown whole, with no toggle.
  minLengthToCollapse?: number;
};

export function ExpandableText({ text, collapsedLines = 6, minLengthToCollapse = 360 }: Props) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const collapsible = text.length > minLengthToCollapse;
  return (
    <View style={styles.container}>
      <AppText numberOfLines={collapsible && !expanded ? collapsedLines : undefined}>
        {text}
      </AppText>
      {collapsible ? (
        <Pressable
          onPress={() => setExpanded((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={expanded ? t('common.showLess') : t('common.showMore')}
          hitSlop={8}
          style={styles.toggle}
        >
          <AppText variant="label" color="oxblood">
            {expanded ? t('common.showLess') : t('common.showMore')}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.xs },
  toggle: { alignSelf: 'flex-start', paddingVertical: space.xs },
});
