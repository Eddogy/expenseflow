import { useTranslation } from 'react-i18next';
import { Pressable, TextInput, View } from 'react-native';

import { fixed, makeStyles, useTheme } from '@/theme';

import { Icon } from './Icon';

interface SearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
  autoFocus?: boolean;
}

/** The search field on a black part, as wide as there is room. */
export function SearchBox({ value, onChange, label, placeholder, autoFocus = false }: SearchBoxProps) {
  const { t } = useTranslation();
  const { scheme } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.box}>
      <Icon name="search" size={19} color={fixed.nightMuted} />
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChange}
        autoFocus={autoFocus}
        autoCorrect={false}
        maxLength={100}
        returnKeyType="search"
        placeholder={placeholder}
        placeholderTextColor={fixed.nightMuted}
        accessibilityLabel={label}
        cursorColor={fixed.mint}
        selectionHandleColor={fixed.mint}
        selectionColor="rgba(61,220,151,0.35)"
        keyboardAppearance={scheme}
      />
      {value !== '' && (
        <Pressable onPress={() => onChange('')} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Clear the search')}>
          <Icon name="close" size={16} color={fixed.nightText} />
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    paddingLeft: 14,
    paddingRight: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: fixed.nightLine,
    borderBottomColor: '#55766a',
    backgroundColor: '#14241d',
  },
  input: { flex: 1, fontSize: 17, color: fixed.white, paddingVertical: 10, paddingHorizontal: 0 },
}));
