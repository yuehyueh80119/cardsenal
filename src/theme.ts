// Black-and-gold look shared by every screen, taken from the Cardsenal logo
// (assets/brand): warm near-black surfaces, a champagne gold accent and warm off-white text.

import { DarkTheme, type NativeStackNavigationOptions, type Theme } from 'expo-router';

export const colors = {
  bg: '#0B0B0D',
  /** cards, list rows, grouped settings */
  surface: '#141317',
  /** things inside a surface: steppers, chips, inner cells */
  surfaceRaised: '#201E23',
  /** hairline gold edge around surfaces */
  border: 'rgba(233,203,131,0.13)',
  borderStrong: 'rgba(233,203,131,0.45)',
  divider: 'rgba(255,255,255,0.07)',

  gold: '#E9CB83',
  goldLight: '#F6E7C1',
  goldDeep: '#B08A45',
  /** text on a gold fill */
  onGold: '#1B1408',

  text: '#F3EEE4',
  textSecondary: '#BDB5A7',
  textMuted: '#8E877B',
  textFaint: '#625D55',

  /** money: lighter gold, so prices read as part of the brand rather than a stock ticker */
  price: '#F2D99B',
  /** owned / done */
  success: '#A3CFA4',
  danger: '#E8897B',
  /** foil (閃卡): a pearly lilac that stays distinct from the gold */
  foil: '#CDB2F2',
  foilDeep: '#9A7BD0',
  /** text on a foil fill */
  onFoil: '#2A1D45',
  /** special foil (特殊閃: Curio, Quicksilver): an iridescent aqua next to the foil lilac */
  special: '#9FE3D6',
  onSpecial: '#10302B',
} as const;

/** Gradients (React Native's CSS backgroundImage); every use also sets a plain backgroundColor. */
export const gradients = {
  gold: 'linear-gradient(135deg, #F8EBC8 0%, #E9CB83 45%, #B08A45 100%)',
  foil: 'linear-gradient(135deg, #F1E6FF 0%, #CDB2F2 45%, #8FB8E8 100%)',
  special: 'linear-gradient(135deg, #E8FFF8 0%, #9FE3D6 35%, #A9B8F5 70%, #F2B8E4 100%)',
  /** soft gold glow at the top of a surface */
  surfaceSheen: 'linear-gradient(180deg, rgba(233,203,131,0.10) 0%, rgba(233,203,131,0) 60%)',
} as const;

/** Cinzel (the wordmark's typeface) for Latin display text; loaded in the root layout. */
export const fonts = {
  display: 'Cinzel_700Bold',
  displayMedium: 'Cinzel_600SemiBold',
} as const;

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;

/** Navigation theme, so headers, back buttons and screen backgrounds match. */
export const navigationTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.gold,
    background: colors.bg,
    card: colors.bg,
    text: colors.text,
    border: colors.divider,
    notification: colors.gold,
  },
};

/** Header look for every Stack (root and per-tab). */
export const stackScreenOptions: NativeStackNavigationOptions = {
  headerTintColor: colors.gold,
  headerTitleStyle: { color: colors.text },
  headerLargeTitleStyle: { color: colors.goldLight },
  headerShadowVisible: false,
  contentStyle: { backgroundColor: colors.bg },
};
