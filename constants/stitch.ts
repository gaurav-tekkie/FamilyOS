import type { TextStyle, ViewStyle } from 'react-native';

/** Tokens taken from stitch_exports/ask_family_ai/code.html. */
export const stitchColors = {
  surface: '#FBF9F5',
  onSurface: '#1B1C1A',
  onSurfaceVariant: '#45464D',
  secondary: '#A13E28',
  onTertiary: '#FFFFFF',
  onTertiaryContainer: '#009668',
  surfaceContainerLowest: '#FFFFFF',
  surfaceContainerLow: '#F5F3EF',
  surfaceContainer: '#EFEEEA',
  surfaceContainerHigh: '#EAE8E4',
  surfaceContainerHighest: '#E4E2DE',
  outlineVariant: '#C6C6CD',
  primary: '#000000',
  onPrimary: '#FFFFFF',
  primaryFixed: '#DAE2FD',
  primaryFixedDim: '#BEC6E0',
  onPrimaryFixed: '#131B2E',
  primaryContainer: '#131B2E',
  outline: '#76777D',
  onPrimaryContainer: '#7C839B',
  secondaryContainer: '#FD8367',
  onSecondaryContainer: '#721C09',
  secondaryFixed: '#FFDAD2',
  secondaryFixedDim: '#FFB4A3',
  onSecondaryFixed: '#3D0600',
  onSecondaryFixedVariant: '#822714',
  onSecondary: '#FFFFFF',
  error: '#BA1A1A',
  onError: '#FFFFFF',
  errorContainer: '#FFDAD6',
  onErrorContainer: '#93000A',
  tertiaryFixed: '#6FFBBE',
  tertiaryFixedDim: '#4EDEA3',
  onTertiaryFixed: '#002113',
  onTertiaryFixedVariant: '#005236',
  surfaceTint: '#565E74',
  inverseSurface: '#30312E',
} as const;

export const stitchFontFamily = 'PlusJakartaSans';

export const stitchAssets = {
  logo:
    'https://lh3.googleusercontent.com/aida/ALJJyrDNpFzyTnavNcOa6EbOtRqhK_kAxV9KFlrnsGci9D-rdpbLigFTBb237_6WkZMkmlNRvY0N0Bj3E_-9UGExuf4K-EEuId2S22Hj0ElMhu-pp39jzLr_7nQTswPFsXVe-cgdCLCEJl-jGzmb19Fd9Zc1OfjZ0PpHpd7g-esBCJy5PcqmhgzcmpJp-x4UOtTC1ZLxH0Cg3kd2TkuKb9Y4Ef5LdT-uX6gKp2HpdyyOizw',
  profile:
    'https://lh3.googleusercontent.com/aida-public/AB6AXuBI9HREK78zdDQYufmCGl5ucCwm6lKmju2Ump9jR9Q_oW7vSj3Sll1LTfdbZ5QdwPrw2Tgo4BF2A2GX63gq5MeKos1PwiEBMpoapE05sz2vPITXS1DkV8Rlz8enlMmDpfAPbz5-3wa30EJiwDvk-XkIcOQRjTDJe4tbgGip455szSib3svUzQH0u4so7FquP_jp09c4Yqa1yvUfTXANhEveMtNZgn7uM4ssFQNlax0',
} as const;

export function stitchOutline(alpha: number) {
  return `rgba(198, 198, 205, ${alpha})`;
}

export function stitchGreenWash(alpha: number) {
  return `rgba(0, 150, 104, ${alpha})`;
}

export const stitchCard: ViewStyle = {
  backgroundColor: stitchColors.surfaceContainerLowest,
  borderRadius: 16,
  borderWidth: 1,
  borderColor: stitchOutline(0.3),
  shadowColor: '#000000',
  shadowOffset: { width: 0, height: 1 },
  shadowOpacity: 0.05,
  shadowRadius: 2,
  elevation: 1,
};

export const stitchType = {
  labelSm: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.44,
    fontWeight: '700',
  },
  bodyMd: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '400',
  },
} satisfies Record<string, TextStyle>;
