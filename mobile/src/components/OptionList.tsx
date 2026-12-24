import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, KeyboardAvoidingView, Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { fixed, makeStyles, useTheme } from '@/theme';

import { IconButton } from './Button';
import { Icon } from './Icon';
import { Night } from './Night';
import { SearchBox } from './SearchBox';

export interface Option {
  value: string;
  label: string;
  /** Written smaller under the name and searched too, e.g. a VAT number. */
  note?: string;
}

interface OptionListProps {
  open: boolean;
  label: string;
  options: readonly Option[];
  chosen: string;
  other?: { label: string; onPress: () => void };
  onClose: () => void;
  onChoose: (value: string) => void;
}

const SEARCH_FROM = 9; // a shorter list is seen at a glance

/** Without the marks over letters and without capitals: "sviezia" finds "Šviežia lentyna". */
const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function OptionList({ open, ...list }: OptionListProps) {
  return (
    <Modal visible={open} animationType="slide" onRequestClose={list.onClose} statusBarTranslucent navigationBarTranslucent>
      {/* A Modal is a window of its own, so it needs its own provider to get the right insets */}
      <SafeAreaProvider>
        <List {...list} />
      </SafeAreaProvider>
    </Modal>
  );
}

function List({ label, options, chosen, other, onClose, onChoose }: Omit<OptionListProps, 'open'>) {
  const { t } = useTranslation();
  const { colors, common, type } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const words = plain(search.trim());
  const shown = words ? options.filter((o) => plain(`${o.label} ${o.note ?? ''}`).includes(words)) : options;
  return (
    <KeyboardAvoidingView style={common.screen} behavior="padding">
      <Night style={styles.top}>
        <View style={styles.bar}>
          <Text style={styles.title} accessibilityRole="header" maxFontSizeMultiplier={1.5}>
            {label}
          </Text>
          <IconButton icon="close" size={20} label={t('Close')} color={fixed.nightText} onPress={onClose} />
        </View>
        {options.length >= SEARCH_FROM && <SearchBox value={search} onChange={setSearch} label={t('Search the list')} placeholder={t('Search')} />}
      </Night>
      <FlatList
        data={shown}
        keyExtractor={(o) => o.value}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 16 }}
        ListEmptyComponent={<Text style={[type.body, styles.nothing]}>{t('Nothing found.')}</Text>}
        renderItem={({ item }) => {
          const isChosen = item.value === chosen;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: isChosen }}
              onPress={() => onChoose(item.value)}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <View style={styles.words}>
                <Text style={[styles.name, isChosen && styles.nameChosen]}>{item.label}</Text>
                {item.note ? <Text style={type.meta}>{item.note}</Text> : null}
              </View>
              {isChosen && <Icon name="tick" size={22} color={colors.accent} />}
            </Pressable>
          );
        }}
        ListFooterComponent={
          other ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onClose();
                other.onPress();
              }}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
            >
              <Icon name="plus" size={20} color={colors.accent} />
              <Text style={[type.link, styles.words]}>{other.label}</Text>
            </Pressable>
          ) : undefined
        }
      />
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((t) => ({
  top: { paddingBottom: 16, gap: 10 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48, marginRight: -10 },
  title: { flex: 1, fontSize: 24, fontWeight: '700', letterSpacing: -0.4, lineHeight: 30, color: fixed.white },
  nothing: { color: t.colors.muted, paddingHorizontal: 20, paddingVertical: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, paddingHorizontal: 20, paddingVertical: 11 },
  rowPressed: { backgroundColor: t.colors.pressed },
  words: { flex: 1, gap: 1 },
  name: { fontSize: 17, lineHeight: 24, color: t.colors.textStrong },
  nameChosen: { fontWeight: '600' },
}));
