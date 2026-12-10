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
    id: 'gradle',
    label: 'app/build.gradle.kts',
    path: 'app/build.gradle.kts',
    code: `// Bản APK Android 15 (compileSdk = 35, arm64-v8a)
// Tích hợp AI Local GGUF thật (llama-android) + ML Kit OCR + Language ID + ML Kit Translate Offline:
dependencies {
    implementation("com.google.mlkit:text-recognition:16.0.1")
    implementation("com.google.mlkit:text-recognition-japanese:16.0.1")
    implementation("com.google.mlkit:text-recognition-chinese:16.0.1")
    implementation("com.google.mlkit:text-recognition-korean:16.0.1")
    implementation("com.google.mlkit:language-id:17.0.6")
    implementation("com.google.mlkit:translate:17.0.3")
    implementation("dev.ffmpegkit-maintained:llama-android:0.1.1")
}`,
  },
  {
    id: 'catalog',
    label: 'ModelCatalog.kt',
    path: 'app/src/main/java/com/vietgamelens/honorx50/ai/ModelCatalog.kt',
    code: `// Danh sách model GGUF tương thích trực tiếp với llama.cpp Android arm64-v8a
// 1. Qwen 2.5 0.5B Instruct (Q4_K_M · ~469 MB · RAM 4GB+ · Khuyên dùng cho Honor X50)
// 2. SmolLM2 360M Instruct (Q4_K_M · ~258 MB · RAM 3GB+ · Siêu nhẹ)
// 3. Qwen 2.5 1.5B Instruct (Q4_K_M · ~1.04 GB · RAM 7GB+ · Dịch sâu & Chat hay)
// + Hỗ trợ nạp file .gguf tùy chọn từ bộ nhớ máy & gói ML Kit Offline (~30MB/ngôn ngữ)`,
  },
  {
    id: 'manager',
    label: 'LocalModelManager.kt',
    path: 'app/src/main/java/com/vietgamelens/honorx50/ai/LocalModelManager.kt',
    code: `// Quản lý tải AI Model Offline:
// - Tải trực tiếp bằng HttpURLConnection hỗ trợ HTTP Range (Tạm dừng / Tiếp tục / Hủy / Xóa)
// - Tự nhận diện model .gguf đã lưu trong bộ nhớ app khi mở lại
// - Kiểm tra magic header "GGUF", dung lượng trống (StatFs), RAM (ActivityManager) & arm64-v8a`,
  },
  {
    id: 'engine',
    label: 'LocalTranslatorEngine.kt',
    path: 'app/src/main/java/com/vietgamelens/honorx50/ai/LocalTranslatorEngine.kt',
    code: `// Pipeline dịch hoàn toàn offline (KHÔNG gọi Gemini / server ngoài):
// OCR (ML Kit v2 đa ngôn ngữ) -> Tự nhận diện ngôn ngữ (LanguageIdentification 17.0.6)
// -> Chạy AI Local GGUF qua Llama.loadModel / Llama.complete (có Mutex chống xung đột RAM)
// -> Hoặc ML Kit Translate Offline + Từ điển & Bộ nhớ Giới tính Nam/Nữ theo từng Hồ sơ Game.`,
  },
  {
    id: 'overlay',
    label: 'FloatingOverlayService.kt',
    path: 'app/src/main/java/com/vietgamelens/honorx50/service/FloatingOverlayService.kt',
    code: `// Overlay Android 15 (Honor X50):
// - Bấm 1 chạm nút "Dịch" -> ẩn lớp phủ 150ms, chụp sạch màn game, dịch & hiện phụ đề
// - Bấm "+ Khung" -> tạo khung di chuyển & co giãn; "Khóa" -> bấm xuyên chơi game
// - Hỗ trợ xoay ngang/dọc game (onConfigurationChanged), tự dịch thông minh, Chat AI nổi`,
  },
  {
    id: 'workflow',
    label: 'build-apk.yml',
    path: '.github/workflows/build-apk.yml',
    code: `name: Build Android 15 APK (Offline Local AI)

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
      - name: Build Debug & Release APKs + Run Lint
        run: gradle assembleDebug assembleRelease lintDebug --no-daemon`,
  },
];

export const HonorX50AndroidKit: React.FC = () => {
  const [selectedId, setSelectedId] = useState<string>('gradle');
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
              APK Android 15 Offline cho Honor X50 (AI Local GGUF + ML Kit)
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              Bộ mã nguồn APK hoàn chỉnh chạy <strong>100% offline trên điện thoại</strong> (không cần API key hay máy chủ ngoài). APK gọn nhẹ tách rời model: sau khi build &amp; cài APK từ GitHub Actions, bạn mở tab <strong>AI Model</strong> trong app để tải 1 lần các model <strong>GGUF (Qwen 2.5 0.5B / 1.5B, SmolLM2)</strong> hoặc gói <strong>ML Kit (~30MB)</strong> về bộ nhớ máy (hỗ trợ tạm dừng, tiếp tục, kiểm tra RAM, hồ sơ riêng từng game).
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Option 1: PWA Web Preview */}
          <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#1B1F29] p-4">
            <div>
              <div className="text-xs font-semibold text-sky-300">
                Cách 1: Dùng bản Web / PWA trên trình duyệt
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                {isInstalled
                  ? 'Bạn đang chạy bản Web ở chế độ ứng dụng độc lập.'
                  : inIframe
                  ? 'Trình xem trước đang nằm trong khung nhúng. Mở tab riêng để cài bản Web/PWA thử nghiệm (lưu ý: để có nút Dịch nổi đè lên game trên 1 máy, hãy dùng Cách 2).'
                  : 'Cài bản Web lên màn hình chính để thử nghiệm giao diện (không hỗ trợ vẽ nổi đè lên game Android khác).'}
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
                  Cài bản Web App (PWA)
                </button>
              ) : (
                <a
                  href={standaloneUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
                >
                  <ExternalLink className="h-4 w-4" />
                  Mở tab riêng (Web / PWA)
                </a>
              )}
            </div>
          </div>

          {/* Option 2: 1-Click ZIP Download of Complete Offline Android 15 Project */}
          <div className="flex flex-col justify-between rounded-xl border border-emerald-500/30 bg-[#1B1F29] p-4">
            <div>
              <div className="text-xs font-semibold text-emerald-300">
                Cách 2: Tải bộ Dự án APK Android 15 Offline (.ZIP · 1 Click)
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                Chứa đầy đủ mã nguồn Gradle + Kotlin Compose: <code>llama-android</code> (GGUF offline), ML Kit OCR + Language ID + Translate, Quản lý tải model (tạm dừng/tiếp tục/xóa/kiểm tra GGUF), Hồ sơ riêng từng game và GitHub Actions xuất cả APK Debug &amp; Release.
              </p>
            </div>
            <div className="mt-3">
              <a
                href="/api/download/android-project.zip"
                download="VietGameLens-Android15-HonorX50.zip"
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <FolderArchive className="h-4 w-4" />
                Tải trọn bộ Dự án APK Offline (.ZIP)
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Hardware & Local AI Spec Card for Honor X50 */}
      <div className="rounded-2xl border border-white/10 bg-[#151820] p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-white">
          Cấu hình Offline thực tế trong APK cho Honor X50 (Snapdragon 6 Gen 1 · arm64-v8a)
        </h3>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-[#1B1F29] p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
              <Cpu className="h-4 w-4" />
              Runtime llama.cpp GGUF
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Dùng <code>llama-android:0.1.1</code> chạy file <strong>.gguf</strong> (Qwen2.5 0.5B / 1.5B, SmolLM2 360M) hoặc tự nạp file <code>.gguf</code> từ bộ nhớ máy — kiểm tra header GGUF &amp; RAM trống trước khi chạy.
            </p>
          </div>

          <div className="rounded-xl bg-[#1B1F29] p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
              <Layers className="h-4 w-4" />
              OCR &amp; Nhận diện Ngôn ngữ
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              <strong>ML Kit OCR v2</strong> (Nhật/Trung/Hàn/Anh) + <strong>Language ID 17.0.6</strong> + gói <strong>ML Kit Translate (~30MB)</strong> chạy song song hoàn toàn không cần Internet.
            </p>
          </div>

          <div className="rounded-xl bg-[#1B1F29] p-3.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Smartphone className="h-4 w-4" />
              Hồ sơ từng Game &amp; Xoay màn
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Mỗi game có hồ sơ riêng lưu Nhân vật (Nam/Nữ), Từ điển, Khung dịch và Lịch sử; tự cập nhật khung &amp; VirtualDisplay khi xoay ngang/dọc trên Android 15.
            </p>
          </div>
        </div>
      </div>

      {/* Individual Source File Inspector & Direct Download */}
      <div className="rounded-2xl border border-white/10 bg-[#151820] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Kiểm tra &amp; tải từng tệp nguồn trong bộ APK Android 15
            </h3>
            <p className="text-xs text-slate-400">
              Nhấn nút Tải bên phải để tải toàn văn tệp hoàn chỉnh (hoặc tải toàn bộ trong file .ZIP ở trên).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={copyCode}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#1B1F29] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#232836]"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Đã chép' : 'Chép đoạn mã'}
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
