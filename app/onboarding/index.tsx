import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fr } from '@/i18n/fr';
import { HourStepper } from '@/components/HourStepper';
import { buildAlarmMessage } from '@/services/speechService';
import { useSettingsStore, type Civility } from '@/store/settingsStore';
import { radius, spacing } from '@/theme/spacing';
import { useAppTheme } from '@/theme/useAppTheme';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';

/** Civilités proposées, dans l'ordre d'affichage. */
const civilityOptions: { value: Civility; label: string }[] = [
  { value: 'monsieur', label: fr.onboarding.civilityMonsieur },
  { value: 'madame', label: fr.onboarding.civilityMadame },
  { value: 'none', label: fr.onboarding.civilityNone },
];

/**
 * Onboarding, étapes 1 et 2 : prénom et civilité, puis horaires (réveil,
 * coucher, heure par défaut des rappels sans heure). Chaque choix est écrit
 * dans le store (et donc en base via la persistance). L'étape 3, les
 * permissions, vit dans `/onboarding/permissions`.
 */
export default function OnboardingScreen() {
  const theme = useAppTheme();
  const router = useRouter();

  const profile = useSettingsStore((state) => state.profile);
  const setProfile = useSettingsStore((state) => state.setProfile);
  const wakeHour = useSettingsStore((state) => state.wakeHour);
  const setWakeHour = useSettingsStore((state) => state.setWakeHour);
  const sleepHour = useSettingsStore((state) => state.sleepHour);
  const setSleepHour = useSettingsStore((state) => state.setSleepHour);
  const defaultHour = useSettingsStore((state) => state.defaultHour);
  const setDefaultHour = useSettingsStore((state) => state.setDefaultHour);

  const [step, setStep] = useState<1 | 2>(1);

  /** Exemple de message parlé, mis à jour avec le prénom saisi. */
  const voiceExample =
    profile.firstName.trim().length > 0
      ? fr.onboarding.voiceExample.replace(
          '{example}',
          buildAlarmMessage(profile, 'appeler le fournisseur'),
        )
      : fr.onboarding.voiceExampleFallback;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <Text style={[styles.title, { color: theme.text }]} accessibilityRole="header">
        {step === 1 ? fr.onboarding.step1Title : fr.onboarding.step2Title}
      </Text>

      {step === 1 ? (
        <View style={styles.stepContent}>
          <Text style={[styles.label, { color: theme.textMuted }]}>
            {fr.onboarding.firstNameLabel}
          </Text>
          <TextInput
            value={profile.firstName}
            onChangeText={(firstName) => setProfile({ ...profile, firstName })}
            placeholder={fr.onboarding.firstNamePlaceholder}
            placeholderTextColor={theme.textMuted}
            accessibilityLabel={fr.onboarding.firstNameLabel}
            style={[
              styles.input,
              { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text },
            ]}
          />
          <Text style={[styles.label, { color: theme.textMuted }]}>
            {fr.onboarding.civilityLabel}
          </Text>
          <View style={styles.civilityRow}>
            {civilityOptions.map((option) => {
              const selected = profile.civility === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => setProfile({ ...profile, civility: option.value })}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={option.label}
                  style={[
                    styles.civilityOption,
                    { borderColor: theme.border },
                    selected && { backgroundColor: theme.primaryMuted, borderColor: theme.primary },
                  ]}
                >
                  <Text
                    style={[styles.civilityLabel, { color: selected ? theme.primary : theme.text }]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={[styles.exampleCard, { backgroundColor: theme.surface }]}>
            <Ionicons name="volume-high-outline" size={20} color={theme.primary} />
            <Text style={[styles.exampleText, { color: theme.textMuted }]}>{voiceExample}</Text>
          </View>
        </View>
      ) : (
        <View style={styles.stepContent}>
          <Text style={[styles.message, { color: theme.textMuted }]}>
            {fr.onboarding.hoursMessage}
          </Text>
          <HourStepper label={fr.onboarding.wakeHour} value={wakeHour} onChange={setWakeHour} />
          <HourStepper label={fr.onboarding.sleepHour} value={sleepHour} onChange={setSleepHour} />
          <HourStepper
            label={fr.onboarding.defaultHour}
            value={defaultHour}
            onChange={setDefaultHour}
          />
        </View>
      )}

      <View style={styles.actions}>
        {step === 2 && (
          <Pressable
            onPress={() => setStep(1)}
            accessibilityRole="button"
            accessibilityLabel={fr.onboarding.back}
            style={[styles.secondaryButton, { borderColor: theme.border }]}
          >
            <Text style={[styles.secondaryLabel, { color: theme.primary }]}>{fr.onboarding.back}</Text>
          </Pressable>
        )}
        <Pressable
          onPress={() => {
            if (step === 1) {
              setStep(2);
              return;
            }
            router.push('/onboarding/permissions');
          }}
          accessibilityRole="button"
          accessibilityLabel={step === 1 ? fr.onboarding.next : fr.onboarding.goToPermissions}
          style={[styles.primaryButton, { backgroundColor: theme.primary }]}
        >
          <Text style={[styles.primaryLabel, { color: theme.onPrimary }]}>
            {step === 1 ? fr.onboarding.next : fr.onboarding.goToPermissions}
          </Text>
          <Ionicons name="arrow-forward" size={20} color={theme.onPrimary} />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  title: {
    fontSize: fs.xl,
    fontWeight: fw.bold,
    textAlign: 'center',
    marginTop: spacing.md,
  },
  stepContent: {
    flex: 1,
    gap: spacing.md,
    justifyContent: 'center',
  },
  label: {
    fontSize: fs.sm,
    fontWeight: fw.medium,
  },
  message: {
    fontSize: fs.sm,
  },
  input: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    fontSize: fs.md,
  },
  civilityRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  civilityOption: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  civilityLabel: {
    fontSize: fs.sm,
    fontWeight: fw.medium,
  },
  exampleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  exampleText: {
    flex: 1,
    fontSize: fs.xs,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  primaryButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: 56,
    borderRadius: radius.md,
  },
  primaryLabel: {
    fontSize: fs.md,
    fontWeight: fw.semibold,
  },
  secondaryButton: {
    minHeight: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.lg,
  },
  secondaryLabel: {
    fontSize: fs.md,
    fontWeight: fw.semibold,
  },
});
