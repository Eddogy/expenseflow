// The light and dark themes: colours (the same as on the website, web/src/styles/theme.css), fonts and shared styles.
import * as SecureStore from 'expo-secure-store';
import * as SystemUI from 'expo-system-ui';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

export interface Colors {
  bg: string;
  /** Sheets, cards and fields; `surface2` is a little darker, `pressed` is a row under a finger, `picked` the chosen one. */
  surface: string;
  surface2: string;
  pressed: string;
  picked: string;
  /** What a photo of a document lies on. */
  tray: string;
  text: string;
  textStrong: string;
  muted: string;
  /** The example text in an empty field: lighter than `muted`, so that nobody takes it for a real value. */
  placeholder: string;
  border: string;
  borderStrong: string;
  inputBg: string;
  /** The sides of a field and its strong lower line. */
  inputLine: string;
  inputBorder: string;
  /** The main button and the text on it: the same in both themes. */
  primary: string;
  onPrimary: string;
  /** Green as ink for small marks (a tick, a cursor): mint is too pale on white. */
  accent: string;
  link: string;
  /** Selected text in a field. */
  selection: string;
  danger: string;
  /** The words of a warning; there is no coloured field behind them. */
  warning: string;
  /** Grey waits, light green is approved, red came back, dark green is paid. */
  status: { Submitted: string; Approved: string; Rejected: string; Paid: string };
  /** The black part at the top of a screen. */
  night: string;
  /** Sheets that rise from the bottom and messages: dark in both themes, lighter than a dark page. */
  popBg: string;
  popLine: string;
  /** The paper of a receipt: it keeps its colours in the dark too. */
  slip: string;
}

/** What lies on black and on receipts looks the same in both themes. */
export const fixed = {
  bar: '#040a07',
  nightTop: '#0f241b',
  nightEnd: '#07110d',
  nightLine: '#1b2d25',
  nightText: '#c9dad1',
  nightMuted: '#8fa99c',
  nightDanger: '#ff9c90',
  mint: '#3ddc97',
  onMint: '#03140c',
  badge: '#c2493e',
  slipInk: '#1f2b25',
  slipLine: '#9aa8a0',
  slipRed: '#b5342a',
  slipGreen: '#128a5c',
  white: '#ffffff',
} as const;

export const lightColors: Colors = {
  bg: '#f4f6f5',
  surface: '#ffffff',
  surface2: '#f8faf9',
  pressed: '#eef3f0',
  picked: '#e6faf1',
  tray: '#eaeeec',
  text: '#1b2923',
  textStrong: '#07140e',
  muted: '#51635a',
  placeholder: '#6a7c73',
  border: '#dde4e0',
  borderStrong: '#b7c4bd',
  inputBg: '#ffffff',
  inputLine: '#d3dcd7',
  inputBorder: '#74897e',
  primary: fixed.mint,
  onPrimary: fixed.onMint,
  accent: '#0b7f56',
  link: '#0a6b48',
  selection: '#93d4b6',
  danger: '#b5342a',
  warning: '#866532',
  status: { Submitted: '#51635a', Approved: '#128a5c', Rejected: '#b5342a', Paid: '#075a3c' },
  night: '#0a1712',
  popBg: '#0f2019',
  popLine: '#22382e',
  slip: '#fffefb',
};

export const darkColors: Colors = {
  bg: '#070f0b',
  surface: '#111d17',
  surface2: '#16241d',
  pressed: '#17261f',
  picked: '#173628',
  tray: '#121e18',
  text: '#d5e3dc',
  textStrong: '#f3faf6',
  muted: '#92aa9e',
  placeholder: '#7f978b',
  border: '#1f3028',
  borderStrong: '#35493f',
  inputBg: '#14241d',
  inputLine: '#26392f',
  inputBorder: '#55766a',
  primary: fixed.mint,
  onPrimary: fixed.onMint,
  accent: fixed.mint,
  link: '#6fe3ad',
  selection: '#1f5a42',
  danger: '#ff9c90',
  warning: '#d6bd8c',
  status: { Submitted: '#92aa9e', Approved: '#a6efcf', Rejected: '#ff9c90', Paid: '#3ddc97' },
  night: '#0c1a15',
  popBg: '#1a2d24',
  popLine: '#35493f',
  slip: '#e9ece6',
};

/**
 * On Android every font weight is a separate file, so `fontWeight` becomes `fontFamily`
 * (otherwise the phone would thicken the thin font itself).
 */
export const fontFiles = {
  regular: 'IBMPlexSans_400Regular',
  medium: 'IBMPlexSans_500Medium',
  semibold: 'IBMPlexSans_600SemiBold',
  bold: 'IBMPlexSans_700Bold',
  /** Amounts and everything printed on a receipt. */
  mono: 'IBMPlexMono_500Medium',
  monoBold: 'IBMPlexMono_700Bold',
} as const;

function familyFor(weight: TextStyle['fontWeight']): string {
  switch (String(weight ?? '400')) {
    case '500':
      return fontFiles.medium;
    case '600':
      return fontFiles.semibold;
    case '700':
    case '800':
    case '900':
    case 'bold':
      return fontFiles.bold;
    default:
      return fontFiles.regular;
  }
}

/** Gives text styles (those with fontSize or fontWeight) the IBM Plex file of their weight; other styles stay as they are. */
function withFont<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(styles: T): T {
  const out: Record<string, ViewStyle | TextStyle | ImageStyle> = {};
  for (const [key, style] of Object.entries(styles)) {
    if ('fontSize' in style || 'fontWeight' in style) {
      const { fontWeight, ...rest } = style as TextStyle;
      out[key] = { fontFamily: familyFor(fontWeight), ...rest };
    } else {
      out[key] = style;
    }
  }
  return out as T;
}

/** Text sizes: size and weight make the hierarchy, not colours. */
function createType(c: Colors) {
  return StyleSheet.create(withFont({
    title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3, color: c.textStrong },
    section: { fontSize: 19, fontWeight: '700', letterSpacing: -0.2, color: c.textStrong },
    body: { fontSize: 16, lineHeight: 23, color: c.text },
    strong: { fontSize: 16, fontWeight: '600', color: c.textStrong },
    meta: { fontSize: 14, lineHeight: 20, color: c.muted },
    label: { fontSize: 14, fontWeight: '500', color: c.text },
    money: { fontFamily: fontFiles.mono, fontSize: 16, color: c.textStrong },
    link: { fontSize: 15, fontWeight: '600', color: c.link },
  }));
}

// Styles that repeat, so that screens do not have to copy them.
function createCommon(c: Colors) {
  return StyleSheet.create(withFont({
    screen: { flex: 1, backgroundColor: c.bg },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    error: { fontSize: 14, fontWeight: '500', color: c.danger },
  }));
}

export type Scheme = 'light' | 'dark';
export type Preference = Scheme | 'system';

export interface Theme {
  scheme: Scheme;
  colors: Colors;
  type: ReturnType<typeof createType>;
  common: ReturnType<typeof createCommon>;
  /** What the person chose; "system" follows the phone. */
  preference: Preference;
  /** The phone remembers the choice. */
  choose: (preference: Preference) => void;
}

function buildTheme(scheme: Scheme, preference: Preference, choose: Theme['choose']): Theme {
  const colors = scheme === 'dark' ? darkColors : lightColors;
  return { scheme, colors, type: createType(colors), common: createCommon(colors), preference, choose };
}

// Without a provider (e.g. in component tests) – the light theme.
const ThemeContext = createContext<Theme>(buildTheme('light', 'system', () => undefined));

const PREFERENCE_KEY = 'expenseflow.theme';

/** Read at once, not later: otherwise a person who chose the dark theme would see a white flash at every start. */
function savedPreference(): Preference {
  try {
    const saved = SecureStore.getItem(PREFERENCE_KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system'; // the storage is not available: the phone decides
  }
}

/** The theme follows the phone until the person chooses one; the choice is saved (it is not a secret). */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [preference, setPreference] = useState(savedPreference);

  const scheme: Scheme = preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
  const choose = useCallback((next: Preference) => {
    setPreference(next);
    void SecureStore.setItemAsync(PREFERENCE_KEY, next).catch(() => undefined);
  }, []);

  const theme = useMemo(() => buildTheme(scheme, preference, choose), [scheme, preference, choose]);

  // The window under the app gets the background colour, or a light strip would stay under the navigation bar in the dark theme.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(theme.colors.bg).catch(() => undefined);
  }, [theme.colors.bg]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/**
 * Styles that depend on the theme: `const useStyles = makeStyles((t) => ({ ... }))`, in a component `const styles = useStyles()`.
 * The object is created again only when the theme changes.
 */
export function makeStyles<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(factory: (theme: Theme) => T) {
  return function useStyles(): T {
    const theme = useTheme();
    return useMemo(() => StyleSheet.create(withFont(factory(theme))), [theme]);
  };
}
