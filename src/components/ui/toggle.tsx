import { Platform, Switch, type SwitchProps } from 'react-native';

import { useColors } from '@/theme';

// A themed on/off switch. react-native-web takes the "on" thumb colour from its own
// activeThumbColor prop (default teal), so it's passed explicitly there.
export function Toggle(props: Omit<SwitchProps, 'trackColor' | 'thumbColor'>) {
  const colors = useColors();
  const webOnly = Platform.OS === 'web' ? { activeThumbColor: colors.paper } : {};
  return (
    <Switch
      {...props}
      {...webOnly}
      trackColor={{ true: colors.oxblood, false: colors.outline }}
      thumbColor={colors.paper}
    />
  );
}
