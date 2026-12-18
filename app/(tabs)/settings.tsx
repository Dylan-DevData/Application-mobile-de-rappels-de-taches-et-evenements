import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Speech from 'expo-speech';

import { fr } from '@/i18n/fr';
import { HourStepper } from '@/components/HourStepper';
import {
  exportAllData,
  importFromPicker,
  InvalidImportError,
} from '@/services/exportService';
import { speakAlarmMessage } from '@/services/speechService';
import { getReminderService } from '@/services/reminderService';
import {
  getSpeechStatus,
  scheduleSpeechTest,
  type SpeechStatus,
} from '@/services/speechAlarmService';
import { useFullScreenAlarm } from '@/hooks/useFullScreenAlarm';
import {
  SPEECH_RATE_PRESETS,
  speechRateToPreset,
  useSettingsStore,
  type Civility,
  type AssistantTone,
  type SpeechRatePreset,
  type ThemePreference,
} from '@/store/settingsStore';
import { radius, spacing } from '@/theme/spacing';
import { useAppTheme } from '@/theme/useAppTheme';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';

/** Choix de thème proposés dans le réglage, dans l'ordre d'affichage. */
const themeOptions: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: fr.settings.themeSystem },
  { value: 'light', label: fr.settings.themeLight },
  { value: 'dark', label: fr.settings.themeDark },
];

/** Civilités proposées, dans l'ordre d'affichage. */
const civilityOptions: { value: Civility; label: string }[] = [
  { value: 'monsieur', label: fr.settings.civilityMonsieur },
  { value: 'madame', label: fr.settings.civilityMadame },
  { value: 'none', label: fr.settings.civilityNone },
];

/** Vitesses de voix proposées, dans l'ordre d'affichage. */
const rateOptions: { preset: SpeechRatePreset; label: string }[] = [
  { preset: 'slow', label: fr.settings.rateSlow },
  { preset: 'normal', label: fr.settings.rateNormal },
  { preset: 'fast', label: fr.settings.rateFast },
];

const toneOptions: { value: AssistantTone; label: string }[] = [
  { value: 'calm', label: fr.settings.toneCalm },
  { value: 'friendly', label: fr.settings.toneFriendly },
  { value: 'direct', label: fr.settings.toneDirect },
];

function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  const [expanded, setExpanded] = useState(false);
  const theme = useAppTheme();
  return (
    <View style={[styles.group, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded }}
        onPress={() => setExpanded((current) => !current)} style={styles.groupHeader}>
        <Text style={[styles.groupTitle, { color: theme.text }]}>{title}</Text>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={theme.textMuted} />
      </Pressable>
      {expanded && children}
    </View>
  );
}

/**
 * Onglet « Réglages » complet : profil (prénom, civilité), horaires, voix
 * (activation, vitesse, test d'écoute), thème, données (export/import JSON)
 * et guide d'optimisation de batterie Android. Chaque modification est
 * écrite immédiatement en SQLite via la persistance du store.
 */
export default function SettingsScreen() {
  const theme = useAppTheme();
  const currentTheme = useSettingsStore((state) => state.theme);
  const setTheme = useSettingsStore((state) => state.setTheme);
  const profile = useSettingsStore((state) => state.profile);
  const setProfile = useSettingsStore((state) => state.setProfile);
  const wakeHour = useSettingsStore((state) => state.wakeHour);
  const setWakeHour = useSettingsStore((state) => state.setWakeHour);
  const sleepHour = useSettingsStore((state) => state.sleepHour);
  const setSleepHour = useSettingsStore((state) => state.setSleepHour);
  const defaultHour = useSettingsStore((state) => state.defaultHour);
  const setDefaultHour = useSettingsStore((state) => state.setDefaultHour);
  const voiceEnabled = useSettingsStore((state) => state.voiceEnabled);
  const setVoiceEnabled = useSettingsStore((state) => state.setVoiceEnabled);
  const speechRate = useSettingsStore((state) => state.speechRate);
  const setSpeechRate = useSettingsStore((state) => state.setSpeechRate);
  const assistantTone = useSettingsStore((state) => state.assistantTone);
  const setAssistantTone = useSettingsStore((state) => state.setAssistantTone);
  const assistantVoice = useSettingsStore((state) => state.assistantVoice);
  const setAssistantVoice = useSettingsStore((state) => state.setAssistantVoice);
  const [assistantVoices, setAssistantVoices] = useState<Speech.Voice[] | null>(null);

  const loadAssistantVoices = () => {
    Speech.getAvailableVoicesAsync().then((voices) => {
      setAssistantVoices(voices.filter((voice) => voice.language.toLowerCase().startsWith('fr')));
    }).catch(() => Alert.alert(fr.settings.assistantVoices, fr.settings.assistantVoicesFailed));
  };

  // Alarme plein écran : la bascule replanifie tous les rappels (hook dédié).
  const { enabled: fullScreenAlarm, busy: fullScreenBusy, toggle: toggleFullScreenAlarm } =
    useFullScreenAlarm();

  const [importBusy, setImportBusy] = useState(false);
  const selectedRate = speechRateToPreset(speechRate);

  const handleVoiceEnabledChange = (enabled: boolean) => {
    setVoiceEnabled(enabled);
    getReminderService(useSettingsStore.getState().fullScreenAlarm)
      .then((service) => service.syncVoiceAlarms(useSettingsStore.getState().voiceEnabled))
      .catch(() => Alert.alert(fr.errors.generic));
  };

  // Diagnostic vocal : état des alarmes exactes, de la voix française et du
  // volume alarme, chargé une fois à l'ouverture de l'écran.
  const [speechStatus, setSpeechStatus] = useState<SpeechStatus | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    getSpeechStatus().then((status) => {
      if (!cancelled) {
        setSpeechStatus(status);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /** Recharge le diagnostic vocal (après un test, par exemple). */
  const reloadSpeechStatus = () => {
    getSpeechStatus().then(setSpeechStatus);
  };

  /** Test vocal : déclenche le vrai chemin natif dans 5 s, puis relit l'état. */
  const [speechTestBusy, setSpeechTestBusy] = useState(false);
  const handleSpeechTest = () => {
    if (speechTestBusy) {
      return;
    }
    setSpeechTestBusy(true);
    scheduleSpeechTest()
      .then((triggerAt) => {
        if (triggerAt === null) {
          Alert.alert(fr.settings.speechTestButton, fr.settings.speechTestFailed);
          return;
        }
        // Le réveil sonne à 5 s ; on laisse la lecture se terminer avant de
        // relire le diagnostic enregistré par le récepteur.
        setTimeout(reloadSpeechStatus, 12000);
      })
      .finally(() => {
        setSpeechTestBusy(false);
      });
  };

  /** Joue la phrase d'exemple avec la voix et la vitesse courantes. */
  const handleVoiceTest = () => {
    speakAlarmMessage(fr.settings.voiceTestPhrase, { rate: speechRate });
  };

  /** Exporte les données et ouvre la feuille de partage du système. */
  const handleExport = () => {
    exportAllData()
      .then((fileName) => {
        Alert.alert(fr.settings.exportData, fileName);
      })
      .catch(() => {
        Alert.alert(fr.errors.generic);
      });
  };

  /** Importe une sauvegarde choisie dans les fichiers du téléphone. */
  const handleImport = () => {
    if (importBusy) {
      return;
    }
    setImportBusy(true);
    importFromPicker()
      .then((report) => {
        Alert.alert(
          fr.settings.importData,
          fr.settings.importSuccess.replace('{reminders}', String(report.reminders)),
        );
      })
      .catch((error: unknown) => {
        if (error instanceof InvalidImportError && error.message === 'import-annule') {
          return;
        }
        const invalid = error instanceof InvalidImportError;
        Alert.alert(fr.settings.importData, invalid ? fr.settings.importError : fr.errors.generic);
      })
      .finally(() => {
        setImportBusy(false);
      });
  };

  /** Ouvre les réglages d'optimisation de batterie d'Android. */
  const handleOpenBatterySettings = () => {
    IntentLauncher.startActivityAsync(
      IntentLauncher.ActivityAction.IGNORE_BATTERY_OPTIMIZATION_SETTINGS,
    ).catch(() => {
      // Action indisponible sur certains téléphones : on ouvre les réglages
      // de l'application, où l'option batterie reste accessible.
      void Linking.openSettings();
    });
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.background }]}
      edges={['top']}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} bounces={false}>
        <Text style={[styles.pageTitle, { color: theme.text }]}>{fr.settings.title}</Text>
        <Text style={[styles.pageSubtitle, { color: theme.textMuted }]}>Personnalise ton expérience, à ton rythme.</Text>
        <SettingsGroup title={fr.settings.profileSection}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.profileRow}>
            <Text style={[styles.rowLabel, { color: theme.text }]}>{fr.settings.firstNameLabel}</Text>
            <TextInput
              value={profile.firstName}
              onChangeText={(firstName) => setProfile({ ...profile, firstName })}
              placeholder={fr.settings.firstNamePlaceholder}
              placeholderTextColor={theme.textMuted}
              accessibilityLabel={fr.settings.firstNameLabel}
              style={[
                styles.nameInput,
                { borderColor: theme.border, color: theme.text },
              ]}
            />
          </View>
          <View style={[styles.profileRow, styles.profileCivilityRow]}>
            <Text style={[styles.rowLabel, { color: theme.text }]}>{fr.settings.civilityLabel}</Text>
            <View style={styles.civilityGroup}>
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
                      selected && {
                        backgroundColor: theme.primaryMuted,
                        borderColor: theme.primary,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.civilityText, { color: selected ? theme.primary : theme.text }]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        </SettingsGroup>
        <SettingsGroup title={fr.settings.hoursSection}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.hoursRow}>
            <HourStepper label={fr.settings.wakeHour} value={wakeHour} onChange={setWakeHour} />
            <HourStepper
              label={fr.settings.defaultHour}
              value={defaultHour}
              onChange={setDefaultHour}
            />
            <HourStepper label={fr.settings.sleepHour} value={sleepHour} onChange={setSleepHour} />
          </View>
        </View>

        </SettingsGroup>
        <SettingsGroup title={fr.settings.themeSection}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {themeOptions.map((option) => {
            const selected = currentTheme === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => setTheme(option.value)}
                style={({ pressed }) => [
                  styles.row,
                  pressed && { backgroundColor: theme.surfaceMuted },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={option.label}
              >
                <Text style={[styles.rowLabel, { color: theme.text }]}>{option.label}</Text>
                {selected && <Ionicons name="checkmark" size={22} color={theme.primary} />}
              </Pressable>
            );
          })}
        </View>

        </SettingsGroup>
        <SettingsGroup title={fr.settings.voiceSection}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {/* Activation de la voix : interrupteur immédiat. */}
          <View style={[styles.row, styles.voiceSwitchRow]}>
            <View style={styles.voiceSwitchText}>
              <Text style={[styles.rowLabel, { color: theme.text }]}>{fr.settings.voiceEnabled}</Text>
              <Text style={[styles.rowHint, { color: theme.textMuted }]}>
                {fr.settings.voiceEnabledHint}
              </Text>
            </View>
            <Switch
              value={voiceEnabled}
              onValueChange={handleVoiceEnabledChange}
              trackColor={{ true: theme.primary, false: theme.border }}
              accessibilityLabel={fr.settings.voiceEnabled}
            />
          </View>

          {/* Vitesse de la voix : trois préréglages, pas de dépendance native. */}
          <View style={[styles.row, styles.rateRow]}>
            <Text style={[styles.rowLabel, { color: theme.text }]}>{fr.settings.voiceRate}</Text>
            <View style={styles.rateGroup}>
              {rateOptions.map((option) => {
                const selected = selectedRate === option.preset;
                return (
                  <Pressable
                    key={option.preset}
                    onPress={() => setSpeechRate(SPEECH_RATE_PRESETS[option.preset])}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${fr.settings.voiceRate} : ${option.label}`}
                    style={[
                      styles.rateOption,
                      { borderColor: theme.border },
                      selected && { backgroundColor: theme.primaryMuted, borderColor: theme.primary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.rateLabel,
                        { color: selected ? theme.primary : theme.text },
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Test d'écoute : la phrase est lue avec les réglages courants. */}
          <Pressable
            onPress={handleVoiceTest}
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: theme.surfaceMuted },
            ]}
            accessibilityRole="button"
            accessibilityLabel={fr.settings.voiceTest}
          >
            <Ionicons name="volume-high-outline" size={20} color={theme.primary} />
            <Text style={[styles.rowLabel, styles.testLabel, { color: theme.primary }]}>
              {fr.settings.voiceTest}
            </Text>
          </Pressable>
        </View>

        </SettingsGroup>
        <SettingsGroup title={fr.settings.assistantSection}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.rowLabel, { color: theme.text, padding: spacing.md }]}>{fr.settings.assistantTone}</Text>
          {toneOptions.map((option) => (
            <Pressable key={option.value} onPress={() => setAssistantTone(option.value)}
              accessibilityRole="radio" accessibilityLabel={option.label}
              accessibilityState={{ selected: assistantTone === option.value }} style={styles.row}>
              <Text style={[styles.rowLabel, { color: theme.text }]}>{option.label}</Text>
              {assistantTone === option.value && <Ionicons name="checkmark" size={22} color={theme.primary} />}
            </Pressable>
          ))}
          <Pressable onPress={loadAssistantVoices} accessibilityRole="button"
            accessibilityLabel={fr.settings.assistantVoices} style={styles.row}>
            <Text style={[styles.rowLabel, { color: theme.primary }]}>{fr.settings.assistantVoices}</Text>
          </Pressable>
          {assistantVoices !== null && (
            <>
              {[{ identifier: '', name: fr.settings.assistantVoiceDefault }, ...assistantVoices].map((voice) => (
                <Pressable key={voice.identifier || 'default'} onPress={() => setAssistantVoice(voice.identifier)}
                  accessibilityRole="radio" accessibilityLabel={voice.name}
                  accessibilityState={{ selected: assistantVoice === voice.identifier }} style={styles.row}>
                  <Text style={[styles.rowLabel, { color: theme.text, flexShrink: 1 }]}>{voice.name}</Text>
                  {assistantVoice === voice.identifier && <Ionicons name="checkmark" size={22} color={theme.primary} />}
                </Pressable>
              ))}
              {assistantVoices.length === 0 && <Text style={[styles.rowHint, styles.dataHint, { color: theme.textMuted }]}>{fr.settings.assistantVoicesEmpty}</Text>}
            </>
          )}
          <Pressable onPress={() => speakAlarmMessage('Bonjour. Je suis là pour t’aider, à ton rythme.', { rate: speechRate, voice: assistantVoice })}
            accessibilityRole="button" accessibilityLabel={fr.settings.assistantVoiceTest} style={styles.row}>
            <Text style={[styles.rowLabel, { color: theme.primary }]}>{fr.settings.assistantVoiceTest}</Text>
          </Pressable>
        </View>

        {/* Diagnostic de la voix à l'heure du rappel : liste les blocages
            éventuels (alarmes exactes, voix française, volume alarme). */}
        </SettingsGroup>
        <SettingsGroup title={fr.settings.speechDiagTitle}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.rowHint, styles.dataHint, { color: theme.textMuted }]}>
            {speechStatus === undefined
              ? fr.settings.speechDiagUnavailable
              : speechStatus === null
                ? fr.settings.speechDiagUnavailable
                : !speechStatus.exactAlarms
                  ? fr.settings.speechDiagExact
                  : !speechStatus.ttsFrench
                    ? fr.settings.speechDiagTts
                    : speechStatus.alarmVolume === 0
                      ? fr.settings.speechDiagVolume
                      : fr.settings.speechDiagOk}
          </Text>
          {/* Résultat du dernier passage du réveil vocal, enregistré par le
              récepteur natif : déclenchement, lecture réussie ou échec. */}
          {speechStatus !== undefined && speechStatus !== null && (
            <Text style={[styles.rowHint, styles.dataHint, { color: theme.textMuted }]}>
              {speechStatus.lastTriggerAt
                ? fr.settings.speechDiagLast.replace(
                    '{when}',
                    new Date(speechStatus.lastTriggerAt).toLocaleString(),
                  ) +
                  ' ' +
                  ({
                    triggered: fr.settings.speechDiagStatusTriggered,
                    tts_ok: fr.settings.speechDiagStatusOk,
                    spoke: fr.settings.speechDiagStatusSpoke,
                    tts_failed: fr.settings.speechDiagStatusFailed,
                  }[speechStatus.lastTtsStatus ?? 'triggered'] ??
                    fr.settings.speechDiagStatusTriggered)
                : fr.settings.speechDiagNoTest}
            </Text>
          )}
          <Pressable
            onPress={handleSpeechTest}
            disabled={speechTestBusy}
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: theme.surfaceMuted },
            ]}
            accessibilityRole="button"
            accessibilityLabel={fr.settings.speechTestButton}
          >
            <Ionicons name="megaphone-outline" size={20} color={theme.primary} />
            <View style={styles.voiceSwitchText}>
              <Text style={[styles.rowLabel, styles.testLabel, { color: theme.primary }]}>
                {fr.settings.speechTestButton}
              </Text>
              <Text style={[styles.rowHint, { color: theme.textMuted }]}>
                {fr.settings.speechTestHint}
              </Text>
            </View>
          </Pressable>
        </View>

        </SettingsGroup>
        <SettingsGroup title={fr.settings.alarmSection}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {/* Alarme plein écran : bascule du planificateur (phase 10).
              Pendant la replanification, l'interrupteur est bloqué. */}
          <View style={[styles.row, styles.voiceSwitchRow]}>
            <View style={styles.voiceSwitchText}>
              <Text style={[styles.rowLabel, { color: theme.text }]}>
                {fr.settings.fullScreenAlarm}
              </Text>
              <Text style={[styles.rowHint, { color: theme.textMuted }]}>
                {fr.settings.fullScreenAlarmHint}
              </Text>
            </View>
            <Switch
              value={fullScreenAlarm}
              disabled={fullScreenBusy}
              onValueChange={(next) => {
                void toggleFullScreenAlarm(next);
              }}
              trackColor={{ true: theme.primary, false: theme.border }}
              accessibilityLabel={fr.settings.fullScreenAlarm}
            />
          </View>
        </View>

        </SettingsGroup>
        <SettingsGroup title={fr.settings.dataSection}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.rowHint, styles.dataHint, { color: theme.textMuted }]}>
            {fr.settings.dataHint}
          </Text>
          <Pressable
            onPress={handleExport}
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: theme.surfaceMuted },
            ]}
            accessibilityRole="button"
            accessibilityLabel={fr.settings.exportData}
          >
            <Ionicons name="share-outline" size={20} color={theme.primary} />
            <Text style={[styles.rowLabel, styles.testLabel, { color: theme.primary }]}>
              {fr.settings.exportData}
            </Text>
          </Pressable>
          <Pressable
            onPress={handleImport}
            disabled={importBusy}
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: theme.surfaceMuted },
            ]}
            accessibilityRole="button"
            accessibilityLabel={fr.settings.importData}
          >
            <Ionicons name="download-outline" size={20} color={theme.primary} />
            <Text style={[styles.rowLabel, styles.testLabel, { color: theme.primary }]}>
              {fr.settings.importData}
            </Text>
          </Pressable>
        </View>

        </SettingsGroup>
        <SettingsGroup title={fr.settings.batterySection}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.rowHint, styles.dataHint, { color: theme.textMuted }]}>
            {fr.settings.batteryGuide}
          </Text>
          <Pressable
            onPress={handleOpenBatterySettings}
            style={({ pressed }) => [
              styles.row,
              pressed && { backgroundColor: theme.surfaceMuted },
            ]}
            accessibilityRole="button"
            accessibilityLabel={fr.settings.openBatterySettings}
          >
            <Ionicons name="battery-half-outline" size={20} color={theme.primary} />
            <Text style={[styles.rowLabel, styles.testLabel, { color: theme.primary }]}>
              {fr.settings.openBatterySettings}
            </Text>
          </Pressable>
        </View>
        </SettingsGroup>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.md,
    paddingBottom: spacing.xl,
  },
  pageTitle: { fontSize: 28, fontWeight: '700', marginTop: spacing.md },
  pageSubtitle: { fontSize: 14, marginTop: spacing.xs, marginBottom: spacing.lg },
  group: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, marginBottom: spacing.sm, overflow: 'hidden' },
  groupHeader: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, gap: spacing.sm },
  groupTitle: { fontSize: 16, fontWeight: '600', flexShrink: 1 },
  sectionTitle: {
    fontSize: fs.sm,
    fontWeight: fw.semibold,
    textTransform: 'uppercase',
    marginBottom: spacing.sm,
    marginTop: spacing.md,
  },
  card: {
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowLabel: {
    fontSize: fs.md,
  },
  rowHint: {
    fontSize: fs.sm,
    marginTop: 2,
    maxWidth: '85%',
  },
  voiceSwitchRow: {
    gap: spacing.sm,
  },
  voiceSwitchText: {
    flex: 1,
  },
  rateRow: {
    alignItems: 'flex-start',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,128,128,0.3)',
  },
  rateGroup: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  rateOption: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    minHeight: 44,
    justifyContent: 'center',
  },
  rateLabel: {
    fontSize: fs.sm,
    fontWeight: fw.medium,
  },
  testLabel: {
    marginLeft: spacing.sm,
    fontWeight: fw.semibold,
    flex: 1,
  },
  profileRow: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.xs,
  },
  profileCivilityRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(128,128,128,0.3)',
  },
  nameInput: {
    minHeight: 44,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.sm,
    fontSize: fs.md,
  },
  civilityGroup: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  civilityOption: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    minHeight: 44,
    justifyContent: 'center',
  },
  civilityText: {
    fontSize: fs.sm,
    fontWeight: fw.medium,
  },
  hoursRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.sm,
  },
  dataHint: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    marginTop: 0,
  },
});
