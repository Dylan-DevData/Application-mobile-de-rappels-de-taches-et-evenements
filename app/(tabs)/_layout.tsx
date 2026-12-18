import { Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { MicFab } from '@/components/MicFab';
import { TabBarIcon } from '@/components/TabBarIcon';
import { useTodayBadgeCount } from '@/hooks/useReminders';
import { fr } from '@/i18n/fr';
import { selectionChanged } from '@/utils/haptics';
import { type TabRouteName } from '@/theme/icons';
import { useAppTheme } from '@/theme/useAppTheme';

/**
 * Barre d'onglets : icônes Ionicons + libellés, onglet actif en couleur
 * d'accent avec icône pleine, retour haptique léger au changement d'onglet,
 * pastille de rappels en retard ou restants du jour sur « Aujourd'hui », et
 * FAB micro flottant au-dessus de la barre.
 */
export default function TabsLayout() {
  const theme = useAppTheme();
  const todayBadgeCount = useTodayBadgeCount();

  /** Rend l'icône d'un onglet en reliant la route à ses icônes déclarées. */
  const renderIcon = (routeName: TabRouteName) => {
    function TabIcon(props: { focused: boolean; color: string; size: number }) {
      return <TabBarIcon routeName={routeName} focused={props.focused} color={props.color} size={props.size} />;
    }
    return TabIcon;
  };

  return (
    <View style={styles.root}>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: theme.primary,
          tabBarInactiveTintColor: theme.textMuted,
          tabBarStyle: {
            backgroundColor: theme.surface,
            borderTopColor: theme.border,
          },
          tabBarLabelStyle: {
            fontSize: 12,
          },
        }}
        screenListeners={{
          tabPress: () => {
            selectionChanged();
          },
        }}
      >
        <Tabs.Screen
          name="today"
          options={{
            title: fr.tabs.today,
            tabBarAccessibilityLabel: fr.tabsA11y.today,
            tabBarIcon: renderIcon('today'),
            // Pastille visible seulement s'il y a quelque chose à faire.
            tabBarBadge: todayBadgeCount > 0 ? todayBadgeCount : undefined,
            tabBarBadgeStyle: { backgroundColor: theme.danger, color: theme.onPrimary },
          }}
        />
        <Tabs.Screen
          name="upcoming"
          options={{
            title: fr.tabs.upcoming,
            tabBarAccessibilityLabel: fr.tabsA11y.upcoming,
            tabBarIcon: renderIcon('upcoming'),
          }}
        />
        <Tabs.Screen
          name="history"
          options={{
            title: fr.tabs.history,
            tabBarAccessibilityLabel: fr.tabsA11y.history,
            tabBarIcon: renderIcon('history'),
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: fr.tabs.settings,
            tabBarAccessibilityLabel: fr.tabsA11y.settings,
            tabBarIcon: renderIcon('settings'),
          }}
        />
      </Tabs>
      <MicFab />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
