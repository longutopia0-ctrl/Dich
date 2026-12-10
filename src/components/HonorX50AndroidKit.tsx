import React, { useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FolderArchive,
  Layers,
  Smartphone,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

const STARTER_TABS = [
  {
    id: 'manifest',
    label: 'AndroidManifest.xml',
    path: 'app/src/main/AndroidManifest.xml',
    code: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <!-- Bắt buộc trên Android 15 (API 35) để vẽ bong bóng & khung dịch đè lên game -->
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.INTERNET" />

    <application
        android:allowBackup="true"
        android:label="ViệtGame Lens"
        android:supportsRtl="true"
        android:theme="@android:style/Theme.Material.NoActionBar">
        <activity android:name=".MainActivity" android:exported="true">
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
</manifest>`,
  },
  {
    id: 'overlay',
    label: 'FloatingOverlayService.kt',
    path: 'app/src/main/java/com/vietgamelens/honorx50/service/FloatingOverlayService.kt',
    code: `package com.vietgamelens.honorx50.service

import android.app.*
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.IBinder
import android.view.Gravity
import android.view.WindowManager
import android.widget.TextView

class FloatingOverlayService : Service() {
    private lateinit var windowManager: WindowManager
    private var mediaProjection: MediaProjection? = null
    private var bubbleView: TextView? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForeground(101, buildNotification())
        val resultCode = intent?.getIntExtra("RESULT_CODE", Activity.RESULT_CANCELED) ?: Activity.RESULT_CANCELED
        val data = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent?.getParcelableExtra("DATA", Intent::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent?.getParcelableExtra("DATA")
        }
        if (resultCode == Activity.RESULT_OK && data != null) {
            val mgr = getSystemService(MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
            mediaProjection = mgr.getMediaProjection(resultCode, data)
        }
        setupFloatingHud()
        return START_NOT_STICKY
    }

    private fun setupFloatingHud() {
        if (bubbleView != null) return
        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            else WindowManager.LayoutParams.TYPE_PHONE,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = 24
            y = 220
        }

        val bubble = TextView(this).apply {
            text = "Dịch Game"
            setTextColor(Color.WHITE)
            setBackgroundColor(Color.parseColor("#CC1D4ED8"))
            setPadding(28, 18, 28, 18)
        }
        bubbleView = bubble
        windowManager.addView(bubble, params)
    }

    override fun onDestroy() {
        super.onDestroy()
        bubbleView?.let { windowManager.removeView(it) }
        mediaProjection?.stop()
    }

    private fun buildNotification(): Notification {
        val channelId = "vietgamelens_overlay"
        val channel = NotificationChannel(channelId, "Dịch màn hình Game", NotificationManager.IMPORTANCE_LOW)
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        return Notification.Builder(this, channelId)
            .setContentTitle("ViệtGame Lens đang chạy nền")
            .setContentText("Chạm bóng nổi để khoanh khung hoặc hỏi đáp game")
            .setSmallIcon(android.R.drawable.ic_menu_search)
            .build()
    }

    override fun onBind(intent: Intent?): IBinder? = null
}`,
  },
  {
    id: 'local',
    label: 'LocalTranslatorEngine.kt',
    path: 'app/src/main/java/com/vietgamelens/honorx50/ai/LocalTranslatorEngine.kt',
    code: `package com.vietgamelens.honorx50.ai

data class CharacterGenderRecord(
    val nameOriginal: String,
    val nameVi: String,
    val gender: String,
    val pronouns: String
)

class LocalGameTranslatorPromptBuilder {
    fun buildPrompt(
        ocrText: String,
        speaker: String,
        memory: List<CharacterGenderRecord>
    ): String {
        val known = memory.find { it.nameOriginal == speaker }
        val genderRule = if (known != null) {
            "Nhân vật $speaker là \${known.gender}, xưng hô: \${known.pronouns}."
        } else {
            "Chưa rõ giới tính của $speaker. Nếu mơ hồ, hãy trả về [ASK_GENDER:$speaker] để UI hỏi trực tiếp người chơi."
        }
        return """
            Dịch câu thoại game sau sang tiếng Việt tự nhiên:
            $genderRule
            Người nói: $speaker
            Văn bản: $ocrText
        """.trimIndent()
    }
}`,
  },
  {
    id: 'workflow',
    label: 'build-apk.yml',
    path: '.github/workflows/build-apk.yml',
    code: `name: Build Android 15 APK

on:
  workflow_dispatch:
  push:
    branches: [ main ]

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
      - name: Build Debug APK
        run: gradle assembleDebug
      - uses: actions/upload-artifact@v4
        with:
          name: VietGameLens-HonorX50-APK
          path: app/build/outputs/apk/debug/app-debug.apk`,
  },
];

export const HonorX50AndroidKit: React.FC = () => {
  const [selectedId, setSelectedId] = useState<string>('manifest');
  const [copied, setCopied] = useState(false);
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const activeTab = STARTER_TABS.find((t) => t.id === selectedId) ?? STARTER_TABS[0];
  const standaloneUrl = typeof window !== 'undefined' ? window.location.origin : '/';
  const inIframe = typeof window !== 'undefined' && window.self !== window.top;

  const copyCode = async () => {
    await navigator.clipboard.writeText(activeTab.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-4">
      {/* 1-Click Install & Download Card */}
      <div className="rounded-2xl border border-[#3B82F6]/30 bg-[#151820] p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3B82F6]/15 text-[#3B82F6]">
            <Smartphone className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h2 className="text-base font-semibold text-white">
              Dịch màn hình trên 1 máy Honor X50 duy nhất (Android 15)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              Để có <strong>nút &ldquo;Dịch&rdquo; nổi 1 chạm</strong> và <strong>nút &ldquo;+ Khung&rdquo; tạo khung di chuyển</strong> đè trực tiếp lên game ngay trên <strong>cùng 1 chiếc Honor X50</strong> (trình duyệt web không thể tự vẽ đè lên game khác), bạn cần cài bản APK Android 15. Hãy tải gói <code>.ZIP</code> hoàn chỉnh bên dưới (đã lập trình đủ nút Dịch 1 chạm tự ẩn phụ đề trước khi chụp, tạo khung kéo thả co giãn, khóa khung bấm xuyên game, Chat AI nổi, ML Kit OCR/Translate offline và hỏi Nam/Nữ).
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Option 1: 1-Click PWA App on Honor X50 */}
          <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#1B1F29] p-4">
            <div>
              <div className="text-xs font-semibold text-sky-300">
                Cách 1: Cài &amp; Dùng App ngay trên Honor X50 (1 chạm)
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                {isInstalled
                  ? 'Bạn đang chạy ở chế độ ứng dụng độc lập trên màn hình chính.'
                  : inIframe
                  ? 'Trình xem trước đang nằm trong khung nhúng nên Chrome chưa bật nút cài trực tiếp. Hãy mở đường dẫn riêng dưới đây bằng Chrome trên Honor X50 để cài bằng 1 chạm.'
                  : 'Cài thành biểu tượng ứng dụng độc lập lên màn hình chính Android 15, chạy toàn màn hình và tải AI Local trực tiếp.'}
              </p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {isInstallable ? (
                <button
                  type="button"
                  onClick={install}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
                >
                  <Download className="h-4 w-4" />
                  Cài App lên máy ngay (1 Click)
                </button>
              ) : (
                <a
                  href={standaloneUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
                >
                  <ExternalLink className="h-4 w-4" />
                  Mở tab riêng để cài App (1 Click)
                </a>
              )}
            </div>
          </div>

          {/* Option 2: 1-Click ZIP Download of Complete Android 15 Gradle + GitHub APK Builder */}
          <div className="flex flex-col justify-between rounded-xl border border-emerald-500/30 bg-[#1B1F29] p-4">
            <div>
              <div className="text-xs font-semibold text-emerald-300">
                Cách 2: Tải trọn bộ Dự án APK Android 15 (.ZIP · 1 Click)
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Môi trường web không có sẵn Android SDK để xuất file `.apk` nhị phân trực tiếp. File `.ZIP` này đóng gói đủ mã nguồn Gradle + Kotlin + script GitHub Actions để tự biên dịch ra file `.apk` cài cho Honor X50.
              </p>
            </div>
            <div className="mt-3">
              <a
                href="/api/download/android-project.zip"
                download="VietGameLens-Android15-HonorX50.zip"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <FolderArchive className="h-4 w-4" />
                Tải trọn bộ Dự án APK (.ZIP)
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Hardware & Local AI Spec Card for Honor X50 */}
      <div className="rounded-2xl border border-white/10 bg-[#151820] p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-white">
          Cấu hình khuyến nghị cho Honor X50 (Snapdragon 6 Gen 1 · Android 15)
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-[#1B1F29] p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
              <Cpu className="h-4 w-4" />
              Model Local nhẹ
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              <strong>Qwen2.5-0.5B / 1.5B (Q4)</strong> hoặc <strong>SmolLM2-360M</strong>: chạy mượt trên RAM 8–12GB, ít nóng máy khi chơi game song song.
            </p>
          </div>

          <div className="rounded-xl bg-[#1B1F29] p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <Layers className="h-4 w-4" />
              OCR đọc chữ siêu nhanh
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              <strong>Google ML Kit v2</strong> (trong APK) hoặc <strong>Tesseract OCR</strong> (trong bản App Web): đọc Nhật/Trung/Hàn/Anh offline ngay trên thiết bị.
            </p>
          </div>

          <div className="rounded-xl bg-[#1B1F29] p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Smartphone className="h-4 w-4" />
              Quyền Android 15 (MagicOS)
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Bật <strong>Hiển thị trên ứng dụng khác</strong>, tắt tối ưu pin cho Service và cấp quyền <strong>MediaProjection</strong> khi mở bong bóng nổi.
            </p>
          </div>
        </div>
      </div>

      {/* Individual Source File Inspector & Direct Download */}
      <div className="rounded-2xl border border-white/10 bg-[#151820] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Xem &amp; tải lẻ từng tệp trong bộ dự án Android 15
            </h3>
            <p className="text-xs text-slate-400">
              Toàn bộ các tệp này đều đã có sẵn bên trong file `.ZIP` ở trên.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={copyCode}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#1B1F29] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#232836]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Đã chép' : 'Chép mã'}
            </button>
            <a
              href={`/api/download/android-file?path=${encodeURIComponent(activeTab.path)}`}
              download={activeTab.label}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#3B82F6] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2563EB]"
            >
              <Download className="h-3.5 w-3.5" />
              Tải {activeTab.label}
            </a>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {STARTER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedId(tab.id)}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                selectedId === tab.id
                  ? 'bg-[#3B82F6] text-white'
                  : 'bg-[#1B1F29] text-slate-300 hover:bg-[#232836]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <pre className="mt-3 max-h-[320px] overflow-auto rounded-xl border border-white/10 bg-[#0A0C10] p-3.5 font-mono text-[11px] leading-relaxed text-slate-200">
          <code>{activeTab.code}</code>
        </pre>
      </div>
    </div>
  );
};
