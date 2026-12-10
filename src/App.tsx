import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Cloud,
  Download,
  HardDrive,
  MessageSquare,
  Mic,
  Monitor,
  Smartphone,
} from 'lucide-react';
import {
  APP_LOGO_URL,
  CLOUD_MODEL_OPTIONS,
  DEFAULT_CHARACTERS,
  DEFAULT_GLOSSARY,
  GAME_GENRE_PRESETS,
  LOCAL_MODELS_CATALOG,
  SAMPLE_GAME_FRAMES,
  SOURCE_LANGUAGE_HINTS,
  TARGET_LANGUAGES,
} from './data/samplesAndLanguages';
import { useLocalStorageState } from './hooks/useLocalStorageState';
import {
  CharacterMemory,
  ChatMessage,
  CloudModelId,
  CropRegion,
  DirectScreenQuestion,
  EngineMode,
  FrameTranslationResult,
  GenderType,
  GlossaryTerm,
  LiveTranscriptItem,
  LocalModelDownloadProgress,
  LocalModelId,
  ScriptEntry,
  TranslatedOverlay,
} from './types/gameTranslator';
import {
  chatLocally,
  clearLocalModelCache,
  downloadLocalModel,
  inspectCachedLocalModels,
  translateFrameLocally,
} from './services/localAiEngine';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ScreenTranslatorCanvas } from './components/ScreenTranslatorCanvas';
import { LiveVoiceTranslator } from './components/LiveVoiceTranslator';
import { GameChatPanel } from './components/GameChatPanel';
import { CharacterAndScriptHub } from './components/CharacterAndScriptHub';
import { HonorX50AndroidKit } from './components/HonorX50AndroidKit';
import { ModelManagerPanel } from './components/ModelManagerPanel';

type ActiveTab = 'screen' | 'voice' | 'chat' | 'memory' | 'android';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('screen');

  // Engine & Model selection (Cloud API vs real downloadable Local AI)
  const [engineMode, setEngineMode] = useLocalStorageState<EngineMode>('vgl_engine_mode', 'cloud');
  const [cloudModel, setCloudModel] = useLocalStorageState<CloudModelId>('vgl_cloud_model', 'auto');
  const [localModel, setLocalModel] = useLocalStorageState<LocalModelId>(
    'vgl_local_model',
    LOCAL_MODELS_CATALOG[0].id
  );
  const [cachedLocalModels, setCachedLocalModels] = useState<LocalModelId[]>([]);
  const [localDownloadProgress, setLocalDownloadProgress] =
    useState<LocalModelDownloadProgress | null>(null);

  // Persistent local game context & memory
  const [gameTitle, setGameTitle] = useLocalStorageState<string>('vgl_game_title', 'Học Viện Ánh Trăng');
  const [gameGenre, setGameGenre] = useLocalStorageState<string>('vgl_game_genre', GAME_GENRE_PRESETS[0]);
  const [targetLanguage, setTargetLanguage] = useLocalStorageState<string>('vgl_target_lang', 'vi');
  const [sourceLanguageHint, setSourceLanguageHint] = useLocalStorageState<string>('vgl_source_hint', 'auto');
  const [autoRecordScript, setAutoRecordScript] = useLocalStorageState<boolean>('vgl_auto_script', true);

  const [characters, setCharacters] = useLocalStorageState<CharacterMemory[]>(
    'vgl_characters',
    DEFAULT_CHARACTERS
  );
  const [glossary, setGlossary] = useLocalStorageState<GlossaryTerm[]>(
    'vgl_glossary',
    DEFAULT_GLOSSARY
  );
  const [scriptEntries, setScriptEntries] = useLocalStorageState<ScriptEntry[]>(
    'vgl_script_entries',
    []
  );
  const [chatMessages, setChatMessages] = useLocalStorageState<ChatMessage[]>(
    'vgl_chat_messages',
    []
  );

  // Active frame & translation state
  const [currentImageDataUrl, setCurrentImageDataUrl] = useState<string>('');
  const [regions, setRegions] = useState<CropRegion[]>([]);
  const [translationResult, setTranslationResult] = useState<FrameTranslationResult | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const [isChatSending, setIsChatSending] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  // Inspect already-downloaded local ONNX models in browser cache
  useEffect(() => {
    inspectCachedLocalModels().then((list) => setCachedLocalModels(list));
  }, []);

  // Preload first sample frame into base64 data URL so AI Vision works immediately on first click
  useEffect(() => {
    let cancelled = false;
    const initialSample = SAMPLE_GAME_FRAMES[0];
    fetch(initialSample.imageUrl)
      .then((res) => res.blob())
      .then((blob) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (!cancelled && typeof reader.result === 'string') {
            setCurrentImageDataUrl(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      })
      .catch(() => {
        if (!cancelled) {
          setCurrentImageDataUrl(initialSample.imageUrl);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleDownloadLocalModel = async (modelId: LocalModelId) => {
    try {
      await downloadLocalModel(modelId, (p) => {
        setLocalDownloadProgress(p);
      });
      const updated = await inspectCachedLocalModels();
      setCachedLocalModels(updated.includes(modelId) ? updated : [...updated, modelId]);
      showToast('Đã tải xong model AI Local về máy — chạy được hoàn toàn offline!');
    } catch (err) {
      setLocalDownloadProgress({
        modelId,
        status: 'error',
        percent: 0,
        message: err instanceof Error ? err.message : 'Lỗi tải model về thiết bị.',
      });
      showToast(err instanceof Error ? err.message : 'Không thể tải model về máy.');
    }
  };

  const handleClearLocalCache = async () => {
    await clearLocalModelCache();
    setCachedLocalModels([]);
    setLocalDownloadProgress(null);
    showToast('Đã xóa bộ nhớ đệm model local trên thiết bị.');
  };

  const upsertCharacter = (
    char: Omit<CharacterMemory, 'id' | 'updatedAt'> & { id?: string }
  ) => {
    setCharacters((prev) => {
      const existingIdx = prev.findIndex(
        (c) =>
          (char.id && c.id === char.id) ||
          c.nameOriginal.toLowerCase() === char.nameOriginal.toLowerCase()
      );
      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          ...char,
          updatedAt: Date.now(),
        };
        return updated;
      }
      return [
        {
          id: `char-${Date.now().toString(36)}`,
          ...char,
          updatedAt: Date.now(),
        },
        ...prev,
      ];
    });
  };

  const appendOverlaysToScript = (overlays: TranslatedOverlay[]) => {
    const newLines: ScriptEntry[] = overlays
      .filter((ov) => ov.originalText.trim() || ov.translatedText.trim())
      .map((ov, index) => ({
        id: `scr-${Date.now().toString(36)}-${index}`,
        timestamp: Date.now(),
        gameTitle,
        speakerOriginal: ov.speakerOriginal || 'Hệ thống',
        speakerTranslated: ov.speakerTranslated || ov.speakerOriginal || 'Hệ thống',
        gender: ov.detectedGender || 'unknown',
        originalText: ov.originalText,
        translatedText: ov.translatedText,
        sceneTag: ov.kind,
      }));

    if (newLines.length > 0) {
      setScriptEntries((prev) => [...newLines, ...prev].slice(0, 500));
    }
  };

  const handleImageChange = (dataUrl: string, sourceLabel: string) => {
    setCurrentImageDataUrl(dataUrl);
    setTranslationResult(null);
    setTranslateError(null);
    const matchingSample = SAMPLE_GAME_FRAMES.find((s) => s.title === sourceLabel);
    if (matchingSample) {
      setGameTitle(matchingSample.title);
      setGameGenre(matchingSample.genre);
    }
  };

  const handleTranslateNow = async (
    customImageOverride?: string,
    feedbackNote?: string,
    overrideCharacters?: CharacterMemory[]
  ) => {
    const imageToSend = customImageOverride || currentImageDataUrl;
    if (!imageToSend) return;

    setIsTranslating(true);
    setTranslateError(null);

    try {
      if (engineMode === 'local') {
        const result = await translateFrameLocally({
          modelId: localModel,
          imageDataUrl: imageToSend,
          regions,
          sourceLanguageHint,
          targetLanguage,
          knownCharacters: overrideCharacters || characters,
          customGlossary: glossary,
          onProgress: (p) => setLocalDownloadProgress(p),
        });
        setCachedLocalModels((prev) => (prev.includes(localModel) ? prev : [...prev, localModel]));
        setTranslationResult(result);
        if (autoRecordScript && result.overlays?.length > 0) {
          appendOverlaysToScript(result.overlays);
        }
        return;
      }

      const mimeMatch = imageToSend.match(/^data:(image\/[a-zA-Z+]+);base64,/);
      const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

      const response = await fetch('/api/translate-frame', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: imageToSend,
          mimeType,
          targetLanguage,
          sourceLanguageHint,
          gameTitle,
          gameGenre,
          regions,
          knownCharacters: overrideCharacters || characters,
          customGlossary: glossary,
          quickMode: true,
          userFeedbackNote: feedbackNote || '',
          cloudModel,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Không thể dịch khung hình này.');
      }

      const result = data as FrameTranslationResult;
      setTranslationResult(result);

      if (autoRecordScript && result.overlays?.length > 0) {
        appendOverlaysToScript(result.overlays);
      }
    } catch (err) {
      setTranslateError(err instanceof Error ? err.message : 'Lỗi kết nối máy chủ dịch.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleAnswerDirectQuestion = (
    question: DirectScreenQuestion,
    option: DirectScreenQuestion['options'][number]
  ) => {
    let nextChars = characters;

    if (option.genderValue) {
      const updatedChar: CharacterMemory = {
        id: `char-${Date.now().toString(36)}`,
        nameOriginal: question.characterName,
        nameTranslated: question.characterName,
        gender: option.genderValue,
        pronouns: option.pronouns || (option.genderValue === 'female' ? 'Cô - tôi' : 'Anh - tôi'),
        visualNotes: 'Xác nhận trực tiếp trên màn hình',
        gameTitle,
        updatedAt: Date.now(),
      };
      const idx = characters.findIndex(
        (c) => c.nameOriginal.toLowerCase() === question.characterName.toLowerCase()
      );
      if (idx >= 0) {
        nextChars = [...characters];
        nextChars[idx] = { ...nextChars[idx], ...updatedChar, id: nextChars[idx].id };
      } else {
        nextChars = [updatedChar, ...characters];
      }
      setCharacters(nextChars);
    }

    setTranslationResult((prev) =>
      prev
        ? {
            ...prev,
            directQuestions: prev.directQuestions.map((q) =>
              q.id === question.id ? { ...q, resolved: true, chosenLabel: option.label } : q
            ),
          }
        : prev
    );

    showToast(`Đã nhớ: ${question.characterName} (${option.label}) — đang dịch lại...`);
    handleTranslateNow(undefined, option.instruction, nextChars);
  };

  const handleSendChatMessage = async (
    text: string,
    options: { attachFrame: boolean; useSearch: boolean }
  ) => {
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      text,
      timestamp: Date.now(),
      attachedImagePreview: options.attachFrame && engineMode === 'cloud' ? currentImageDataUrl : undefined,
    };

    setChatMessages((prev) => [...prev, userMsg]);
    setIsChatSending(true);

    try {
      if (engineMode === 'local') {
        const localRes = await chatLocally({
          modelId: localModel,
          message: text,
          history: chatMessages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
          gameTitle,
          gameGenre,
          targetLanguage,
          knownCharacters: characters,
          onProgress: (p) => setLocalDownloadProgress(p),
        });
        setCachedLocalModels((prev) => (prev.includes(localModel) ? prev : [...prev, localModel]));
        const assistantMsg: ChatMessage = {
          id: `msg-${Date.now() + 1}`,
          role: 'assistant',
          text: localRes.reply,
          timestamp: Date.now(),
          modelUsed: localRes.modelUsed,
        };
        setChatMessages((prev) => [...prev, assistantMsg]);
        return;
      }

      const mimeMatch = currentImageDataUrl.match(/^data:(image\/[a-zA-Z+]+);base64,/);
      const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: chatMessages.slice(-8).map((m) => ({ role: m.role, text: m.text })),
          imageBase64: options.attachFrame ? currentImageDataUrl : undefined,
          mimeType,
          targetLanguage,
          gameTitle,
          gameGenre,
          knownCharacters: characters,
          recentScript: scriptEntries.slice(0, 8),
          useSearchGrounding: options.useSearch,
          cloudModel,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Lỗi phản hồi từ AI.');
      }

      const appliedLabels: string[] = [];
      if (Array.isArray(data.appliedActions)) {
        for (const act of data.appliedActions) {
          if (act.type === 'saveCharacterGender' && act.payload) {
            const p = act.payload;
            upsertCharacter({
              nameOriginal: String(p.nameOriginal || 'Nhân vật'),
              nameTranslated: String(p.nameTranslated || p.nameOriginal || 'Nhân vật'),
              gender: (p.gender as GenderType) || 'unknown',
              pronouns: String(p.pronouns || 'Tôi - bạn'),
              visualNotes: String(p.visualNotes || ''),
              gameTitle,
            });
            appliedLabels.push(`${p.nameTranslated || p.nameOriginal}: ${p.gender}`);
          } else if (act.type === 'saveGlossaryTerm' && act.payload) {
            const p = act.payload;
            setGlossary((prev) => [
              {
                id: `term-${Date.now().toString(36)}`,
                original: String(p.original || ''),
                translated: String(p.translated || ''),
                category: (p.category as GlossaryTerm['category']) || 'lore',
              },
              ...prev,
            ]);
            appliedLabels.push(`Thuật ngữ ${p.original} → ${p.translated}`);
          }
        }
      }

      const assistantMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        text: data.reply,
        timestamp: Date.now(),
        sources: data.sources || [],
        appliedActions: appliedLabels,
        modelUsed: data.modelUsed,
      };
      setChatMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      const errorMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        role: 'assistant',
        text: err instanceof Error ? err.message : 'Không thể kết nối máy chủ trò chuyện.',
        timestamp: Date.now(),
      };
      setChatMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsChatSending(false);
    }
  };

  const handleSaveLiveTranscript = (item: LiveTranscriptItem) => {
    setScriptEntries((prev) => [
      {
        id: `scr-${Date.now().toString(36)}`,
        timestamp: item.timestamp,
        gameTitle,
        speakerOriginal: 'Thoại giọng nói',
        speakerTranslated: 'Thoại giọng nói',
        gender: 'unknown',
        originalText: item.sourceText || '(Âm thanh gốc)',
        translatedText: item.translatedText,
        sceneTag: 'voice',
      },
      ...prev,
    ]);
    showToast('Đã lưu lời thoại giọng nói vào Kịch bản.');
  };

  const activeLocalModelSpec =
    LOCAL_MODELS_CATALOG.find((m) => m.id === localModel) ?? LOCAL_MODELS_CATALOG[0];
  const activeCloudModelSpec =
    CLOUD_MODEL_OPTIONS.find((m) => m.id === cloudModel) ?? CLOUD_MODEL_OPTIONS[0];
  const activeModelLabel =
    engineMode === 'local' ? activeLocalModelSpec.name : activeCloudModelSpec.label;
  const isCurrentLocalCached = cachedLocalModels.includes(localModel);
  const isDownloadingCurrentLocal =
    localDownloadProgress?.modelId === localModel &&
    (localDownloadProgress.status === 'downloading' || localDownloadProgress.status === 'loading');

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: 'screen', label: 'Màn hình', icon: <Monitor className="h-5 w-5" /> },
    { id: 'voice', label: 'Giọng nói', icon: <Mic className="h-5 w-5" /> },
    { id: 'chat', label: 'Chat AI', icon: <MessageSquare className="h-5 w-5" /> },
    { id: 'memory', label: 'Nhân vật', icon: <BookOpen className="h-5 w-5" /> },
    { id: 'android', label: 'Model & APK', icon: <Smartphone className="h-5 w-5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#0E1015] text-[#F3F4F6] pb-20 lg:pb-8">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0E1015]/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('screen')}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            {!logoFailed ? (
              <img
                src={APP_LOGO_URL}
                alt="ViệtGame Lens"
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="h-7 w-7 rounded-lg object-cover"
              />
            ) : (
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#3B82F6] text-xs font-bold text-white">
                VG
              </span>
            )}
            <span className="font-display text-base font-bold tracking-tight text-white">
              ViệtGame Lens
            </span>
          </button>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === item.id
                    ? 'text-white after:absolute after:bottom-0 after:left-0 after:right-0 after:h-0.5 after:bg-[#3B82F6]'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center shrink-0">
            <PWAInstallButton onOpenAndroidGuide={() => setActiveTab('android')} />
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6 space-y-4">
        {/* Compact Game Session & AI Engine Selector Strip */}
        <section className="space-y-3 rounded-2xl border border-white/10 bg-[#151820] p-3">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 sm:gap-3">
            <label className="col-span-2 block space-y-1 sm:col-span-1">
              <span className="text-[11px] text-slate-400">Tên game đang chơi</span>
              <input
                type="text"
                value={gameTitle}
                onChange={(e) => setGameTitle(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0E1015] px-3 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Thể loại</span>
              <select
                value={gameGenre}
                onChange={(e) => setGameGenre(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0E1015] px-2.5 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
              >
                {GAME_GENRE_PRESETS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Ngôn ngữ game</span>
              <select
                value={sourceLanguageHint}
                onChange={(e) => setSourceLanguageHint(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0E1015] px-2.5 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
              >
                {SOURCE_LANGUAGE_HINTS.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">Dịch sang</span>
              <select
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0E1015] px-2.5 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
              >
                {TARGET_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex items-end">
              <button
                type="button"
                onClick={() => setAutoRecordScript((v) => !v)}
                className={`min-h-[40px] w-full rounded-xl border px-3 text-xs font-medium transition ${
                  autoRecordScript
                    ? 'border-[#3B82F6]/40 bg-[#3B82F6]/15 text-sky-200'
                    : 'border-white/10 bg-[#0E1015] text-slate-400'
                }`}
              >
                {autoRecordScript ? 'Tự ghi kịch bản: Bật' : 'Tự ghi kịch bản: Tắt'}
              </button>
            </div>
          </div>

          {/* Model & Runtime Switcher (Cloud API vs Downloadable Local AI) */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 pt-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-xl bg-[#0E1015] p-1 border border-white/10">
                <button
                  type="button"
                  onClick={() => setEngineMode('cloud')}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition whitespace-nowrap ${
                    engineMode === 'cloud'
                      ? 'bg-[#3B82F6] text-white'
                      : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <Cloud className="h-3.5 w-3.5" />
                  Cloud API
                </button>
                <button
                  type="button"
                  onClick={() => setEngineMode('local')}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition whitespace-nowrap ${
                    engineMode === 'local'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <HardDrive className="h-3.5 w-3.5" />
                  AI Local tải về máy
                </button>
              </div>

              {engineMode === 'cloud' ? (
                <select
                  aria-label="Chọn model Cloud"
                  value={cloudModel}
                  onChange={(e) => setCloudModel(e.target.value as CloudModelId)}
                  className="min-h-[38px] rounded-xl border border-white/10 bg-[#0E1015] px-3 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
                >
                  {CLOUD_MODEL_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  aria-label="Chọn model Local tải về máy"
                  value={localModel}
                  onChange={(e) => setLocalModel(e.target.value as LocalModelId)}
                  className="min-h-[38px] rounded-xl border border-emerald-500/30 bg-[#0E1015] px-3 text-xs text-white focus:border-emerald-500 focus:outline-none"
                >
                  {LOCAL_MODELS_CATALOG.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.sizeLabel})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {engineMode === 'local' && !isCurrentLocalCached && (
                <button
                  type="button"
                  disabled={isDownloadingCurrentLocal}
                  onClick={() => handleDownloadLocalModel(localModel)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-60 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  {isDownloadingCurrentLocal
                    ? `Đang tải ${localDownloadProgress?.percent ?? 0}%`
                    : `Tải ${activeLocalModelSpec.sizeLabel} về máy`}
                </button>
              )}

              {engineMode === 'local' && isCurrentLocalCached && (
                <span className="text-xs font-medium text-emerald-300">
                  Đã tải trên máy · Chạy không cần API
                </span>
              )}

              <button
                type="button"
                onClick={() => setActiveTab('android')}
                className="min-h-[36px] rounded-xl border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/5 whitespace-nowrap"
              >
                Quản lý model
              </button>
            </div>
          </div>

          {isDownloadingCurrentLocal && localDownloadProgress && (
            <div className="space-y-1 pt-1">
              <div className="flex items-center justify-between text-[11px] text-emerald-300">
                <span className="truncate max-w-[260px]">
                  Đang tải vào bộ nhớ máy: {localDownloadProgress.file || activeLocalModelSpec.name}
                </span>
                <span className="font-mono tabular-nums">{localDownloadProgress.percent}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/40">
                <div
                  className="h-full bg-emerald-400 transition-all duration-150"
                  style={{ width: `${localDownloadProgress.percent}%` }}
                />
              </div>
            </div>
          )}
        </section>

        {/* Tab Views */}
        {activeTab === 'screen' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-8">
              <ScreenTranslatorCanvas
                currentImageDataUrl={currentImageDataUrl}
                onImageChange={handleImageChange}
                regions={regions}
                onRegionsChange={setRegions}
                translationResult={translationResult}
                isTranslating={isTranslating}
                errorMessage={translateError}
                engineMode={engineMode}
                onSwitchToLocalMode={() => {
                  setEngineMode('local');
                  setTranslateError(null);
                  showToast('Đã chuyển sang AI Local tải về máy.');
                }}
                onTranslateNow={(overrideImg, note) => handleTranslateNow(overrideImg, note)}
                onAnswerDirectQuestion={handleAnswerDirectQuestion}
                onSaveOverlayToScript={(ov) => {
                  appendOverlaysToScript([ov]);
                  showToast('Đã lưu câu thoại vào Kịch bản.');
                }}
                onQuickSaveCharacter={(orig, trans, g, pronouns, notes) => {
                  upsertCharacter({
                    nameOriginal: orig,
                    nameTranslated: trans,
                    gender: g,
                    pronouns,
                    visualNotes: notes,
                    gameTitle,
                  });
                  showToast(`Đã ghi nhớ ${trans} (${g === 'male' ? 'Nam' : g === 'female' ? 'Nữ' : 'Chưa rõ'}).`);
                }}
              />
            </div>

            <div className="hidden lg:block lg:col-span-4">
              <GameChatPanel
                messages={chatMessages}
                isSending={isChatSending}
                onSendMessage={handleSendChatMessage}
                hasCurrentFrame={Boolean(currentImageDataUrl)}
                engineMode={engineMode}
                activeModelLabel={activeModelLabel}
              />
            </div>
          </div>
        )}

        {activeTab === 'voice' && (
          <div className="mx-auto max-w-4xl">
            <LiveVoiceTranslator
              targetLanguage={targetLanguage}
              onTargetLanguageChange={setTargetLanguage}
              onSaveTranscriptToScript={handleSaveLiveTranscript}
            />
          </div>
        )}

        {activeTab === 'chat' && (
          <div className="mx-auto max-w-3xl">
            <GameChatPanel
              messages={chatMessages}
              isSending={isChatSending}
              onSendMessage={handleSendChatMessage}
              hasCurrentFrame={Boolean(currentImageDataUrl)}
              engineMode={engineMode}
              activeModelLabel={activeModelLabel}
            />
          </div>
        )}

        {activeTab === 'memory' && (
          <CharacterAndScriptHub
            gameTitle={gameTitle}
            characters={characters}
            onUpsertCharacter={(c) => {
              upsertCharacter(c);
              showToast(`Đã lưu nhân vật ${c.nameTranslated}.`);
            }}
            onDeleteCharacter={(id) =>
              setCharacters((prev) => prev.filter((item) => item.id !== id))
            }
            glossary={glossary}
            onAddGlossaryTerm={(term) =>
              setGlossary((prev) => [
                { id: `term-${Date.now().toString(36)}`, ...term },
                ...prev,
              ])
            }
            onDeleteGlossaryTerm={(id) =>
              setGlossary((prev) => prev.filter((item) => item.id !== id))
            }
            scriptEntries={scriptEntries}
            onDeleteScriptEntry={(id) =>
              setScriptEntries((prev) => prev.filter((item) => item.id !== id))
            }
            onClearScript={() => setScriptEntries([])}
          />
        )}

        {activeTab === 'android' && (
          <div className="space-y-4">
            <ModelManagerPanel
              engineMode={engineMode}
              onEngineModeChange={setEngineMode}
              cloudModel={cloudModel}
              onCloudModelChange={setCloudModel}
              localModel={localModel}
              onLocalModelChange={setLocalModel}
              cachedLocalModels={cachedLocalModels}
              downloadProgress={localDownloadProgress}
              onDownloadLocalModel={handleDownloadLocalModel}
              onClearLocalCache={handleClearLocalCache}
            />
            <HonorX50AndroidKit />
          </div>
        )}
      </main>

      {/* Mobile Thumb-Zone Bottom Navigation Bar */}
      <nav
        aria-label="Điều hướng chính trên di động"
        className="fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe border-t border-white/10 bg-[#0E1015]/95 backdrop-blur-md lg:hidden"
      >
        <div className="grid h-full grid-cols-5 items-center">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  active ? 'text-[#3B82F6]' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.icon}
                <span className="truncate max-w-[68px]">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {toastMessage && (
        <div className="fixed bottom-20 right-4 z-50 rounded-xl border border-white/15 bg-[#171A21] px-4 py-2.5 text-xs font-medium text-white shadow-xl lg:bottom-5">
          {toastMessage}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
