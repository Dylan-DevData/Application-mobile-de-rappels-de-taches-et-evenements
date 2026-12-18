import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  configureForegroundHandler,
  setupAndroidChannelAndCategory,
} from '@/services/notificationService';
import {
  useAppReminderService,
  useNotificationResponses,
} from '@/hooks/useNotificationResponses';
import { useNotifeeAlarmNavigation } from '@/hooks/useNotifeeAlarmNavigation';
import { useSettingsStore } from '@/store/settingsStore';
import { fr } from '@/i18n/fr';
import { loadSettingsIntoStore } from '@/services/settingsService';
import { useAppTheme, useIsDarkTheme } from '@/theme/useAppTheme';
import { reconcilePlaceReminders } from '@/services/placeReminderService';

/** Route initiale de l'application : la redirection, qui décidera de l'écran d'accueil. */
export const unstable_settings = {
  anchor: '/',
};

/**
 * Layout racine : providers globaux (gestes, zones de sécurité), barre de
 * statut adaptée au thème, et déclaration des groupes d'écrans.
 * L'initialisation de la base SQLite et la gestion des notifications seront
 * branchées ici dans les phases suivantes.
 */
export default function RootLayout() {
  const isDark = useIsDarkTheme();
  const theme = useAppTheme();

  // Les réponses aux notifications (Terminé, Reporter, ouverture de l'alarme)
  // sont traitées au plus haut niveau pour fonctionner depuis n'importe quel
  // écran. Le service est chargé une seule fois et partagé.
  const reminderService = useAppReminderService();
  useNotificationResponses(reminderService);
  // Mode plein écran (phase 10) : toucher d'une notification Notifee vers
  // l'écran d'alarme. Sans événement Notifee, ce hook ne fait rien.
  useNotifeeAlarmNavigation();

  // Initialisation des notifications : handler premier plan + canal Android.
  useEffect(() => {
    configureForegroundHandler();
    setupAndroidChannelAndCategory().catch(() => {
      // Sans canal, les notifications restent affichables mais muettes :
      // l'utilisateur est prévenu par l'écran de permissions, pas par un crash.
    });
    reconcilePlaceReminders().catch(() => {
      // Une permission retirée ou un service de localisation indisponible ne bloque pas le démarrage.
    });
    // Chargement des réglages persistés (thème, profil, voix, horaires) :
    // l'écran d'accueil attend ce chargement avant de rediriger.
    loadSettingsIntoStore().catch(() => {
      // En cas d'échec, le store garde ses valeurs par défaut :
      // l'application reste utilisable, l'onboarding sera proposé.
      useSettingsStore.setState({ settingsLoaded: true });
    });
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <Stack screenOptions={{ headerShown: false, headerStyle: { backgroundColor: theme.background }, headerTintColor: theme.text, headerShadowVisible: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="onboarding/index"
            options={{ gestureEnabled: false, headerShown: false }}
          />
          <Stack.Screen
            name="onboarding/permissions"
            options={{ gestureEnabled: false, headerShown: false }}
          />
          <Stack.Screen
            name="reminder/new"
            options={{
              presentation: 'modal',
              headerShown: true,
              title: fr.newReminder.title,
            }}
          />
          <Stack.Screen name="assistant" options={{ title: fr.assistant.title, headerShown: true }} />
          <Stack.Screen name="daily" options={{ title: 'Mon quotidien', headerShown: true }} />
          <Stack.Screen
            name="reminder/[id]"
            options={{
              presentation: 'modal',
              headerShown: true,
              title: fr.editReminder.title,
            }}
          />
          <Stack.Screen
            name="alarm/[id]"
            options={{
              // Plein écran au-dessus de tout : l'alarme doit capter
              // l'attention, sans en-tête ni geste de retour discret.
              presentation: 'fullScreenModal',
              headerShown: false,
              gestureEnabled: false,
            }}
          />
        </Stack>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
