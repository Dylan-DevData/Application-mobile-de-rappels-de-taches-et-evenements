# Mr Robot

Assistant personnel de rappels pour Android, 100 % local (aucun backend, aucune
donnée envoyée sur Internet). Créez vos rappels au clavier ou à la voix
(« lundi à 8h je dois appeler le fournisseur »), et Mr Robot vous prévient à
l'heure prévue — en affichant une notification **et** en vous lisant le message
à voix haute, même application fermée.

## Fonctionnalités

- **Rappels au clavier ou à la voix** : dictée en français avec analyse de la
  date et de l'heure par chrono-node (locale `fr`).
- **Notification + voix en même temps** : module natif Android
  (`SpeechAlarmModule`) qui programme un réveil exact (AlarmManager) à l'heure
  du rappel ; le récepteur lit le message via le moteur TTS du téléphone,
  application fermée, sans attendre un toucher. Repli de langue (fr-FR → fr →
  voix du téléphone), repli de flux audio (alarme → média), nouvelle tentative
  automatique si le moteur vocal n'est pas prêt.
- **Diagnostic vocal** : dans Réglages, état des alarmes exactes, de la voix
  française et du volume alarme, bouton « Tester la voix maintenant » et
  mémoire du dernier déclenchement.
- **Alarme plein écran** au-dessus de l'écran verrouillé, avec actions
  Terminé / Reporter (10 min, 1 h, demain).
- **Écran « Daily »** : routines du matin et du soir avec horaires, mode focus
  avec minuteur, habitudes, mémoires, projets avec étapes.
- **Rappels par lieu** : géolocalisation en arrière-plan (expo-location) —
  Mr Robot vous prévient quand vous arrivez à un endroit enregistré.
- **Assistant** : résumé de la journée, rappels en retard, suggestions.
- **Accueil vocal personnalisé** : l'application vous souhaite la bienvenue par
  votre prénom à l'ouverture.
- **Export / import** de toutes les données en JSON (sauvegarde, changement de
  téléphone).
- **Thème** clair, sombre ou système ; onboarding en trois étapes.

## Stack

- Expo (SDK 54) + Expo Router, TypeScript strict
- expo-sqlite (base locale, migrations via `PRAGMA user_version`)
- expo-notifications (notifications locales, actions) + notifee (alarme plein écran)
- expo-speech (voix fr-FR) et expo-speech-recognition (saisie vocale fr-FR)
- expo-location (rappels par lieu, géofencing en arrière-plan)
- Module natif maison `SpeechAlarm` (Kotlin) : réveil vocal AlarmManager + TTS
- chrono-node (locale `fr`) + règles maison, date-fns (locale fr)
- Zustand, Reanimated, Gesture Handler, expo-haptics
- Jest (jest-expo) + Testing Library — 308 tests, 37 suites

## Prérequis

1. Node.js 20 LTS ou plus récent
2. JDK 17
3. Android Studio avec un émulateur Android (ou un téléphone en USB avec débogage USB)

> **Important** : l'application nécessite un **development build** (`npx expo run:android`),
> pas Expo Go. Les notifications locales, la reconnaissance vocale et le
> géofencing se testent bien mieux sur un **vrai téléphone** qu'un émulateur.
> Pour iOS, passez par **EAS Build** (`npx eas build --profile development`).

## Installation

```powershell
npm install
npx expo install --fix   # aligne toutes les versions sur le SDK Expo installé

# Configuration Android : recopiez le modèle puis renseignez la signature
# (le vrai gradle.properties et les keystores ne sont pas versionnés)
Copy-Item android\gradle.properties.example android\gradle.properties
```

## Lancer en développement

```powershell
# Émulateur Android démarré, ou téléphone branché :
npx expo run:android
```

Les lancements suivants peuvent utiliser `npx expo start` puis `a` dans le terminal.

## Construire l'APK release (arm64-v8a)

```powershell
cd android
.\gradlew assembleRelease
```

- Les bibliothèques natives couvrent **les quatre architectures**
  (armeabi-v7a, arm64-v8a, x86, x86_64 — téléphones 32/64 bits et émulateurs)
  via `reactNativeArchitectures` dans `android/gradle.properties` ; la liste
  peut être réduite pour alléger l'APK.
- L'APK signé est produit dans
  `android/app/build/outputs/apk/release/app-release.apk` (environ 89 Mo).
- Les tests doivent passer avant un build : `npm test`, `npm run lint`,
  `npm run typecheck`.

Sur Xiaomi (MIUI), pour ne manquer aucun rappel : activez « Démarrage
automatique » pour l'application, mettez la batterie « Sans restriction », et
accordez la localisation « Autoriser tout le temps » pour les rappels par lieu.

## Qualité et tests

```powershell
npm test               # Jest
npm run test:coverage  # couverture
npm run lint           # ESLint
npm run typecheck      # TypeScript strict, sans émission
```

## Structure

- `app/` — écrans Expo Router uniquement (aucune logique métier)
- `src/` — thème, i18n, composants, hooks, stores ; puis domaine, repositories et services
- `android/app/src/main/java/com/example/rappels/` — module natif Kotlin du réveil vocal
- `__tests__/` — tests, en miroir de `src/`
