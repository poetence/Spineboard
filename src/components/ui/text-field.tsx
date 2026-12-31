import { useId } from 'react';
import { StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { radius, space, typeScale, useColors } from '@/theme';

import { AppText } from './app-text';

type Props = Omit<TextInputProps, 'style'> & {
  label: string;
  error?: string | null;
  hint?: string;
};

export function TextField({ label, error, hint, ...inputProps }: Props) {
  const colors = useColors();
  const id = useId();
  const message = error ?? hint;

  return (
    <View style={styles.container}>
      <AppText variant="label" nativeID={`${id}-label`}>
        {label}
      </AppText>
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
          {
            color: colors.ink,
            backgroundColor: colors.surface,
            borderColor: error ? colors.danger : colors.outline,
          },
        ]}
      />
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
