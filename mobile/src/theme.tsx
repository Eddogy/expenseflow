// The light and dark themes: colours (the same as on the website), fonts and shared styles.
import * as SecureStore from 'expo-secure-store';
import * as SystemUI from 'expo-system-ui';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

export interface Colors {
  /** The screen background. */
  bg: string;
  /** The background of cards and fields. */
  surface: string;
  surface2: string;
  inputBg: string;
  /** The side borders of a form field and its strong bottom line. */
  inputLine: string;
  inputBorder: string;
  border: string;
  borderStrong: string;
  /** Main text and titles. */
  text: string;
  textStrong: string;
  /** Secondary, greyer text. */
  muted: string;
  /** The example text in an empty field: lighter than secondary text, so that nobody takes it for a real value. */
  placeholder: string;
  /** The colour of the main button and the text on it (dark in both themes). */
  primary: string;
  onPrimary: string;
  /** A bright green for small marks on the background (spinner, cursor, tick): mint is too pale on a light background. */
  accent: string;
  /** Links and text actions on the background. */
  primaryText: string;
  /** The background of selected text in a field. */
  primaryLine: string;
  /** A very light green: the chosen option in a list, the background of a category icon. */
  primarySoft: string;
  /** Errors and destructive actions. */
  danger: string;
  dangerText: string;
  /** The background and border of a message. */
  noticeBg: string;
  noticeLine: string;
  /** The background of a destructive button: only the coral icon shows the danger. */
  quietBg: string;
  /** A warning (amber). */
  warning: string;
  /** The surface of the dark header, dark in both themes. */
  ink: string;
  inkRaised: string;
  inkText: string;
  inkMuted: string;
  /** Bright mint: an accent on the dark surface (numbers, logo). */
  mint: string;
  /** The attention colour on the dark surface (e.g. the number of rejected expenses). */
  inkWarn: string;
  /** Temporary elements (toast, confirmation sheet) are dark in both themes. */
  popBg: string;
  popLine: string;
  /** The colours of the statuses: the path bar carries the colour, the word stays dark. */
  status: { Submitted: string; Approved: string; Rejected: string; Paid: string };
  /** A step not reached yet: the border of the dot, the line to it and the colour of "×" on a coloured dot. */
  statusTodo: string;
  statusTodoLine: string;
  statusOn: string;
}

// The dark header: almost black green in the light theme, lighter than the background in the dark one, so that it stands out.
const inkShared = { inkText: '#c9dad1', inkMuted: '#8ba396', mint: '#3ddc97', inkWarn: '#f4c55a' };

export const lightColors: Colors = {
  bg: '#eef4f1',
  surface: '#ffffff',
  surface2: '#f5f9f7',
  inputBg: '#ffffff',
  inputLine: '#d3dfd8',
  inputBorder: '#74897e',
  border: '#dce7e1',
  borderStrong: '#c2d4ca',
  text: '#142a21',
  textStrong: '#07140e',
  muted: '#4d6358',
  placeholder: '#66796e',
  primary: '#3ddc97',
  onPrimary: '#03140c',
  accent: '#0b7f56',
  primaryText: '#0a6b48',
  primaryLine: '#93d4b6',
  primarySoft: '#def3e9',
  danger: '#b4473d',
  dangerText: '#7a2a22',
  noticeBg: '#f9f0ef',
  noticeLine: '#eed6d4',
  quietBg: '#dfe6e2',
  warning: '#8a5a00',
  ink: '#0b1a14',
  inkRaised: '#14281f',
  popBg: '#102319',
  popLine: '#1f342a',
  ...inkShared,
  // Status colours: amber – waiting, green – approved, coral – rejected, dark green – paid.
  status: { Submitted: '#c4842a', Approved: '#1f9d6a', Rejected: '#cf6a5f', Paid: '#0b7f56' },
  statusTodo: '#bccdc3',
  statusTodoLine: '#d3e0d8',
  statusOn: '#ffffff',
};

export const darkColors: Colors = {
  bg: '#050b08',
  surface: '#0e1814',
  surface2: '#13201a',
  inputBg: '#101c17',
  inputLine: '#22362c',
  inputBorder: '#55766a',
  border: '#1d2e26',
  borderStrong: '#2b4237',
  text: '#dce9e2',
  textStrong: '#f3faf6',
  muted: '#8ea69a',
  placeholder: '#7f978b',
  primary: '#3ddc97',
  onPrimary: '#03140c',
  accent: '#3ddc97',
  primaryText: '#6fe3ad',
  primaryLine: '#1f5a42',
  primarySoft: '#12281f',
  danger: '#ff8f86',
  dangerText: '#ffc9c4',
  noticeBg: '#1c1513',
  noticeLine: '#4a2c28',
  quietBg: '#16231d',
  warning: '#f4c55a',
  ink: '#0f2119',
  inkRaised: '#1a3026',
  // In the dark theme they are brighter than the header, so that they stand out above dark content.
  popBg: '#1a3026',
  popLine: '#2b4237',
  ...inkShared,
  status: { Submitted: '#e8ac57', Approved: '#4fe0a0', Rejected: '#f19287', Paid: '#3ddc97' },
  statusTodo: '#3b5247',
  statusTodoLine: '#2b4237',
  statusOn: '#03140c',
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
    display: { fontSize: 36, fontWeight: '700', letterSpacing: -0.8, color: c.textStrong, fontVariant: ['tabular-nums'] },
    title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3, color: c.textStrong },
    body: { fontSize: 16, color: c.text },
    strong: { fontSize: 16, fontWeight: '600', color: c.textStrong },
    meta: { fontSize: 13, color: c.muted },
    label: { fontSize: 12, fontWeight: '600', color: c.muted },
  }));
}

// Styles that repeat, so that screens do not have to copy them.
function createCommon(c: Colors) {
  return StyleSheet.create(withFont({
    screen: { flex: 1, backgroundColor: c.bg },
    content: { padding: 16, gap: 14 },
    card: { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 12, padding: 14 },
    muted: { color: c.muted },
    error: { color: c.danger, fontWeight: '500' },
    notice: {
      padding: 14,
      gap: 4,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: c.noticeLine,
      backgroundColor: c.noticeBg,
    },
    noticeText: { fontSize: 15, color: c.text },
  }));
}

export type Scheme = 'light' | 'dark';
type Preference = Scheme | 'system';

export interface Theme {
  scheme: Scheme;
  colors: Colors;
  type: ReturnType<typeof createType>;
  common: ReturnType<typeof createCommon>;
  /** Switches between the light and dark themes (the phone remembers the choice). */
  toggle: () => void;
}

function buildTheme(scheme: Scheme, toggle: () => void): Theme {
  const colors = scheme === 'dark' ? darkColors : lightColors;
  return { scheme, colors, type: createType(colors), common: createCommon(colors), toggle };
}

// Without a provider (e.g. in component tests) – the light theme.
const ThemeContext = createContext<Theme>(buildTheme('light', () => undefined));

const PREFERENCE_KEY = 'expenseflow.theme';

/** The theme follows the phone until the user switches it; the choice is saved (it is not a secret). */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [preference, setPreference] = useState<Preference>('system');

  useEffect(() => {
    void SecureStore.getItemAsync(PREFERENCE_KEY)
      .then((saved) => {
        if (saved === 'light' || saved === 'dark') setPreference(saved);
      })
      .catch(() => undefined);
  }, []);

  const scheme: Scheme = preference === 'system' ? (system === 'dark' ? 'dark' : 'light') : preference;
  const toggle = useCallback(() => {
    const next: Scheme = scheme === 'dark' ? 'light' : 'dark';
    setPreference(next);
    void SecureStore.setItemAsync(PREFERENCE_KEY, next).catch(() => undefined);
  }, [scheme]);

  const theme = useMemo(() => buildTheme(scheme, toggle), [scheme, toggle]);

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
