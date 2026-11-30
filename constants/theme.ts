import { Platform, type TextStyle, type ViewStyle } from 'react-native';

export const colors = {
  ivory: '#F3EEE4',
  ivoryDeep: '#E6DECF',
  white: '#FFFFFF',
  teal: '#0C3A37',
  tealRaised: '#14524C',
  ink: '#13211F',
  muted: '#5C6B68',
  line: '#E3DBCD',
  champagne: '#A68456',
  positive: '#1C6B52',
  positiveWash: '#E5F2EF',
  cautionWash: '#F6EFE3',
  caution: '#8A6232',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const serif = Platform.select<TextStyle>({
  ios: { fontFamily: 'Georgia' },
  android: { fontFamily: 'serif' },
  default: { fontFamily: 'Georgia' },
});

export const cardShadow: ViewStyle = {
  shadowColor: '#0C3A37',
  shadowOffset: { width: 0, height: 10 },
  shadowOpacity: 0.06,
  shadowRadius: 18,
  elevation: 2,
};
