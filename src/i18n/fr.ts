/**
 * Textes français de l'application.
 * Chaque chaîne visible par l'utilisateur vit ici, jamais dans un écran.
 * La structure est figée par le type `Fr` : ajouter une langue reviendra à
 * produire un objet de même forme (par exemple `i18n/en.ts`).
 */
export const fr = {
  tabs: {
    today: "Aujourd'hui",
    upcoming: 'À venir',
    history: 'Historique',
    settings: 'Réglages',
  },
  /** Libellés plus explicites pour les lecteurs d'écran. */
  tabsA11y: {
    today: "Onglet Aujourd'hui",
    upcoming: 'Onglet À venir',
    history: 'Onglet Historique',
    settings: 'Onglet Réglages',
  },
  assistant: {
    title: 'Mr Robot',
    open: 'Parler à Mr Robot',
    intro: 'Je peux lire tes tâches du jour, préparer un rappel ou proposer de reporter une tâche.',
    examples: 'Essaie : « Mes tâches du jour », « Crée un rappel : appeler Paul demain à 10h » ou « Reporte une tâche ».',
    input: 'Votre demande à Mr Robot',
    send: 'Envoyer',
    listen: 'Parler à Mr Robot',
    stop: 'Arrêter l’écoute',
    emptyToday: 'Tu n’as aucune tâche prévue aujourd’hui.',
    today: 'Voici tes tâches du jour :',
    unknown: 'Je ne connais pas encore cette commande. Essaie un des exemples affichés.',
    notReady: 'Les rappels sont en cours de chargement. Réessaie dans un instant.',
    choose: 'Choisis une tâche ponctuelle à reporter à demain.',
    noCandidates: 'Tu n’as aucune tâche ponctuelle à reporter.',
    noMatch: 'Je ne trouve pas cette tâche. Essaie de préciser son nom.',
    several: 'J’ai trouvé plusieurs tâches. Choisis celle que tu veux reporter.',
    noProposal: 'Il n’y a aucun report à confirmer pour le moment.',
    cancelled: 'D’accord, je ne change rien.',
    confirm: 'Confirmer le report',
    cancel: 'Annuler le report',
    changed: 'Cette tâche a changé ou a été terminée. Choisis-la à nouveau.',
    postponed: 'C’est noté, le rappel a été reporté.',
    failed: 'Le report a échoué. Vérifie le rappel dans ta liste avant de réessayer.',
    micError: 'Le microphone est indisponible ou non autorisé. Tu peux écrire ta demande.',
  },
  fab: {
    accessibilityLabel: 'Ajouter une tâche',
  },
  newReminder: {
    title: 'Nouveau rappel',
    close: 'Fermer',
    /** Onglet saisie au clavier. */
    textTab: 'Au clavier',
    /** Onglet saisie à la voix. */
    voiceTab: 'À la voix',
    textPlaceholder: 'Ex. : lundi à 8h je dois appeler le fournisseur',
    textHint: 'Écrivez votre rappel comme une phrase : l\u2019application comprend la date, l\u2019heure et la répétition.',
    multipleHint: 'Pour plusieurs rappels, écrivez une tâche par ligne ou séparez-les par « puis » ou « ; ». À la voix, dites « puis » entre les tâches.',
    multipleTitle: 'Rappel {number}',
    multipleCreate: 'Créer les {count} rappels',
    multipleRemove: 'Retirer le rappel {number}',
    createFailed: 'Certains rappels ont peut-être été enregistrés. Vérifiez vos listes avant de réessayer pour éviter les doublons.',
    voiceHint: 'Appuyez sur le micro et dites votre rappel, par exemple : « Rappelle-moi d\u2019appeler maman demain à 18h ».',
    startListening: 'Appuyer pour parler',
    stopListening: 'Arrêter l\u2019écoute',
    listening: 'J\u2019écoute…',
    transcriptLabel: 'Ce que j\u2019ai compris :',
    microphoneDenied: 'Le micro est désactivé. Vous pouvez écrire le rappel au clavier, ou autoriser le micro dans les réglages du téléphone.',
    openSettings: 'Ouvrir les réglages',
    switchToText: 'Écrire au clavier',
    previewTitle: 'Vérifiez et confirmez',
    editTitle: 'Titre',
    editDate: 'Date',
    editTime: 'Heure',
    editRecurrence: 'Répétition',
    editPriority: 'Priorité',
    editCategory: 'Catégorie',
    recurrenceNone: 'Une fois',
    recurrenceDaily: 'Chaque jour',
    recurrenceWeekly: 'Chaque semaine',
    recurrenceMonthly: 'Chaque mois',
    priorityNormal: 'Normale',
    priorityHigh: 'Haute',
    noCategory: 'Aucune',
    defaultTimeIndicator: 'Heure par défaut (à ajuster)',
    create: 'Créer le rappel',
    created: 'Rappel créé',
    noDate: 'Aucune date',
    cannotUnderstand: 'Je n\u2019ai pas compris la date. Vous pouvez l\u2019ajuster ci-dessous.',
  },
  /** Modal de modification d'un rappel existant (toucher sur une carte). */
  editReminder: {
    title: 'Modifier le rappel',
    notFound: 'Ce rappel n\u2019existe plus.',
    save: 'Enregistrer',
  },
  settings: {
    title: 'Réglages',
    themeSection: 'Thème',
    themeSystem: 'Système',
    themeLight: 'Clair',
    themeDark: 'Sombre',
    voiceSection: 'Voix',
    assistantSection: 'Personnalité de Mr Robot',
    assistantTone: 'Ton de Mr Robot',
    toneCalm: 'Calme et bienveillant',
    toneFriendly: 'Amical',
    toneDirect: 'Direct',
    assistantVoices: 'Choisir la voix de Mr Robot',
    assistantVoiceDefault: 'Voix du téléphone',
    assistantVoicesEmpty: 'Aucune autre voix française disponible sur ce téléphone.',
    assistantVoicesFailed: 'Impossible de charger les voix du téléphone.',
    assistantVoiceTest: 'Écouter Mr Robot',
    voiceEnabled: 'Lire les rappels à voix haute',
    voiceEnabledHint:
      'Les rappels programmés seront lus à voix haute à leur échéance sur Android.',
    voiceRate: 'Vitesse de la voix',
    rateSlow: 'Lente',
    rateNormal: 'Normale',
    rateFast: 'Rapide',
    voiceTest: 'Écouter un exemple',
    voiceTestPhrase: 'Bonjour ! Voici la voix de vos rappels.',
    profileSection: 'Profil',
    firstNameLabel: 'Prénom',
    firstNamePlaceholder: 'Votre prénom',
    civilityLabel: 'Civilité',
    civilityMonsieur: 'Monsieur',
    civilityMadame: 'Madame',
    civilityNone: 'Aucune',
    hoursSection: 'Horaires',
    wakeHour: 'Heure de réveil',
    sleepHour: 'Heure de coucher',
    defaultHour: 'Heure par défaut des rappels',
    dataSection: 'Données',
    dataHint: 'Exportez vos rappels pour les sauvegarder ou les transférer sur un autre téléphone.',
    exportData: 'Exporter mes données',
    importData: 'Importer une sauvegarde',
    importSuccess: 'Sauvegarde importée : {reminders} rappels restaurés.',
    importCancelled: 'Import annulé.',
    importError: 'Ce fichier n\u2019est pas une sauvegarde valide de l\u2019application.',
    batterySection: 'Batterie (Android)',
    alarmSection: 'Alarme',
    fullScreenAlarm: 'Alarme plein écran',
    fullScreenAlarmHint:
      'Affiche l\u2019alarme en plein écran au-dessus de l\u2019écran verrouillé, avec une alarme exacte. Android peut demander l\u2019autorisation « Alarmes et rappels » lors du premier rappel.',
    batteryGuide:
      'Pour ne manquer aucun rappel : ouvrez les réglages de batterie d\u2019Android, recherchez l\u2019application Mr Robot et choisissez « Sans restriction ». Désactivez aussi l\u2019optimisation de batterie si votre téléphone le propose. Sur Xiaomi (MIUI), activez aussi « Démarrage automatique » dans les réglages de l\u2019application.',
    openBatterySettings: 'Ouvrir les réglages de batterie',
    speechDiagTitle: 'Voix à l\u2019heure du rappel',
    speechDiagOk:
      'Tout est prêt : la voix sera lue à l\u2019heure du rappel, même application fermée.',
    speechDiagExact:
      'Les alarmes exactes ne sont pas accordées : la voix peut arriver avec un peu de retard. Ouvrez les réglages de l\u2019application, puis « Alarmes et rappels », et autorisez.',
    speechDiagTts:
      'Aucune voix française n\u2019est installée sur le téléphone. Ouvrez les réglages Android, recherchez « Synthèse vocale », puis installez le français.',
    speechDiagVolume:
      'Le volume du réveil (alarme) est à zéro : montez-le avec le bouton du volume pendant que le téléphone sonne, ou dans les réglages du son.',
    speechDiagUnavailable:
      'Diagnostic indisponible sur ce téléphone : la voix n\u2019est pas compilée dans cette version.',
    speechTestButton: 'Tester la voix maintenant',
    speechTestHint:
      'La voix se fera entendre dans 5 secondes, par le même chemin qu\u2019un vrai rappel. Gardez l\u2019écran allumé pour ce test.',
    speechTestFailed: 'Impossible de programmer le test sur ce téléphone.',
    speechDiagNoTest: 'Aucun déclenchement enregistré pour l\u2019instant.',
    speechDiagLast: 'Dernier déclenchement du réveil vocal : {when}.',
    speechDiagStatusTriggered: 'le réveil a sonné, mais aucun résultat vocal n\u2019a été enregistré.',
    speechDiagStatusOk: 'le moteur vocal est prêt, la lecture était en cours.',
    speechDiagStatusSpoke: 'la voix a lu le message avec succès.',
    speechDiagStatusFailed: 'échec du moteur vocal (tentatives de secours épuisées).',
  },
  /** Écran d'alarme plein écran, ouvert au toucher d'une notification. */
  alarm: {
    loading: 'Chargement du rappel…',
    notFound: 'Ce rappel n\u2019existe pas ou a déjà été traité.',
    done: 'Terminé',
    snoozeTitle: 'Reporter',
    snooze10: '10 min',
    snooze1h: '1 h',
    snoozeTomorrow: 'Demain',
    repeat: 'Répéter la lecture',
    completed: 'Rappel terminé',
    snoozed: 'Rappel reporté',
  },
  /** Onboarding en trois étapes : profil, horaires, permissions. */
  onboarding: {
    welcomeTitle: 'Bienvenue dans Mr Robot !',
    welcomeMessage:
      'Créez des rappels au clavier ou à la voix : à l\u2019heure prévue, l\u2019application vous prévient et peut vous lire le message.',
    step1Title: 'Comment vous appeler ?',
    firstNameLabel: 'Prénom',
    firstNamePlaceholder: 'Votre prénom',
    civilityLabel: 'Civilité',
    civilityMonsieur: 'Monsieur',
    civilityMadame: 'Madame',
    civilityNone: 'Aucune',
    voiceExample: 'L\u2019alarme dira par exemple : « {example} ».',
    voiceExampleFallback: 'L\u2019alarme dira : « Vous avez : appeler le fournisseur ».',
    step2Title: 'Vos horaires',
    hoursMessage: 'Ils servent aux rappels créés sans heure précise.',
    wakeHour: 'Heure de réveil',
    sleepHour: 'Heure de coucher',
    defaultHour: 'Heure par défaut des rappels',
    next: 'Continuer',
    back: 'Retour',
    goToPermissions: 'Passer aux permissions',
    permissionsTitle: 'Permissions nécessaires',
    notificationsExplain:
      'Les notifications permettent de vous prévenir à l\u2019heure du rappel, même application fermée. Aucune donnée n\u2019est envoyée sur Internet.',
    notificationsRequest: 'Autoriser les notifications',
    notificationsGranted: 'Notifications autorisées',
    notificationsDenied:
      'Notifications refusées. Vous pourrez les activer plus tard dans les réglages du téléphone.',
    microphoneExplain:
      'Le micro sert uniquement à dicter vos rappels à la voix. La reconnaissance se fait sur le téléphone : rien n\u2019est enregistré ni envoyé.',
    microphoneRequest: 'Autoriser le micro',
    microphoneGranted: 'Micro autorisé',
    microphoneDenied:
      'Micro refusé. Vous pourrez dicter plus tard ; en attendant, la saisie au clavier reste disponible.',
    voiceLimitation:
      'À savoir : la voix est lue en même temps que la notification, même application fermée. Pour qu\u2019elle fonctionne bien, autorisez le « Démarrage automatique » de l\u2019application et désactivez son optimisation de batterie.',
    finish: 'Terminer',
    skip: 'Passer',
  },
  /** Textes lus à voix haute par l'écran d'alarme (expo-speech). */
  voice: {
    /** Formule d'adresse quand l'utilisateur a choisi « Monsieur ». */
    civilityMonsieur: 'Monsieur',
    /** Formule d'adresse quand l'utilisateur a choisi « Madame ». */
    civilityMadame: 'Madame',
    /** Formule d'introduction complète quand le prénom est connu. */
    youHaveNamed: 'vous avez :',
    /** Formule d'introduction sans prénom (civilité « aucune »). */
    youHaveAlone: 'Vous avez :',
    /** Salutation de la journée (entre réveil et coucher). */
    greetingDay: 'Bonjour',
    /** Salutation du soir ou de la nuit. */
    greetingNight: 'Bonsoir',
    /** Message d'accueil vocal avec prénom : « {salutation} {name} ! … ». */
    greetingNamed: '{salutation} {name} ! Voici vos rappels.',
    /** Message d'accueil vocal sans prénom. */
    greetingAlone: '{salutation} ! Voici vos rappels.',
  },
  /** Textes des notifications programmées. */
  notification: {
    body: "Il est l'heure !",
    channelName: 'Mr Robot',
    channelDescription: 'Notifications des rappels de tâches et d\u2019événements',
    fullscreenChannelName: 'Mr Robot (alarme plein écran)',
    fullscreenChannelDescription:
      'Alarmes plein écran des rappels, affichées au-dessus de l\u2019écran verrouillé',
    actionDone: 'Terminé',
    actionSnooze10: 'Reporter de 10 min',
  },
  /** Listes de rappels : titres de groupes, recherche, actions. */
  lists: {
    groups: {
      overdue: 'En retard',
      today: "Aujourd'hui",
      tomorrow: 'Demain',
      thisWeek: 'Cette semaine',
      undated: 'Sans date',
      later: 'Plus tard',
    },
    searchPlaceholder: 'Rechercher un rappel…',
    filterAll: 'Toutes',
    filterLabel: 'Filtrer par catégorie',
    undo: 'Annuler',
    completed: 'Rappel terminé',
    deleted: 'Rappel supprimé',
  },
  /** Textes de la carte de rappel et de ses lecteurs d'écran. */
  reminderCard: {
    highPriority: 'Priorité haute',
    normalPriority: 'Priorité normale',
    repeatedDaily: 'Tous les jours',
    repeatedWeekly: 'Chaque semaine',
    repeatedMonthly: 'Chaque mois',
    noTime: 'Sans heure',
    overdue: 'En retard',
  },
  common: {
    cancel: 'Annuler',
    confirm: 'Confirmer',
    save: 'Enregistrer',
    delete: 'Supprimer',
    close: 'Fermer',
    loading: 'Chargement…',
    tryPhrase: 'Essayez :',
  },
  emptyStates: {
    today: {
      title: "Rien pour aujourd'hui",
      message:
        "Créez votre premier rappel : dites-le simplement, l'application comprend le français.",
      examples: [
        "Rappelle-moi d'appeler maman demain à 18h",
        'Lundi à 8h je dois appeler le fournisseur',
        'Dans 2 heures, pause café',
      ],
    },
    upcoming: {
      title: 'Aucun rappel à venir',
      message: "Les rappels des prochains jours s'afficheront ici.",
      examples: [
        'Le 15 à 9h, rendez-vous chez le dentiste',
        'Chaque lundi, sortir les poubelles',
        "Demain 14h30, réunion d'équipe",
      ],
    },
    history: {
      title: 'Historique vide',
      message: 'Les rappels terminés apparaîtront ici.',
      examples: [],
    },
    search: {
      title: 'Aucun résultat',
      message: 'Essayez un autre mot-clé ou changez de catégorie.',
      examples: [],
    },
  },
  errors: {
    generic: 'Une erreur est survenue. Veuillez réessayer.',
    microphoneDenied:
      'Le micro est désactivé. Vous pouvez saisir le rappel au clavier, ou activer le micro dans les réglages du téléphone.',
    notificationDenied:
      'Les notifications sont désactivées : les rappels ne pourront pas vous prévenir. Activez-les dans les réglages du téléphone.',
  },
} as const;

/** Forme attendue de toute traduction de l'application. */
export type Fr = typeof fr;
