import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

import { Icon } from './Icon';

/** The box of a checkbox. The row around it is what can be tapped, and it tells the screen reader about the tick. */
export function Tick({ checked }: { checked: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return <View style={[styles.box, checked && styles.on]}>{checked && <Icon name="tick" size={18} color={colors.onPrimary} />}</View>;
}

const useStyles = makeStyles((t) => ({
  box: { width: 26, height: 26, borderRadius: 6, borderWidth: 1.5, borderColor: t.colors.inputBorder, backgroundColor: t.colors.inputBg, alignItems: 'center', justifyContent: 'center' },
  on: { borderColor: t.colors.primary, backgroundColor: t.colors.primary },
}));
