import zlib from 'zlib';

export interface ZipFileEntry {
  name: string;
  content: string;
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c;
}

function crc32(buf: Buffer): number {
  let c = -1;
  for (let i = 0; i < buf.length; i++) {
    c = (c >>> 8) ^ crcTable[(c ^ buf[i]) & 0xff];
  }
  return (c ^ -1) >>> 0;
}

export function buildZipBuffer(entries: ZipFileEntry[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const rawBuf = Buffer.from(entry.content, 'utf8');
    const compressedBuf = zlib.deflateRawSync(rawBuf, { level: 6 });
    const crc = crc32(rawBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(8, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0x5421, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressedBuf.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressedBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x5421, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressedBuf.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressedBuf.length;
  }

  const centralSize = centralParts.reduce((acc, b) => acc + b.length, 0);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(entries.length, 8);
  endRecord.writeUInt16LE(entries.length, 10);
  endRecord.writeUInt32LE(centralSize, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, endRecord]);
}

export const ANDROID_FILES: Record<string, string> = {
  'README_HUONG_DAN.md': `# ViệtGame Lens — APK Dịch Màn Hình Trực Tiếp Trên 1 Máy (Honor X50 / Android 15)

## Tính năng đầy đủ cho 1 thiết bị duy nhất
- **Nút "Dịch" nổi 1 chạm (FloatingOverlayService)**: Chạm 1 phát vào nút **Dịch** ngay trên game là tự ẩn lớp phủ, chụp sạch màn hình game, đọc chữ và hiện phụ đề tiếng Việt tức thì (không cần mở menu rườm rà).
- **Tạo mới khung dịch di chuyển được (+ Khung)**: Bấm **+ Khung** để sinh khung dịch nổi trên màn hình game, kéo để di chuyển tới hộp thoại/tên nhân vật/kỹ năng, kéo góc dưới phải để co giãn kích thước, bấm **Khóa** để chạm xuyên khung chơi game bình thường. Khi có khung, AI **chỉ đọc và dịch đúng phần trong khung**.
- **Nhận diện chữ & Dịch Offline trên máy**: Google ML Kit OCR (Nhật/Trung/Hàn/Anh) + ML Kit Translate Offline (~30MB/ngôn ngữ) + tùy chọn nạp model LLM Local (\`.task\` / \`.bin\` qua MediaPipe).
- **Chat AI nổi & Nhớ giới tính Nam/Nữ**: Nút **Chat** mở hộp trò chuyện ngay trên game; hộp phụ đề tự hiện nút chọn **Nam / Nữ** khi gặp nhân vật mới và lưu vào bộ nhớ.

## Cách xuất file .APK miễn phí ngay trên điện thoại (không cần PC)
1. Giải nén file \`.zip\` này và tải lên 1 repository mới trên GitHub.
2. Mở tab **Actions** -> chọn workflow **Build Android 15 APK** -> bấm **Run workflow**.
3. Đợi ~2 phút để GitHub biên dịch -> tải artifact **VietGameLens-HonorX50-APK** (\`app-debug.apk\`) về cài lên Honor X50!
`,

  'settings.gradle.kts': `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "VietGameLens"
include(":app")
`,

  'gradle.properties': `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`,

  'build.gradle.kts': `plugins {
    id("com.android.application") version "8.7.2" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.0.21" apply false
}
`,

  'app/proguard-rules.pro': `# Keep ML Kit & MediaPipe classes
-keep class com.google.mlkit.** { *; }
-keep class com.google.mediapipe.** { *; }
`,

  'app/build.gradle.kts': `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "com.vietgamelens.honorx50"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.vietgamelens.honorx50"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        compose = true
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation(platform("androidx.compose:compose-bom:2024.11.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    // Google ML Kit OCR offline (Latin, Nhật, Trung, Hàn)
    implementation("com.google.mlkit:text-recognition:16.0.1")
    implementation("com.google.mlkit:text-recognition-japanese:16.0.1")
    implementation("com.google.mlkit:text-recognition-chinese:16.0.1")
    implementation("com.google.mlkit:text-recognition-korean:16.0.1")

    // Google ML Kit On-Device Translate (~30MB/ngôn ngữ, chạy offline 100%)
    implementation("com.google.mlkit:translate:17.0.3")

    // MediaPipe LLM Inference cho model AI Local nâng cao (.task/.bin)
    implementation("com.google.mediapipe:tasks-genai:0.10.22")
}
`,

  'app/src/main/res/drawable/ic_lens.xml': `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#3B82F6"
        android:pathData="M12,2A10,10 0 1,0 22,12A10,10 0 0,0 12,2ZM12,18A6,6 0 1,1 18,12A6,6 0 0,1 12,18Z" />
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M12,9A3,3 0 1,0 15,12A3,3 0 0,0 12,9Z" />
</vector>
`,

  'app/src/main/AndroidManifest.xml': `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.INTERNET" />

    <application
        android:allowBackup="true"
        android:icon="@drawable/ic_lens"
        android:label="ViệtGame Lens"
        android:supportsRtl="true"
        android:theme="@android:style/Theme.Material.NoActionBar">

        <activity
            android:name=".MainActivity"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <service
            android:name=".service.FloatingOverlayService"
            android:exported="false"
            android:foregroundServiceType="mediaProjection" />
    </application>
</manifest>
`,

  'app/src/main/java/com/vietgamelens/honorx50/data/GameMemoryStore.kt': `package com.vietgamelens.honorx50.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

data class CharacterGenderRecord(
    val nameOriginal: String,
    val nameVi: String,
    val gender: String, // "male" | "female" | "unknown"
    val pronouns: String
)

data class ScriptLogItem(
    val timestamp: Long,
    val speaker: String,
    val gender: String,
    val originalText: String,
    val translatedText: String
)

data class TranslationFrame(
    val id: String,
    val label: String, // "Hộp thoại" | "Tên NV" | "Kỹ năng"
    val left: Float,   // 0f..1f
    val top: Float,
    val right: Float,
    val bottom: Float
)

class GameMemoryStore(context: Context) {
    private val prefs = context.getSharedPreferences("vietgamelens_store", Context.MODE_PRIVATE)

    var sourceLang: String
        get() = prefs.getString("source_lang", "ja") ?: "ja"
        set(value) = prefs.edit().putString("source_lang", value).apply()

    var targetLang: String
        get() = prefs.getString("target_lang", "vi") ?: "vi"
        set(value) = prefs.edit().putString("target_lang", value).apply()

    var localModelPath: String
        get() = prefs.getString("local_model_path", "") ?: ""
        set(value) = prefs.edit().putString("local_model_path", value).apply()

    fun getFrames(): List<TranslationFrame> {
        val raw = prefs.getString("frames_json", "[]") ?: "[]"
        val arr = JSONArray(raw)
        val out = mutableListOf<TranslationFrame>()
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            out.add(
                TranslationFrame(
                    id = o.optString("id", "f-\$i"),
                    label = o.optString("label", "Hộp thoại"),
                    left = o.optDouble("left", 0.08).toFloat().coerceIn(0f, 0.9f),
                    top = o.optDouble("top", 0.62).toFloat().coerceIn(0f, 0.9f),
                    right = o.optDouble("right", 0.92).toFloat().coerceIn(0.1f, 1f),
                    bottom = o.optDouble("bottom", 0.88).toFloat().coerceIn(0.1f, 1f)
                )
            )
        }
        return out
    }

    fun saveFrames(frames: List<TranslationFrame>) {
        val arr = JSONArray()
        frames.forEach { f ->
            arr.put(JSONObject().apply {
                put("id", f.id)
                put("label", f.label)
                put("left", f.left.toDouble())
                put("top", f.top.toDouble())
                put("right", f.right.toDouble())
                put("bottom", f.bottom.toDouble())
            })
        }
        prefs.edit().putString("frames_json", arr.toString()).apply()
    }

    fun getCharacters(): List<CharacterGenderRecord> {
        val raw = prefs.getString("characters_json", "[]") ?: "[]"
        val arr = JSONArray(raw)
        val out = mutableListOf<CharacterGenderRecord>()
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            out.add(
                CharacterGenderRecord(
                    nameOriginal = o.optString("nameOriginal"),
                    nameVi = o.optString("nameVi"),
                    gender = o.optString("gender", "unknown"),
                    pronouns = o.optString("pronouns", "Tôi - bạn")
                )
            )
        }
        return out
    }

    fun upsertCharacter(record: CharacterGenderRecord) {
        val list = getCharacters().toMutableList()
        val idx = list.indexOfFirst { it.nameOriginal.equals(record.nameOriginal, ignoreCase = true) }
        if (idx >= 0) list[idx] = record else list.add(0, record)
        val arr = JSONArray()
        list.forEach { c ->
            arr.put(JSONObject().apply {
                put("nameOriginal", c.nameOriginal)
                put("nameVi", c.nameVi)
                put("gender", c.gender)
                put("pronouns", c.pronouns)
            })
        }
        prefs.edit().putString("characters_json", arr.toString()).apply()
    }

    fun getScriptLogs(): List<ScriptLogItem> {
        val raw = prefs.getString("script_json", "[]") ?: "[]"
        val arr = JSONArray(raw)
        val out = mutableListOf<ScriptLogItem>()
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            out.add(
                ScriptLogItem(
                    timestamp = o.optLong("timestamp"),
                    speaker = o.optString("speaker"),
                    gender = o.optString("gender", "unknown"),
                    originalText = o.optString("originalText"),
                    translatedText = o.optString("translatedText")
                )
            )
        }
        return out
    }

    fun appendScript(item: ScriptLogItem) {
        val list = getScriptLogs().toMutableList()
        list.add(0, item)
        val trimmed = list.take(200)
        val arr = JSONArray()
        trimmed.forEach { s ->
            arr.put(JSONObject().apply {
                put("timestamp", s.timestamp)
                put("speaker", s.speaker)
                put("gender", s.gender)
                put("originalText", s.originalText)
                put("translatedText", s.translatedText)
            })
        }
        prefs.edit().putString("script_json", arr.toString()).apply()
    }
}
`,

  'app/src/main/java/com/vietgamelens/honorx50/ai/LocalTranslatorEngine.kt': `package com.vietgamelens.honorx50.ai

import android.content.Context
import android.graphics.Bitmap
import com.google.mediapipe.tasks.genai.llminference.LlmInference
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.Translation
import com.google.mlkit.nl.translate.TranslatorOptions
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.chinese.ChineseTextRecognizerOptions
import com.google.mlkit.vision.text.japanese.JapaneseTextRecognizerOptions
import com.google.mlkit.vision.text.korean.KoreanTextRecognizerOptions
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import com.vietgamelens.honorx50.data.CharacterGenderRecord
import com.vietgamelens.honorx50.data.GameMemoryStore
import com.vietgamelens.honorx50.data.ScriptLogItem
import com.vietgamelens.honorx50.data.TranslationFrame
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

data class TranslationOutput(
    val speaker: String,
    val originalText: String,
    val translatedText: String,
    val detectedGender: String,
    val needsGenderQuestion: Boolean
)

class LocalTranslatorEngine(
    private val context: Context,
    private val store: GameMemoryStore
) {
    private var llmInference: LlmInference? = null
    private var loadedModelPath: String = ""

    private fun ensureLlmIfConfigured() {
        val path = store.localModelPath
        if (path.isBlank() || path == loadedModelPath) return
        val file = File(path)
        if (!file.exists()) return
        try {
            val options = LlmInference.LlmInferenceOptions.builder()
                .setModelPath(path)
                .setMaxTokens(256)
                .build()
            llmInference = LlmInference.createFromOptions(context, options)
            loadedModelPath = path
        } catch (_: Throwable) {
            llmInference = null
        }
    }

    /**
     * - Nếu người chơi đã tạo khung (frames.isNotEmpty()): CHỈ đọc & dịch chữ bên trong các khung đó.
     * - Nếu chưa tạo khung nào: tự động quét vùng thoại dưới + toàn màn hình để đọc & dịch phụ đề.
     */
    suspend fun recognizeAndTranslateFrames(
        fullBitmap: Bitmap,
        frames: List<TranslationFrame>
    ): TranslationOutput = withContext(Dispatchers.Default) {
        var explicitSpeaker = ""
        val dialogueBlocks = mutableListOf<Pair<String, String>>() // label -> text

        if (frames.isNotEmpty()) {
            // Quét đúng các khung người chơi tạo ra
            for (frame in frames) {
                val cropped = cropNormalized(fullBitmap, frame.left, frame.top, frame.right, frame.bottom)
                val ocr = runOcr(cropped, store.sourceLang).trim()
                cropped.recycle()
                if (ocr.isBlank()) continue
                if (frame.label == "Tên NV") {
                    explicitSpeaker = ocr.replace("\\n", " ").trim()
                } else {
                    dialogueBlocks.add(frame.label to ocr)
                }
            }
        } else {
            // Chế độ 1 chạm đọc tự động: ưu tiên vùng thoại 38% dưới, nếu trống thì quét toàn màn hình
            val autoDialogue = cropNormalized(fullBitmap, 0.04f, 0.60f, 0.96f, 0.96f)
            var ocr = runOcr(autoDialogue, store.sourceLang).trim()
            autoDialogue.recycle()
            if (ocr.length < 3) {
                ocr = runOcr(fullBitmap, store.sourceLang).trim()
            }
            if (ocr.isNotBlank()) {
                dialogueBlocks.add("Màn hình" to ocr)
            }
        }

        if (dialogueBlocks.isEmpty()) {
            return@withContext TranslationOutput(
                speaker = explicitSpeaker,
                originalText = "",
                translatedText = if (frames.isNotEmpty())
                    "Chưa thấy chữ bên trong khung. Hãy kéo khung vào vùng chữ hoặc bấm Dịch lại."
                else
                    "Chưa nhận diện được chữ trên màn hình. Bạn có thể bấm + Khung để đặt khung vào đúng vùng chữ.",
                detectedGender = "unknown",
                needsGenderQuestion = false
            )
        }

        val combinedRaw = dialogueBlocks.joinToString("\\n") { (lbl, txt) ->
            if (frames.size > 1) "[\$lbl] \$txt" else txt
        }

        val (parsedSpeaker, bodyText) = parseSpeaker(combinedRaw)
        val finalSpeaker = explicitSpeaker.ifBlank { parsedSpeaker }
        val known = if (finalSpeaker.isNotBlank()) {
            store.getCharacters().find { it.nameOriginal.equals(finalSpeaker, ignoreCase = true) }
        } else null

        val gender = known?.gender ?: "unknown"
        val needsGenderQuestion = finalSpeaker.isNotBlank() && known == null

        ensureLlmIfConfigured()
        val translatedParts = mutableListOf<String>()
        for ((lbl, rawText) in dialogueBlocks) {
            val (_, cleanBody) = parseSpeaker(rawText)
            val rawOut = if (llmInference != null) {
                translateWithLocalLlm(finalSpeaker, cleanBody, known)
            } else {
                translateWithMlKit(cleanBody, store.sourceLang, store.targetLang)
            }
            val refined = applyGenderPronouns(rawOut, known)
            if (frames.size > 1) {
                translatedParts.add("[\$lbl] \$refined")
            } else {
                translatedParts.add(refined)
            }
        }

        val joinedTranslation = translatedParts.joinToString("\\n")
        val displayLine = if (known != null) {
            val tag = if (known.gender == "female") "Nữ" else if (known.gender == "male") "Nam" else "NV"
            "[\$tag · \${known.pronouns}] \$joinedTranslation"
        } else {
            joinedTranslation
        }

        store.appendScript(
            ScriptLogItem(
                timestamp = System.currentTimeMillis(),
                speaker = finalSpeaker.ifBlank { "Hệ thống" },
                gender = gender,
                originalText = combinedRaw,
                translatedText = displayLine
            )
        )

        TranslationOutput(
            speaker = finalSpeaker,
            originalText = combinedRaw,
            translatedText = displayLine,
            detectedGender = gender,
            needsGenderQuestion = needsGenderQuestion
        )
    }

    private fun applyGenderPronouns(text: String, known: CharacterGenderRecord?): String {
        if (known == null || known.gender == "unknown") return text
        var out = text
        if (known.gender == "female") {
            out = out
                .replace(Regex("\\\\b(anh ấy|hắn ta|hắn|cậu ấy)\\\\b", RegexOption.IGNORE_CASE), "cô ấy")
        } else if (known.gender == "male") {
            out = out
                .replace(Regex("\\\\b(cô ấy|nàng ta|nàng|chị ấy)\\\\b", RegexOption.IGNORE_CASE), "anh ấy")
        }
        return out
    }

    suspend fun answerChatLocally(question: String, latestContext: String): String = withContext(Dispatchers.Default) {
        ensureLlmIfConfigured()
        val llm = llmInference
        if (llm != null) {
            val chars = store.getCharacters().joinToString("; ") { "\${it.nameOriginal} (\${it.gender}, \${it.pronouns})" }
            val prompt = "Bạn là trợ lý dịch game tiếng Việt. Nhân vật đã nhớ: \$chars. Thoại gần nhất: \$latestContext. Câu hỏi: \$question"
            return@withContext llm.generateResponse(prompt).trim()
        }
        "Bạn chưa nạp file model LLM (.task/.bin) cho chat AI tự do trên máy. Hiện chế độ dịch màn hình vẫn chạy siêu nhanh bằng ML Kit Offline; bạn có thể ghi nhớ giới tính Nam/Nữ trực tiếp ngay trên khung phụ đề."
    }

    private fun cropNormalized(src: Bitmap, l: Float, t: Float, r: Float, b: Float): Bitmap {
        val x = (l * src.width).toInt().coerceIn(0, (src.width - 16).coerceAtLeast(0))
        val y = (t * src.height).toInt().coerceIn(0, (src.height - 16).coerceAtLeast(0))
        val w = ((r - l) * src.width).toInt().coerceIn(16, src.width - x)
        val h = ((b - t) * src.height).toInt().coerceIn(16, src.height - y)
        return Bitmap.createBitmap(src, x, y, w, h)
    }

    private suspend fun runOcr(bitmap: Bitmap, sourceLang: String): String = suspendCancellableCoroutine { cont ->
        val recognizer = when (sourceLang) {
            "ja" -> TextRecognition.getClient(JapaneseTextRecognizerOptions.Builder().build())
            "zh" -> TextRecognition.getClient(ChineseTextRecognizerOptions.Builder().build())
            "ko" -> TextRecognition.getClient(KoreanTextRecognizerOptions.Builder().build())
            else -> TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        }
        val image = InputImage.fromBitmap(bitmap, 0)
        recognizer.process(image)
            .addOnSuccessListener { visionText ->
                recognizer.close()
                cont.resume(visionText.text)
            }
            .addOnFailureListener { e ->
                recognizer.close()
                cont.resumeWithException(e)
            }
    }

    private suspend fun translateWithMlKit(text: String, src: String, tgt: String): String =
        suspendCancellableCoroutine { cont ->
            val srcCode = when (src) {
                "ja" -> TranslateLanguage.JAPANESE
                "zh" -> TranslateLanguage.CHINESE
                "ko" -> TranslateLanguage.KOREAN
                else -> TranslateLanguage.ENGLISH
            }
            val tgtCode = if (tgt == "en") TranslateLanguage.ENGLISH else TranslateLanguage.VIETNAMESE
            val options = TranslatorOptions.Builder()
                .setSourceLanguage(srcCode)
                .setTargetLanguage(tgtCode)
                .build()
            val translator = Translation.getClient(options)
            val conditions = DownloadConditions.Builder().build()

            translator.downloadModelIfNeeded(conditions)
                .addOnSuccessListener {
                    translator.translate(text)
                        .addOnSuccessListener { out ->
                            translator.close()
                            cont.resume(out)
                        }
                        .addOnFailureListener { e ->
                            translator.close()
                            cont.resumeWithException(e)
                        }
                }
                .addOnFailureListener { e ->
                    translator.close()
                    cont.resumeWithException(e)
                }
        }

    private fun translateWithLocalLlm(speaker: String, text: String, known: CharacterGenderRecord?): String {
        val llm = llmInference ?: return text
        val genderInstruction = if (known != null) {
            "Character \$speaker is \${known.gender}. Use Vietnamese pronouns: \${known.pronouns}."
        } else {
            "Translate naturally into Vietnamese game style."
        }
        val prompt = "\$genderInstruction\\nTranslate to Vietnamese only:\\n\$text"
        return llm.generateResponse(prompt).trim().ifBlank { text }
    }

    private fun parseSpeaker(raw: String): Pair<String, String> {
        val cleaned = raw.replace("\\n", " ").trim()
        val bracket = Regex("^[【\\\\[「]([^】\\\\]」]{1,24})[】\\\\]」]\\\\s*(.+)$").find(cleaned)
        if (bracket != null) {
            return bracket.groupValues[1].trim() to bracket.groupValues[2].trim()
        }
        val colon = Regex("^([A-Za-z\\\\u00C0-\\\\u1EF9\\\\u3040-\\\\u30FF\\\\u4E00-\\\\u9FFF]{2,20})[:：]\\\\s*(.+)$").find(cleaned)
        if (colon != null) {
            return colon.groupValues[1].trim() to colon.groupValues[2].trim()
        }
        return "" to cleaned
    }
}
`,

  'app/src/main/java/com/vietgamelens/honorx50/service/FloatingOverlayService.kt': `package com.vietgamelens.honorx50.service

import android.app.*
import android.content.Intent
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.*
import android.util.DisplayMetrics
import android.view.*
import android.widget.*
import com.vietgamelens.honorx50.R
import com.vietgamelens.honorx50.ai.LocalTranslatorEngine
import com.vietgamelens.honorx50.ai.TranslationOutput
import com.vietgamelens.honorx50.data.CharacterGenderRecord
import com.vietgamelens.honorx50.data.GameMemoryStore
import com.vietgamelens.honorx50.data.TranslationFrame
import kotlinx.coroutines.*
import kotlin.math.hypot

/**
 * Dịch màn hình trực tiếp trên 1 máy Honor X50 (Android 15):
 * 1) Chạm 1 phát vào nút "Dịch" -> tự ẩn lớp phủ 150ms, chụp sạch màn game, đọc chữ & hiện phụ đề tiếng Việt ngay.
 * 2) Nút "+ Khung" -> tạo khung dịch mới có thể kéo di chuyển + co giãn tự do; khi có khung, chỉ dịch đúng vùng trong khung.
 * 3) Nút "Khóa" -> khóa khung để bấm xuyên qua chơi game bình thường; Nút "Chat" -> hỏi AI & lưu giới tính Nam/Nữ ngay trên game.
 */
class FloatingOverlayService : Service() {
    private lateinit var windowManager: WindowManager
    private lateinit var store: GameMemoryStore
    private lateinit var engine: LocalTranslatorEngine
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null

    private var screenW = 720
    private var screenH = 1280
    private var fullScreenW = 1080
    private var fullScreenH = 2400
    private var screenDpi = 320

    private var dockView: View? = null
    private var subtitleView: View? = null
    private var chatView: View? = null

    private data class FrameOverlayHolder(
        var frame: TranslationFrame,
        val view: View,
        val params: WindowManager.LayoutParams,
        val labelBtn: TextView
    )
    private val frameHolders = mutableListOf<FrameOverlayHolder>()
    private var framesLocked = false
    private var autoLoopJob: Job? = null
    private var isCapturing = false
    private var lastOcrSnapshot = ""
    private var lastTranslationText = ""

    override fun onCreate() {
        super.onCreate()
        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        store = GameMemoryStore(this)
        engine = LocalTranslatorEngine(this, store)

        val metrics = DisplayMetrics()
        @Suppress("DEPRECATION")
        windowManager.defaultDisplay.getRealMetrics(metrics)
        fullScreenW = metrics.widthPixels.coerceAtLeast(360)
        fullScreenH = metrics.heightPixels.coerceAtLeast(640)
        val scale = minOf(1f, 720f / minOf(fullScreenW, fullScreenH).toFloat())
        screenW = (fullScreenW * scale).toInt().coerceAtLeast(360)
        screenH = (fullScreenH * scale).toInt().coerceAtLeast(640)
        screenDpi = metrics.densityDpi
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForeground(101, buildNotification())
        val resultCode = intent?.getIntExtra("RESULT_CODE", Activity.RESULT_CANCELED) ?: Activity.RESULT_CANCELED
        val data = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent?.getParcelableExtra("DATA", Intent::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent?.getParcelableExtra("DATA")
        }

        if (resultCode == Activity.RESULT_OK && data != null && mediaProjection == null) {
            val mgr = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
            val projection = mgr.getMediaProjection(resultCode, data)
            projection.registerCallback(object : MediaProjection.Callback() {
                override fun onStop() {
                    stopSelf()
                }
            }, Handler(Looper.getMainLooper()))
            mediaProjection = projection
            setupVirtualDisplay(projection)
        }

        if (dockView == null) {
            showFloatingDock()
            // Khôi phục các khung đã tạo từ lần chơi trước
            store.getFrames().forEach { addFrameOverlay(it) }
        }
        return START_NOT_STICKY
    }

    private fun setupVirtualDisplay(projection: MediaProjection) {
        imageReader = ImageReader.newInstance(screenW, screenH, PixelFormat.RGBA_8888, 2)
        virtualDisplay = projection.createVirtualDisplay(
            "VietGameLensCapture",
            screenW,
            screenH,
            screenDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            imageReader!!.surface,
            null,
            null
        )
    }

    private fun overlayLayoutType(): Int =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE

    private fun showFloatingDock() {
        val bar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(12, 10, 12, 10)
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#EB0E131D"))
                cornerRadius = 48f
                setStroke(2, Color.parseColor("#3B82F6"))
            }
        }

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayLayoutType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = 24
            y = 180
        }

        // Tay nắm kéo di chuyển thanh nút Dịch
        val grip = TextView(this).apply {
            text = "⋮⋮"
            textSize = 14f
            setTextColor(Color.parseColor("#94A3B8"))
            setPadding(12, 8, 12, 8)
        }
        var startX = 0
        var startY = 0
        var touchX = 0f
        var touchY = 0f
        grip.setOnTouchListener { _, ev ->
            when (ev.action) {
                MotionEvent.ACTION_DOWN -> {
                    startX = params.x; startY = params.y
                    touchX = ev.rawX; touchY = ev.rawY; true
                }
                MotionEvent.ACTION_MOVE -> {
                    params.x = startX + (ev.rawX - touchX).toInt()
                    params.y = startY + (ev.rawY - touchY).toInt()
                    windowManager.updateViewLayout(bar, params)
                    true
                }
                else -> false
            }
        }
        bar.addView(grip)

        // Nút DỊCH 1 chạm: bấm là AI đọc màn hình & dịch phụ đề ngay
        val translateBtn = TextView(this).apply {
            text = "Dịch"
            textSize = 13f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.WHITE)
            setPadding(24, 12, 24, 12)
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#2563EB"))
                cornerRadius = 36f
            }
            setOnClickListener { captureAndTranslateOnce(force = true) }
        }
        bar.addView(translateBtn)

        val extraContainer = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        fun pillBtn(label: String, bgHex: String = "#1E293B", onClick: () -> Unit): TextView =
            TextView(this).apply {
                text = label
                textSize = 11.5f
                setTextColor(Color.WHITE)
                setPadding(16, 10, 16, 10)
                background = GradientDrawable().apply {
                    setColor(Color.parseColor(bgHex))
                    cornerRadius = 28f
                }
                val lp = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { marginStart = 8 }
                layoutParams = lp
                setOnClickListener { onClick() }
            }

        extraContainer.addView(pillBtn("+ Khung", "#059669") { createNewMovableFrame() })

        lateinit var lockBtn: TextView
        lockBtn = pillBtn("Khóa") {
            framesLocked = !framesLocked
            lockBtn.text = if (framesLocked) "Mở khung" else "Khóa"
            applyFramesLockState()
        }
        extraContainer.addView(lockBtn)

        lateinit var autoBtn: TextView
        autoBtn = pillBtn("Tự") {
            toggleAutoLoop()
            autoBtn.text = if (autoLoopJob != null) "Dừng" else "Tự"
        }
        extraContainer.addView(autoBtn)

        extraContainer.addView(pillBtn("Chat") { toggleFloatingChat() })
        extraContainer.addView(pillBtn("✕", "#7F1D1D") { stopSelf() })

        bar.addView(extraContainer)

        val collapseBtn = TextView(this).apply {
            text = "◀"
            textSize = 12f
            setTextColor(Color.parseColor("#CBD5E1"))
            setPadding(14, 10, 10, 10)
            setOnClickListener {
                val show = extraContainer.visibility != View.VISIBLE
                extraContainer.visibility = if (show) View.VISIBLE else View.GONE
                text = if (show) "◀" else "▶"
            }
        }
        bar.addView(collapseBtn)

        dockView = bar
        windowManager.addView(bar, params)
    }

    private fun createNewMovableFrame() {
        framesLocked = false
        val idx = frameHolders.size
        val offset = (idx % 4) * 0.05f
        val label = if (idx == 0) "Hộp thoại" else if (idx == 1) "Tên NV" else "Kỹ năng"
        val frame = TranslationFrame(
            id = "f-\${System.currentTimeMillis()}",
            label = label,
            left = (0.08f + offset).coerceAtMost(0.55f),
            top = if (label == "Tên NV") 0.50f else (0.64f - offset).coerceAtLeast(0.15f),
            right = if (label == "Tên NV") 0.44f else (0.92f - offset).coerceAtLeast(0.5f),
            bottom = if (label == "Tên NV") 0.60f else (0.86f - offset).coerceAtLeast(0.35f)
        )
        addFrameOverlay(frame)
        persistFrames()
    }

    private fun addFrameOverlay(frame: TranslationFrame) {
        val w = ((frame.right - frame.left) * fullScreenW).toInt().coerceAtLeast(160)
        val h = ((frame.bottom - frame.top) * fullScreenH).toInt().coerceAtLeast(100)
        val x = (frame.left * fullScreenW).toInt()
        val y = (frame.top * fullScreenH).toInt()

        val root = FrameLayout(this).apply {
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#183B82F6"))
                cornerRadius = 18f
                setStroke(4, Color.parseColor("#3B82F6"))
            }
        }

        val params = WindowManager.LayoutParams(
            w,
            h,
            overlayLayoutType(),
            if (framesLocked)
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
            else
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            this.x = x
            this.y = y
        }

        lateinit var holder: FrameOverlayHolder

        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(12, 6, 12, 6)
            setBackgroundColor(Color.parseColor("#D91D4ED8"))
        }

        val labelRoles = listOf("Hộp thoại", "Tên NV", "Kỹ năng")
        val labelBtn = TextView(this).apply {
            text = "✥ \${frame.label}"
            textSize = 11f
            setTextColor(Color.WHITE)
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            setOnClickListener {
                val nextIdx = (labelRoles.indexOf(holder.frame.label) + 1) % labelRoles.size
                holder.frame = holder.frame.copy(label = labelRoles[nextIdx])
                text = "✥ \${holder.frame.label}"
                persistFrames()
            }
        }
        val removeBtn = TextView(this).apply {
            text = "✕"
            textSize = 13f
            setTextColor(Color.WHITE)
            setPadding(14, 2, 4, 2)
            setOnClickListener {
                windowManager.removeView(root)
                frameHolders.remove(holder)
                persistFrames()
            }
        }
        topBar.addView(labelBtn)
        topBar.addView(removeBtn)
        root.addView(
            topBar,
            FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.TOP)
        )

        // Kéo thân khung để di chuyển
        var moveX = 0; var moveY = 0; var downX = 0f; var downY = 0f
        root.setOnTouchListener { _, ev ->
            if (framesLocked) return@setOnTouchListener false
            when (ev.action) {
                MotionEvent.ACTION_DOWN -> {
                    moveX = params.x; moveY = params.y
                    downX = ev.rawX; downY = ev.rawY; true
                }
                MotionEvent.ACTION_MOVE -> {
                    params.x = (moveX + (ev.rawX - downX).toInt()).coerceIn(0, fullScreenW - params.width)
                    params.y = (moveY + (ev.rawY - downY).toInt()).coerceIn(0, fullScreenH - params.height)
                    windowManager.updateViewLayout(root, params)
                    true
                }
                MotionEvent.ACTION_UP -> {
                    syncHolderNormalized(holder)
                    persistFrames()
                    true
                }
                else -> false
            }
        }

        // Góc dưới phải để co giãn kích thước khung
        val resizeHandle = TextView(this).apply {
            text = "◢"
            textSize = 14f
            setTextColor(Color.WHITE)
            setPadding(12, 8, 10, 6)
            setBackgroundColor(Color.parseColor("#CC2563EB"))
        }
        var baseW = 0; var baseH = 0; var rDownX = 0f; var rDownY = 0f
        resizeHandle.setOnTouchListener { _, ev ->
            if (framesLocked) return@setOnTouchListener false
            when (ev.action) {
                MotionEvent.ACTION_DOWN -> {
                    baseW = params.width; baseH = params.height
                    rDownX = ev.rawX; rDownY = ev.rawY; true
                }
                MotionEvent.ACTION_MOVE -> {
                    params.width = (baseW + (ev.rawX - rDownX).toInt()).coerceIn(150, fullScreenW - params.x)
                    params.height = (baseH + (ev.rawY - rDownY).toInt()).coerceIn(90, fullScreenH - params.y)
                    windowManager.updateViewLayout(root, params)
                    true
                }
                MotionEvent.ACTION_UP -> {
                    syncHolderNormalized(holder)
                    persistFrames()
                    true
                }
                else -> false
            }
        }
        root.addView(
            resizeHandle,
            FrameLayout.LayoutParams(FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM or Gravity.END)
        )

        holder = FrameOverlayHolder(frame, root, params, labelBtn)
        frameHolders.add(holder)
        windowManager.addView(root, params)
    }

    private fun syncHolderNormalized(h: FrameOverlayHolder) {
        val l = (h.params.x.toFloat() / fullScreenW).coerceIn(0f, 0.95f)
        val t = (h.params.y.toFloat() / fullScreenH).coerceIn(0f, 0.95f)
        val r = ((h.params.x + h.params.width).toFloat() / fullScreenW).coerceIn(l + 0.05f, 1f)
        val b = ((h.params.y + h.params.height).toFloat() / fullScreenH).coerceIn(t + 0.05f, 1f)
        h.frame = h.frame.copy(left = l, top = t, right = r, bottom = b)
    }

    private fun persistFrames() {
        store.saveFrames(frameHolders.map { it.frame })
    }

    private fun applyFramesLockState() {
        frameHolders.forEach { h ->
            h.params.flags = if (framesLocked)
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
            else
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
            windowManager.updateViewLayout(h.view, h.params)
        }
    }

    private fun toggleAutoLoop() {
        if (autoLoopJob != null) {
            autoLoopJob?.cancel()
            autoLoopJob = null
            return
        }
        autoLoopJob = serviceScope.launch {
            while (isActive) {
                captureAndTranslateOnce(force = false)
                delay(2500)
            }
        }
    }

    private fun setOverlaysVisibleForCapture(visible: Boolean) {
        val vis = if (visible) View.VISIBLE else View.INVISIBLE
        dockView?.visibility = vis
        subtitleView?.visibility = vis
        frameHolders.forEach { it.view.visibility = vis }
    }

    private fun captureAndTranslateOnce(force: Boolean) {
        val reader = imageReader ?: return
        if (isCapturing) return
        isCapturing = true

        serviceScope.launch {
            try {
                // Ẩn toàn bộ lớp phủ để không chụp nhầm chính hộp phụ đề/khung của mình
                setOverlaysVisibleForCapture(false)
                // Bỏ frame đệm cũ & đợi màn game render frame sạch
                reader.acquireLatestImage()?.close()
                delay(150)

                val image = reader.acquireLatestImage()
                if (image == null) {
                    setOverlaysVisibleForCapture(true)
                    return@launch
                }

                val fullBitmap = try {
                    val plane = image.planes[0]
                    val buffer = plane.buffer
                    val pixelStride = plane.pixelStride
                    val rowStride = plane.rowStride
                    val rowPadding = rowStride - pixelStride * screenW
                    val full = Bitmap.createBitmap(
                        screenW + rowPadding / pixelStride,
                        screenH,
                        Bitmap.Config.ARGB_8888
                    )
                    full.copyPixelsFromBuffer(buffer)
                    val clean = Bitmap.createBitmap(full, 0, 0, screenW, screenH)
                    full.recycle()
                    clean
                } finally {
                    image.close()
                }

                setOverlaysVisibleForCapture(true)

                val activeFrames = frameHolders.map { it.frame }
                val result = engine.recognizeAndTranslateFrames(fullBitmap, activeFrames)
                fullBitmap.recycle()

                if (!force && result.originalText.isNotBlank() && result.originalText == lastOcrSnapshot) {
                    return@launch
                }
                if (result.originalText.isNotBlank()) {
                    lastOcrSnapshot = result.originalText
                }
                if (result.translatedText.isNotBlank()) {
                    lastTranslationText = result.translatedText
                    showSubtitleOverlay(result)
                }
            } finally {
                setOverlaysVisibleForCapture(true)
                isCapturing = false
            }
        }
    }

    private fun showSubtitleOverlay(result: TranslationOutput) {
        subtitleView?.let { windowManager.removeView(it) }

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 16, 24, 16)
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#E60B0F17"))
                cornerRadius = 22f
                setStroke(2, Color.parseColor("#3B82F6"))
            }
        }

        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val title = TextView(this).apply {
            text = if (result.speaker.isNotBlank()) result.speaker else "Phụ đề Game"
            textSize = 12f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor("#93C5FD"))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val closeBtn = TextView(this).apply {
            text = "✕"
            textSize = 14f
            setTextColor(Color.LTGRAY)
            setPadding(16, 4, 4, 4)
            setOnClickListener {
                subtitleView?.let { windowManager.removeView(it) }
                subtitleView = null
            }
        }
        header.addView(title)
        header.addView(closeBtn)
        card.addView(header)

        val body = TextView(this).apply {
            text = result.translatedText
            textSize = 15f
            setTextColor(Color.WHITE)
            setPadding(0, 6, 0, 0)
        }
        card.addView(body)

        if (result.needsGenderQuestion && result.speaker.isNotBlank()) {
            val qText = TextView(this).apply {
                text = "Giới tính của \${result.speaker} là Nam hay Nữ?"
                textSize = 12f
                setTextColor(Color.parseColor("#FCD34D"))
                setPadding(0, 10, 0, 6)
            }
            card.addView(qText)

            val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
            fun genderBtn(label: String, gender: String, pronouns: String): TextView = TextView(this).apply {
                text = label
                textSize = 12f
                setTextColor(Color.WHITE)
                setPadding(20, 10, 20, 10)
                background = GradientDrawable().apply {
                    setColor(Color.parseColor("#33F59E0B"))
                    cornerRadius = 14f
                }
                setOnClickListener {
                    store.upsertCharacter(
                        CharacterGenderRecord(
                            nameOriginal = result.speaker,
                            nameVi = result.speaker,
                            gender = gender,
                            pronouns = pronouns
                        )
                    )
                    captureAndTranslateOnce(force = true)
                }
            }
            row.addView(genderBtn("Nam (Anh/Hắn)", "male", "Anh - tôi"))
            row.addView(Space(this).apply { minimumWidth = 14 })
            row.addView(genderBtn("Nữ (Cô/Nàng)", "female", "Cô - tôi"))
            card.addView(row)
        }

        val params = WindowManager.LayoutParams(
            (fullScreenW * 0.9f).toInt(),
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayLayoutType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
            y = 70
        }

        subtitleView = card
        windowManager.addView(card, params)
    }

    private fun toggleFloatingChat() {
        if (chatView != null) {
            windowManager.removeView(chatView)
            chatView = null
            return
        }

        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 20, 24, 20)
            background = GradientDrawable().apply {
                setColor(Color.parseColor("#F2111827"))
                cornerRadius = 24f
                setStroke(2, Color.parseColor("#3B82F6"))
            }
        }

        val header = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        val title = TextView(this).apply {
            text = "Chat AI Game (Honor X50)"
            textSize = 13f
            setTypeface(null, Typeface.BOLD)
            setTextColor(Color.parseColor("#93C5FD"))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val closeBtn = TextView(this).apply {
            text = "Đóng"
            textSize = 12f
            setTextColor(Color.LTGRAY)
            setOnClickListener {
                windowManager.removeView(box)
                chatView = null
            }
        }
        header.addView(title)
        header.addView(closeBtn)
        box.addView(header)

        val replyText = TextView(this).apply {
            text = if (lastTranslationText.isNotBlank()) "Thoại vừa dịch: \$lastTranslationText" else "Hỏi nhanh về cốt truyện, từ vựng hoặc xưng hô nhân vật..."
            textSize = 12.5f
            setTextColor(Color.parseColor("#E2E8F0"))
            setPadding(0, 12, 0, 12)
        }
        box.addView(replyText)

        val input = EditText(this).apply {
            hint = "Nhập câu hỏi..."
            setHintTextColor(Color.GRAY)
            setTextColor(Color.WHITE)
            textSize = 13f
        }
        box.addView(input)

        val sendBtn = Button(this).apply {
            text = "Gửi cho AI Local"
            setOnClickListener {
                val q = input.text.toString().trim()
                if (q.isNotBlank()) {
                    input.setText("")
                    replyText.text = "Đang suy nghĩ..."
                    serviceScope.launch {
                        replyText.text = engine.answerChatLocally(q, lastTranslationText)
                    }
                }
            }
        }
        box.addView(sendBtn)

        val params = WindowManager.LayoutParams(
            (fullScreenW * 0.88f).toInt(),
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayLayoutType(),
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.CENTER
            softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE
        }

        chatView = box
        windowManager.addView(box, params)
    }

    override fun onDestroy() {
        super.onDestroy()
        autoLoopJob?.cancel()
        serviceScope.cancel()
        dockView?.let { windowManager.removeView(it) }
        subtitleView?.let { windowManager.removeView(it) }
        chatView?.let { windowManager.removeView(it) }
        frameHolders.forEach { windowManager.removeView(it.view) }
        frameHolders.clear()
        virtualDisplay?.release()
        imageReader?.close()
        mediaProjection?.stop()
    }

    private fun buildNotification(): Notification {
        val channelId = "vietgamelens_overlay"
        val channel = NotificationChannel(channelId, "Dịch màn hình Game", NotificationManager.IMPORTANCE_LOW)
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        return Notification.Builder(this, channelId)
            .setContentTitle("ViệtGame Lens đang dịch trực tiếp")
            .setContentText("Bấm nút Dịch nổi để đọc & dịch game trên Honor X50")
            .setSmallIcon(R.drawable.ic_lens)
            .build()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
`,

  'app/src/main/java/com/vietgamelens/honorx50/MainActivity.kt': `package com.vietgamelens.honorx50

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.vietgamelens.honorx50.data.CharacterGenderRecord
import com.vietgamelens.honorx50.data.GameMemoryStore
import com.vietgamelens.honorx50.service.FloatingOverlayService

class MainActivity : ComponentActivity() {
    private lateinit var store: GameMemoryStore

    private val projectionLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK && result.data != null) {
            val svc = Intent(this, FloatingOverlayService::class.java).apply {
                putExtra("RESULT_CODE", result.resultCode)
                putExtra("DATA", result.data)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(svc)
            } else {
                startService(svc)
            }
            moveTaskToBack(true)
        }
    }

    private val notifLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = GameMemoryStore(this)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }

        setContent {
            var sourceLang by remember { mutableStateOf(store.sourceLang) }
            var characters by remember { mutableStateOf(store.getCharacters()) }
            var logs by remember { mutableStateOf(store.getScriptLogs()) }

            MaterialTheme(colorScheme = darkColorScheme()) {
                Surface(modifier = Modifier.fillMaxSize()) {
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        item {
                            Text(
                                text = "ViệtGame Lens · Honor X50",
                                style = MaterialTheme.typography.headlineSmall
                            )
                            Spacer(modifier = Modifier.height(6.dp))
                            Text(
                                text = "Bật nút Dịch nổi 1 chạm + tạo khung di chuyển ngay trên màn hình game Android 15.",
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }

                        item {
                            Text("Ngôn ngữ game gốc:", style = MaterialTheme.typography.labelLarge)
                            Spacer(modifier = Modifier.height(6.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                listOf("ja" to "Nhật", "zh" to "Trung", "ko" to "Hàn", "en" to "Anh").forEach { (code, label) ->
                                    FilterChip(
                                        selected = sourceLang == code,
                                        onClick = {
                                            sourceLang = code
                                            store.sourceLang = code
                                        },
                                        label = { Text(label) }
                                    )
                                }
                            }
                        }

                        item {
                            Button(
                                onClick = {
                                    if (!Settings.canDrawOverlays(this@MainActivity)) {
                                        startActivity(
                                            Intent(
                                                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                                Uri.parse("package:\$packageName")
                                            )
                                        )
                                    } else {
                                        val mgr = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
                                        projectionLauncher.launch(mgr.createScreenCaptureIntent())
                                    }
                                },
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text("Bật nút Dịch nổi trên Game")
                            }
                        }

                        item {
                            OutlinedButton(
                                onClick = {
                                    characters = store.getCharacters()
                                    logs = store.getScriptLogs()
                                },
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text("Làm mới bộ nhớ nhân vật (\${characters.size}) & Kịch bản (\${logs.size})")
                            }
                        }

                        items(characters) { c: CharacterGenderRecord ->
                            Card(modifier = Modifier.fillMaxWidth()) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    Text("\${c.nameVi} (\${c.nameOriginal}) · \${c.gender}", style = MaterialTheme.typography.titleSmall)
                                    Text("Xưng hô: \${c.pronouns}", style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
`,

  '.github/workflows/build-apk.yml': `name: Build Android 15 APK

on:
  workflow_dispatch:
  push:
    branches: [ main, master ]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: 17
      - uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: 8.9
      - name: Accept Android SDK Licenses
        run: yes | "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --licenses || true
      - name: Build Debug APK
        run: gradle assembleDebug --no-daemon
      - uses: actions/upload-artifact@v4
        with:
          name: VietGameLens-HonorX50-APK
          path: app/build/outputs/apk/debug/app-debug.apk
`,
};

export function getAndroidProjectZipBuffer(): Buffer {
  const entries: ZipFileEntry[] = Object.entries(ANDROID_FILES).map(([name, content]) => ({
    name: `VietGameLens-Android15-HonorX50/${name}`,
    content,
  }));
  return buildZipBuffer(entries);
}
