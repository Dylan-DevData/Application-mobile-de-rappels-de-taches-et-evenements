import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';

import { fr } from '@/i18n/fr';
import { ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { useSettingsStore } from '@/store/settingsStore';
import { radius, spacing } from '@/theme/spacing';
import { useAppTheme } from '@/theme/useAppTheme';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';

/** État d'une permission : pas encore demandée, accordée, ou refusée. */
type PermissionState = 'idle' | 'granted' | 'denied';

/**
 * Onboarding, étape 3 : demande des permissions système, précédées d'une
 * explication claire (obligation Android et bonne pratique). Chaque demande
 * peut être faite ici ou plus tard ; le bouton « Terminer » clôture
 * l'onboarding dans tous les cas. La limite de la voix (l'application doit
 * être ouverte pour parler) est expliquée honnêtement ici.
 */
export default function OnboardingPermissionsScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const setOnboarded = useSettingsStore((state) => state.setOnboarded);

  const [notificationsState, setNotificationsState] = useState<PermissionState>('idle');
  const [microphoneState, setMicrophoneState] = useState<PermissionState>('idle');

  /** Demande la permission notifications avec retour d'état clair. */
  const requestNotifications = async () => {
    try {
      const result = await Notifications.requestPermissionsAsync();
      setNotificationsState(result.granted ? 'granted' : 'denied');
    } catch {
      setNotificationsState('denied');
    }
  };

  /** Demande la permission micro avec retour d'état clair. */
  const requestMicrophone = async () => {
    try {
      const result = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      setMicrophoneState(result.granted ? 'granted' : 'denied');
    } catch {
      setMicrophoneState('denied');
    }
  };

  /** Clôture l'onboarding et entre dans l'application. */
  const finish = () => {
    setOnboarded(true);
    router.replace('/(tabs)/today');
  };

  /** Rend une carte permission : explication, bouton, statut. */
  function renderPermission(config: {
    icon: 'notifications-outline' | 'mic-outline';
    explain: string;
    requestLabel: string;
    grantedLabel: string;
    deniedLabel: string;
    state: PermissionState;
    onRequest: () => void;
  }) {
    return (
      <View style={[styles.permissionCard, { backgroundColor: theme.surface }]}>
        <Ionicons name={config.icon} size={28} color={theme.primary} />
        <Text style={[styles.explainText, { color: theme.textMuted }]}>{config.explain}</Text>
        {config.state !== 'granted' && (
          <Pressable
            onPress={config.onRequest}
            accessibilityRole="button"
            accessibilityLabel={config.requestLabel}
            style={({ pressed }) => [
              styles.requestButton,
              { borderColor: theme.border, opacity: pressed ? 0.7 : 1 },
            ]}
          >
            <Text style={[styles.requestLabel, { color: theme.primary }]}>{config.requestLabel}</Text>
          </Pressable>
        )}
        {config.state === 'granted' && (
          <View style={styles.statusRow}>
            <Ionicons name="checkmark-circle" size={18} color={theme.success} />
            <Text style={[styles.statusText, { color: theme.success }]}>{config.grantedLabel}</Text>
          </View>
        )}
        {config.state === 'denied' && (
          <View style={styles.statusRow}>
            <Ionicons name="alert-circle-outline" size={18} color={theme.warning} />
            <Text style={[styles.statusText, { color: theme.warning }]}>{config.deniedLabel}</Text>
          </View>
        )}
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
        {fr.onboarding.permissionsTitle}
      </Text>

      {renderPermission({
        icon: 'notifications-outline',
        explain: fr.onboarding.notificationsExplain,
        requestLabel: fr.onboarding.notificationsRequest,
        grantedLabel: fr.onboarding.notificationsGranted,
        deniedLabel: fr.onboarding.notificationsDenied,
        state: notificationsState,
        onRequest: () => {
          void requestNotifications();
        },
      })}

      {renderPermission({
        icon: 'mic-outline',
        explain: fr.onboarding.microphoneExplain,
        requestLabel: fr.onboarding.microphoneRequest,
        grantedLabel: fr.onboarding.microphoneGranted,
        deniedLabel: fr.onboarding.microphoneDenied,
        state: microphoneState,
        onRequest: () => {
          void requestMicrophone();
        },
      })}

      <Text style={[styles.limitationText, { color: theme.textMuted }]}>
        {fr.onboarding.voiceLimitation}
      </Text>

      <View style={styles.actions}>
        <Pressable
          onPress={() => {
            void Linking.openSettings();
          }}
          accessibilityRole="button"
          accessibilityLabel={fr.newReminder.openSettings}
          style={({ pressed }) => [
            styles.settingsLink,
            { opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Ionicons name="settings-outline" size={18} color={theme.textMuted} />
          <Text style={[styles.settingsLinkText, { color: theme.textMuted }]}>
            {fr.newReminder.openSettings}
          </Text>
        </Pressable>
        <Pressable
          onPress={finish}
          accessibilityRole="button"
          accessibilityLabel={fr.onboarding.finish}
          style={[styles.primaryButton, { backgroundColor: theme.primary }]}
        >
          <Text style={[styles.primaryLabel, { color: theme.onPrimary }]}>{fr.onboarding.finish}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  title: {
    fontSize: fs.xl,
    fontWeight: fw.bold,
    textAlign: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  permissionCard: {
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  explainText: {
    fontSize: fs.sm,
  },
  requestButton: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  requestLabel: {
    fontSize: fs.md,
    fontWeight: fw.semibold,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  statusText: {
    fontSize: fs.sm,
    fontWeight: fw.medium,
    flex: 1,
  },
  limitationText: {
    fontSize: fs.xs,
  },
  actions: {
    marginTop: 'auto',
    gap: spacing.sm,
  },
  settingsLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: 44,
  },
  settingsLinkText: {
    fontSize: fs.sm,
  },
  primaryButton: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  primaryLabel: {
    fontSize: fs.md,
    fontWeight: fw.semibold,
  },
});
