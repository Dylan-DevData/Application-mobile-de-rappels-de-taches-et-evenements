import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { parseAssistantCommand } from '@/domain/assistantCommands';
import { todayItems } from '@/domain/assistantInsights';
import type { Reminder } from '@/domain/types';
import { useAppReminderService } from '@/hooks/useNotificationResponses';
import { useVoiceInput } from '@/hooks/useVoiceInput';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { AnimatedAppear } from '@/components/AnimatedAppear';
import { fr } from '@/i18n/fr';
import { speakAlarmMessage, stopSpeaking } from '@/services/speechService';
import { useSettingsStore } from '@/store/settingsStore';
import { useAppTheme } from '@/theme/useAppTheme';
import { formatHistoryDate, formatTime } from '@/utils/dates';
import { getDailyDataService } from '@/services/dailyDataService';

interface Proposal {
  reminder: Reminder;
  dueAt: number;
}
interface ChatMessage { role: 'assistant' | 'user'; text: string }

export default function AssistantScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ postpone?: string }>();
  const service = useAppReminderService();
  const rate = useSettingsStore((state) => state.speechRate);
  const defaultHour = useSettingsStore((state) => state.defaultHour);
  const assistantVoice = useSettingsStore((state) => state.assistantVoice);
  const tone = useSettingsStore((state) => state.assistantTone);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([{ role: 'assistant', text: fr.assistant.intro }]);
  const [candidates, setCandidates] = useState<Reminder[]>([]);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [memoryProposal, setMemoryProposal] = useState<{ subject: string; detail: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const handledParam = useRef<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const pulse = useRef(new Animated.Value(1)).current;
  const reduceMotion = useReduceMotion();

  const respond = useCallback((message: string) => {
    setMessages((current) => [...current, { role: 'assistant', text: message }]);
    speakAlarmMessage(message, { rate, voice: assistantVoice });
  }, [rate, assistantVoice]);

  const selectReminder = useCallback((reminder: Reminder) => {
    const date = new Date();
    date.setDate(date.getDate() + 1);
    const original = reminder.dueAt === null ? null : new Date(reminder.dueAt);
    date.setHours(original?.getHours() ?? defaultHour, original?.getMinutes() ?? 0, 0, 0);
    setProposal({ reminder, dueAt: date.getTime() });
    const question = tone === 'direct' ? 'Confirme pour continuer.' :
      tone === 'friendly' ? 'Ça te convient ? Tu peux dire oui ou non.' :
        'Est-ce que cela te convient ? Tu peux dire oui ou non.';
    respond(`Reporter « ${reminder.title} » au ${formatHistoryDate(date.getTime())} ? ${question}`);
  }, [defaultHour, respond, tone]);

  const confirmProposal = useCallback(async () => {
    if (!service || !proposal || busyRef.current) return;
    const current = service.getReminder(proposal.reminder.id);
    if (!current || current.status !== 'active' || current.recurrence !== 'none' ||
        current.updatedAt !== proposal.reminder.updatedAt || current.dueAt !== proposal.reminder.dueAt ||
        proposal.dueAt <= Date.now()) {
      setProposal(null);
      setCandidates([]);
      respond(fr.assistant.changed);
      return;
    }
    busyRef.current = true;
    setBusy(true);
    try {
      const updated = await service.updateReminder({ ...current, dueAt: proposal.dueAt, hasTime: true });
      setCandidates([]);
      setProposal(null);
      respond(updated ? fr.assistant.postponed : fr.assistant.changed);
    } catch {
      setCandidates([]);
      setProposal(null);
      respond(fr.assistant.failed);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [service, proposal, respond]);

  const confirmMemory = useCallback(async () => {
    if (!memoryProposal || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      (await getDailyDataService()).saveMemory(memoryProposal.subject, memoryProposal.detail);
      setMemoryProposal(null);
      respond('C’est noté. Tu peux retrouver ou modifier cette note dans Mon quotidien.');
    } catch {
      respond('Je n’ai pas pu enregistrer cette note. Tu peux réessayer.');
    } finally { busyRef.current = false; setBusy(false); }
  }, [memoryProposal, respond]);

  useEffect(() => {
    if (!service || !params.postpone || handledParam.current === params.postpone) return;
    handledParam.current = params.postpone;
    const item = service.getReminder(params.postpone);
    if (item && item.status === 'active' && item.recurrence === 'none') {
      setCandidates([item]);
      selectReminder(item);
    } else {
      respond(fr.assistant.changed);
    }
  }, [params.postpone, respond, selectReminder, service]);

  const handleCommand = useCallback((sentence: string) => {
    if (busyRef.current) return;
    if (!sentence.trim()) return;
    setMessages((current) => [...current, { role: 'user', text: sentence.trim() }]);
    setInput('');
    const command = parseAssistantCommand(sentence);
    if (command.type === 'confirm') {
      if (memoryProposal) void confirmMemory();
      else if (proposal) void confirmProposal();
      else respond(fr.assistant.noProposal);
      return;
    }
    if (command.type === 'cancel') {
      setCandidates([]);
      setProposal(null);
      setMemoryProposal(null);
      respond(fr.assistant.cancelled);
      return;
    }
    setCandidates([]);
    setProposal(null);
    setMemoryProposal(null);
    if (command.type === 'remember') {
      setMemoryProposal({ subject: command.subject, detail: command.detail });
      respond(`Je vais retenir : ${command.subject} est ${command.detail}. Est-ce correct ? Dis oui ou non.`);
      return;
    }
    if (command.type === 'recall') {
      void getDailyDataService().then((daily) => {
        const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .replace(/^(mon|ma|mes|le|la|les|un|une)\s+/, '').trim();
        const query = normalize(command.subject);
        const matches = daily.read().memories.filter((note) => normalize(note.subject) === query);
        respond(matches.length === 1 ? `${matches[0]!.subject} est ${matches[0]!.detail}.` :
          matches.length > 1 ? 'Plusieurs notes correspondent. Ouvre Mon quotidien pour les consulter.' : 'Je ne retrouve pas cette information dans tes notes.');
      }).catch(() => respond('Je ne peux pas lire tes notes pour le moment.'));
      return;
    }
    if (command.type === 'focus') {
      stopSpeaking();
      router.push({ pathname: '/daily', params: { view: 'focus', minutes: String(command.minutes) } });
      return;
    }
    if (command.type === 'daily') {
      stopSpeaking();
      router.push({ pathname: '/daily', params: { view: command.view } });
      return;
    }
    if (command.type === 'place') {
      stopSpeaking();
      router.push({ pathname: '/daily', params: { view: 'places', address: command.address, placeTitle: command.title } });
      return;
    }
    if (command.type === 'project') {
      stopSpeaking();
      router.push({ pathname: '/daily', params: { view: 'projects', project: command.title } });
      return;
    }
    if (command.type === 'create') {
      stopSpeaking();
      router.push({ pathname: '/reminder/new', params: { text: command.text } });
      return;
    }
    if (command.type === 'unknown') {
      respond(fr.assistant.unknown);
      return;
    }
    if (!service) {
      respond(fr.assistant.notReady);
      return;
    }
    const active = service.listActive();
    if (command.type === 'today') {
      const today = todayItems(active, Date.now());
      respond(today.length === 0 ? fr.assistant.emptyToday :
        `${fr.assistant.today} ${today.map(({ reminder, dueAt }) => `${reminder.title}, ${formatTime(dueAt)}`).join(' ; ')}.`);
      return;
    }
    const available = active.filter((item) => item.recurrence === 'none');
    if (command.type !== 'postpone') return;
    const target = command.target;
    const matches = target ? available.filter((item) => {
      const title = item.title.toLocaleLowerCase('fr').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/-/g, ' ').replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
      return target.length >= 3 && (title.includes(target) || (title.length >= 3 && target.includes(title)));
    }) : available;
    setCandidates(matches);
    if (target && matches.length === 1) {
      selectReminder(matches[0]!);
    } else {
      respond(matches.length ? (target ? fr.assistant.several : fr.assistant.choose) :
        (target ? fr.assistant.noMatch : fr.assistant.noCandidates));
    }
  }, [confirmMemory, confirmProposal, memoryProposal, proposal, respond, router, selectReminder, service]);

  const voice = useVoiceInput({ onFinalTranscript: handleCommand });
  useEffect(() => () => stopSpeaking(), []);
  useEffect(() => {
    if (!voice.listening || reduceMotion) {
      pulse.setValue(1);
      return;
    }
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1.07, duration: 850, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 1, duration: 850, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [pulse, reduceMotion, voice.listening]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['bottom']}>
      <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => scrollRef.current?.scrollToEnd?.({ animated: !reduceMotion })}>
        <View style={styles.identity}>
          <View style={[styles.avatar, { backgroundColor: theme.primaryMuted }]}>
            <Ionicons name="sparkles" size={20} color={theme.primary} />
          </View>
          <View>
            <Text style={[styles.identityTitle, { color: theme.text }]}>Mr Robot</Text>
            <Text style={[styles.identitySubtitle, { color: theme.textMuted }]}>À ton écoute</Text>
          </View>
        </View>
        {messages.map((message, index) => (
          <AnimatedAppear key={index}>
          <View style={[styles.messageRow, message.role === 'user' && styles.userRow]}>
            {message.role === 'assistant' && <View style={[styles.messageAvatar, { backgroundColor: theme.primaryMuted }]}><Ionicons name="sparkles" size={14} color={theme.primary} /></View>}
            <Text style={[styles.bubble, { color: theme.text, backgroundColor: message.role === 'user' ? theme.primaryMuted : theme.surface }]}
              accessibilityLiveRegion={index === messages.length - 1 ? 'polite' : undefined}>{message.text}</Text>
          </View>
          </AnimatedAppear>
        ))}
        {messages.length === 1 && (
          <View style={styles.suggestions}>
            <Text style={[styles.suggestionTitle, { color: theme.textMuted }]}>Pour commencer</Text>
            {['Mes tâches du jour', 'Créer un rappel', 'Reporter une tâche'].map((example) => (
              <Pressable key={example} accessibilityRole="button" disabled={voice.listening || busy} onPress={() => handleCommand(example)}
                style={[styles.suggestionChip, { borderColor: theme.border, backgroundColor: theme.surface }]}>
                <Text style={{ color: theme.text }}>{example}</Text>
              </Pressable>
            ))}
          </View>
        )}
        {voice.listening && <Text style={[styles.listening, { color: theme.primary }]} accessibilityLiveRegion="polite">{voice.transcript || 'Je t’écoute…'}</Text>}
        {voice.error ? <Text style={{ color: theme.danger }}>{fr.assistant.micError}</Text> : null}
        {candidates.map((item) => (
          <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Choisir ${item.title}`}
            disabled={busy || voice.listening} onPress={() => selectReminder(item)}
            style={[styles.choice, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={{ color: theme.text }}>{item.title}</Text>
          </Pressable>
        ))}
        {(proposal || memoryProposal) && (
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" accessibilityLabel={memoryProposal ? 'Confirmer la note' : fr.assistant.confirm} disabled={busy || voice.listening} onPress={memoryProposal ? confirmMemory : confirmProposal}
              style={[styles.button, { backgroundColor: theme.primary }]}>
              <Text style={{ color: theme.onPrimary }}>{memoryProposal ? 'Confirmer la note' : fr.assistant.confirm}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={fr.assistant.cancel} disabled={busy || voice.listening}
              onPress={() => { setProposal(null); setMemoryProposal(null); setCandidates([]); respond(fr.assistant.cancelled); }} style={styles.button}>
              <Text style={{ color: theme.text }}>{fr.assistant.cancel}</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
      <View style={[styles.composer, { borderColor: theme.border, backgroundColor: theme.background }]}>
        <Animated.View style={{ transform: [{ scale: pulse }] }}>
          <Pressable accessibilityRole="button" accessibilityState={{ busy: voice.listening }}
            accessibilityLabel={voice.listening ? fr.assistant.stop : fr.assistant.listen}
            disabled={busy}
            onPress={() => { if (voice.listening) voice.stop(); else { stopSpeaking(); void voice.start(); } }}
            style={[styles.mic, { backgroundColor: voice.listening ? theme.danger : theme.primary }]}>
            <Ionicons name={voice.listening ? 'stop' : 'mic'} size={24} color={theme.onPrimary} />
          </Pressable>
        </Animated.View>
        <TextInput accessibilityLabel={fr.assistant.input} placeholder="Écris à Mr Robot…"
          placeholderTextColor={theme.textMuted} value={input} onChangeText={setInput}
          editable={!voice.listening && !busy} multiline style={[styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.surface }]} />
        <Pressable accessibilityRole="button" accessibilityLabel={fr.assistant.send}
          disabled={!input.trim() || busy || voice.listening} onPress={() => handleCommand(input)}
          style={[styles.send, { backgroundColor: input.trim() ? theme.primary : theme.surfaceMuted }]}>
          <Ionicons name="arrow-up" size={22} color={input.trim() ? theme.onPrimary : theme.textMuted} />
        </Pressable>
      </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, gap: 16, paddingBottom: 24 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  avatar: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  identityTitle: { fontSize: 18, fontWeight: '700' },
  identitySubtitle: { fontSize: 13, marginTop: 2 },
  messageRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  userRow: { justifyContent: 'flex-end' },
  messageAvatar: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  bubble: { maxWidth: '84%', fontSize: 16, lineHeight: 23, padding: 14, borderRadius: 18, overflow: 'hidden' },
  suggestions: { gap: 8, alignItems: 'flex-start', marginLeft: 36 },
  suggestionTitle: { fontSize: 13, marginBottom: 2 },
  suggestionChip: { borderWidth: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, minHeight: 44, justifyContent: 'center' },
  listening: { fontSize: 14, fontStyle: 'italic', marginLeft: 36 },
  button: { minHeight: 48, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12 },
  mic: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, minHeight: 48, maxHeight: 100, borderWidth: 1, borderRadius: 24, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, fontSize: 15 },
  send: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  choice: { minHeight: 48, borderWidth: 1, borderRadius: 12, padding: 12, justifyContent: 'center' },
  actions: { gap: 8 },
});
