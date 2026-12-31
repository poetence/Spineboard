import { useId } from 'react';
import { StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { radius, space, typeScale, useColors } from '@/theme';

import { AppText } from './app-text';
import { Icon, type IconName } from './icon';

type Props = Omit<TextInputProps, 'style'> & {
  label: string;
  error?: string | null;
  hint?: string;
  icon?: IconName;
};

export function TextField({ label, error, hint, icon, ...inputProps }: Props) {
  const colors = useColors();
  const id = useId();
  const message = error ?? hint;

  return (
    <View style={styles.container}>
      <AppText variant="label" nativeID={`${id}-label`}>
        {label}
      </AppText>
      <View>
        <TextInput
          {...inputProps}
          accessibilityLabel={label}
          accessibilityLabelledBy={`${id}-label`}
          accessibilityHint={message ?? undefined}
          aria-invalid={Boolean(error)}
          placeholderTextColor={colors.mutedInk}
          style={[
            typeScale.body,
            styles.input,
            icon ? styles.withIcon : null,
            {
              color: colors.ink,
              backgroundColor: colors.surface,
              borderColor: error ? colors.danger : colors.outline,
            },
          ]}
        />
        {icon ? (
          <View aria-hidden style={styles.icon}>
            <Icon name={icon} size={20} color={colors.mutedInk} />
          </View>
        ) : null}
      </View>
      {message ? (
        <AppText
          variant="caption"
          color={error ? 'danger' : 'mutedInk'}
          accessibilityLiveRegion={error ? 'polite' : 'none'}
        >
          {message}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.xs },
  withIcon: { paddingStart: 42 },
  icon: {
    position: 'absolute',
    start: space.md,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    textAlign: 'auto',
    writingDirection: 'auto',
  },
});
