package com.example.rappels

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap

import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Module natif « SpeechAlarm » : programme un réveil (AlarmManager exact) qui
 * déclenche [SpeechAlarmReceiver] à l'heure du rappel. Le récepteur lit le
 * message à voix haute via le moteur de synthèse vocale d'Android, même
 * application fermée — c'est ce qui permet de parler EN MÊME TEMPS que la
 * notification, sans attendre un toucher de l'utilisateur.
 *
 * Un seul réveil par identifiant de rappel : programmer écrase l'ancien
 * (FLAG_UPDATE_CURRENT), et l'annulation utilise le même requestCode.
 */
class SpeechAlarmModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "SpeechAlarm"

    /** Programme (ou reprogramme) le réveil vocal d'un rappel. */
    @ReactMethod
    fun schedule(
        reminderId: String,
        timestamp: Double,
        message: String,
        recurrence: String,
        weekday: Double,
        promise: Promise,
    ) {
        try {
            val alarmManager =
                reactContext.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val pendingIntent = buildPendingIntent(
                reactContext,
                reminderId,
                message,
                recurrence,
                weekday.toInt(),
            )
            val triggerAt = timestamp.toLong()
            // Exact si possible (alarme à l'heure précise), sinon inexact :
            // le message sera lu avec un léger retard, jamais perdu.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                !alarmManager.canScheduleExactAlarms()
            ) {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent)
            } else {
                alarmManager.setExactAndAllowWhileIdle(
                    AlarmManager.RTC_WAKEUP,
                    triggerAt,
                    pendingIntent,
                )
            }
            promise.resolve(true)
        } catch (error: Exception) {
            promise.reject("SCHEDULE_FAILED", error.message, error)
        }
    }

    /** Annule le réveil vocal d'un rappel (sans erreur s'il n'existe plus). */
    @ReactMethod
    fun cancel(reminderId: String, promise: Promise) {
        try {
            val alarmManager =
                reactContext.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val pendingIntent = buildPendingIntent(reactContext, reminderId, "", "none", -1)
            alarmManager.cancel(pendingIntent)
            promise.resolve(true)
        } catch (error: Exception) {
            promise.reject("CANCEL_FAILED", error.message, error)
        }
    }

    /** Indique si les alarmes exactes sont accordées (diagnostic JS). */
    @ReactMethod
    fun canScheduleExact(promise: Promise) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val alarmManager =
                reactContext.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            promise.resolve(alarmManager.canScheduleExactAlarms())
        } else {
            promise.resolve(true)
        }
    }

    /**
     * Diagnostic complet de la voix à l'heure du rappel : alarmes exactes,
     * voix française disponible, volume du flux alarme. Résout au plus tard
     * après 3 s même si le moteur TTS met trop de temps à s'initialiser.
     */
    @ReactMethod
    fun getStatus(promise: Promise) {
        val result = Arguments.createMap()
        var exactAlarms = true
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val alarmManager =
                reactContext.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            exactAlarms = alarmManager.canScheduleExactAlarms()
        }
        result.putBoolean("exactAlarms", exactAlarms)

        val audioManager =
            reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        result.putInt("alarmVolume", audioManager.getStreamVolume(AudioManager.STREAM_ALARM))
        result.putInt("alarmMaxVolume", audioManager.getStreamMaxVolume(AudioManager.STREAM_ALARM))

        val settled = AtomicBoolean(false)
        val ttsHolder = arrayOfNulls<TextToSpeech>(1)
        fun settle(ttsFrench: Boolean) {
            if (settled.compareAndSet(false, true)) {
                result.putBoolean("ttsFrench", ttsFrench)
                // Dernier passage du réveil vocal, enregistré par le récepteur
                // (préférences partagées) : montre si la voix a réellement lu.
                val prefs = reactContext
                    .getSharedPreferences(SpeechAlarmReceiver.DIAG_PREFS, Context.MODE_PRIVATE)
                result.putDouble(
                    "lastTriggerAt",
                    prefs.getLong(SpeechAlarmReceiver.KEY_LAST_TRIGGER, 0L).toDouble(),
                )
                result.putDouble(
                    "lastSpokeAt",
                    prefs.getLong(SpeechAlarmReceiver.KEY_LAST_SPOKE, 0L).toDouble(),
                )
                val lastStatus = prefs.getString(SpeechAlarmReceiver.KEY_LAST_STATUS, null)
                if (lastStatus !== null) {
                    result.putString("lastTtsStatus", lastStatus)
                }
                promise.resolve(result)
            }
        }
        val handler = Handler(Looper.getMainLooper())
        handler.postDelayed({ settle(false) }, 3000)
        val engineHolder = ttsHolder
        ttsHolder[0] = TextToSpeech(reactContext) { status ->
            val engine = engineHolder[0]
            if (engine == null || status != TextToSpeech.SUCCESS) {
                settle(false)
                return@TextToSpeech
            }
            val french =
                engine.setLanguage(Locale.FRANCE) >= 0 || engine.setLanguage(Locale.FRENCH) >= 0
            engine.shutdown()
            handler.removeCallbacksAndMessages(null)
            settle(french)
        }
    }

    /**
     * Test immédiat de la chaîne vocale : programme le réveil vocal réel
     * (même récepteur, même chemin qu'un rappel) dans [delayMs] millisecondes.
     * Résout l'horodatage de déclenchement, rejette en cas d'échec.
     */
    @ReactMethod
    fun testSpeech(delayMs: Double, promise: Promise) {
        try {
            val triggerAt = System.currentTimeMillis() + delayMs.toLong()
            val alarmManager =
                reactContext.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val pendingIntent = buildPendingIntent(
                reactContext,
                "test-voix",
                "Test de la voix de Mr Robot. Si vous m'entendez, tout fonctionne.",
                "none",
                -1,
            )
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                !alarmManager.canScheduleExactAlarms()
            ) {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pendingIntent)
            } else {
                alarmManager.setExactAndAllowWhileIdle(
                    AlarmManager.RTC_WAKEUP,
                    triggerAt,
                    pendingIntent,
                )
            }
            promise.resolve(triggerAt.toDouble())
        } catch (error: Exception) {
            promise.reject("TEST_FAILED", error.message, error)
        }
    }

    private fun buildPendingIntent(
        context: Context,
        reminderId: String,
        message: String,
        recurrence: String,
        weekday: Int,
    ): PendingIntent {
        val intent = Intent(context, SpeechAlarmReceiver::class.java).apply {
            putExtra(SpeechAlarmReceiver.EXTRA_ID, reminderId)
            putExtra(SpeechAlarmReceiver.EXTRA_MESSAGE, message)
            putExtra(SpeechAlarmReceiver.EXTRA_RECURRENCE, recurrence)
            putExtra(SpeechAlarmReceiver.EXTRA_WEEKDAY, weekday)
        }
        return PendingIntent.getBroadcast(
            context,
            reminderId.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }
}
