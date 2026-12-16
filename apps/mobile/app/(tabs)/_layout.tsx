import React from 'react'
import { ActivityIndicator, View } from 'react-native'
import { Redirect, Tabs } from 'expo-router'
import { BookOpen, CalendarDays, Grid3x3, Package, Sun } from 'lucide-react-native'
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
          title: 'Today',
          tabBarIcon: ({ color, size }) => <Sun size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: 'Calendar',
          tabBarIcon: ({ color, size }) => <CalendarDays size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="garden"
        options={{
          title: 'Beds',
          tabBarIcon: ({ color, size }) => <Grid3x3 size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="journal"
        options={{
          title: 'Journal',
          tabBarIcon: ({ color, size }) => <BookOpen size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'Seeds',
          tabBarIcon: ({ color, size }) => <Package size={size} color={color} />,
        }}
      />
    </Tabs>
  )
}
