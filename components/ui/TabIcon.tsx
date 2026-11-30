import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import { StyleSheet, View } from 'react-native';

type TabIconProps = {
  ios: SFSymbol;
  android: AndroidSymbol;
  color: string;
  focused?: boolean;
};

export function TabIcon({ ios, android, color, focused }: TabIconProps) {
  return (
    <View style={[styles.wrap, { backgroundColor: focused ? `${color}24` : `${color}14` }]}>
      <SymbolView name={{ ios, android, web: android }} tintColor={color} size={focused ? 20 : 18} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: 36,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
