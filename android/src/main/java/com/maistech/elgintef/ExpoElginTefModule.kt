package com.maistech.elgintef

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Bundle
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

private const val ACTION = "com.elgin.e1.digitalhub.TEF"
private const val PACKAGE = "com.elgin.tefhub"
private const val REQUEST_CODE = 0x7E1
private const val PREFS = "expo-elgin-tef"
private const val MAX_JSON = 131072

/** Only these fields leave the Elgin result: never PAN, track data or receipts. */
private val RESULT_FIELDS = listOf("mensagem", "nsu", "nsuRede", "autorizacao", "valor", "data", "rede", "bandeira")

class TefException(code: String, message: String) : CodedException(code, message, null)

/**
 * Bridge to the Elgin TEF Hub (Intent Digital Hub). One operation at a time.
 * The pending marker is committed before the Elgin screen opens and is never resent;
 * JS clears it once the result was handled (or checked in the Elgin report).
 */
class ExpoElginTefModule : Module() {
  private var promise: Promise? = null

  private val prefs: SharedPreferences
    get() = (appContext.reactContext ?: throw TefException("ERR_NO_CONTEXT", "Aplicativo sem contexto Android."))
      .getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  override fun definition() = ModuleDefinition {
    Name("ExpoElginTef")

    Function("getStatus") {
      val context = appContext.reactContext
      val pm = context?.packageManager
      val version = try {
        pm?.getPackageInfo(PACKAGE, 0)?.versionName
      } catch (_: Exception) {
        null
      }
      val intentAvailable = pm != null && Intent(ACTION).setPackage(PACKAGE).resolveActivity(pm) != null
      mapOf("installed" to (version != null), "version" to version, "intentAvailable" to intentAvailable)
    }

    Function("getPending") { readPending() }

    /** Opens the Elgin app itself (reports, settings). Allowed while an operation is pending. */
    Function("openHub") {
      val activity = appContext.currentActivity ?: return@Function false
      val launch = activity.packageManager.getLaunchIntentForPackage(PACKAGE) ?: return@Function false
      try {
        activity.startActivity(launch)
        true
      } catch (_: RuntimeException) {
        false
      }
    }

    Function("clearPending") { operationId: String ->
      if (prefs.getString("operationId", null) != operationId) return@Function false
      prefs.edit().clear().commit()
    }

    AsyncFunction("start") { operationId: String, extras: Map<String, String>, financial: Boolean, promise: Promise ->
      val activity = appContext.currentActivity
        ?: throw TefException("ERR_NO_ACTIVITY", "Abra o aplicativo antes de usar o TEF.")
      if (this@ExpoElginTefModule.promise != null || prefs.getString("operationId", null) != null) {
        throw TefException("ERR_PENDING", "Há uma operação TEF a conferir. Consulte o relatório do Elgin.")
      }
      val function = extras["funcao"] ?: throw TefException("ERR_ARGS", "Função TEF não informada.")
      val intent = Intent(ACTION).setPackage(PACKAGE)
      extras.forEach { (key, value) -> intent.putExtra(key, value) }
      if (intent.resolveActivity(activity.packageManager) == null) {
        throw TefException("ERR_NOT_INSTALLED", "Elgin TEF Hub não encontrado neste aparelho.")
      }
      val saved = prefs.edit().clear()
        .putString("operationId", operationId)
        .putString("function", function)
        .putBoolean("financial", financial)
        .putLong("startedAt", System.currentTimeMillis())
        .commit()
      if (!saved) throw TefException("ERR_STORAGE", "Não foi possível salvar a operação. Nada foi enviado ao TEF.")
      this@ExpoElginTefModule.promise = promise
      try {
        activity.startActivityForResult(intent, REQUEST_CODE)
      } catch (e: RuntimeException) {
        // Keep the marker: not every exception proves the Elgin screen did not open.
        this@ExpoElginTefModule.promise = null
        promise.reject(TefException("ERR_START", "Não foi possível abrir o Elgin. Confira o relatório antes de tentar de novo."))
      }
    }

    OnActivityResult { _: Activity, payload ->
      if (payload.requestCode != REQUEST_CODE) return@OnActivityResult
      val operationId = prefs.getString("operationId", null) ?: return@OnActivityResult
      val result = decode(payload.resultCode, payload.data)
      // Persist first: if JS is gone (process restarted) the result is still readable via getPending().
      prefs.edit().putString("result", JSONObject(result as Map<*, *>).toString()).commit()
      if (prefs.getBoolean("financial", true).not() && result["returnedFunction"] == prefs.getString("function", null)) {
        prefs.edit().clear().commit()
      }
      val pending = promise
      promise = null
      pending?.resolve(result + ("operationId" to operationId))
    }
  }

  private fun readPending(): Map<String, Any?>? {
    val p = prefs
    val operationId = p.getString("operationId", null) ?: return null
    val result = p.getString("result", null)?.let { json ->
      try {
        val obj = JSONObject(json)
        obj.keys().asSequence().associateWith { key -> obj.opt(key).takeUnless { it == JSONObject.NULL } }
      } catch (_: Exception) {
        null
      }
    }
    return mapOf(
      "operationId" to operationId,
      "function" to p.getString("function", null),
      "financial" to p.getBoolean("financial", true),
      "startedAt" to p.getLong("startedAt", 0).toDouble(),
      "result" to result,
    )
  }

  @Suppress("DEPRECATION") // Bundle.get checks value types on Android 7-12.
  private fun decode(resultCode: Int, data: Intent?): Map<String, Any?> {
    val out = mutableMapOf<String, Any?>("resultCode" to resultCode)
    val extras: Bundle = try {
      data?.extras
    } catch (_: RuntimeException) {
      null
    } ?: return out
    try {
      val raw = extras.get("retorno")
      val root: JSONObject? = when {
        raw is String && raw.length <= MAX_JSON -> JSONObject(raw)
        extras.get("funcao") is String -> JSONObject().apply {
          put("funcao", extras.getString("funcao"))
          put("mensagem", extras.getString("mensagem", ""))
          val res = extras.get("resultado")
          if (res is String && res.length <= MAX_JSON) put("resultado", JSONObject(res))
        }
        else -> null
      }
      if (root == null) {
        for (key in listOf("CODRESP", "NSU_SITEF", "NSU_HOST", "COD_AUTORIZACAO")) {
          (extras.get(key) as? String)?.let { out["sitef_$key"] = clean(key, it) }
        }
        return out
      }
      out["returnedFunction"] = root.optString("funcao").ifEmpty { null }
      out["elginMessage"] = root.optString("mensagem").ifEmpty { null }
      val result = root.optJSONObject("resultado")
        ?: (root.opt("resultado") as? String)?.let { JSONObject(it) }
      if (result != null) {
        for (key in RESULT_FIELDS) {
          val value = result.opt(key)
          if (value is String || value is Number) out[key] = clean(key, value.toString())
        }
      }
    } catch (_: Exception) {
      out["invalid"] = true
    }
    return out
  }

  private fun clean(key: String, value: String): String {
    var safe = value.take(240).replace(Regex("\\p{Cntrl}"), " ")
    if (key.contains("mensagem")) safe = safe.replace(Regex("[0-9][0-9 .-]{10,}[0-9]"), "[dado omitido]")
    return safe
  }
}
