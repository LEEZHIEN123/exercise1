import { Tabs } from 'expo-router';
import React from 'react';

import { useColorScheme } from '@/hooks/use-color-scheme';

export default function TabLayout() {
  const colorScheme = useColorScheme();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // Hide the default bottom tab bar – we use a custom one inside the screen.
        tabBarStyle: { display: 'none' },
      }}>
      <Tabs.Screen
        name="index"
        options={{
          // Keep this screen, but don't show any tab label or icon.
          title: '',
          tabBarButton: () => null,
        }}
      />
    </Tabs>
  );
}
