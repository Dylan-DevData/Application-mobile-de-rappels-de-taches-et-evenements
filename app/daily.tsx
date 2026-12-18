import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { HourStepper } from '@/components/HourStepper';
import { todayItems, overdueItems } from '@/domain/assistantInsights';
import { useAppReminderService } from '@/hooks/useNotificationResponses';
import { getDailyDataService, localDay, suggestSteps, type DailyData, type RoutineSettings } from '@/services/dailyDataService';
import { cancelFocus, requestDailyNotifications, scheduleFocus, syncRoutineNotifications } from '@/services/dailyNotificationService';
import { addPlaceReminder, findPlace, reconcilePlaceReminders, removePlaceReminder } from '@/services/placeReminderService';
import { useAppTheme } from '@/theme/useAppTheme';
import { useSettingsStore } from '@/store/settingsStore';
import { speakAlarmMessage } from '@/services/speechService';
import { formatTime } from '@/utils/dates';

type Section = 'summary' | 'routines' | 'focus' | 'habits' | 'memory' | 'projects' | 'places';
type DataService = Awaited<ReturnType<typeof getDailyDataService>>;

export default function DailyScreen() {
  const theme = useAppTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ view?: string; minutes?: string; address?: string; placeTitle?: string; project?: string }>();
  const reminders = useAppReminderService();
  const [service, setService] = useState<DataService | null>(null);
  const [data, setData] = useState<DailyData | null>(null);
  const [routines, setRoutines] = useState<RoutineSettings | null>(null);
  const [section, setSection] = useState<Section>(params.view === 'focus' ? 'focus' : params.view === 'places' ? 'places' : params.view === 'projects' ? 'projects' : params.view === 'habits' ? 'habits' : 'summary');
  const [busy, setBusy] = useState(false);
  const bulkBusy = useRef(false);
  const announced = useRef(false);
  const settingsLoaded = useSettingsStore((state) => state.settingsLoaded);
  const [now, setNow] = useState(Date.now());
  const [minutes, setMinutes] = useState(params.minutes ?? '45');
  const [habit, setHabit] = useState('');
  const [subject, setSubject] = useState('');
  const [detail, setDetail] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [project, setProject] = useState(params.project ?? '');
  const [steps, setSteps] = useState('');
  const [address, setAddress] = useState(params.address ?? '');
  const [placeTitle, setPlaceTitle] = useState(params.placeTitle ?? '');
  const [foundPlace, setFoundPlace] = useState<{ latitude: number; longitude: number; label: string } | null>(null);
  const [placeReady, setPlaceReady] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    getDailyDataService().then((loaded) => {
      if (!active) return;
      const current = loaded.read();
      setService(loaded); setData(current); setRoutines(current.routines);
    }).catch(() => Alert.alert('Mr Robot', 'Impossible de charger tes données.'));
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (section !== 'places') return;
    let active = true;
    reconcilePlaceReminders().then((ready) => { if (active) setPlaceReady(ready); })
      .catch(() => { if (active) setPlaceReady(false); });
    return () => { active = false; };
  }, [section]);
  useEffect(() => {
    setNow(Date.now());
    if (section !== 'focus' || !data?.focus || data.focus.endAt <= Date.now()) return;
    const timer = setInterval(() => {
      const timestamp = Date.now();
      setNow(timestamp);
      if (timestamp >= data.focus!.endAt) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [section, data?.focus]);

  const reportError = (error: unknown) => Alert.alert('Mr Robot', error instanceof Error ? error.message : 'Une erreur est survenue.');
  const apply = (fn: () => DailyData) => {
    try { setData(fn()); } catch (error) { reportError(error); }
  };
  const remove = (title: string, action: () => void) => Alert.alert('Confirmer', title, [
    { text: 'Annuler', style: 'cancel' }, { text: 'Supprimer', style: 'destructive', onPress: action },
  ]);

  const saveRoutines = async () => {
    if (!service || !routines || busy) return;
    setBusy(true);
    const previous = service.read().routines;
    try {
      if (!reminders && (routines.followUpCount !== previous.followUpCount || routines.followUpMinutes !== previous.followUpMinutes)) {
        throw new Error('Les rappels sont encore en cours de chargement. Réessaie dans un instant.');
      }
      if ((routines.morningEnabled || routines.eveningEnabled || routines.followUpCount > 0) && !(await requestDailyNotifications())) {
        throw new Error('Autorise les notifications pour activer ces rappels.');
      }
      await syncRoutineNotifications(routines);
      setData(service.setRoutines(routines));
      if (reminders) await reminders.syncFollowUps();
      Alert.alert('Mr Robot', 'Tes préférences ont été enregistrées.');
    } catch (error) {
      // Un échec ne doit pas laisser un réglage affiché comme actif silencieusement.
      try { await syncRoutineNotifications(previous); setData(service.setRoutines(previous)); setRoutines(previous); if (reminders) await reminders.syncFollowUps(); } catch { /* Le diagnostic reste affiché. */ }
      reportError(error);
    } finally { setBusy(false); }
  };

  const startFocus = async (duration: number, label: string) => {
    if (!service || busy || !Number.isInteger(duration) || duration < 1 || duration > 240) {
      if (!busy) Alert.alert('Mr Robot', 'Choisis une durée entre 1 et 240 minutes.');
      return;
    }
    setBusy(true);
    try {
      if (!(await requestDailyNotifications())) throw new Error('Autorise les notifications pour être prévenu à la fin.');
      const endAt = Date.now() + duration * 60_000;
      await scheduleFocus(endAt, label);
      try { setData(service.setFocus({ endAt, label })); } catch (error) { await cancelFocus(); throw error; }
      setNow(Date.now());
    } catch (error) { reportError(error); } finally { setBusy(false); }
  };
  const stopFocus = async () => {
    if (!service || busy) return;
    setBusy(true);
    try { await cancelFocus(); setData(service.setFocus(null)); } catch (error) { reportError(error); } finally { setBusy(false); }
  };

  const active = reminders?.listActive() ?? [];
  const today = todayItems(active, now);
  const overdue = overdueItems(active, now);
  const remaining = [...new Map([...overdue, ...today.map((item) => item.reminder)].map((item) => [item.id, item])).values()];
  const movable = remaining.filter((item) => item.recurrence === 'none');
  const dayStart = new Date(now); dayStart.setHours(0, 0, 0, 0);
  const nextDay = new Date(dayStart); nextDay.setDate(nextDay.getDate() + 1);
  const completed = service?.countCompleted(dayStart.getTime(), nextDay.getTime()) ?? 0;
  const morning = !reminders ? 'Je charge ton programme…' : today.length ? `Aujourd’hui, tu as ${today.length} tâche${today.length > 1 ? 's' : ''}. La première : ${today[0]!.reminder.title}, à ${formatTime(today[0]!.dueAt)}.` : 'Tu n’as aucune tâche prévue aujourd’hui.';
  const evening = !service || !reminders ? 'Je prépare ton bilan…' : `Aujourd’hui, tu as terminé ${completed} tâche${completed > 1 ? 's' : ''}. ${remaining.length} reste${remaining.length === 1 ? '' : 'nt'} en attente ou prévue${remaining.length === 1 ? '' : 's'} aujourd’hui.`;
  const confirmTomorrow = () => {
    if (!reminders || !movable.length || bulkBusy.current) return;
    Alert.alert('Reporter à demain ?', `${movable.length} tâche${movable.length > 1 ? 's' : ''} ponctuelle${movable.length > 1 ? 's' : ''} seront reportées. Leur heure sera conservée.`, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Confirmer', onPress: () => {
        if (bulkBusy.current) return;
        bulkBusy.current = true; setBusy(true);
        void (async () => {
          let updated = 0;
          try {
            for (const snapshot of movable) {
              const current = reminders.getReminder(snapshot.id);
              if (!current || current.status !== 'active' || current.recurrence !== 'none' ||
                  current.updatedAt !== snapshot.updatedAt || current.dueAt !== snapshot.dueAt) continue;
              const date = new Date(); date.setDate(date.getDate() + 1);
              const old = current.dueAt === null ? null : new Date(current.dueAt);
              date.setHours(old?.getHours() ?? useSettingsStore.getState().defaultHour, old?.getMinutes() ?? 0, 0, 0);
              if (await reminders.updateReminder({ ...current, dueAt: date.getTime(), hasTime: true })) updated += 1;
            }
            setNow(Date.now());
            Alert.alert('Mr Robot', `${updated} tâche${updated > 1 ? 's' : ''} reportée${updated > 1 ? 's' : ''}.`);
          } catch {
            Alert.alert('Mr Robot', `${updated} tâche(s) reportée(s). Le report a été interrompu : vérifie ta liste avant de réessayer.`);
          } finally { bulkBusy.current = false; setBusy(false); }
        })();
      } },
    ]);
  };
  const speakSummary = useCallback((message: string) => {
    const settings = useSettingsStore.getState();
    speakAlarmMessage(message, { rate: settings.speechRate, voice: settings.assistantVoice });
  }, []);
  useEffect(() => {
    if (!announced.current && settingsLoaded && service && reminders && (params.view === 'morning' || params.view === 'evening')) {
      announced.current = true;
      if (useSettingsStore.getState().voiceEnabled) speakSummary(params.view === 'morning' ? morning : evening);
    }
    // Le bilan est lu une fois à l'ouverture de la notification, pas à chaque seconde.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsLoaded, service, reminders, params.view]);

  const sections: { key: Section; title: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] = [
    { key: 'summary', title: 'Ma journée', icon: 'sunny-outline' },
    { key: 'routines', title: 'Mes rappels quotidiens', icon: 'notifications-outline' },
    { key: 'focus', title: 'Concentration', icon: 'timer-outline' },
    { key: 'habits', title: 'Habitudes', icon: 'checkmark-circle-outline' },
    { key: 'memory', title: 'Ma mémoire', icon: 'bookmark-outline' },
    { key: 'projects', title: 'Mes projets', icon: 'list-outline' },
    { key: 'places', title: 'Rappels par lieu', icon: 'location-outline' },
  ];
  const button = (label: string, onPress: () => void, disabled = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={[styles.button, { backgroundColor: theme.primary, opacity: disabled ? 0.5 : 1 }]}>
      <Text style={{ color: theme.onPrimary, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );
  const field = (label: string, value: string, onChange: (text: string) => void, multiline = false) => (
    <TextInput accessibilityLabel={label} placeholder={label} placeholderTextColor={theme.textMuted}
      value={value} onChangeText={onChange} multiline={multiline}
      style={[styles.input, { borderColor: theme.border, color: theme.text, backgroundColor: theme.background }]} />
  );
  const text = (value: string) => <Text style={[styles.text, { color: theme.text }]}>{value}</Text>;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {text('Un peu d’aide, à ton rythme.')}
        {sections.map((item) => (
          <View key={item.key} style={[styles.card, { borderColor: theme.border, backgroundColor: theme.surface }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={item.title} accessibilityState={{ expanded: section === item.key }}
              onPress={() => setSection(item.key)} style={styles.sectionHeader}>
              <Ionicons name={item.icon} size={21} color={theme.primary} />
              <Text style={[styles.heading, { color: theme.text }]}>{item.title}</Text>
              <Ionicons name={section === item.key ? 'chevron-up' : 'chevron-down'} size={18} color={theme.textMuted} />
            </Pressable>
            {section === item.key && <View style={styles.body}>
              {item.key === 'summary' && <>
                <Text style={[styles.subtitle, { color: theme.text }]}>Le matin</Text>{text(morning)}
                {button('Écouter mon programme', () => speakSummary(morning))}
                <Text style={[styles.subtitle, { color: theme.text }]}>Le soir</Text>{text(evening)}
                {button('Écouter mon bilan', () => speakSummary(evening))}
                {movable.length > 0 && button('Proposer le report à demain', confirmTomorrow, busy)}
                {remaining.filter((task) => task.recurrence === 'none').map((task) => (
                  <Pressable key={task.id} onPress={() => router.push({ pathname: '/assistant', params: { postpone: task.id } })}
                    accessibilityRole="button" accessibilityLabel={`Revoir ${task.title}`} style={styles.item}>
                    <Text style={{ color: theme.text }}>{task.title}</Text><Text style={{ color: theme.primary }}>Revoir</Text>
                  </Pressable>
                ))}
              </>}
              {item.key === 'routines' && routines && <>
                {text('À l’heure choisie, Mr Robot t’invite à ouvrir ton programme ou ton bilan.')}
                <View style={styles.row}>{text('Résumé du matin')}<Switch accessibilityLabel="Résumé du matin" value={routines.morningEnabled} onValueChange={(morningEnabled) => setRoutines({ ...routines, morningEnabled })} /></View>
                <HourStepper label="Heure du matin" value={routines.morningHour} onChange={(morningHour) => setRoutines({ ...routines, morningHour })} />
                <View style={styles.row}>{text('Bilan du soir')}<Switch accessibilityLabel="Bilan du soir" value={routines.eveningEnabled} onValueChange={(eveningEnabled) => setRoutines({ ...routines, eveningEnabled })} /></View>
                <HourStepper label="Heure du soir" value={routines.eveningHour} onChange={(eveningHour) => setRoutines({ ...routines, eveningHour })} />
                {text('Relances des prochaines échéances de rappels ponctuels :')}
                <View style={styles.inline}>{[0, 1, 2, 3].map((count) => <Pressable key={count} accessibilityRole="radio" accessibilityLabel={`${count} relance${count > 1 ? 's' : ''}`}
                  accessibilityState={{ selected: routines.followUpCount === count }} onPress={() => setRoutines({ ...routines, followUpCount: count })}
                  style={[styles.chip, { borderColor: routines.followUpCount === count ? theme.primary : theme.border }]}><Text style={{ color: theme.text }}>{count}</Text></Pressable>)}</View>
                {text('Intervalle entre les relances :')}
                <View style={styles.inline}>{[15, 60, 180].map((value) => <Pressable key={value} accessibilityRole="radio" accessibilityLabel={`${value} minutes`}
                  accessibilityState={{ selected: routines.followUpMinutes === value }} onPress={() => setRoutines({ ...routines, followUpMinutes: value })}
                  style={[styles.chip, { borderColor: routines.followUpMinutes === value ? theme.primary : theme.border }]}><Text style={{ color: theme.text }}>{value < 60 ? `${value} min` : `${value / 60} h`}</Text></Pressable>)}</View>
                {text('Les relances sont annulées lorsque la tâche est terminée, reportée ou supprimée.')}
                {button('Enregistrer mes rappels quotidiens', () => { void saveRoutines(); }, busy)}
              </>}
              {item.key === 'focus' && <>
                {data?.focus ? <>
                  {text(data.focus.endAt > now ? `${data.focus.label === 'pause' ? 'Pause' : 'Concentration'} : ${Math.ceil((data.focus.endAt - now) / 1000 / 60)} min restantes` : data.focus.label === 'pause' ? 'Ta pause est terminée.' : 'Ta séance est terminée. Une pause ?')}
                  {data.focus.endAt > now ? button('Arrêter la séance', () => { void stopFocus(); }, busy) : <>
                    {button('Prendre 5 minutes de pause', () => { void startFocus(5, 'pause'); }, busy)}
                    {button('Terminer', () => { void stopFocus(); }, busy)}
                  </>}
                </> : <>{text('Choisis la durée de ta séance. Tu seras prévenu à la fin.')}
                  {field('Durée en minutes', minutes, setMinutes)}
                  {button('Commencer la concentration', () => { void startFocus(Number(minutes), 'focus'); }, busy)}
                </>}
              </>}
              {item.key === 'habits' && <>
                {field('Nouvelle habitude', habit, setHabit)}
                {button('Ajouter une habitude', () => { if (service) { try { setData(service.addHabit(habit)); setHabit(''); } catch (error) { reportError(error); } } })}
                {data?.habits.map((entry) => {
                  const lastWeek = Array.from({ length: 7 }, (_, offset) => { const d = new Date(now); d.setDate(d.getDate() - offset); return localDay(d); });
                  const count = entry.days.filter((day) => lastWeek.includes(day)).length;
                  const done = entry.days.includes(localDay(new Date(now)));
                  return <View key={entry.id} style={styles.entry}>{text(`${entry.title} · ${count} jour${count > 1 ? 's' : ''} sur 7`)}
                    {count > 0 && text('Bravo, tu avances à ton rythme.')}
                    <View style={styles.inline}>{button(done ? 'Annuler aujourd’hui' : 'Fait aujourd’hui', () => service && apply(() => service.toggleHabit(entry.id, localDay(new Date(now)))))}
                      <Pressable onPress={() => remove(`Supprimer « ${entry.title} » ?`, () => service && apply(() => service.removeHabit(entry.id)))} accessibilityRole="button" accessibilityLabel={`Supprimer l’habitude ${entry.title}`}><Text style={{ color: theme.danger }}>Supprimer</Text></Pressable></View>
                  </View>;
                })}
              </>}
              {item.key === 'memory' && <>
                {text('Ces notes restent dans la base locale et sont incluses dans les sauvegardes de l’application.')}
                {field('Sujet de la note', subject, setSubject)}{field('Information à retenir', detail, setDetail, true)}
                {button(editing ? 'Enregistrer la note' : 'Ajouter une note', () => { if (service) { try { setData(service.saveMemory(subject, detail, editing ?? undefined)); setSubject(''); setDetail(''); setEditing(null); } catch (error) { reportError(error); } } })}
                {editing && button('Annuler la modification', () => { setSubject(''); setDetail(''); setEditing(null); })}
                {data?.memories.map((entry) => <View key={entry.id} style={styles.entry}>{text(`${entry.subject} : ${entry.detail}`)}<View style={styles.inline}>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Modifier ${entry.subject}`} onPress={() => { setSubject(entry.subject); setDetail(entry.detail); setEditing(entry.id); }}><Text style={{ color: theme.primary }}>Modifier</Text></Pressable>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Supprimer ${entry.subject}`} onPress={() => remove(`Supprimer « ${entry.subject} » ?`, () => service && apply(() => service.removeMemory(entry.id)))}><Text style={{ color: theme.danger }}>Supprimer</Text></Pressable>
                </View></View>)}
              </>}
              {item.key === 'projects' && <>
                {field('Grande tâche ou projet', project, setProject)}
                {button('Proposer des étapes', () => { if (!project.trim()) { Alert.alert('Mr Robot', 'Indique ton projet.'); return; } setSteps(suggestSteps(project).join('\n')); })}
                {steps !== '' && <>{text('Modifie ces étapes, une par ligne, avant de les enregistrer.')}{field('Étapes du projet', steps, setSteps, true)}
                  {button('Enregistrer le projet', () => { if (service) { try { setData(service.addProject(project, steps.split('\n'))); setProject(''); setSteps(''); } catch (error) { reportError(error); } } })}</>}
                {data?.projects.map((entry) => <View key={entry.id} style={styles.entry}>{text(entry.title)}
                  {entry.steps.map((step) => <Pressable key={step.id} accessibilityRole="checkbox" accessibilityLabel={step.title} accessibilityState={{ checked: step.done }}
                    onPress={() => service && apply(() => service.toggleStep(entry.id, step.id))} style={styles.item}>
                    <Text style={{ color: theme.text }}>{step.done ? '☑' : '☐'} {step.title}</Text></Pressable>)}
                  <Pressable accessibilityRole="button" accessibilityLabel={`Supprimer le projet ${entry.title}`}
                    onPress={() => remove(`Supprimer « ${entry.title} » et ses étapes ?`, () => service && apply(() => service.removeProject(entry.id)))}><Text style={{ color: theme.danger }}>Supprimer</Text></Pressable>
                </View>)}
              </>}
              {item.key === 'places' && <>
                {text('Choisis une adresse, vérifie le lieu puis autorise la localisation en arrière-plan. Sur certains Android, fermer complètement l’application peut interrompre la surveillance : rouvre-la pour la reprendre.')}
                {placeReady === false && data?.places.some((entry) => entry.armed) && text('La surveillance est indisponible : vérifie les autorisations de localisation du téléphone.')}
                {field('Adresse du lieu', address, (value) => { setAddress(value); setFoundPlace(null); })}
                {field('Message du rappel au lieu', placeTitle, setPlaceTitle)}
                {button('Chercher ce lieu', () => { if (!address.trim() || busy) return; setBusy(true); findPlace(address).then(setFoundPlace).catch(reportError).finally(() => setBusy(false)); }, busy)}
                {foundPlace && <>{text(`Lieu trouvé : ${foundPlace.label}`)}{button('Confirmer le rappel au lieu', () => {
                  if (busy) return; setBusy(true); addPlaceReminder(placeTitle, foundPlace).then(async () => {
                    setData((await getDailyDataService()).read()); setPlaceReady(true); setFoundPlace(null); setAddress(''); setPlaceTitle('');
                  }).catch(reportError).finally(() => setBusy(false));
                }, busy)}</>}
                {data?.places.map((entry) => <View key={entry.id} style={styles.entry}>{text(`${entry.title} · ${entry.address} · ${entry.armed ? 'Actif' : 'Déclenché'}`)}
                  <Pressable accessibilityRole="button" accessibilityLabel={`Supprimer le lieu ${entry.title}`} onPress={() => remove(`Supprimer « ${entry.title} » ?`, () => {
                    void removePlaceReminder(entry.id).then(async () => setData((await getDailyDataService()).read())).catch(reportError);
                  })}><Text style={{ color: theme.danger }}>Supprimer</Text></Pressable></View>)}
              </>}
            </View>}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 }, content: { padding: 16, gap: 10, paddingBottom: 40 },
  card: { borderWidth: 1, borderRadius: 16, overflow: 'hidden' },
  sectionHeader: { minHeight: 56, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  heading: { flex: 1, fontSize: 16, fontWeight: '700' }, body: { padding: 16, gap: 12 },
  subtitle: { fontSize: 16, fontWeight: '700' }, text: { fontSize: 15, lineHeight: 22, flexShrink: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  button: { minHeight: 46, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  chip: { minWidth: 48, minHeight: 44, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 48, padding: 12, borderRadius: 12, borderWidth: 1, fontSize: 15 },
  item: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  entry: { paddingVertical: 10, gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#8A8A8A' },
});
