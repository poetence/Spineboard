import { Platform, Switch, type SwitchProps } from 'react-native';

import { useColors } from '@/theme';

// A themed on/off switch. react-native-web takes the "on" thumb colour from its own
// activeThumbColor prop (default teal), so it's passed explicitly there.
export function Toggle(props: Omit<SwitchProps, 'trackColor' | 'thumbColor'>) {
  const colors = useColors();
  const webOnly = Platform.OS === 'web' ? { activeThumbColor: colors.knob } : {};
  return (
    <Switch
      {...props}
      {...webOnly}
      trackColor={{ true: colors.accent, false: colors.outline }}
      // On iOS the knob sits inside the track, so when on it needs to show against the accent. On
      // Android and web it overhangs the track and has to show against the page.
      thumbColor={Platform.OS === 'ios' && props.value ? colors.onAccent : colors.knob}
    />
  );
}
