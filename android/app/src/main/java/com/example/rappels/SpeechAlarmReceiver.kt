package com.example.rappels

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener

import java.util.Calendar
import java.util.Locale

/**
 * Récepteur du réveil vocal : déclenché par AlarmManager à l'heure du rappel.
 * Il lit le message à voix haute via le moteur TTS d'Android, puis se
 * replanifie tout seul si le rappel est répétitif (quotidien, hebdomadaire ou
 * mensuel). Aucune interface n'est ouverte : la voix part avec la notification.
 *
 * `goAsync()` garde le récepteur actif pendant l'initialisation et la lecture
 * du TTS (l'écoute est asynchrone) ; le récepteur est terminé sur onDone.
 */
class SpeechAlarmReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val reminderId = intent.getStringExtra(EXTRA_ID) ?: return
        val message = intent.getStringExtra(EXTRA_MESSAGE)
        if (message.isNullOrEmpty()) return
        val recurrence = intent.getStringExtra(EXTRA_RECURRENCE) ?: "none"
        val weekday = intent.getIntExtra(EXTRA_WEEKDAY, -1)

        val pendingResult = goAsync()
        val appContext = context.applicationContext

        // Diagnostic : horodate le déclenchement du réveil, lisible ensuite
        // depuis l'écran Réglages via SpeechAlarm.getStatus().
        appContext
            .getSharedPreferences(DIAG_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putLong(KEY_LAST_TRIGGER, System.currentTimeMillis())
            .putString(KEY_LAST_STATUS, STATUS_TRIGGERED)
            .apply()

        // 1) Rappel répétitif : on replanifie la prochaine occurrence tout de
        // suite, indépendamment de la lecture vocale.
        scheduleNextOccurrence(context, reminderId, message, recurrence, weekday)

        // 2) Lecture vocale. Flux ALARME par défaut ; si le volume alarme est
        // à zéro, repli sur le flux média pour ne jamais rester muet.
        val audioManager =
            appContext.getSystemService(Context.AUDIO_SERVICE) as android.media.AudioManager
        val alarmMax = audioManager.getStreamMaxVolume(android.media.AudioManager.STREAM_ALARM)
        val alarmVolume = audioManager.getStreamVolume(android.media.AudioManager.STREAM_ALARM)
        val usage =
            if (alarmMax > 0 && alarmVolume > 0) AudioAttributes.USAGE_ALARM
            else AudioAttributes.USAGE_MEDIA

        speakWithTts(appContext, message, "rappels-$reminderId", usage, pendingResult, 0)
    }

    /**
     * Lance la lecture vocale. Une tentative de secours est relancée 1,5 s
     * plus tard si l'initialisation du moteur échoue (fréquent au premier
     * démarrage à froid du processus en arrière-plan). `attempt` vaut 0 au
     * premier essai, 1 au dernier.
     */
    private fun speakWithTts(
        appContext: Context,
        message: String,
        utteranceId: String,
        usage: Int,
        pendingResult: PendingResult,
        attempt: Int,
    ) {
        // Le moteur TTS est asynchrone : on le mémorise dans un conteneur pour
        // que le rappel d'initialisation puisse y accéder.
        val ttsHolder = arrayOfNulls<TextToSpeech>(1)
        val tts = TextToSpeech(appContext) { status ->
            val engine = ttsHolder[0]
            if (status != TextToSpeech.SUCCESS || engine == null) {
                engine?.shutdown()
                if (attempt == 0) {
                    // Le moteur n'était peut-être pas prêt : une seule
                    // tentative de secours, 1,5 s plus tard.
                    android.os.Handler(android.os.Looper.getMainLooper())
                        .postDelayed({
                            speakWithTts(appContext, message, utteranceId, usage, pendingResult, 1)
                        }, 1500)
                } else {
                    appContext
                        .getSharedPreferences(DIAG_PREFS, Context.MODE_PRIVATE)
                        .edit()
                        .putString(KEY_LAST_STATUS, STATUS_TTS_FAILED)
                        .apply()
                    pendingResult.finish()
                }
                return@TextToSpeech
            }
            // Français avec replis : fr-FR, puis fr, puis la voix par défaut
            // du moteur (setLanguage renvoie une valeur négative si la langue
            // manque ; parler avec la voix par défaut vaut mieux que se taire).
            if (engine.setLanguage(Locale.FRANCE) < 0) {
                if (engine.setLanguage(Locale.FRENCH) < 0) {
                    engine.language = Locale.getDefault()
                }
            }
            engine.setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(usage)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build(),
            )
            engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(utteranceId: String?) = Unit

                override fun onDone(utteranceId: String?) {
                    appContext
                        .getSharedPreferences(DIAG_PREFS, Context.MODE_PRIVATE)
                        .edit()
                        .putLong(KEY_LAST_SPOKE, System.currentTimeMillis())
                        .putString(KEY_LAST_STATUS, STATUS_SPOKE)
                        .apply()
                    engine.shutdown()
                    pendingResult.finish()
                }

                @Deprecated("Ancienne signature conservée pour compatibilité")
                override fun onError(utteranceId: String?) {
                    appContext
                        .getSharedPreferences(DIAG_PREFS, Context.MODE_PRIVATE)
                        .edit()
                        .putString(KEY_LAST_STATUS, STATUS_TTS_FAILED)
                        .apply()
                    engine.shutdown()
                    pendingResult.finish()
                }

                override fun onError(utteranceId: String?, errorCode: Int) {
                    appContext
                        .getSharedPreferences(DIAG_PREFS, Context.MODE_PRIVATE)
                        .edit()
                        .putString(KEY_LAST_STATUS, STATUS_TTS_FAILED)
                        .apply()
                    engine.shutdown()
                    pendingResult.finish()
                }
            })
            appContext
                .getSharedPreferences(DIAG_PREFS, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_LAST_STATUS, STATUS_TTS_OK)
                .apply()
            engine.speak(message, TextToSpeech.QUEUE_FLUSH, Bundle(), utteranceId)
        }
        ttsHolder[0] = tts
    }

    /** Replanifie la prochaine occurrence d'un rappel répétitif. */
    private fun scheduleNextOccurrence(
        context: Context,
        reminderId: String,
        message: String,
        recurrence: String,
        weekday: Int,
    ) {
        if (recurrence == "none") return
        val next = when (recurrence) {
            "daily" -> Calendar.getInstance().apply { add(Calendar.DAY_OF_YEAR, 1) }
            "weekly" -> Calendar.getInstance().apply { add(Calendar.WEEK_OF_YEAR, 1) }
            "monthly" -> Calendar.getInstance().apply { add(Calendar.MONTH, 1) }
            else -> return
        }
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val nextIntent = Intent(context, SpeechAlarmReceiver::class.java).apply {
            putExtra(EXTRA_ID, reminderId)
            putExtra(EXTRA_MESSAGE, message)
            putExtra(EXTRA_RECURRENCE, recurrence)
            putExtra(EXTRA_WEEKDAY, weekday)
        }
        val pendingIntent = PendingIntent.getBroadcast(
            context,
            reminderId.hashCode(),
            nextIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S &&
            !alarmManager.canScheduleExactAlarms()
        ) {
            alarmManager.setAndAllowWhileIdle(
                AlarmManager.RTC_WAKEUP,
                next.timeInMillis,
                pendingIntent,
            )
        } else {
            alarmManager.setExactAndAllowWhileIdle(
                AlarmManager.RTC_WAKEUP,
                next.timeInMillis,
                pendingIntent,
            )
        }
    }

    companion object {
        const val EXTRA_ID = "reminderId"
        const val EXTRA_MESSAGE = "message"
        const val EXTRA_RECURRENCE = "recurrence"
        const val EXTRA_WEEKDAY = "weekday"

        /** Préférences du diagnostic vocal, relues par SpeechAlarm.getStatus. */
        const val DIAG_PREFS = "speech_diag"
        const val KEY_LAST_TRIGGER = "lastTriggerAt"
        const val KEY_LAST_SPOKE = "lastSpokeAt"
        const val KEY_LAST_STATUS = "lastTtsStatus"
        const val STATUS_TRIGGERED = "triggered"
        const val STATUS_TTS_OK = "tts_ok"
        const val STATUS_SPOKE = "spoke"
        const val STATUS_TTS_FAILED = "tts_failed"
    }
}
