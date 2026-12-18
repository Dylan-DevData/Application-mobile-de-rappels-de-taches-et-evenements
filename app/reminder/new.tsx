import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { ReminderPreview, type ReminderDraft } from '@/components/ReminderPreview';
import { parseReminder } from '@/domain/parseReminder';
import { useAppReminderService } from '@/hooks/useNotificationResponses';
import { useVoiceInput } from '@/hooks/useVoiceInput';
import { fr } from '@/i18n/fr';
import { notifySuccess } from '@/utils/haptics';
import { appIcons } from '@/theme/icons';
import { radius, spacing } from '@/theme/spacing';
import { useAppTheme } from '@/theme/useAppTheme';
import { fontSize as fs, fontWeight as fw } from '@/theme/typography';

/** Modes de saisie du modal de création. */
type CreationMode = 'text' | 'voice';

/** Heure par défaut des rappels sans heure, tant que les réglages complets n'existent pas. */
const DEFAULT_HOUR = 9;
const DEFAULT_MINUTE = 0;

/** Séparateurs explicites, sans couper les titres contenant « et » ou des virgules. */
function splitReminders(text: string): string[] {
  return text.split(/\s*(?:\n+|;|\bpuis\b)\s*/i)
    .map((part) => part.replace(/^[\s,]+|[\s,]+$/g, ''))
    .filter(Boolean);
}

/**
 * Modal de création d'un rappel.
 * Deux modes : saisie au clavier avec aperçu intelligent en direct, ou saisie
 * vocale avec transcription en direct. Dans les deux cas, l'aperçu modifiable
 * (titre, date, heure, répétition, priorité, catégorie) doit être confirmé
 * avant la création : on parle, on vérifie, on confirme en un toucher.
 */
export default function NewReminderScreen() {
  const theme = useAppTheme();
  const service = useAppReminderService();
  // Le FAB micro ouvre le modal directement en mode vocal.
  const params = useLocalSearchParams<{ mode?: string; text?: string }>();
  const [mode, setMode] = useState<CreationMode>(params.mode === 'voice' ? 'voice' : 'text');
  const [drafts, setDrafts] = useState<ReminderDraft[]>([]);
  const [text, setText] = useState(params.text ?? '');
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const savingRef = useRef(false);
  const [now] = useState(() => Date.now());

  /**
   * Transforme une phrase en brouillon d'aperçu. La catégorie déjà choisie
   * dans l'aperçu est conservée : le parseur ne la devine pas.
   */
  const buildDraft = useCallback(
    (sentence: string): void => {
      setDrafts((current) => splitReminders(sentence).map((part, index) => ({
        ...parseReminder(part, {
          now: new Date(now),
          defaultHour: DEFAULT_HOUR,
          defaultMinute: DEFAULT_MINUTE,
        }),
        categoryId: current[index]?.categoryId ?? null,
      })));
    },
    [now],
  );

  useEffect(() => {
    if (params.text) {
      buildDraft(params.text);
    }
  }, [buildDraft, params.text]);

  // La phrase saisie au clavier est analysée à chaque frappe : l'aperçu se
  // met à jour en direct.
  const handleTextChange = useCallback(
    (value: string) => {
      setText(value);
      if (value.trim().length === 0) {
        setDrafts([]);
        return;
      }
      buildDraft(value);
    },
    [buildDraft],
  );

  /** La transcription finale du micro devient une phrase à analyser. */
  const handleFinalTranscript = useCallback(
    (transcript: string) => {
      buildDraft(transcript);
      notifySuccess();
    },
    [buildDraft],
  );

  const voice = useVoiceInput({ onFinalTranscript: handleFinalTranscript });

  /** Confirme le brouillon : création en base + programmation de la notification. */
  const handleConfirm = useCallback(async () => {
    if (!service || drafts.length === 0 || savingRef.current || saveFailed) {
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      for (const draft of drafts) {
        await service.createReminder(draft);
      }
      notifySuccess();
      router.back();
    } catch {
      // Le service peut avoir enregistré le rappel avant l'échec de sa notification.
      // Bloquer une nouvelle confirmation évite de créer des doublons.
      setSaveFailed(true);
      Alert.alert(fr.errors.generic, fr.newReminder.createFailed);
    } finally {
      setSaving(false);
      savingRef.current = false;
    }
  }, [service, drafts, saveFailed]);

  const categories = useMemo(() => service?.listCategories() ?? [], [service]);
  const cannotSave = saving || saveFailed || drafts.some((item) => !item.title.trim());

  /** Bascule vers le clavier : on abandonne l'écoute en cours. */
  const switchToText = useCallback(() => {
    voice.reset();
    setMode('text');
  }, [voice]);

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.background }]}
      edges={['top', 'bottom']}
    >
      {/* En-tête : titre + fermeture. */}
      <View style={styles.header}>
        <Text style={[styles.headerTitle, { color: theme.text }]}>{fr.newReminder.title}</Text>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel={fr.newReminder.close}
          hitSlop={12}
          style={[styles.closeButton, { backgroundColor: theme.surfaceMuted }]}
        >
          <Ionicons name={appIcons.close} size={22} color={theme.text} />
        </Pressable>
      </View>

      {/* Onglets de mode : clavier / voix. */}
      <View style={[styles.modeTabs, { backgroundColor: theme.surfaceMuted }]}>
        {(
          [
            { key: 'text', label: fr.newReminder.textTab, icon: 'pencil-outline' as const },
            { key: 'voice', label: fr.newReminder.voiceTab, icon: 'mic-outline' as const },
          ] as const
        ).map((tab) => {
          const selected = mode === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setMode(tab.key)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={[
                styles.modeTab,
                {
                  backgroundColor: selected ? theme.surface : 'transparent',
                  borderColor: selected ? theme.primary : 'transparent',
                },
              ]}
            >
              <Ionicons
                name={tab.icon}
                size={16}
                color={selected ? theme.primary : theme.textMuted}
              />
              <Text
                style={[
                  styles.modeTabLabel,
                  { color: selected ? theme.primary : theme.textMuted },
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={[styles.hint, { color: theme.textMuted }]}>{fr.newReminder.multipleHint}</Text>
        {mode === 'text' ? (
          <>
            <Text style={[styles.hint, { color: theme.textMuted }]}>{fr.newReminder.textHint}</Text>
            <TextInput
              value={text}
              onChangeText={handleTextChange}
              placeholder={fr.newReminder.textPlaceholder}
              placeholderTextColor={theme.textMuted}
              multiline
              autoFocus
              accessibilityLabel={fr.newReminder.textTab}
              style={[
                styles.textInput,
                { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text },
              ]}
            />
          </>
        ) : (
          <>
            <Text style={[styles.hint, { color: theme.textMuted }]}>{fr.newReminder.voiceHint}</Text>

            {/* Transcription en direct. */}
            {voice.transcript.length > 0 && (
              <View style={[styles.transcriptCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.transcriptLabel, { color: theme.textMuted }]}>
                  {fr.newReminder.transcriptLabel}
                </Text>
                <Text style={[styles.transcriptText, { color: theme.text }]}>{voice.transcript}</Text>
              </View>
            )}
            {voice.listening && (
              <Text style={[styles.listening, { color: theme.primary }]} accessibilityLiveRegion="polite">
                {fr.newReminder.listening}
              </Text>
            )}

            {/* Permission refusée : bascule élégante vers le clavier. */}
            {voice.error === 'denied' && (
              <View style={[styles.deniedCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.deniedText, { color: theme.text }]}>
                  {fr.newReminder.microphoneDenied}
                </Text>
                <View style={styles.deniedActions}>
                  <Pressable
                    onPress={() => Linking.openSettings()}
                    accessibilityRole="button"
                    accessibilityLabel={fr.newReminder.openSettings}
                    style={[styles.deniedButton, { backgroundColor: theme.primaryMuted }]}
                  >
                    <Text style={[styles.deniedButtonText, { color: theme.primary }]}>
                      {fr.newReminder.openSettings}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={switchToText}
                    accessibilityRole="button"
                    accessibilityLabel={fr.newReminder.switchToText}
                    style={[styles.deniedButton, { backgroundColor: theme.surfaceMuted }]}
                  >
                    <Text style={[styles.deniedButtonText, { color: theme.text }]}>
                      {fr.newReminder.switchToText}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* Gros bouton micro : démarre ou arrête l'écoute. */}
            <Pressable
              onPress={() => {
                if (voice.listening) {
                  voice.stop();
                } else {
                  voice.start();
                }
              }}
              accessibilityRole="button"
              accessibilityLabel={
                voice.listening ? fr.newReminder.stopListening : fr.newReminder.startListening
              }
              accessibilityState={{ busy: voice.listening }}
              style={({ pressed }) => [
                styles.micButton,
                {
                  backgroundColor: voice.listening
                    ? theme.danger
                    : pressed
                      ? theme.primaryMuted
                      : theme.primary,
                },
              ]}
            >
              <Ionicons
                name={voice.listening ? 'stop' : 'mic'}
                size={32}
                color={voice.listening ? theme.onPrimary : theme.onPrimary}
              />
              <Text
                style={[
                  styles.micButtonLabel,
                  { color: voice.listening ? theme.onPrimary : theme.onPrimary },
                ]}
              >
                {voice.listening ? fr.newReminder.stopListening : fr.newReminder.startListening}
              </Text>
            </Pressable>
          </>
        )}

        {/* Aperçu modifiable dès qu'une phrase a été comprise. */}
        {drafts.length > 0 && (
          <View style={styles.previewArea}>
            {drafts.map((draft, index) => (
              <View key={index} style={styles.previewArea}>
                {drafts.length > 1 && (
                  <View style={styles.batchHeader}>
                    <Text style={[styles.batchTitle, { color: theme.text }]}>
                      {fr.newReminder.multipleTitle.replace('{number}', String(index + 1))}
                    </Text>
                    <Pressable
                      onPress={() => setDrafts((current) => current.filter((_, i) => i !== index))}
                      disabled={saving || saveFailed}
                      accessibilityRole="button"
                      accessibilityLabel={fr.newReminder.multipleRemove.replace('{number}', String(index + 1))}
                    >
                      <Text style={{ color: theme.danger }}>{fr.common.delete}</Text>
                    </Pressable>
                  </View>
                )}
                {!draft.hasTime && draft.dueAt !== null && (
                  <Text style={[styles.understoodNote, { color: theme.textMuted }]}>
                    {fr.newReminder.cannotUnderstand}
                  </Text>
                )}
                <ReminderPreview
                  draft={draft}
                  categories={categories}
                  now={now}
                  onChange={(updated) =>
                    setDrafts((current) => current.map((item, i) => i === index ? updated : item))
                  }
                  onConfirm={handleConfirm}
                  canConfirm={!cannotSave}
                  showConfirm={drafts.length === 1}
                />
              </View>
            ))}
            {drafts.length > 1 && (
              <Pressable
                onPress={handleConfirm}
                disabled={cannotSave}
                accessibilityRole="button"
                accessibilityLabel={fr.newReminder.multipleCreate.replace('{count}', String(drafts.length))}
                style={[styles.createBatch, { backgroundColor: theme.primary, opacity: cannotSave ? 0.5 : 1 }]}
              >
                <Text style={{ color: theme.onPrimary, fontWeight: fw.bold }}>
                  {fr.newReminder.multipleCreate.replace('{count}', String(drafts.length))}
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  headerTitle: {
    fontSize: fs.xl,
    fontWeight: fw.bold,
  },
  closeButton: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeTabs: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginHorizontal: spacing.md,
    borderRadius: radius.lg,
    padding: spacing.xs,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 40,
  },
  modeTabLabel: {
    fontSize: fs.sm,
    fontWeight: fw.medium,
  },
  scroll: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  hint: {
    fontSize: fs.sm,
    textAlign: 'center',
  },
  textInput: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 96,
    padding: spacing.md,
    fontSize: fs.md,
    textAlignVertical: 'top',
  },
  transcriptCard: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    gap: spacing.xs,
  },
  transcriptLabel: {
    fontSize: fs.xs,
    fontWeight: fw.semibold,
    textTransform: 'uppercase',
  },
  transcriptText: {
    fontSize: fs.md,
  },
  listening: {
    fontSize: fs.sm,
    fontWeight: fw.semibold,
    textAlign: 'center',
  },
  deniedCard: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    gap: spacing.sm,
  },
  deniedText: {
    fontSize: fs.sm,
  },
  deniedActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  deniedButton: {
    flex: 1,
    borderRadius: radius.md,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  deniedButtonText: {
    fontSize: fs.sm,
    fontWeight: fw.semibold,
    textAlign: 'center',
  },
  micButton: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.full,
    minHeight: 96,
    alignSelf: 'center',
    paddingHorizontal: spacing.xl,
  },
  micButtonLabel: {
    fontSize: fs.md,
    fontWeight: fw.bold,
  },
  previewArea: {
    gap: spacing.sm,
  },
  batchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  batchTitle: {
    fontSize: fs.md,
    fontWeight: fw.bold,
  },
  createBatch: {
    minHeight: 52,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  understoodNote: {
    fontSize: fs.sm,
    textAlign: 'center',
  },
});
