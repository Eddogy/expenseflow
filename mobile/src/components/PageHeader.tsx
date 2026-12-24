import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { fixed, makeStyles } from '@/theme';

import { Icon } from './Icon';
import { Night } from './Night';

interface PageHeaderProps {
  title: string;
  /** Where the back arrow leads (e.g. "My expenses"). */
  back: string;
  /** Icons on the right of the back link. */
  actions?: ReactNode;
  /** What stands under the title. */
  children?: ReactNode;
}

/** The top of every screen except home: where one came from, the title, and what is special about this screen. */
export function PageHeader({ title, back, actions, children }: PageHeaderProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const goBack = useGoBack();
  return (
    <Night>
      <View style={styles.bar}>
        <Pressable onPress={goBack} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Back: {{back}}', { back })} style={styles.back}>
          <Icon name="arrowLeft" size={20} color={fixed.nightText} />
          <Text style={styles.backText} numberOfLines={1}>
            {back}
          </Text>
        </Pressable>
        {actions && <View style={styles.actions}>{actions}</View>}
      </View>
      <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.5}>
        {title}
      </Text>
      {children}
    </Night>
  );
}

/** Opened from a link, there may be no previous screen; then home. */
export function useGoBack(): () => void {
  const router = useRouter();
  return () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
}

const useStyles = makeStyles(() => ({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, gap: 12 },
  back: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 44 },
  backText: { flexShrink: 1, fontSize: 16, color: fixed.nightText },
  actions: { flexDirection: 'row', marginRight: -10 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6, lineHeight: 34, color: fixed.white, marginTop: 6 },
}));
