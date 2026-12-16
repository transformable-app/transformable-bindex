import React from 'react'
import { ActivityIndicator, View } from 'react-native'
import { Redirect, Tabs } from 'expo-router'
import { CheckSquare, Home, MapPin, ScanLine, Settings } from 'lucide-react-native'
import { useSession } from '@/auth/AuthProvider'
import { useServer } from '@/config/ServerProvider'
import { useTheme } from '@/theme/ThemeProvider'
import { fonts } from '@/theme/tokens'

export default function TabsLayout() {
  const { colors } = useTheme()
  const { session, isDemoMode, isLoading } = useSession()
  const server = useServer()

  if (isLoading || server.isLoading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.paper,
        }}
      >
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }

  if (!session && !isDemoMode) {
    if (!server.origin) {
      return <Redirect href="/(auth)/server-setup" />
    }
    return <Redirect href="/(auth)/sign-in" />
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.dim,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.rule,
        },
        tabBarLabelStyle: {
          fontFamily: fonts.body,
          fontSize: 11,
          fontWeight: '700',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => <Home size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="rooms"
        options={{
          title: 'Rooms',
          tabBarIcon: ({ color, size }) => <MapPin size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="scan"
        options={{
          title: 'Scan',
          tabBarIcon: ({ color, size }) => <ScanLine size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="checklists"
        options={{
          title: 'Lists',
          tabBarIcon: ({ color, size }) => <CheckSquare size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => <Settings size={size} color={color} />,
        }}
      />
      {(['calendar','garden','journal','more'] as const).map((name) => <Tabs.Screen key={name} name={name} options={{ href: null }} />)}
    </Tabs>
  )
}
