import { useFonts } from 'expo-font';
import { Redirect, Tabs } from 'expo-router';
import { Platform, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TabIcon } from '@/components/ui/TabIcon';
import { stitchFontFamily } from '@/constants/stitch';
import { colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth/session';
import { scrollTabToTop } from '@/lib/navigation/tab-scroll';

export default function TabLayout() {
  useFonts({
    PlusJakartaSans: require('@/assets/fonts/PlusJakartaSans.ttf'),
  });
  const { status } = useAuth();
  const insets = useSafeAreaInsets();
  const bottomInset = Platform.OS === 'android' ? Math.max(insets.bottom, 48) : insets.bottom;
  if (status === 'signedOut') {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <Tabs
      safeAreaInsets={{ top: insets.top, right: 0, bottom: 0, left: 0 }}
      screenListeners={({ route }) => ({
        tabPress: () => scrollTabToTop(route.name),
      })}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.teal,
        tabBarInactiveTintColor: colors.muted,
        tabBarAllowFontScaling: false,
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: [styles.tabBar, { height: (Platform.OS === 'ios' ? 56 : 58) + bottomInset, paddingBottom: bottomInset }],
        tabBarLabel: ({ color, children }) => (
          <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={[styles.label, { color }]}>
            {children}
          </Text>
        ),
        tabBarItemStyle: styles.item,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarActiveTintColor: '#0E8A6A',
          tabBarIcon: ({ focused }) => <TabIcon ios="house.fill" android="home" color="#0E8A6A" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="vault"
        options={{
          title: 'Vault',
          tabBarActiveTintColor: '#C4841D',
          tabBarIcon: ({ focused }) => <TabIcon ios="lock.fill" android="lock" color="#C4841D" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="ask"
        options={{
          title: 'Ask AI',
          tabBarActiveTintColor: '#6B4EFF',
          tabBarIcon: ({ focused }) => <TabIcon ios="sparkles" android="auto_awesome" color="#6B4EFF" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="family"
        options={{
          title: 'Family',
          tabBarActiveTintColor: '#E15A4A',
          tabBarIcon: ({ focused }) => <TabIcon ios="person.2.fill" android="family_restroom" color="#E15A4A" focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="legacy"
        options={{
          title: 'Legacy',
          tabBarActiveTintColor: '#3B4CC0',
          tabBarIcon: ({ focused }) => <TabIcon ios="key.fill" android="key" color="#3B4CC0" focused={focused} />,
        }}
      />
      <Tabs.Screen name="readiness" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.white,
    borderTopColor: colors.line,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
  },
  label: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    letterSpacing: 0,
    textAlign: 'center',
    width: '100%',
  },
  item: {
    flex: 1,
    minWidth: 0,
    paddingTop: 4,
    paddingHorizontal: 1,
  },
});
