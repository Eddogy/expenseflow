// Šviesi ir tamsi tema: spalvos (tos pačios kaip svetainėje), šriftai ir bendri stiliai.
import * as SecureStore from 'expo-secure-store';
import * as SystemUI from 'expo-system-ui';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

export interface Colors {
  /** Ekrano fonas. */
  bg: string;
  /** Kortelių ir laukų fonas. */
  surface: string;
  surface2: string;
  inputBg: string;
  /** Formos lauko šonų rėmelis ir ryški apatinė linija. */
  inputLine: string;
  inputBorder: string;
  border: string;
  borderStrong: string;
  /** Pagrindinis tekstas ir antraštės. */
  text: string;
  textStrong: string;
  /** Antrinis, pilkesnis tekstas. */
  muted: string;
  /** Pavyzdinis tekstas tuščiame lauke: šviesesnis už antrinį tekstą, kad nesupainiotų su įvesta reikšme. */
  placeholder: string;
  /** Pagrindinio mygtuko spalva ir tekstas ant jos (tamsus abiejose temose). */
  primary: string;
  onPrimary: string;
  /** Ryški žalia smulkiems ženklams ant fono (sukamas indikatorius, žymeklis, varnelė): mėtinė ant šviesaus fono per blanki. */
  accent: string;
  /** Nuorodos ir veiksmai tekstu ant fono. */
  primaryText: string;
  /** Pažymėto teksto fonas lauke. */
  primaryLine: string;
  /** Labai šviesi žalia: pažymėta parinktis sąraše, kategorijos ikonos fonas. */
  primarySoft: string;
  /** Klaidos ir griaunantys veiksmai. */
  danger: string;
  dangerText: string;
  /** Pranešimo fonas ir rėmelis. */
  noticeBg: string;
  noticeLine: string;
  /** Griaunančio veiksmo mygtuko fonas: pavojų rodo tik koralinė ikona. */
  quietBg: string;
  /** Įspėjimas (gintarinė). */
  warning: string;
  /** Tamsios juostos paviršius – tamsus abiejose temose. */
  ink: string;
  inkRaised: string;
  inkText: string;
  inkMuted: string;
  /** Ryški mėtinė – akcentas ant tamsaus paviršiaus (skaičiai, logotipas). */
  mint: string;
  /** Dėmesio spalva ant tamsaus paviršiaus (pvz., atmestų išlaidų skaičius). */
  inkWarn: string;
  /** Laikini elementai (pranešimas, patvirtinimo lapas) – tamsūs abiejose temose. */
  popBg: string;
  popLine: string;
  /** Išlaidos būsenų spalvos: spalvą nešioja kelio juosta, žodis lieka tamsus. */
  status: { Pateikta: string; Patvirtinta: string; Atmesta: string; Apmoketa: string };
  /** Dar nepasiektas kelio žingsnis: taško rėmelis, linija iki jo ir „×“ spalva ant spalvoto taško. */
  statusTodo: string;
  statusTodoLine: string;
  statusOn: string;
}

// Tamsi juosta: šviesioje temoje beveik juoda žalia, tamsioje – šviesesnė už foną, kad išsiskirtų.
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
  // Būsenų spalvos: gintarinė – laukia, žalia – patvirtinta, koralinė – atmesta, tamsi žalia – apmokėta.
  status: { Pateikta: '#c4842a', Patvirtinta: '#1f9d6a', Atmesta: '#cf6a5f', Apmoketa: '#0b7f56' },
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
  // Tamsioje temoje – ryškesni už juostą, kad išsiskirtų virš tamsaus turinio.
  popBg: '#1a3026',
  popLine: '#2b4237',
  ...inkShared,
  status: { Pateikta: '#e8ac57', Patvirtinta: '#4fe0a0', Atmesta: '#f19287', Apmoketa: '#3ddc97' },
  statusTodo: '#3b5247',
  statusTodoLine: '#2b4237',
  statusOn: '#03140c',
};

/**
 * Android'e kiekvienas šrifto storis – atskiras failas, todėl `fontWeight` paverčiamas į `fontFamily`
 * (kitaip telefonas pats „paryškintų“ ploną šriftą).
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

/** Teksto stiliams (turi fontSize arba fontWeight) priskiria IBM Plex failą pagal storį; kiti stiliai nekeičiami. */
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

/** Teksto dydžiai: hierarchiją kuria dydis ir svoris, ne spalvos. */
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

// Pasikartojantys stiliai, kad ekranuose nereikėtų kopijuoti to paties.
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
  /** Perjungia šviesią ir tamsią temą (pasirinkimas įsimenamas telefone). */
  toggle: () => void;
}

function buildTheme(scheme: Scheme, toggle: () => void): Theme {
  const colors = scheme === 'dark' ? darkColors : lightColors;
  return { scheme, colors, type: createType(colors), common: createCommon(colors), toggle };
}

// Be tiekėjo (pvz., komponentų testuose) – šviesi tema.
const ThemeContext = createContext<Theme>(buildTheme('light', () => undefined));

const PREFERENCE_KEY = 'expenseflow.theme';

/** Tema: pagal telefono nustatymą, kol naudotojas pats neperjungė; pasirinkimas išsaugomas (tai ne paslaptis). */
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

  // Langas po programėle dažomas fono spalva, kitaip tamsioje temoje po navigacijos juosta liktų šviesi juosta.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(theme.colors.bg).catch(() => undefined);
  }, [theme.colors.bg]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/**
 * Stiliai, priklausomi nuo temos: `const useStyles = makeStyles((t) => ({ ... }))`, komponente – `const styles = useStyles()`.
 * Stilių objektas sukuriamas iš naujo tik pasikeitus temai.
 */
export function makeStyles<T extends Record<string, ViewStyle | TextStyle | ImageStyle>>(factory: (theme: Theme) => T) {
  return function useStyles(): T {
    const theme = useTheme();
    return useMemo(() => StyleSheet.create(withFont(factory(theme))), [theme]);
  };
}
