import type { ReactNode } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useTheme } from '@/theme';

import { PageHeader } from './PageHeader';

/** A screen before its form can be shown: the header, and under it a turning sign or the reason why there is no form. */
export function FormScreen({ title, back, children }: { title: string; back: string; children?: ReactNode }) {
  const { colors, common } = useTheme();
  return (
    <View style={common.screen}>
      <PageHeader title={title} back={back} />
      <View style={common.center}>{children ?? <ActivityIndicator color={colors.accent} />}</View>
    </View>
  );
}
