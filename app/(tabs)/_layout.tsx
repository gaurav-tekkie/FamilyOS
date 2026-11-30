import { Redirect, Tabs } from 'expo-router';
import { Platform, StyleSheet } from 'react-native';

import { TabIcon } from '@/components/ui/TabIcon';
import { colors } from '@/constants/theme';
import { useAuth } from '@/lib/auth/session';
import { scrollTabToTop } from '@/lib/navigation/tab-scroll';

export default function TabLayout() {
  const { status } = useAuth();
  if (status === 'signedOut') {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <Tabs
      screenListeners={({ route }) => ({
        tabPress: () => scrollTabToTop(route.name),
      })}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.teal,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.label,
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
    height: Platform.OS === 'ios' ? 88 : 64,
  },
  label: {
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 0.1,
  },
  item: {
    paddingTop: 4,
  },
});
