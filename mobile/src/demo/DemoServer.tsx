import { DomWebView, type DomWebViewRef } from '@expo/dom-webview';
import { useEffect, useRef } from 'react';
import { View } from 'react-native';

import { clearTokens } from '@/api/session';
import { makeStyles } from '@/theme';

import { connect, DEMONSTRATION, hear, stopped, useAttempt, useDemoServer } from './server';

/** A page that starts to load says so within seconds. An old phone, whose browser cannot run the server, says nothing at all. */
const SILENCE_MS = 30_000;

/** The page with the server: it has to be on the screen to work, so it is there, one point in size. */
export function DemoServer() {
  const styles = useStyles();
  const page = useRef<DomWebViewRef>(null);
  const news = useDemoServer();
  const attempt = useAttempt();
  const isSilent = news.kind === 'downloading' && news.done === 0;

  useEffect(() => connect((script) => page.current?.injectJavaScript(script)), []);

  useEffect(() => {
    if (!isSilent) return;
    const timer = setTimeout(stopped, SILENCE_MS);
    return () => clearTimeout(timer);
  }, [isSilent]);

  // Android takes the memory of a page back when it is short of it. The made-up company goes with it, so the person starts again
  const gone = () => {
    stopped();
    void clearTokens();
  };

  return (
    <View style={styles.page} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <DomWebView
        key={attempt}
        ref={page}
        source={{ uri: `${DEMONSTRATION}/phone.html` }}
        onMessage={(event) => hear(event.nativeEvent.data)}
        onRenderProcessGone={gone}
      />
    </View>
  );
}

const useStyles = makeStyles(() => ({
  page: { position: 'absolute', bottom: 0, right: 0, width: 1, height: 1, opacity: 0 },
}));
