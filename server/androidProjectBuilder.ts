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
  'README_HUONG_DAN.md': `# ViệtGame Lens — APK Dịch Game AI Local Offline (Honor X50 / Android 15)

## Kiến trúc thực tế (100% Offline trên điện thoại, KHÔNG dùng API ngoài)
- **APK gọn nhẹ (~18MB) tách rời khỏi AI Model:** Không nhúng sẵn model nặng vào file APK.
- **Runtime AI Local thật trên Android arm64-v8a:**
  - **GGUF LLM (\`dev.ffmpegkit-maintained:llama-android:0.1.1\` — llama.cpp JNI):** Chạy trực tiếp các file \`.gguf\` (\`SmolLM2-360M\`, \`Qwen2.5-0.5B\`, \`Qwen2.5-1.5B\`) ngay trên CPU máy để dịch văn phong game giữ đúng giới tính Nam/Nữ và Chat AI hỏi đáp cốt truyện hoàn toàn ngoại tuyến.
  - **Google ML Kit OCR v2 (Nhật / Trung / Hàn / Anh) + Language ID 17.0.6:** Đọc chữ trên màn hình game và tự động phát hiện ngôn ngữ offline.
  - **Google ML Kit Translate Offline (~30MB/ngôn ngữ):** Lớp dịch siêu tốc không cần LLM lớn, dùng được ngay kể cả khi chưa tải model GGUF.
- **Quản lý AI Model hoàn chỉnh:** Tải trực tiếp về bộ nhớ ứng dụng, hiện tiến trình MB/%, hỗ trợ **Tạm dừng, Tiếp tục (HTTP Range), Hủy, Xóa, Nạp file \`.gguf\` từ máy, kiểm tra Magic Byte GGUF + RAM + bộ nhớ trống**, chọn model mặc định và tự nhận diện lại khi mở app.
- **Quản lý Hồ sơ riêng từng Game:** Mỗi game lưu riêng Nhân vật (Nam/Nữ/xưng hô), Từ điển thuật ngữ, Ngữ cảnh, Khung dịch nổi và Lịch sử dịch (xuất \`.txt\`).

## Cách biên dịch APK trên GitHub Actions (xuất cả Debug & Release)
1. Đẩy toàn bộ thư mục này lên repository GitHub của bạn.
2. Vào tab **Actions** -> chọn workflow **Build Android 15 APK** -> bấm **Run workflow**.
3. Sau ~2–3 phút, tải artifact **VietGameLens-Debug-APK** (hoặc **VietGameLens-Release-APK**) về điện thoại Honor X50 và cài đặt.
   *(Nếu muốn tự động ký bản Release, thêm 4 GitHub Secrets: \`ANDROID_KEYSTORE_BASE64\`, \`ANDROID_KEYSTORE_PASSWORD\`, \`ANDROID_KEY_ALIAS\`, \`ANDROID_KEY_PASSWORD\`.)*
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

  'gradle.properties': `org.gradle.jvmargs=-Xmx2560m -Dfile.encoding=UTF-8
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

  'app/proguard-rules.pro': `-keep class com.google.mlkit.** { *; }
-keep class dev.ffmpegkit.llama.** { *; }
-dontwarn dev.ffmpegkit.llama.**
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
        versionCode = 2
        versionName = "2.0.0-offline"

        ndk {
            abiFilters += listOf("arm64-v8a")
        }
    }

    signingConfigs {
        create("release") {
            val ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (!ksPath.isNullOrBlank() && file(ksPath).exists()) {
                storeFile = file(ksPath)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD") ?: ""
                keyAlias = System.getenv("ANDROID_KEY_ALIAS") ?: ""
                keyPassword = System.getenv("ANDROID_KEY_PASSWORD") ?: ""
            }
        }
    }

    buildTypes {
        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            val ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (!ksPath.isNullOrBlank() && file(ksPath).exists()) {
                signingConfig = signingConfigs.getByName("release")
            }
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
    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation(platform("androidx.compose:compose-bom:2024.11.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    // Google ML Kit OCR offline (Latin/Anh, Nhật, Trung, Hàn)
    implementation("com.google.mlkit:text-recognition:16.0.1")
    implementation("com.google.mlkit:text-recognition-japanese:16.0.1")
    implementation("com.google.mlkit:text-recognition-chinese:16.0.1")
    implementation("com.google.mlkit:text-recognition-korean:16.0.1")

    // Tự động nhận diện ngôn ngữ offline
    implementation("com.google.mlkit:language-id:17.0.6")

    // Dịch máy offline ML Kit (~30MB/ngôn ngữ)
    implementation("com.google.mlkit:translate:17.0.3")

    // Runtime llama.cpp JNI chạy GGUF AI Local hoàn toàn offline trên arm64-v8a
    implementation("dev.ffmpegkit-maintained:llama-android:0.1.1")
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
    <!-- Chỉ dùng khi người dùng bấm tải file AI Model GGUF/MLKit về máy; khi dịch chạy 100% offline -->
    <uses-permission android:name="android.permission.INTERNET" />

    <application
        android:allowBackup="true"
        android:icon="@drawable/ic_lens"
        android:label="ViệtGame Lens Offline"
        android:supportsRtl="true"
        android:theme="@android:style/Theme.Material.NoActionBar">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:configChanges="orientation|screenSize|screenLayout|smallestScreenSize|keyboardHidden">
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
    val pronouns: String,
    val notes: String = ""
)

data class GlossaryTerm(
    val original: String,
    val translated: String,
    val category: String = "lore"
)

data class ScriptLogItem(
    val timestamp: Long,
    val speaker: String,
    val gender: String,
    val originalText: String,
    val translatedText: String,
    val engineUsed: String = ""
)

data class TranslationFrame(
    val id: String,
    val label: String, // "Hộp thoại" | "Tên NV" | "Kỹ năng"
    val left: Float,
    val top: Float,
    val right: Float,
    val bottom: Float
)

data class GameProfile(
    val id: String,
    val title: String,
    val genre: String,
    val sourceLang: String, // "auto" | "ja" | "zh" | "ko" | "en"
    val targetLang: String, // "vi"
    val contextNotes: String
)

class GameMemoryStore(context: Context) {
    private val prefs = context.getSharedPreferences("vietgamelens_offline_v2", Context.MODE_PRIVATE)

    // --- Engine & UI Config ---
    var defaultModelId: String
        get() = prefs.getString("default_model_id", "qwen2.5-0.5b-q4") ?: "qwen2.5-0.5b-q4"
        set(value) = prefs.edit().putString("default_model_id", value).apply()

    var preferGgufOverMlKit: Boolean
        get() = prefs.getBoolean("prefer_gguf", true)
        set(value) = prefs.edit().putBoolean("prefer_gguf", value).apply()

    var autoLoopIntervalSec: Int
        get() = prefs.getInt("auto_interval_sec", 3).coerceIn(2, 10)
        set(value) = prefs.edit().putInt("auto_interval_sec", value.coerceIn(2, 10)).apply()

    var subtitleTextSizeSp: Int
        get() = prefs.getInt("subtitle_size_sp", 15).coerceIn(12, 22)
        set(value) = prefs.edit().putInt("subtitle_size_sp", value.coerceIn(12, 22)).apply()

    // --- Game Profiles ---
    var activeProfileId: String
        get() = prefs.getString("active_profile_id", "default_game") ?: "default_game"
        set(value) = prefs.edit().putString("active_profile_id", value).apply()

    fun getProfiles(): List<GameProfile> {
        val raw = prefs.getString("profiles_json", null)
        if (raw.isNullOrBlank()) {
            val initial = GameProfile(
                id = "default_game",
                title = "Game mặc định (Honor X50)",
                genre = "JRPG / Tiên hiệp / Chiến thuật",
                sourceLang = "auto",
                targetLang = "vi",
                contextNotes = "Dịch tự nhiên theo ngữ cảnh game, giữ đúng xưng hô Nam/Nữ."
            )
            saveProfiles(listOf(initial))
            return listOf(initial)
        }
        val arr = JSONArray(raw)
        val out = mutableListOf<GameProfile>()
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            out.add(
                GameProfile(
                    id = o.optString("id", "game-\$i"),
                    title = o.optString("title", "Game chưa đặt tên"),
                    genre = o.optString("genre", "RPG"),
                    sourceLang = o.optString("sourceLang", "auto"),
                    targetLang = o.optString("targetLang", "vi"),
                    contextNotes = o.optString("contextNotes", "")
                )
            )
        }
        return out
    }

    fun getActiveProfile(): GameProfile {
        val list = getProfiles()
        return list.find { it.id == activeProfileId } ?: list.first()
    }

    fun saveProfiles(profiles: List<GameProfile>) {
        val arr = JSONArray()
        profiles.forEach { p ->
            arr.put(JSONObject().apply {
                put("id", p.id)
                put("title", p.title)
                put("genre", p.genre)
                put("sourceLang", p.sourceLang)
                put("targetLang", p.targetLang)
                put("contextNotes", p.contextNotes)
            })
        }
        prefs.edit().putString("profiles_json", arr.toString()).apply()
    }

    fun upsertProfile(profile: GameProfile) {
        val list = getProfiles().toMutableList()
        val idx = list.indexOfFirst { it.id == profile.id }
        if (idx >= 0) list[idx] = profile else list.add(0, profile)
        saveProfiles(list)
    }

    fun deleteProfile(profileId: String) {
        val list = getProfiles().filterNot { it.id == profileId }
        if (list.isEmpty()) return
        saveProfiles(list)
        if (activeProfileId == profileId) {
            activeProfileId = list.first().id
        }
        prefs.edit()
            .remove("chars_\$profileId")
            .remove("glossary_\$profileId")
            .remove("script_\$profileId")
            .remove("frames_\$profileId")
            .apply()
    }

    // --- Per-Profile Frames ---
    fun getFrames(profileId: String = activeProfileId): List<TranslationFrame> {
        val raw = prefs.getString("frames_\$profileId", "[]") ?: "[]"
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

    fun saveFrames(frames: List<TranslationFrame>, profileId: String = activeProfileId) {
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
        prefs.edit().putString("frames_\$profileId", arr.toString()).apply()
    }

    // --- Per-Profile Characters ---
    fun getCharacters(profileId: String = activeProfileId): List<CharacterGenderRecord> {
        val raw = prefs.getString("chars_\$profileId", "[]") ?: "[]"
        val arr = JSONArray(raw)
        val out = mutableListOf<CharacterGenderRecord>()
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            out.add(
                CharacterGenderRecord(
                    nameOriginal = o.optString("nameOriginal"),
                    nameVi = o.optString("nameVi"),
                    gender = o.optString("gender", "unknown"),
                    pronouns = o.optString("pronouns", "Tôi - bạn"),
                    notes = o.optString("notes", "")
                )
            )
        }
        return out
    }

    fun upsertCharacter(record: CharacterGenderRecord, profileId: String = activeProfileId) {
        val list = getCharacters(profileId).toMutableList()
        val idx = list.indexOfFirst { it.nameOriginal.equals(record.nameOriginal, ignoreCase = true) }
        if (idx >= 0) list[idx] = record else list.add(0, record)
        saveCharacters(list, profileId)
    }

    fun deleteCharacter(nameOriginal: String, profileId: String = activeProfileId) {
        saveCharacters(getCharacters(profileId).filterNot { it.nameOriginal.equals(nameOriginal, ignoreCase = true) }, profileId)
    }

    private fun saveCharacters(list: List<CharacterGenderRecord>, profileId: String) {
        val arr = JSONArray()
        list.forEach { c ->
            arr.put(JSONObject().apply {
                put("nameOriginal", c.nameOriginal)
                put("nameVi", c.nameVi)
                put("gender", c.gender)
                put("pronouns", c.pronouns)
                put("notes", c.notes)
            })
        }
        prefs.edit().putString("chars_\$profileId", arr.toString()).apply()
    }

    // --- Per-Profile Glossary ---
    fun getGlossary(profileId: String = activeProfileId): List<GlossaryTerm> {
        val raw = prefs.getString("glossary_\$profileId", "[]") ?: "[]"
        val arr = JSONArray(raw)
        val out = mutableListOf<GlossaryTerm>()
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            out.add(
                GlossaryTerm(
                    original = o.optString("original"),
                    translated = o.optString("translated"),
                    category = o.optString("category", "lore")
                )
            )
        }
        return out
    }

    fun upsertGlossary(term: GlossaryTerm, profileId: String = activeProfileId) {
        val list = getGlossary(profileId).toMutableList()
        val idx = list.indexOfFirst { it.original.equals(term.original, ignoreCase = true) }
        if (idx >= 0) list[idx] = term else list.add(0, term)
        saveGlossary(list, profileId)
    }

    fun deleteGlossary(original: String, profileId: String = activeProfileId) {
        saveGlossary(getGlossary(profileId).filterNot { it.original.equals(original, ignoreCase = true) }, profileId)
    }

    private fun saveGlossary(list: List<GlossaryTerm>, profileId: String) {
        val arr = JSONArray()
        list.forEach { g ->
            arr.put(JSONObject().apply {
                put("original", g.original)
                put("translated", g.translated)
                put("category", g.category)
            })
        }
        prefs.edit().putString("glossary_\$profileId", arr.toString()).apply()
    }

    // --- Per-Profile Script / Translation History ---
    fun getScriptLogs(profileId: String = activeProfileId): List<ScriptLogItem> {
        val raw = prefs.getString("script_\$profileId", "[]") ?: "[]"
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
                    translatedText = o.optString("translatedText"),
                    engineUsed = o.optString("engineUsed", "")
                )
            )
        }
        return out
    }

    fun appendScript(item: ScriptLogItem, profileId: String = activeProfileId) {
        val list = getScriptLogs(profileId).toMutableList()
        list.add(0, item)
        val trimmed = list.take(300)
        val arr = JSONArray()
        trimmed.forEach { s ->
            arr.put(JSONObject().apply {
                put("timestamp", s.timestamp)
                put("speaker", s.speaker)
                put("gender", s.gender)
                put("originalText", s.originalText)
                put("translatedText", s.translatedText)
                put("engineUsed", s.engineUsed)
            })
        }
        prefs.edit().putString("script_\$profileId", arr.toString()).apply()
    }

    fun clearScriptLogs(profileId: String = activeProfileId) {
        prefs.edit().remove("script_\$profileId").apply()
    }

    fun exportScriptAsText(profileId: String = activeProfileId): String {
        val profile = getProfiles().find { it.id == profileId }
        val logs = getScriptLogs(profileId).reversed()
        val sb = StringBuilder()
        sb.append("=== KỊCH BẢN GAME: \${profile?.title ?: "ViệtGame Lens"} ===\\n\\n")
        logs.forEachIndexed { i, item ->
            sb.append("#\${i + 1} [\${item.speaker} | \${item.gender}]\\n")
            sb.append("Gốc: \${item.originalText}\\n")
            sb.append("Dịch: \${item.translatedText}\\n\\n")
        }
        return sb.toString()
    }
}
`,

  'app/src/main/java/com/vietgamelens/honorx50/ai/ModelCatalog.kt': `package com.vietgamelens.honorx50.ai

data class LocalGgufModelSpec(
    val id: String,
    val name: String,
    val fileName: String,
    val downloadUrl: String,
    val sizeBytes: Long,
    val minRamMb: Int,
    val description: String,
    val recommended: Boolean = false
)

data class MlKitLangPackSpec(
    val langCode: String,
    val label: String,
    val approxSizeMb: Int
)

object ModelCatalog {
    /**
     * Chỉ liệt kê model GGUF chạy thật 100% với runtime llama-android (llama.cpp arm64-v8a)
     * kèm URL tải trực tiếp công khai từ HuggingFace (không cần đăng nhập / không API key).
     */
    val ggufModels: List<LocalGgufModelSpec> = listOf(
        LocalGgufModelSpec(
            id = "qwen2.5-0.5b-q4",
            name = "Qwen 2.5 0.5B Instruct (Q4_K_M)",
            fileName = "qwen2.5-0.5b-instruct-q4_k_m.gguf",
            downloadUrl = "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct-GGUF/resolve/main/qwen2.5-0.5b-instruct-q4_k_m.gguf",
            sizeBytes = 491_400_032L,
            minRamMb = 4000,
            description = "Cân bằng nhất cho Honor X50: nhẹ (~469 MB), hỗ trợ Nhật/Trung/Hàn/Anh -> tiếng Việt, giữ xưng hô Nam/Nữ & Chat AI offline.",
            recommended = true
        ),
        LocalGgufModelSpec(
            id = "smollm2-360m-q4",
            name = "SmolLM2 360M Instruct (Q4_K_M)",
            fileName = "SmolLM2-360M-Instruct-Q4_K_M.gguf",
            downloadUrl = "https://huggingface.co/bartowski/SmolLM2-360M-Instruct-GGUF/resolve/main/SmolLM2-360M-Instruct-Q4_K_M.gguf",
            sizeBytes = 270_590_880L,
            minRamMb = 3000,
            description = "Siêu nhẹ (~258 MB): tải cực nhanh, tiết kiệm pin tối đa cho máy RAM thấp, phù hợp game tiếng Anh và câu thoại ngắn."
        ),
        LocalGgufModelSpec(
            id = "qwen2.5-1.5b-q4",
            name = "Qwen 2.5 1.5B Instruct (Q4_K_M)",
            fileName = "qwen2.5-1.5b-instruct-q4_k_m.gguf",
            sizeBytes = 1_117_320_736L,
            minRamMb = 7000,
            description = "Chất lượng cao (~1.04 GB): dành cho Honor X50 RAM 8–12GB, dịch kiếm hiệp/JRPG tự nhiên và trả lời Chat AI sâu sắc hơn."
        )
    )

    val mlKitPacks: List<MlKitLangPackSpec> = listOf(
        MlKitLangPackSpec("vi", "Tiếng Việt (Bắt buộc cho dịch ML Kit)", 30),
        MlKitLangPackSpec("en", "Tiếng Anh (English)", 30),
        MlKitLangPackSpec("ja", "Tiếng Nhật (Japanese)", 32),
        MlKitLangPackSpec("zh", "Tiếng Trung (Chinese)", 32),
        MlKitLangPackSpec("ko", "Tiếng Hàn (Korean)", 30)
    )
}
`,

  'app/src/main/java/com/vietgamelens/honorx50/ai/LocalModelManager.kt': `package com.vietgamelens.honorx50.ai

import android.app.ActivityManager
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.StatFs
import android.provider.OpenableColumns
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.common.model.RemoteModelManager
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.TranslateRemoteModel
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.suspendCancellableCoroutine
import java.io.File
import java.io.FileInputStream
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.URL
import kotlin.coroutines.resume

enum class DownloadStatus {
    NOT_INSTALLED,
    DOWNLOADING,
    PAUSED,
    INSTALLED,
    ERROR
}

data class ModelInstallState(
    val id: String,
    val status: DownloadStatus,
    val downloadedBytes: Long,
    val totalBytes: Long,
    val filePath: String? = null,
    val errorMessage: String? = null,
    val isCustomImported: Boolean = false
)

data class DeviceHardwareInfo(
    val totalRamMb: Long,
    val availRamMb: Long,
    val freeStorageMb: Long,
    val isArm64: Boolean
)

class LocalModelManager private constructor(private val appContext: Context) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val modelsDir: File = (appContext.getExternalFilesDir("models") ?: File(appContext.filesDir, "models")).apply {
        mkdirs()
    }

    private val _ggufStates = MutableStateFlow<Map<String, ModelInstallState>>(emptyMap())
    val ggufStates: StateFlow<Map<String, ModelInstallState>> = _ggufStates.asStateFlow()

    private val _mlKitInstalled = MutableStateFlow<Set<String>>(emptySet())
    val mlKitInstalled: StateFlow<Set<String>> = _mlKitInstalled.asStateFlow()

    private val _mlKitBusyLang = MutableStateFlow<String?>(null)
    val mlKitBusyLang: StateFlow<String?> = _mlKitBusyLang.asStateFlow()

    private val activeJobs = mutableMapOf<String, Job>()
    private val pauseFlags = mutableSetOf<String>()

    init {
        refreshAllStates()
    }

    fun getHardwareInfo(): DeviceHardwareInfo {
        val am = appContext.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val mi = ActivityManager.MemoryInfo()
        am.getMemoryInfo(mi)
        val stat = StatFs(modelsDir.absolutePath)
        val freeMb = (stat.availableBytes / (1024L * 1024L))
        return DeviceHardwareInfo(
            totalRamMb = mi.totalMem / (1024L * 1024L),
            availRamMb = mi.availMem / (1024L * 1024L),
            freeStorageMb = freeMb,
            isArm64 = Build.SUPPORTED_ABIS.any { it.contains("arm64-v8a") }
        )
    }

    fun refreshAllStates() {
        val next = mutableMapOf<String, ModelInstallState>()
        for (spec in ModelCatalog.ggufModels) {
            val finalFile = File(modelsDir, spec.fileName)
            val partFile = File(modelsDir, "\${spec.fileName}.part")
            val active = activeJobs[spec.id]?.isActive == true
            next[spec.id] = when {
                active -> _ggufStates.value[spec.id] ?: ModelInstallState(spec.id, DownloadStatus.DOWNLOADING, partFile.length(), spec.sizeBytes)
                finalFile.exists() && isValidGgufFile(finalFile) -> ModelInstallState(
                    id = spec.id,
                    status = DownloadStatus.INSTALLED,
                    downloadedBytes = finalFile.length(),
                    totalBytes = finalFile.length(),
                    filePath = finalFile.absolutePath
                )
                partFile.exists() && partFile.length() > 0 -> ModelInstallState(
                    id = spec.id,
                    status = DownloadStatus.PAUSED,
                    downloadedBytes = partFile.length(),
                    totalBytes = spec.sizeBytes
                )
                else -> ModelInstallState(spec.id, DownloadStatus.NOT_INSTALLED, 0L, spec.sizeBytes)
            }
        }

        // Nhận diện thêm các file .gguf người dùng tự nạp vào thư mục models
        modelsDir.listFiles()?.filter { it.extension.equals("gguf", ignoreCase = true) }?.forEach { file ->
            if (ModelCatalog.ggufModels.none { it.fileName == file.name } && isValidGgufFile(file)) {
                val customId = "custom:\${file.name}"
                next[customId] = ModelInstallState(
                    id = customId,
                    status = DownloadStatus.INSTALLED,
                    downloadedBytes = file.length(),
                    totalBytes = file.length(),
                    filePath = file.absolutePath,
                    isCustomImported = true
                )
            }
        }

        _ggufStates.value = next
        refreshMlKitPacks()
    }

    fun refreshMlKitPacks() {
        val mgr = RemoteModelManager.getInstance()
        mgr.getDownloadedModels(TranslateRemoteModel::class.java)
            .addOnSuccessListener { models ->
                _mlKitInstalled.value = models.map { it.language }.toSet()
            }
    }

    fun isValidGgufFile(file: File): Boolean {
        if (!file.exists() || file.length() < 10_000_000L) return false
        return try {
            FileInputStream(file).use { fis ->
                val magic = ByteArray(4)
                if (fis.read(magic) < 4) return false
                magic[0] == 'G'.code.toByte() &&
                    magic[1] == 'G'.code.toByte() &&
                    magic[2] == 'U'.code.toByte() &&
                    magic[3] == 'F'.code.toByte()
            }
        } catch (_: Throwable) {
            false
        }
    }

    fun checkCompatibilityForDownload(spec: LocalGgufModelSpec): String? {
        val hw = getHardwareInfo()
        if (!hw.isArm64) {
            return "Thiết bị không hỗ trợ kiến trúc arm64-v8a để chạy runtime GGUF."
        }
        val needMb = (spec.sizeBytes / (1024L * 1024L)) + 300L
        if (hw.freeStorageMb < needMb) {
            return "Không đủ dung lượng trống (cần tối thiểu \${needMb}MB, máy còn \${hw.freeStorageMb}MB)."
        }
        if (hw.totalRamMb < spec.minRamMb) {
            return "RAM máy (\${hw.totalRamMb}MB) thấp hơn khuyến nghị (\${spec.minRamMb}MB) cho model này, có thể bị giật hoặc thiếu RAM."
        }
        return null
    }

    fun getInstalledModelPath(modelId: String): String? {
        val state = _ggufStates.value[modelId]
        if (state?.status == DownloadStatus.INSTALLED && !state.filePath.isNullOrBlank()) {
            val f = File(state.filePath)
            if (isValidGgufFile(f)) return f.absolutePath
        }
        // Nếu model mặc định chưa cài, thử tìm bất kỳ model GGUF hợp lệ nào đã tải trên máy
        val fallback = _ggufStates.value.values.firstOrNull {
            it.status == DownloadStatus.INSTALLED && !it.filePath.isNullOrBlank() && isValidGgufFile(File(it.filePath))
        }
        return fallback?.filePath
    }

    fun startOrResumeDownload(spec: LocalGgufModelSpec) {
        if (activeJobs[spec.id]?.isActive == true) return
        val hw = getHardwareInfo()
        val needMb = (spec.sizeBytes / (1024L * 1024L)) + 150L
        if (hw.freeStorageMb < needMb) {
            updateState(
                ModelInstallState(
                    id = spec.id,
                    status = DownloadStatus.ERROR,
                    downloadedBytes = 0L,
                    totalBytes = spec.sizeBytes,
                    errorMessage = "Thiếu bộ nhớ trống: cần \${needMb}MB, máy chỉ còn \${hw.freeStorageMb}MB."
                )
            )
            return
        }

        pauseFlags.remove(spec.id)
        val job = scope.launch {
            val partFile = File(modelsDir, "\${spec.fileName}.part")
            val finalFile = File(modelsDir, spec.fileName)
            var existingBytes = if (partFile.exists()) partFile.length() else 0L

            updateState(ModelInstallState(spec.id, DownloadStatus.DOWNLOADING, existingBytes, spec.sizeBytes))

            var conn: HttpURLConnection? = null
            try {
                conn = openRedirectConnection(spec.downloadUrl, existingBytes)
                val code = conn.responseCode
                val isResume = (code == HttpURLConnection.HTTP_PARTIAL)
                if (!isResume && code != HttpURLConnection.HTTP_OK) {
                    throw IllegalStateException("Máy chủ trả về mã HTTP \$code")
                }
                if (!isResume) {
                    existingBytes = 0L
                    if (partFile.exists()) partFile.delete()
                }

                val contentLen = conn.contentLengthLong
                val total = if (contentLen > 0) existingBytes + contentLen else spec.sizeBytes

                conn.inputStream.use { input ->
                    RandomAccessFile(partFile, "rw").use { raf ->
                        raf.seek(existingBytes)
                        val buf = ByteArray(64 * 1024)
                        var current = existingBytes
                        var lastUiTime = 0L
                        while (isActive) {
                            if (pauseFlags.contains(spec.id)) {
                                updateState(ModelInstallState(spec.id, DownloadStatus.PAUSED, current, total))
                                return@launch
                            }
                            val read = input.read(buf)
                            if (read == -1) break
                            raf.write(buf, 0, read)
                            current += read
                            val now = System.currentTimeMillis()
                            if (now - lastUiTime > 250L) {
                                lastUiTime = now
                                updateState(ModelInstallState(spec.id, DownloadStatus.DOWNLOADING, current, total))
                            }
                        }
                    }
                }

                if (pauseFlags.contains(spec.id)) {
                    updateState(ModelInstallState(spec.id, DownloadStatus.PAUSED, partFile.length(), total))
                    return@launch
                }

                if (!isValidGgufFile(partFile)) {
                    partFile.delete()
                    throw IllegalStateException("Tệp tải về không phải định dạng GGUF hợp lệ hoặc bị hỏng.")
                }

                if (finalFile.exists()) finalFile.delete()
                if (!partFile.renameTo(finalFile)) {
                    partFile.copyTo(finalFile, overwrite = true)
                    partFile.delete()
                }

                updateState(
                    ModelInstallState(
                        id = spec.id,
                        status = DownloadStatus.INSTALLED,
                        downloadedBytes = finalFile.length(),
                        totalBytes = finalFile.length(),
                        filePath = finalFile.absolutePath
                    )
                )
            } catch (ce: CancellationException) {
                throw ce
            } catch (e: Throwable) {
                val msg = e.message ?: "Lỗi kết nối khi tải model."
                updateState(
                    ModelInstallState(
                        id = spec.id,
                        status = if (partFile.exists() && partFile.length() > 0) DownloadStatus.PAUSED else DownloadStatus.ERROR,
                        downloadedBytes = if (partFile.exists()) partFile.length() else 0L,
                        totalBytes = spec.sizeBytes,
                        errorMessage = msg
                    )
                )
            } finally {
                conn?.disconnect()
                activeJobs.remove(spec.id)
            }
        }
        activeJobs[spec.id] = job
    }

    fun pauseDownload(modelId: String) {
        pauseFlags.add(modelId)
    }

    fun cancelDownload(modelId: String) {
        pauseFlags.remove(modelId)
        activeJobs[modelId]?.cancel()
        activeJobs.remove(modelId)
        val spec = ModelCatalog.ggufModels.find { it.id == modelId }
        if (spec != null) {
            File(modelsDir, "\${spec.fileName}.part").delete()
        }
        refreshAllStates()
    }

    fun deleteModel(modelId: String) {
        cancelDownload(modelId)
        val state = _ggufStates.value[modelId]
        state?.filePath?.let { File(it).delete() }
        val spec = ModelCatalog.ggufModels.find { it.id == modelId }
        if (spec != null) {
            File(modelsDir, spec.fileName).delete()
            File(modelsDir, "\${spec.fileName}.part").delete()
        }
        refreshAllStates()
    }

    suspend fun importCustomGguf(uri: Uri): Result<String> = withContext(Dispatchers.IO) {
        try {
            var fileName = "custom_model.gguf"
            appContext.contentResolver.query(uri, null, null, null, null)?.use { c ->
                val idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0 && c.moveToFirst()) {
                    fileName = c.getString(idx) ?: fileName
                }
            }
            if (!fileName.endsWith(".gguf", ignoreCase = true)) {
                return@withContext Result.failure(IllegalArgumentException("Chỉ hỗ trợ file định dạng .gguf tương thích llama.cpp."))
            }
            val dest = File(modelsDir, fileName)
            appContext.contentResolver.openInputStream(uri)?.use { input ->
                dest.outputStream().use { out -> input.copyTo(out) }
            } ?: return@withContext Result.failure(IllegalStateException("Không thể đọc tệp từ bộ nhớ máy."))

            if (!isValidGgufFile(dest)) {
                dest.delete()
                return@withContext Result.failure(IllegalArgumentException("Tệp không có header GGUF hợp lệ hoặc quá nhỏ."))
            }
            refreshAllStates()
            Result.success("custom:\${dest.name}")
        } catch (e: Throwable) {
            Result.failure(e)
        }
    }

    suspend fun downloadMlKitPack(langCode: String): Result<Unit> = suspendCancellableCoroutine { cont ->
        _mlKitBusyLang.value = langCode
        val model = TranslateRemoteModel.Builder(mapToMlKitCode(langCode)).build()
        val conditions = DownloadConditions.Builder().build()
        RemoteModelManager.getInstance().download(model, conditions)
            .addOnSuccessListener {
                _mlKitBusyLang.value = null
                refreshMlKitPacks()
                if (cont.isActive) cont.resume(Result.success(Unit))
            }
            .addOnFailureListener { e ->
                _mlKitBusyLang.value = null
                if (cont.isActive) cont.resume(Result.failure(e))
            }
    }

    fun deleteMlKitPack(langCode: String) {
        val model = TranslateRemoteModel.Builder(mapToMlKitCode(langCode)).build()
        RemoteModelManager.getInstance().deleteDownloadedModel(model)
            .addOnSuccessListener { refreshMlKitPacks() }
    }

    private fun mapToMlKitCode(code: String): String = when (code) {
        "ja" -> TranslateLanguage.JAPANESE
        "zh" -> TranslateLanguage.CHINESE
        "ko" -> TranslateLanguage.KOREAN
        "en" -> TranslateLanguage.ENGLISH
        else -> TranslateLanguage.VIETNAMESE
    }

    private fun openRedirectConnection(urlStr: String, rangeStart: Long): HttpURLConnection {
        var currentUrl = urlStr
        var hops = 0
        while (hops < 6) {
            val url = URL(currentUrl)
            val conn = (url.openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = 20_000
                readTimeout = 30_000
                setRequestProperty("User-Agent", "VietGameLens-Android/2.0")
                if (rangeStart > 0) {
                    setRequestProperty("Range", "bytes=\$rangeStart-")
                }
            }
            val code = conn.responseCode
            if (code == HttpURLConnection.HTTP_MOVED_TEMP ||
                code == HttpURLConnection.HTTP_MOVED_PERM ||
                code == HttpURLConnection.HTTP_SEE_OTHER ||
                code == 307 || code == 308
            ) {
                val loc = conn.getHeaderField("Location")
                conn.disconnect()
                if (loc.isNullOrBlank()) throw IllegalStateException("Chuyển hướng tải bị rỗng.")
                currentUrl = URL(url, loc).toString()
                hops++
            } else {
                return conn
            }
        }
        throw IllegalStateException("Quá nhiều lần chuyển hướng khi tải model.")
    }

    private fun updateState(state: ModelInstallState) {
        _ggufStates.value = _ggufStates.value.toMutableMap().apply { put(state.id, state) }
    }

    companion object {
        @Volatile
        private var INSTANCE: LocalModelManager? = null

        fun getInstance(context: Context): LocalModelManager {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: LocalModelManager(context.applicationContext).also { INSTANCE = it }
            }
        }
    }
}
`,

  'app/src/main/java/com/vietgamelens/honorx50/ai/LocalTranslatorEngine.kt': `package com.vietgamelens.honorx50.ai

import android.content.Context
import android.graphics.Bitmap
import com.google.mlkit.common.model.RemoteModelManager
import com.google.mlkit.nl.languageid.LanguageIdentification
import com.google.mlkit.nl.translate.TranslateLanguage
import com.google.mlkit.nl.translate.TranslateRemoteModel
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
import com.vietgamelens.honorx50.data.GameProfile
import com.vietgamelens.honorx50.data.GlossaryTerm
import com.vietgamelens.honorx50.data.ScriptLogItem
import com.vietgamelens.honorx50.data.TranslationFrame
import dev.ffmpegkit.llama.Llama
import dev.ffmpegkit.llama.LlamaConfig
import dev.ffmpegkit.llama.LlamaModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

data class TranslationOutput(
    val speaker: String,
    val originalText: String,
    val translatedText: String,
    val detectedGender: String,
    val detectedLang: String,
    val engineUsed: String,
    val needsGenderQuestion: Boolean
)

class LocalTranslatorEngine private constructor(
    private val context: Context
) {
    private val store = GameMemoryStore(context.applicationContext)
    private val modelManager = LocalModelManager.getInstance(context.applicationContext)
    private val llamaMutex = Mutex()
    private var loadedModel: LlamaModel? = null
    private var loadedPath: String = ""

    private suspend fun ensureGgufLoaded(path: String): Pair<LlamaModel?, String?> = llamaMutex.withLock {
        if (loadedModel != null && loadedPath == path && loadedModel!!.isLoaded) {
            return@withLock loadedModel to null
        }
        val hw = modelManager.getHardwareInfo()
        if (!hw.isArm64) {
            return@withLock null to "Máy không hỗ trợ arm64-v8a để chạy AI Local GGUF."
        }
        val file = File(path)
        if (!modelManager.isValidGgufFile(file)) {
            return@withLock null to "File model GGUF bị thiếu hoặc không hợp lệ."
        }
        if (hw.availRamMb < 950L) {
            return@withLock null to "RAM trống hiện tại quá thấp (\${hw.availRamMb}MB). Hãy đóng bớt ứng dụng hoặc chuyển sang SmolLM2 / ML Kit."
        }
        releaseModelLocked()
        return@withLock try {
            val threads = Runtime.getRuntime().availableProcessors().coerceIn(2, 4)
            val model = Llama.loadModel(
                modelPath = path,
                config = LlamaConfig(
                    contextSize = 1536,
                    threads = threads,
                    gpuLayers = 0,
                    temperature = 0.25f,
                    topP = 0.9f
                )
            )
            loadedModel = model
            loadedPath = path
            model to null
        } catch (e: Throwable) {
            loadedModel = null
            loadedPath = ""
            null to "Không thể nạp model GGUF vào RAM: \${e.message ?: "Thiếu bộ nhớ"}"
        }
    }

    private fun releaseModelLocked() {
        loadedModel?.let {
            runCatching { Llama.releaseModel(it) }
        }
        loadedModel = null
        loadedPath = ""
    }

    suspend fun releaseResources() = llamaMutex.withLock {
        releaseModelLocked()
    }

    /**
     * Đọc & dịch màn hình 100% OFFLINE:
     * - Nếu có khung dịch đã tạo: chỉ OCR & dịch trong đúng các khung đó.
     * - Nếu không có khung: tự quét vùng thoại dưới hoặc toàn màn hình.
     * - Tự động nhận diện ngôn ngữ nếu profile chọn "auto".
     * - Dùng GGUF AI Local (nếu đã tải & chọn) hoặc fallback ML Kit Offline.
     */
    suspend fun recognizeAndTranslateFrames(
        fullBitmap: Bitmap,
        frames: List<TranslationFrame>
    ): TranslationOutput = withContext(Dispatchers.Default) {
        val profile = store.getActiveProfile()
        val characters = store.getCharacters(profile.id)
        val glossary = store.getGlossary(profile.id)

        var explicitSpeaker = ""
        val dialogueBlocks = mutableListOf<Pair<String, String>>()

        if (frames.isNotEmpty()) {
            for (frame in frames) {
                val cropped = cropNormalized(fullBitmap, frame.left, frame.top, frame.right, frame.bottom)
                val ocr = runSmartOcr(cropped, profile.sourceLang).trim()
                cropped.recycle()
                if (ocr.isBlank()) continue
                if (frame.label == "Tên NV") {
                    explicitSpeaker = ocr.replace("\\n", " ").trim()
                } else {
                    dialogueBlocks.add(frame.label to ocr)
                }
            }
        } else {
            val autoDialogue = cropNormalized(fullBitmap, 0.04f, 0.58f, 0.96f, 0.96f)
            var ocr = runSmartOcr(autoDialogue, profile.sourceLang).trim()
            autoDialogue.recycle()
            if (ocr.length < 3) {
                ocr = runSmartOcr(fullBitmap, profile.sourceLang).trim()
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
                    "Chưa đọc được chữ bên trong khung. Hãy kéo khung phủ kín vùng chữ rồi bấm Dịch."
                else
                    "Chưa thấy chữ trên màn hình. Bạn có thể bấm + Khung để đặt khung trực tiếp lên hộp thoại.",
                detectedGender = "unknown",
                detectedLang = profile.sourceLang,
                engineUsed = "OCR Offline",
                needsGenderQuestion = false
            )
        }

        val combinedRaw = dialogueBlocks.joinToString("\\n") { (lbl, txt) ->
            if (frames.size > 1) "[\$lbl] \$txt" else txt
        }

        val (parsedSpeaker, _) = parseSpeaker(combinedRaw)
        val finalSpeaker = explicitSpeaker.ifBlank { parsedSpeaker }
        val known = if (finalSpeaker.isNotBlank()) {
            characters.find { it.nameOriginal.equals(finalSpeaker, ignoreCase = true) || it.nameVi.equals(finalSpeaker, ignoreCase = true) }
        } else null

        val gender = known?.gender ?: "unknown"
        val needsGenderQuestion = finalSpeaker.isNotBlank() && known == null
        val detectedLang = if (profile.sourceLang == "auto") identifyLanguageOffline(combinedRaw) else profile.sourceLang

        val ggufPath = if (store.preferGgufOverMlKit) modelManager.getInstalledModelPath(store.defaultModelId) else null
        var usedEngineLabel = "ML Kit Offline"
        var loadWarning: String? = null

        val translatedParts = mutableListOf<String>()
        if (ggufPath != null) {
            val (model, err) = ensureGgufLoaded(ggufPath)
            if (model != null) {
                usedEngineLabel = "AI Local GGUF (\${File(ggufPath).nameWithoutExtension.take(18)})"
                for ((lbl, rawText) in dialogueBlocks) {
                    val (_, cleanBody) = parseSpeaker(rawText)
                    val out = translateWithGguf(model, profile, finalSpeaker, known, glossary, cleanBody)
                    val refined = applyGenderAndGlossary(out, known, glossary)
                    translatedParts.add(if (frames.size > 1) "[\$lbl] \$refined" else refined)
                }
            } else {
                loadWarning = err
            }
        }

        if (translatedParts.isEmpty()) {
            val hasMlKitPack = isMlKitPairInstalledOffline(detectedLang, profile.targetLang)
            if (!hasMlKitPack) {
                val langLabel = when (detectedLang) {
                    "ja" -> "Tiếng Nhật"
                    "zh" -> "Tiếng Trung"
                    "ko" -> "Tiếng Hàn"
                    else -> "Tiếng Anh"
                }
                val notice = loadWarning
                    ?: "Chưa tải AI Model GGUF hoặc gói offline [\$langLabel -> Tiếng Việt]. Hãy mở app -> tab AI Model để tải 1 lần về máy."
                return@withContext TranslationOutput(
                    speaker = finalSpeaker,
                    originalText = combinedRaw,
                    translatedText = "[\$notice]\\n\\nChữ OCR đọc được:\\n\$combinedRaw",
                    detectedGender = gender,
                    detectedLang = detectedLang,
                    engineUsed = "OCR Offline (Chờ tải Model)",
                    needsGenderQuestion = needsGenderQuestion
                )
            }

            usedEngineLabel = if (loadWarning != null) "ML Kit Offline (GGUF lỗi RAM)" else "ML Kit Offline"
            for ((lbl, rawText) in dialogueBlocks) {
                val (_, cleanBody) = parseSpeaker(rawText)
                val mlOut = translateWithMlKitOffline(cleanBody, detectedLang, profile.targetLang)
                val refined = applyGenderAndGlossary(mlOut, known, glossary)
                translatedParts.add(if (frames.size > 1) "[\$lbl] \$refined" else refined)
            }
        }

        val joinedTranslation = translatedParts.joinToString("\\n")
        val finalDisplay = if (known != null) {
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
                translatedText = finalDisplay,
                engineUsed = usedEngineLabel
            ),
            profile.id
        )

        TranslationOutput(
            speaker = finalSpeaker,
            originalText = combinedRaw,
            translatedText = finalDisplay,
            detectedGender = gender,
            detectedLang = detectedLang,
            engineUsed = usedEngineLabel,
            needsGenderQuestion = needsGenderQuestion
        )
    }

    suspend fun answerChatLocally(question: String, latestContext: String): String = withContext(Dispatchers.Default) {
        val profile = store.getActiveProfile()
        val ggufPath = modelManager.getInstalledModelPath(store.defaultModelId)
            ?: return@withContext "Chưa có AI Model GGUF nào được tải trên máy. Hãy vào tab 'AI Model' để tải Qwen 2.5 0.5B (~469MB) hoặc SmolLM2 (~258MB) về dùng Chat AI hoàn toàn offline."

        val (model, err) = ensureGgufLoaded(ggufPath)
        if (model == null) {
            return@withContext err ?: "Không thể nạp AI Model GGUF vào bộ nhớ."
        }

        val chars = store.getCharacters(profile.id)
            .take(12)
            .joinToString("; ") { "\${it.nameVi}(\${it.nameOriginal}, \${it.gender}, \${it.pronouns})" }
        val terms = store.getGlossary(profile.id)
            .take(12)
            .joinToString(", ") { "\${it.original}=\${it.translated}" }
        val recentLines = store.getScriptLogs(profile.id)
            .take(4)
            .joinToString("\\n") { "[\${it.speaker}] \${it.translatedText}" }

        val sysPrompt = """
            Bạn là trợ lý dịch game tiếng Việt chạy hoàn toàn offline trên điện thoại.
            Game hiện tại: \${profile.title} (\${profile.genre}). Bối cảnh: \${profile.contextNotes}.
            Nhân vật đã nhớ: \${chars.ifBlank { "Chưa có" }}.
            Từ điển riêng: \${terms.ifBlank { "Chưa có" }}.
            Trả lời ngắn gọn, rõ ràng bằng tiếng Việt.
        """.trimIndent()

        val userPrompt = """
            Thoại gần đây:
            \${recentLines.ifBlank { latestContext.ifBlank { "Chưa có thoại gần đây." } }}

            Câu hỏi người chơi: \$question
        """.trimIndent()

        return@withContext try {
            llamaMutex.withLock {
                val res = Llama.complete(
                    model = model,
                    prompt = userPrompt,
                    systemPrompt = sysPrompt,
                    maxTokens = 260
                )
                res.text.trim().ifBlank { "AI Local chưa tạo được phản hồi cho câu hỏi này." }
            }
        } catch (e: Throwable) {
            "Lỗi suy luận AI Local: \${e.message ?: "Không xác định"}"
        }
    }

    private suspend fun translateWithGguf(
        model: LlamaModel,
        profile: GameProfile,
        speaker: String,
        known: CharacterGenderRecord?,
        glossary: List<GlossaryTerm>,
        text: String
    ): String {
        val genderRule = if (known != null && known.gender != "unknown") {
            "Người nói '\$speaker' là \${if (known.gender == "female") "Nữ" else "Nam"}, bắt buộc xưng hô: \${known.pronouns}."
        } else if (speaker.isNotBlank()) {
            "Người nói: \$speaker."
        } else ""

        val termsHint = glossary.take(8).joinToString(", ") { "\${it.original} -> \${it.translated}" }
        val sys = "Bạn là bộ dịch game sang tiếng Việt tự nhiên (\${profile.title}, \${profile.genre}). Chỉ trả về ĐÚNG câu tiếng Việt đã dịch, không giải thích dài dòng."
        val prompt = """
            \${if (genderRule.isNotBlank()) "\$genderRule\\n" else ""}\${if (termsHint.isNotBlank()) "Thuật ngữ: \$termsHint\\n" else ""}Dịch sang tiếng Việt:
            \$text
        """.trimIndent()

        return try {
            llamaMutex.withLock {
                val res = Llama.complete(model = model, prompt = prompt, systemPrompt = sys, maxTokens = 200)
                res.text.trim().ifBlank { text }
            }
        } catch (_: Throwable) {
            text
        }
    }

    private fun applyGenderAndGlossary(
        translated: String,
        known: CharacterGenderRecord?,
        glossary: List<GlossaryTerm>
    ): String {
        var out = translated
        for (term in glossary) {
            if (term.original.isNotBlank() && term.translated.isNotBlank()) {
                out = out.replace(term.original, term.translated, ignoreCase = true)
            }
        }
        if (known != null) {
            if (known.gender == "female") {
                out = out.replace(Regex("\\\\b(anh ấy|hắn ta|hắn|cậu ấy)\\\\b", RegexOption.IGNORE_CASE), "cô ấy")
            } else if (known.gender == "male") {
                out = out.replace(Regex("\\\\b(cô ấy|nàng ta|nàng|chị ấy)\\\\b", RegexOption.IGNORE_CASE), "anh ấy")
            }
        }
        return out
    }

    private suspend fun runSmartOcr(bitmap: Bitmap, sourceHint: String): String {
        if (sourceHint != "auto") {
            return runOcrForLang(bitmap, sourceHint)
        }
        // Chế độ Tự nhận diện: thử bộ Latin trước, nếu thấy ít chữ hoặc nhiều ký tự không dấu thử Nhật/Trung/Hàn
        val latin = runOcrForLang(bitmap, "en").trim()
        val jp = runOcrForLang(bitmap, "ja").trim()
        val hasCjk = jp.any { it.code in 0x3040..0x9FFF }
        if (hasCjk) {
            val ko = runOcrForLang(bitmap, "ko").trim()
            val hasHangul = ko.any { it.code in 0xAC00..0xD7AF }
            return if (hasHangul) ko else jp
        }
        if (latin.length >= 2) return latin
        val koFallback = runOcrForLang(bitmap, "ko").trim()
        return if (koFallback.length > latin.length) koFallback else latin
    }

    private suspend fun identifyLanguageOffline(text: String): String = suspendCancellableCoroutine { cont ->
        if (text.any { it.code in 0x3040..0x30FF }) {
            cont.resume("ja"); return@suspendCancellableCoroutine
        }
        if (text.any { it.code in 0xAC00..0xD7AF }) {
            cont.resume("ko"); return@suspendCancellableCoroutine
        }
        if (text.any { it.code in 0x4E00..0x9FFF }) {
            cont.resume("zh"); return@suspendCancellableCoroutine
        }
        val identifier = LanguageIdentification.getClient()
        identifier.identifyLanguage(text)
            .addOnSuccessListener { code ->
                identifier.close()
                val mapped = when (code) {
                    "ja", "zh", "ko", "en" -> code
                    else -> "en"
                }
                if (cont.isActive) cont.resume(mapped)
            }
            .addOnFailureListener {
                identifier.close()
                if (cont.isActive) cont.resume("en")
            }
    }

    private suspend fun isMlKitPairInstalledOffline(src: String, tgt: String): Boolean = suspendCancellableCoroutine { cont ->
        val srcCode = mapToMlKitCode(src)
        val tgtCode = mapToMlKitCode(tgt)
        RemoteModelManager.getInstance().getDownloadedModels(TranslateRemoteModel::class.java)
            .addOnSuccessListener { models ->
                val installed = models.map { it.language }.toSet()
                if (cont.isActive) cont.resume(installed.contains(srcCode) && installed.contains(tgtCode))
            }
            .addOnFailureListener {
                if (cont.isActive) cont.resume(false)
            }
    }

    private suspend fun translateWithMlKitOffline(text: String, src: String, tgt: String): String =
        suspendCancellableCoroutine { cont ->
            val options = TranslatorOptions.Builder()
                .setSourceLanguage(mapToMlKitCode(src))
                .setTargetLanguage(mapToMlKitCode(tgt))
                .build()
            val translator = Translation.getClient(options)
            translator.translate(text)
                .addOnSuccessListener { out ->
                    translator.close()
                    if (cont.isActive) cont.resume(out)
                }
                .addOnFailureListener { e ->
                    translator.close()
                    if (cont.isActive) cont.resumeWithException(e)
                }
        }

    private fun mapToMlKitCode(code: String): String = when (code) {
        "ja" -> TranslateLanguage.JAPANESE
        "zh" -> TranslateLanguage.CHINESE
        "ko" -> TranslateLanguage.KOREAN
        "en" -> TranslateLanguage.ENGLISH
        else -> TranslateLanguage.VIETNAMESE
    }

    private suspend fun runOcrForLang(bitmap: Bitmap, lang: String): String = suspendCancellableCoroutine { cont ->
        val recognizer = when (lang) {
            "ja" -> TextRecognition.getClient(JapaneseTextRecognizerOptions.Builder().build())
            "zh" -> TextRecognition.getClient(ChineseTextRecognizerOptions.Builder().build())
            "ko" -> TextRecognition.getClient(KoreanTextRecognizerOptions.Builder().build())
            else -> TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        }
        val image = InputImage.fromBitmap(bitmap, 0)
        recognizer.process(image)
            .addOnSuccessListener { visionText ->
                recognizer.close()
                if (cont.isActive) cont.resume(visionText.text)
            }
            .addOnFailureListener {
                recognizer.close()
                if (cont.isActive) cont.resume("")
            }
    }

    private fun cropNormalized(src: Bitmap, l: Float, t: Float, r: Float, b: Float): Bitmap {
        val x = (l * src.width).toInt().coerceIn(0, (src.width - 16).coerceAtLeast(0))
        val y = (t * src.height).toInt().coerceIn(0, (src.height - 16).coerceAtLeast(0))
        val w = ((r - l) * src.width).toInt().coerceIn(16, src.width - x)
        val h = ((b - t) * src.height).toInt().coerceIn(16, src.height - y)
        return Bitmap.createBitmap(src, x, y, w, h)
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

    companion object {
        @Volatile
        private var INSTANCE: LocalTranslatorEngine? = null

        fun getInstance(context: Context): LocalTranslatorEngine {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: LocalTranslatorEngine(context.applicationContext).also { INSTANCE = it }
            }
        }
    }
}
`,

  'app/src/main/java/com/vietgamelens/honorx50/service/FloatingOverlayService.kt': `package com.vietgamelens.honorx50.service

import android.app.*
import android.content.ComponentCallbacks2
import android.content.Intent
import android.content.res.Configuration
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

/**
 * Overlay dịch màn hình 100% OFFLINE trên 1 máy (Android 15 / Honor X50):
 * - Bấm 1 chạm nút "Dịch" -> tự ẩn lớp phủ, chụp sạch màn game, OCR + AI Local dịch sang tiếng Việt.
 * - Nút "+ Khung" -> tạo khung di chuyển & co giãn; nút "Khóa" -> bấm xuyên khung khi chơi game.
 * - Hỗ trợ xoay màn hình ngang/dọc game mượt mà (onConfigurationChanged).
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
    private var dockParams: WindowManager.LayoutParams? = null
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
        engine = LocalTranslatorEngine.getInstance(this)
        updateScreenMetrics()
    }

    private fun updateScreenMetrics() {
        val metrics = DisplayMetrics()
        @Suppress("DEPRECATION")
        windowManager.defaultDisplay.getRealMetrics(metrics)
        fullScreenW = metrics.widthPixels.coerceAtLeast(360)
        fullScreenH = metrics.heightPixels.coerceAtLeast(360)
        val minDim = minOf(fullScreenW, fullScreenH).toFloat()
        val scale = minOf(1f, 720f / minDim)
        screenW = (fullScreenW * scale).toInt().coerceAtLeast(360)
        screenH = (fullScreenH * scale).toInt().coerceAtLeast(360)
        screenDpi = metrics.densityDpi
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        updateScreenMetrics()
        mediaProjection?.let { setupVirtualDisplay(it) }
        frameHolders.forEach { h ->
            h.params.x = (h.frame.left * fullScreenW).toInt()
            h.params.y = (h.frame.top * fullScreenH).toInt()
            h.params.width = ((h.frame.right - h.frame.left) * fullScreenW).toInt().coerceAtLeast(150)
            h.params.height = ((h.frame.bottom - h.frame.top) * fullScreenH).toInt().coerceAtLeast(90)
            runCatching { windowManager.updateViewLayout(h.view, h.params) }
        }
        dockParams?.let { p ->
            p.x = p.x.coerceIn(0, (fullScreenW - 140).coerceAtLeast(0))
            p.y = p.y.coerceIn(0, (fullScreenH - 120).coerceAtLeast(0))
            dockView?.let { v -> runCatching { windowManager.updateViewLayout(v, p) } }
        }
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
            reloadProfileFrames()
        }
        return START_NOT_STICKY
    }

    private fun setupVirtualDisplay(projection: MediaProjection) {
        virtualDisplay?.release()
        imageReader?.close()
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

    private fun reloadProfileFrames() {
        frameHolders.forEach { runCatching { windowManager.removeView(it.view) } }
        frameHolders.clear()
        store.getFrames().forEach { addFrameOverlay(it) }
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
        dockParams = params

        val grip = TextView(this).apply {
            text = "⋮⋮"
            textSize = 14f
            setTextColor(Color.parseColor("#94A3B8"))
            setPadding(12, 8, 12, 8)
        }
        var startX = 0; var startY = 0; var touchX = 0f; var touchY = 0f
        grip.setOnTouchListener { _, ev ->
            when (ev.action) {
                MotionEvent.ACTION_DOWN -> {
                    startX = params.x; startY = params.y
                    touchX = ev.rawX; touchY = ev.rawY; true
                }
                MotionEvent.ACTION_MOVE -> {
                    params.x = (startX + (ev.rawX - touchX).toInt()).coerceIn(0, (fullScreenW - 120).coerceAtLeast(0))
                    params.y = (startY + (ev.rawY - touchY).toInt()).coerceIn(0, (fullScreenH - 90).coerceAtLeast(0))
                    windowManager.updateViewLayout(bar, params)
                    true
                }
                else -> false
            }
        }
        bar.addView(grip)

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
            lockBtn.text = if (framesLocked) "Mở" else "Khóa"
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

        var moveX = 0; var moveY = 0; var downX = 0f; var downY = 0f
        root.setOnTouchListener { _, ev ->
            if (framesLocked) return@setOnTouchListener false
            when (ev.action) {
                MotionEvent.ACTION_DOWN -> {
                    moveX = params.x; moveY = params.y
                    downX = ev.rawX; downY = ev.rawY; true
                }
                MotionEvent.ACTION_MOVE -> {
                    params.x = (moveX + (ev.rawX - downX).toInt()).coerceIn(0, (fullScreenW - params.width).coerceAtLeast(0))
                    params.y = (moveY + (ev.rawY - downY).toInt()).coerceIn(0, (fullScreenH - params.height).coerceAtLeast(0))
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
                    params.width = (baseW + (ev.rawX - rDownX).toInt()).coerceIn(150, (fullScreenW - params.x).coerceAtLeast(150))
                    params.height = (baseH + (ev.rawY - rDownY).toInt()).coerceIn(90, (fullScreenH - params.y).coerceAtLeast(90))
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
                delay(store.autoLoopIntervalSec * 1000L)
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
                setOverlaysVisibleForCapture(false)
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
            } catch (e: Throwable) {
                setOverlaysVisibleForCapture(true)
                Toast.makeText(this@FloatingOverlayService, "Lỗi dịch màn hình: \${e.message}", Toast.LENGTH_SHORT).show()
            } finally {
                setOverlaysVisibleForCapture(true)
                isCapturing = false
            }
        }
    }

    private fun showSubtitleOverlay(result: TranslationOutput) {
        subtitleView?.let { runCatching { windowManager.removeView(it) } }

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
        val meta = buildString {
            append(if (result.speaker.isNotBlank()) result.speaker else "Phụ đề Game")
            append(" · ")
            append(result.engineUsed)
        }
        val title = TextView(this).apply {
            text = meta
            textSize = 11.5f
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
                subtitleView?.let { runCatching { windowManager.removeView(it) } }
                subtitleView = null
            }
        }
        header.addView(title)
        header.addView(closeBtn)
        card.addView(header)

        val body = TextView(this).apply {
            text = result.translatedText
            textSize = store.subtitleTextSizeSp.toFloat()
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
            runCatching { windowManager.removeView(chatView) }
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
            text = "Chat AI Offline · \${store.getActiveProfile().title}"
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
                runCatching { windowManager.removeView(box) }
                chatView = null
            }
        }
        header.addView(title)
        header.addView(closeBtn)
        box.addView(header)

        val replyText = TextView(this).apply {
            text = if (lastTranslationText.isNotBlank()) "Thoại vừa dịch: \$lastTranslationText" else "Hỏi nhanh cốt truyện, xưng hô hoặc thuật ngữ game hoàn toàn offline..."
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
            text = "Hỏi AI Local (Offline)"
            setOnClickListener {
                val q = input.text.toString().trim()
                if (q.isNotBlank()) {
                    input.setText("")
                    replyText.text = "AI Local trên máy đang xử lý..."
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

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
            CoroutineScope(Dispatchers.Default).launch { engine.releaseResources() }
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        autoLoopJob?.cancel()
        serviceScope.cancel()
        dockView?.let { runCatching { windowManager.removeView(it) } }
        subtitleView?.let { runCatching { windowManager.removeView(it) } }
        chatView?.let { runCatching { windowManager.removeView(it) } }
        frameHolders.forEach { runCatching { windowManager.removeView(it.view) } }
        frameHolders.clear()
        virtualDisplay?.release()
        imageReader?.close()
        mediaProjection?.stop()
    }

    private fun buildNotification(): Notification {
        val channelId = "vietgamelens_overlay"
        val channel = NotificationChannel(channelId, "Dịch màn hình Game Offline", NotificationManager.IMPORTANCE_LOW)
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        return Notification.Builder(this, channelId)
            .setContentTitle("ViệtGame Lens Offline")
            .setContentText("Đang chạy 100% cục bộ trên máy · Bấm nút Dịch để quét")
            .setSmallIcon(R.drawable.ic_lens)
            .build()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}
`,

  'app/src/main/java/com/vietgamelens/honorx50/MainActivity.kt': `@file:OptIn(ExperimentalMaterial3Api::class)

package com.vietgamelens.honorx50

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.vietgamelens.honorx50.ai.*
import com.vietgamelens.honorx50.data.*
import com.vietgamelens.honorx50.service.FloatingOverlayService
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    private lateinit var store: GameMemoryStore
    private lateinit var modelManager: LocalModelManager
    private lateinit var translatorEngine: LocalTranslatorEngine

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

    private val importGgufLauncher = registerForActivityResult(
        ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            kotlinx.coroutines.MainScope().launch {
                val res = modelManager.importCustomGguf(uri)
                res.onSuccess { id ->
                    store.defaultModelId = id
                    Toast.makeText(this@MainActivity, "Đã nạp model GGUF hợp lệ vào bộ nhớ máy!", Toast.LENGTH_LONG).show()
                }.onFailure { err ->
                    Toast.makeText(this@MainActivity, err.message ?: "Lỗi nạp file GGUF", Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = GameMemoryStore(this)
        modelManager = LocalModelManager.getInstance(this)
        translatorEngine = LocalTranslatorEngine.getInstance(this)
        modelManager.refreshAllStates()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }

        setContent {
            var currentTab by remember { mutableIntStateOf(0) }
            val ggufStates by modelManager.ggufStates.collectAsState()
            val mlKitInstalled by modelManager.mlKitInstalled.collectAsState()
            val mlKitBusy by modelManager.mlKitBusyLang.collectAsState()
            var defaultModelId by remember { mutableStateOf(store.defaultModelId) }
            var preferGguf by remember { mutableStateOf(store.preferGgufOverMlKit) }

            var profiles by remember { mutableStateOf(store.getProfiles()) }
            var activeProfile by remember { mutableStateOf(store.getActiveProfile()) }
            var characters by remember { mutableStateOf(store.getCharacters(activeProfile.id)) }
            var glossary by remember { mutableStateOf(store.getGlossary(activeProfile.id)) }
            var logs by remember { mutableStateOf(store.getScriptLogs(activeProfile.id)) }

            val hw = remember(currentTab, ggufStates) { modelManager.getHardwareInfo() }
            val scope = rememberCoroutineScope()

            fun reloadActiveProfileData() {
                profiles = store.getProfiles()
                activeProfile = store.getActiveProfile()
                characters = store.getCharacters(activeProfile.id)
                glossary = store.getGlossary(activeProfile.id)
                logs = store.getScriptLogs(activeProfile.id)
            }

            MaterialTheme(colorScheme = darkColorScheme()) {
                Scaffold(
                    topBar = {
                        TopAppBar(
                            title = {
                                Column {
                                    Text("ViệtGame Lens Offline", fontWeight = FontWeight.Bold)
                                    Text(
                                        "Game: \${activeProfile.title}",
                                        style = MaterialTheme.typography.labelSmall
                                    )
                                }
                            }
                        )
                    },
                    bottomBar = {
                        NavigationBar {
                            listOf("Điều khiển", "AI Model", "Chat AI", "Hồ sơ", "Lịch sử").forEachIndexed { idx, label ->
                                NavigationBarItem(
                                    selected = currentTab == idx,
                                    onClick = {
                                        currentTab = idx
                                        reloadActiveProfileData()
                                        modelManager.refreshAllStates()
                                    },
                                    icon = { Text(label.take(2), fontWeight = FontWeight.Bold) },
                                    label = { Text(label, maxLines = 1) }
                                )
                            }
                        }
                    }
                ) { padding ->
                    Box(modifier = Modifier.fillMaxSize().padding(padding)) {
                        when (currentTab) {
                            // TAB 0: ĐIỀU KHIỂN OVERLAY & CẤU HÌNH NHANH
                            0 -> {
                                val activeModelPath = modelManager.getInstalledModelPath(defaultModelId)
                                val hasAnyMlKit = mlKitInstalled.contains("vi") && mlKitInstalled.size >= 2
                                LazyColumn(
                                    modifier = Modifier.fillMaxSize().padding(16.dp),
                                    verticalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    item {
                                        Card(modifier = Modifier.fillMaxWidth()) {
                                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                                Text("Trạng thái Offline 100% (Honor X50)", fontWeight = FontWeight.Bold)
                                                Text(
                                                    if (activeModelPath != null)
                                                        "AI Local GGUF sẵn sàng: \${java.io.File(activeModelPath).name}"
                                                    else if (hasAnyMlKit)
                                                        "Đang dùng gói ML Kit Offline (chưa tải GGUF LLM — Chat AI & văn phong nâng cao cần tải GGUF ở tab AI Model)."
                                                    else
                                                        "Chưa có AI Model trên máy. Vẫn bật được OCR đọc chữ gốc, hãy vào tab 'AI Model' để tải model về dùng offline."
                                                )
                                                Text(
                                                    "RAM trống: \${hw.availRamMb}/\${hw.totalRamMb} MB · Bộ nhớ trống: \${hw.freeStorageMb} MB",
                                                    style = MaterialTheme.typography.bodySmall
                                                )
                                            }
                                        }
                                    }

                                    item {
                                        Text("Ngôn ngữ game gốc (\${activeProfile.title}):", style = MaterialTheme.typography.labelLarge)
                                        Spacer(modifier = Modifier.height(6.dp))
                                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            listOf("auto" to "Tự nhận", "ja" to "Nhật", "zh" to "Trung", "ko" to "Hàn", "en" to "Anh").forEach { (code, lbl) ->
                                                FilterChip(
                                                    selected = activeProfile.sourceLang == code,
                                                    onClick = {
                                                        val updated = activeProfile.copy(sourceLang = code)
                                                        store.upsertProfile(updated)
                                                        reloadActiveProfileData()
                                                    },
                                                    label = { Text(lbl) }
                                                )
                                            }
                                        }
                                    }

                                    item {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.SpaceBetween
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text("Ưu tiên AI Local GGUF", fontWeight = FontWeight.SemiBold)
                                                Text("Tắt để dùng ML Kit Offline siêu tốc (<0.1s)", style = MaterialTheme.typography.bodySmall)
                                            }
                                            Switch(
                                                checked = preferGguf,
                                                onCheckedChange = {
                                                    preferGguf = it
                                                    store.preferGgufOverMlKit = it
                                                }
                                            )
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
                                            modifier = Modifier.fillMaxWidth().height(52.dp)
                                        ) {
                                            Text("Bật nút Dịch nổi 1 chạm trên Game")
                                        }
                                    }

                                    item {
                                        OutlinedButton(
                                            onClick = { currentTab = 1 },
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            Text("Mở Quản lý AI Model Local")
                                        }
                                    }
                                }
                            }

                            // TAB 1: QUẢN LÝ AI MODEL LOCAL HOÀN CHỈNH
                            1 -> {
                                LazyColumn(
                                    modifier = Modifier.fillMaxSize().padding(16.dp),
                                    verticalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    item {
                                        Card(modifier = Modifier.fillMaxWidth()) {
                                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                                Text("Kiểm tra phần cứng & Lưu trữ nội bộ", fontWeight = FontWeight.Bold)
                                                Text("Kiến trúc CPU: \${if (hw.isArm64) "arm64-v8a (Tương thích GGUF)" else "Không hỗ trợ arm64"}")
                                                Text("RAM khả dụng: \${hw.availRamMb} / \${hw.totalRamMb} MB")
                                                Text("Bộ nhớ trống: \${hw.freeStorageMb} MB")
                                            }
                                        }
                                    }

                                    item {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text("Model AI GGUF (llama.cpp Offline)", fontWeight = FontWeight.Bold)
                                            TextButton(onClick = { importGgufLauncher.launch(arrayOf("*/*")) }) {
                                                Text("+ Nạp file .gguf")
                                            }
                                        }
                                    }

                                    items(ModelCatalog.ggufModels) { spec ->
                                        val st = ggufStates[spec.id] ?: ModelInstallState(spec.id, DownloadStatus.NOT_INSTALLED, 0L, spec.sizeBytes)
                                        val isDefault = defaultModelId == spec.id
                                        val pct = if (st.totalBytes > 0) (st.downloadedBytes.toFloat() / st.totalBytes.toFloat()).coerceIn(0f, 1f) else 0f
                                        val compatWarn = modelManager.checkCompatibilityForDownload(spec)

                                        Card(modifier = Modifier.fillMaxWidth()) {
                                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                                Text(spec.name + if (spec.recommended) " · Khuyên dùng" else "", fontWeight = FontWeight.Bold)
                                                Text(spec.description, style = MaterialTheme.typography.bodySmall)
                                                Text(
                                                    "Dung lượng: \${spec.sizeBytes / (1024 * 1024)} MB · RAM tối thiểu: \${spec.minRamMb / 1000} GB",
                                                    style = MaterialTheme.typography.labelSmall
                                                )
                                                if (compatWarn != null && st.status != DownloadStatus.INSTALLED) {
                                                    Text(compatWarn, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                                                }
                                                if (st.errorMessage != null) {
                                                    Text("Lỗi: \${st.errorMessage}", color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                                                }
                                                if (st.status == DownloadStatus.DOWNLOADING || st.status == DownloadStatus.PAUSED) {
                                                    LinearProgressIndicator(progress = { pct }, modifier = Modifier.fillMaxWidth())
                                                    Text(
                                                        "\${if (st.status == DownloadStatus.PAUSED) "Tạm dừng" else "Đang tải"}: \${st.downloadedBytes / (1024 * 1024)} / \${st.totalBytes / (1024 * 1024)} MB (\${(pct * 100).toInt()}%)",
                                                        style = MaterialTheme.typography.labelSmall
                                                    )
                                                }
                                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                    when (st.status) {
                                                        DownloadStatus.NOT_INSTALLED, DownloadStatus.ERROR -> {
                                                            Button(onClick = { modelManager.startOrResumeDownload(spec) }) {
                                                                Text("Tải về máy")
                                                            }
                                                        }
                                                        DownloadStatus.DOWNLOADING -> {
                                                            OutlinedButton(onClick = { modelManager.pauseDownload(spec.id) }) {
                                                                Text("Tạm dừng")
                                                            }
                                                            TextButton(onClick = { modelManager.cancelDownload(spec.id) }) {
                                                                Text("Hủy")
                                                            }
                                                        }
                                                        DownloadStatus.PAUSED -> {
                                                            Button(onClick = { modelManager.startOrResumeDownload(spec) }) {
                                                                Text("Tiếp tục")
                                                            }
                                                            TextButton(onClick = { modelManager.cancelDownload(spec.id) }) {
                                                                Text("Hủy")
                                                            }
                                                        }
                                                        DownloadStatus.INSTALLED -> {
                                                            if (isDefault) {
                                                                FilledTonalButton(onClick = {}) { Text("Đang làm mặc định ✓") }
                                                            } else {
                                                                Button(onClick = {
                                                                    defaultModelId = spec.id
                                                                    store.defaultModelId = spec.id
                                                                }) { Text("Chọn mặc định") }
                                                            }
                                                            TextButton(onClick = {
                                                                scope.launch { translatorEngine.releaseResources() }
                                                                modelManager.deleteModel(spec.id)
                                                            }) { Text("Xóa") }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }

                                    // Các file .gguf người dùng tự nạp thêm
                                    items(ggufStates.values.filter { it.isCustomImported }) { custom ->
                                        Card(modifier = Modifier.fillMaxWidth()) {
                                            Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                                Text("File tự nạp: \${custom.id.removePrefix("custom:")}", fontWeight = FontWeight.Bold)
                                                Text("Dung lượng: \${custom.totalBytes / (1024 * 1024)} MB · Đã xác thực header GGUF")
                                                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                    Button(onClick = {
                                                        defaultModelId = custom.id
                                                        store.defaultModelId = custom.id
                                                    }) {
                                                        Text(if (defaultModelId == custom.id) "Mặc định ✓" else "Dùng model này")
                                                    }
                                                    TextButton(onClick = { modelManager.deleteModel(custom.id) }) { Text("Xóa") }
                                                }
                                            }
                                        }
                                    }

                                    item {
                                        Spacer(modifier = Modifier.height(6.dp))
                                        Text("Gói Dịch Nhanh ML Kit Offline (~30MB/ngôn ngữ)", fontWeight = FontWeight.Bold)
                                    }

                                    items(ModelCatalog.mlKitPacks) { pack ->
                                        val installed = mlKitInstalled.contains(pack.langCode)
                                        val busy = mlKitBusy == pack.langCode
                                        Card(modifier = Modifier.fillMaxWidth()) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth().padding(12.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.SpaceBetween
                                            ) {
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Text(pack.label, fontWeight = FontWeight.SemiBold)
                                                    Text(
                                                        if (installed) "Đã tải ngoại tuyến (~ \${pack.approxSizeMb} MB)" else "Chưa tải (~ \${pack.approxSizeMb} MB)",
                                                        style = MaterialTheme.typography.bodySmall
                                                    )
                                                }
                                                if (busy) {
                                                    CircularProgressIndicator(modifier = Modifier.size(24.dp))
                                                } else if (installed) {
                                                    TextButton(onClick = { modelManager.deleteMlKitPack(pack.langCode) }) { Text("Xóa") }
                                                } else {
                                                    Button(onClick = {
                                                        scope.launch { modelManager.downloadMlKitPack(pack.langCode) }
                                                    }) { Text("Tải") }
                                                }
                                            }
                                        }
                                    }
                                }
                            }

                            // TAB 2: CHAT AI LOCAL OFFLINE
                            2 -> {
                                var promptInput by remember { mutableStateOf("") }
                                var chatBusy by remember { mutableStateOf(false) }
                                val messages = remember { mutableStateListOf<Pair<String, String>>() }

                                Column(modifier = Modifier.fillMaxSize().padding(16.dp)) {
                                    Text("Chat AI Local Offline · \${activeProfile.title}", fontWeight = FontWeight.Bold)
                                    Spacer(modifier = Modifier.height(8.dp))
                                    LazyColumn(
                                        modifier = Modifier.weight(1f).fillMaxWidth(),
                                        verticalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        if (messages.isEmpty()) {
                                            item {
                                                Card(modifier = Modifier.fillMaxWidth()) {
                                                    Text(
                                                        "Hỏi đáp về cốt truyện, xưng hô nhân vật Nam/Nữ hoặc thuật ngữ trong game hoàn toàn offline bằng model GGUF trên điện thoại.",
                                                        modifier = Modifier.padding(14.dp)
                                                    )
                                                }
                                            }
                                        }
                                        items(messages) { (sender, text) ->
                                            Card(modifier = Modifier.fillMaxWidth()) {
                                                Column(modifier = Modifier.padding(12.dp)) {
                                                    Text(sender, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelSmall)
                                                    Spacer(modifier = Modifier.height(4.dp))
                                                    Text(text)
                                                }
                                            }
                                        }
                                    }
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        OutlinedTextField(
                                            value = promptInput,
                                            onValueChange = { promptInput = it },
                                            modifier = Modifier.weight(1f),
                                            placeholder = { Text("Hỏi AI Local về game...") },
                                            singleLine = true
                                        )
                                        Button(
                                            enabled = !chatBusy && promptInput.isNotBlank(),
                                            onClick = {
                                                val q = promptInput.trim()
                                                promptInput = ""
                                                messages.add("Bạn" to q)
                                                chatBusy = true
                                                scope.launch {
                                                    val latest = logs.firstOrNull()?.translatedText ?: ""
                                                    val ans = translatorEngine.answerChatLocally(q, latest)
                                                    messages.add("AI Local" to ans)
                                                    chatBusy = false
                                                }
                                            }
                                        ) {
                                            Text(if (chatBusy) "..." else "Gửi")
                                        }
                                    }
                                }
                            }

                            // TAB 3: HỒ SƠ RIÊNG TỪNG GAME + NHÂN VẬT + TỪ ĐIỂN
                            3 -> {
                                var newGameTitle by remember { mutableStateOf("") }
                                var newCharOrig by remember { mutableStateOf("") }
                                var newCharVi by remember { mutableStateOf("") }
                                var newCharGender by remember { mutableStateOf("female") }
                                var newTermOrig by remember { mutableStateOf("") }
                                var newTermVi by remember { mutableStateOf("") }

                                LazyColumn(
                                    modifier = Modifier.fillMaxSize().padding(16.dp),
                                    verticalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    item {
                                        Text("Hồ sơ riêng từng Game", fontWeight = FontWeight.Bold)
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                            OutlinedTextField(
                                                value = newGameTitle,
                                                onValueChange = { newGameTitle = it },
                                                modifier = Modifier.weight(1f),
                                                placeholder = { Text("Tên game mới...") },
                                                singleLine = true
                                            )
                                            Button(onClick = {
                                                val title = newGameTitle.trim()
                                                if (title.isNotBlank()) {
                                                    val p = GameProfile(
                                                        id = "game_\${System.currentTimeMillis()}",
                                                        title = title,
                                                        genre = "RPG / Hành động",
                                                        sourceLang = "auto",
                                                        targetLang = "vi",
                                                        contextNotes = ""
                                                    )
                                                    store.upsertProfile(p)
                                                    store.activeProfileId = p.id
                                                    newGameTitle = ""
                                                    reloadActiveProfileData()
                                                }
                                            }) { Text("+ Tạo") }
                                        }
                                    }

                                    items(profiles) { p ->
                                        val selected = p.id == activeProfile.id
                                        Card(modifier = Modifier.fillMaxWidth()) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth().padding(12.dp),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Text(p.title, fontWeight = FontWeight.Bold)
                                                    Text("\${p.genre} · Nguồn: \${p.sourceLang}", style = MaterialTheme.typography.bodySmall)
                                                }
                                                Row {
                                                    if (selected) {
                                                        FilledTonalButton(onClick = {}) { Text("Đang chọn") }
                                                    } else {
                                                        Button(onClick = {
                                                            store.activeProfileId = p.id
                                                            reloadActiveProfileData()
                                                        }) { Text("Chọn") }
                                                    }
                                                    if (profiles.size > 1) {
                                                        TextButton(onClick = {
                                                            store.deleteProfile(p.id)
                                                            reloadActiveProfileData()
                                                        }) { Text("Xóa") }
                                                    }
                                                }
                                            }
                                        }
                                    }

                                    item {
                                        HorizontalDivider()
                                        Text("Nhân vật & Giới tính (\${activeProfile.title})", fontWeight = FontWeight.Bold)
                                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                            OutlinedTextField(value = newCharOrig, onValueChange = { newCharOrig = it }, label = { Text("Tên gốc") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                            OutlinedTextField(value = newCharVi, onValueChange = { newCharVi = it }, label = { Text("Tên dịch") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                FilterChip(selected = newCharGender == "male", onClick = { newCharGender = "male" }, label = { Text("Nam (Anh/Hắn)") })
                                                FilterChip(selected = newCharGender == "female", onClick = { newCharGender = "female" }, label = { Text("Nữ (Cô/Nàng)") })
                                                Button(onClick = {
                                                    if (newCharOrig.isNotBlank()) {
                                                        store.upsertCharacter(
                                                            CharacterGenderRecord(
                                                                nameOriginal = newCharOrig.trim(),
                                                                nameVi = newCharVi.trim().ifBlank { newCharOrig.trim() },
                                                                gender = newCharGender,
                                                                pronouns = if (newCharGender == "female") "Cô - tôi" else "Anh - tôi"
                                                            ),
                                                            activeProfile.id
                                                        )
                                                        newCharOrig = ""; newCharVi = ""
                                                        reloadActiveProfileData()
                                                    }
                                                }) { Text("Lưu NV") }
                                            }
                                        }
                                    }

                                    items(characters) { c ->
                                        Card(modifier = Modifier.fillMaxWidth()) {
                                            Row(modifier = Modifier.fillMaxWidth().padding(12.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                                Column {
                                                    Text("\${c.nameVi} (\${c.nameOriginal})", fontWeight = FontWeight.SemiBold)
                                                    Text("\${c.gender} · \${c.pronouns}", style = MaterialTheme.typography.bodySmall)
                                                }
                                                TextButton(onClick = {
                                                    store.deleteCharacter(c.nameOriginal, activeProfile.id)
                                                    reloadActiveProfileData()
                                                }) { Text("Xóa") }
                                            }
                                        }
                                    }

                                    item {
                                        HorizontalDivider()
                                        Text("Từ điển thuật ngữ riêng", fontWeight = FontWeight.Bold)
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                            OutlinedTextField(value = newTermOrig, onValueChange = { newTermOrig = it }, label = { Text("Gốc") }, modifier = Modifier.weight(1f), singleLine = true)
                                            OutlinedTextField(value = newTermVi, onValueChange = { newTermVi = it }, label = { Text("Dịch") }, modifier = Modifier.weight(1f), singleLine = true)
                                            Button(onClick = {
                                                if (newTermOrig.isNotBlank() && newTermVi.isNotBlank()) {
                                                    store.upsertGlossary(GlossaryTerm(newTermOrig.trim(), newTermVi.trim()), activeProfile.id)
                                                    newTermOrig = ""; newTermVi = ""
                                                    reloadActiveProfileData()
                                                }
                                            }) { Text("Thêm") }
                                        }
                                    }

                                    items(glossary) { g ->
                                        Card(modifier = Modifier.fillMaxWidth()) {
                                            Row(modifier = Modifier.fillMaxWidth().padding(10.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                                                Text("\${g.original} → \${g.translated}")
                                                TextButton(onClick = {
                                                    store.deleteGlossary(g.original, activeProfile.id)
                                                    reloadActiveProfileData()
                                                }) { Text("Xóa") }
                                            }
                                        }
                                    }
                                }
                            }

                            // TAB 4: LỊCH SỬ DỊCH & XUẤT KỊCH BẢN
                            4 -> {
                                LazyColumn(
                                    modifier = Modifier.fillMaxSize().padding(16.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    item {
                                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                                            Text("Lịch sử (\${logs.size} câu)", fontWeight = FontWeight.Bold)
                                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                                OutlinedButton(onClick = {
                                                    val txt = store.exportScriptAsText(activeProfile.id)
                                                    val share = Intent(Intent.ACTION_SEND).apply {
                                                        type = "text/plain"
                                                        putExtra(Intent.EXTRA_TEXT, txt)
                                                    }
                                                    startActivity(Intent.createChooser(share, "Xuất kịch bản game"))
                                                }) { Text("Chia sẻ .TXT") }
                                                TextButton(onClick = {
                                                    store.clearScriptLogs(activeProfile.id)
                                                    reloadActiveProfileData()
                                                }) { Text("Xóa hết") }
                                            }
                                        }
                                    }
                                    items(logs) { item ->
                                        Card(modifier = Modifier.fillMaxWidth()) {
                                            Column(modifier = Modifier.padding(12.dp)) {
                                                Text("\${item.speaker} · \${item.engineUsed}", fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelSmall)
                                                Spacer(modifier = Modifier.height(4.dp))
                                                Text(item.originalText, style = MaterialTheme.typography.bodySmall)
                                                Spacer(modifier = Modifier.height(4.dp))
                                                Text(item.translatedText, fontWeight = FontWeight.Medium)
                                            }
                                        }
                                    }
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

  '.github/workflows/build-apk.yml': `name: Build Android 15 APK (Offline Local AI)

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

      - name: Install Android SDK 35 & Licenses
        run: |
          yes | "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" --licenses || true
          "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" "platforms;android-35" "build-tools;35.0.0"

      - name: Configure Release Keystore (if Secrets set)
        env:
          KEYSTORE_B64: \${{ secrets.ANDROID_KEYSTORE_BASE64 }}
        run: |
          if [ -n "$KEYSTORE_B64" ]; then
            echo "$KEYSTORE_B64" | base64 -d > app/release.keystore
            echo "ANDROID_KEYSTORE_PATH=$(pwd)/app/release.keystore" >> $GITHUB_ENV
          fi

      - name: Build Debug & Release APKs + Run Lint
        env:
          ANDROID_KEYSTORE_PASSWORD: \${{ secrets.ANDROID_KEYSTORE_PASSWORD }}
          ANDROID_KEY_ALIAS: \${{ secrets.ANDROID_KEY_ALIAS }}
          ANDROID_KEY_PASSWORD: \${{ secrets.ANDROID_KEY_PASSWORD }}
        run: gradle assembleDebug assembleRelease lintDebug --no-daemon

      - uses: actions/upload-artifact@v4
        with:
          name: VietGameLens-Debug-APK
          path: app/build/outputs/apk/debug/*.apk

      - uses: actions/upload-artifact@v4
        with:
          name: VietGameLens-Release-APK
          path: app/build/outputs/apk/release/*.apk
`,
};

export function getAndroidProjectZipBuffer(): Buffer {
  const entries: ZipFileEntry[] = Object.entries(ANDROID_FILES).map(([name, content]) => ({
    name: `VietGameLens-Android15-HonorX50/${name}`,
    content,
  }));
  return buildZipBuffer(entries);
}
