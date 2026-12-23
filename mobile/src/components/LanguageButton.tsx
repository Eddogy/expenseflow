import { useTranslation } from 'react-i18next';
import { Pressable, Text } from 'react-native';

import { chooseLanguage, currentLanguage } from '@/i18n';
import { makeStyles } from '@/theme';

/** Switches to the other language. Shows where a tap leads (LT or EN), written in that language. */
export function LanguageButton({ color }: { color: string }) {
  useTranslation(); // redraws when the language changes
  const styles = useStyles();
  const next = currentLanguage() === 'lt' ? 'en' : 'lt';
  return (
    <Pressable
      style={styles.button}
      onPress={() => chooseLanguage(next)}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={next === 'lt' ? 'Rodyti lietuviškai' : 'Show in English'}
    >
      <Text style={[styles.text, { color }]}>{next.toUpperCase()}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles(() => ({
  button: { minWidth: 40, height: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 14, fontWeight: '700' },
}));
