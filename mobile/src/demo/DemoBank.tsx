import { DomWebView, type DomWebViewRef } from '@expo/dom-webview';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton } from '@/components/Button';
import { StateMessage } from '@/components/StateMessage';
import { fixed, makeStyles, useTheme } from '@/theme';

import type { FromBank } from './messages';
import { askDemonstration, DEMONSTRATION } from './server';

const BANK = `${DEMONSTRATION}/bank/`;
const MOST_REDIRECTS = 5;

/**
 * The page of the test bank. The bank runs inside the phone too, so the internet has no such page: the app asks for it itself
 * and gives it to an empty page to show. What is pressed there comes back here.
 */
export function DemoBank({ address, onClose }: { address: string | null; onClose: () => void }) {
  return (
    <Modal visible={address !== null} animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider>{address !== null && <Bank address={address} onClose={onClose} />}</SafeAreaProvider>
    </Modal>
  );
}

function Bank({ address, onClose }: { address: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors, common } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const page = useRef<DomWebViewRef>(null);
  const [state, setState] = useState<'opening' | 'open' | 'failed'>('opening');

  async function open(url: string, form?: string) {
    let request = form === undefined ? new Request(url) : new Request(url, { method: 'POST', body: form, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    try {
      for (let i = 0; i < MOST_REDIRECTS; i++) {
        const from = request.url;
        const answer = await askDemonstration(request);
        const next = answer.headers.get('Location');
        if (next === null) {
          page.current?.injectJavaScript(`window.show(${JSON.stringify(await answer.text())}, ${JSON.stringify(from)});`);
          return setState('open');
        }
        const to = new URL(next, from).href;
        if (!to.startsWith(BANK)) return onClose(); // the bank sends the person back
        request = new Request(to);
      }
    } catch {
      // Said below
    }
    setState('failed');
  }

  function hear(text: string) {
    const message = JSON.parse(text) as FromBank;
    void (message.kind === 'ready' ? open(address) : open(message.url, message.form));
  }

  return (
    <View style={common.screen}>
      <View style={[styles.head, { paddingTop: insets.top + 6 }]}>
        <Text style={styles.words}>{t('Now you are at the bank. After confirming you will come back by yourself.')}</Text>
        <IconButton icon="close" size={20} label={t('Close')} color={fixed.nightText} onPress={onClose} />
      </View>
      <View style={styles.page}>
        <DomWebView ref={page} source={{ uri: `${DEMONSTRATION}/phone-bank.html` }} style={StyleSheet.absoluteFill} onMessage={(event) => hear(event.nativeEvent.data)} />
        {state !== 'open' && (
          <View style={[StyleSheet.absoluteFill, common.screen, common.center]}>
            {state === 'opening' ? (
              <ActivityIndicator color={colors.accent} />
            ) : (
              <StateMessage icon="alert" title={t('The bank is not answering')} text={t('Nothing is lost. Close this page and go to the bank again.')} />
            )}
          </View>
        )}
      </View>
      <View style={{ height: insets.bottom }} />
    </View>
  );
}

const useStyles = makeStyles(() => ({
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 20, paddingRight: 10, paddingBottom: 8, backgroundColor: fixed.nightTop },
  words: { flex: 1, fontSize: 14, lineHeight: 20, color: fixed.nightText },
  page: { flex: 1 },
}));
