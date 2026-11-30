import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';

type MaterialSymbolProps = {
  ios: SFSymbol;
  android: AndroidSymbol;
  size?: number;
  color?: string;
};

export function MaterialSymbol({ ios, android, size = 20, color }: MaterialSymbolProps) {
  return (
    <SymbolView
      name={{ ios, android, web: android }}
      tintColor={color}
      size={size}
    />
  );
}
