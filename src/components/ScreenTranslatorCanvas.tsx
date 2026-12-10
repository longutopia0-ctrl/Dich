import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Crop,
  Eye,
  EyeOff,
  GripHorizontal,
  HelpCircle,
  ImagePlus,
  Languages,
  Loader2,
  Lock,
  MonitorPlay,
  Move,
  Pause,
  Play,
  Plus,
  Save,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  CropRegion,
  DirectScreenQuestion,
  FrameTranslationResult,
  GenderType,
  TranslatedOverlay,
} from '../types/gameTranslator';
import { SAMPLE_GAME_FRAMES } from '../data/samplesAndLanguages';

interface ScreenTranslatorCanvasProps {
  currentImageDataUrl: string;
  onImageChange: (dataUrl: string, sourceLabel: string) => void;
  regions: CropRegion[];
  onRegionsChange: React.Dispatch<React.SetStateAction<CropRegion[]>>;
  translationResult: FrameTranslationResult | null;
  isTranslating: boolean;
  errorMessage: string | null;
  engineMode: 'cloud' | 'local';
  onSwitchToLocalMode?: () => void;
  onTranslateNow: (customImageOverride?: string, feedbackNote?: string) => void;
  onAnswerDirectQuestion: (
    question: DirectScreenQuestion,
    option: DirectScreenQuestion['options'][number]
  ) => void;
  onSaveOverlayToScript: (overlay: TranslatedOverlay) => void;
  onQuickSaveCharacter: (
    nameOriginal: string,
    nameTranslated: string,
    gender: GenderType,
    pronouns: string,
    visualNotes: string
  ) => void;
}

const REGION_LABELS = ['Hộp thoại', 'Tên NV', 'Kỹ năng', 'Nhiệm vụ', 'Lựa chọn'];

type DragAction =
  | { kind: 'move-frame'; id: string; startX: number; startY: number; origX: number; origY: number }
  | { kind: 'resize-frame'; id: string; startX: number; startY: number; origW: number; origH: number }
  | { kind: 'move-fab'; startX: number; startY: number; origX: number; origY: number }
  | { kind: 'draw-new'; startX: number; startY: number };

export const ScreenTranslatorCanvas: React.FC<ScreenTranslatorCanvasProps> = ({
  currentImageDataUrl,
  onImageChange,
  regions,
  onRegionsChange,
  translationResult,
  isTranslating,
  errorMessage,
  engineMode,
  onSwitchToLocalMode,
  onTranslateNow,
  onAnswerDirectQuestion,
  onSaveOverlayToScript,
  onQuickSaveCharacter,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);

  const [drawMode, setDrawMode] = useState(false);
  const [framesLocked, setFramesLocked] = useState(false);
  const [showOverlayOnScreen, setShowOverlayOnScreen] = useState(true);
  const activeRegionLabel = REGION_LABELS[0];
  const [dragAction, setDragAction] = useState<DragAction | null>(null);
  const [draftBox, setDraftBox] = useState<{ x: number; y: number; width: number; height: number } | null>(null);

  // Floating 1-tap "Dịch" dock position inside game canvas (% coordinates)
  const [fabPos, setFabPos] = useState<{ x: number; y: number }>({ x: 64, y: 12 });
  const fabMovedRef = useRef(false);

  const [streamMode, setStreamMode] = useState<'none' | 'screen' | 'camera'>('none');
  const [autoTranslateLive, setAutoTranslateLive] = useState(false);
  const [captureNotice, setCaptureNotice] = useState<string | null>(null);
  const [imageLoadFailed, setImageLoadFailed] = useState(false);

  // Stop active MediaStream cleanly on unmount
  useEffect(() => {
    return () => {
      if (liveStreamRef.current) {
        liveStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Auto capture & translate loop when live stream + autoTranslateLive active
  useEffect(() => {
    if (streamMode === 'none' || !autoTranslateLive) return;
    const timer = window.setInterval(() => {
      if (!isTranslating) {
        captureVideoFrameAndTranslate(true);
      }
    }, 4500);
    return () => window.clearInterval(timer);
  });

  // Support Ctrl+V paste screenshot directly
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            const reader = new FileReader();
            reader.onload = () => {
              if (typeof reader.result === 'string') {
                stopMediaStream();
                setImageLoadFailed(false);
                onImageChange(reader.result, 'Ảnh dán từ Clipboard');
              }
            };
            reader.readAsDataURL(blob);
          }
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  });

  const stopMediaStream = () => {
    if (liveStreamRef.current) {
      liveStreamRef.current.getTracks().forEach((t) => t.stop());
      liveStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStreamMode('none');
    setAutoTranslateLive(false);
  };

  const startScreenShare = async () => {
    setCaptureNotice(null);
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCaptureNotice(
        'Trình duyệt điện thoại không cho website tự quay màn hình game khác. Để có nút Dịch nổi đè lên game trên 1 máy Honor X50, hãy tải bộ APK ở tab "Model & APK". Hoặc dùng nút "Ảnh chụp game" bên cạnh để thử AI ngay.'
      );
      return;
    }
    try {
      stopMediaStream();
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 15, max: 30 } },
        audio: false,
      });
      liveStreamRef.current = stream;
      setStreamMode('screen');
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        stopMediaStream();
      });
    } catch {
      setCaptureNotice('Đã hủy chia sẻ màn hình hoặc trình duyệt chặn quyền quay màn hình.');
    }
  };

  const startCameraCapture = async () => {
    setCaptureNotice(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCaptureNotice('Thiết bị không hỗ trợ truy cập Camera từ trình duyệt.');
      return;
    }
    try {
      stopMediaStream();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      liveStreamRef.current = stream;
      setStreamMode('camera');
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
    } catch {
      setCaptureNotice('Không thể mở Camera. Vui lòng cấp quyền Camera hoặc tải ảnh màn hình.');
    }
  };

  const captureVideoFrameAndTranslate = (autoTriggered = false) => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;

    const canvas = document.createElement('canvas');
    const maxW = 1280;
    const scale = Math.min(1, maxW / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    if (!autoTriggered) {
      setImageLoadFailed(false);
    }
    onImageChange(dataUrl, streamMode === 'screen' ? 'Màn hình trực tiếp' : 'Camera trực tiếp');
    onTranslateNow(dataUrl);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopMediaStream();
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageLoadFailed(false);
        onImageChange(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Button-created movable & resizable translation frame
  const handleCreateMovableFrame = () => {
    setFramesLocked(false);
    setDrawMode(false);
    const offset = (regions.length % 4) * 5;
    const defaultLabel =
      regions.length === 0
        ? 'Hộp thoại'
        : regions.length === 1
        ? 'Tên NV'
        : activeRegionLabel;
    const isNameTag = defaultLabel === 'Tên NV';

    const newRegion: CropRegion = {
      id: `reg-${Date.now().toString(36)}`,
      label: defaultLabel,
      x: Number((isNameTag ? 8 + offset : 10 + offset).toFixed(1)),
      y: Number((isNameTag ? 52 + offset : 64 - offset).toFixed(1)),
      width: isNameTag ? 32 : 76,
      height: isNameTag ? 12 : 24,
    };
    onRegionsChange((prev) => [...prev, newRegion]);
  };

  const handleCycleFrameLabel = (regionId: string) => {
    onRegionsChange((prev) =>
      prev.map((r) => {
        if (r.id !== regionId) return r;
        const idx = REGION_LABELS.indexOf(r.label);
        const nextLabel = REGION_LABELS[(idx + 1) % REGION_LABELS.length];
        return { ...r, label: nextLabel };
      })
    );
  };

  const getRelativeCoords = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    const x = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
    return { x, y };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawMode || streamMode !== 'none') return;
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const coords = getRelativeCoords(e.clientX, e.clientY);
    setDragAction({ kind: 'draw-new', startX: coords.x, startY: coords.y });
    setDraftBox({ x: coords.x, y: coords.y, width: 0, height: 0 });
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragAction) return;
    const coords = getRelativeCoords(e.clientX, e.clientY);

    if (dragAction.kind === 'draw-new') {
      const x = Math.min(dragAction.startX, coords.x);
      const y = Math.min(dragAction.startY, coords.y);
      const width = Math.abs(coords.x - dragAction.startX);
      const height = Math.abs(coords.y - dragAction.startY);
      setDraftBox({ x, y, width, height });
      return;
    }

    if (dragAction.kind === 'move-frame') {
      const dx = coords.x - dragAction.startX;
      const dy = coords.y - dragAction.startY;
      onRegionsChange((prev) =>
        prev.map((reg) => {
          if (reg.id !== dragAction.id) return reg;
          const nextX = Math.max(0, Math.min(100 - reg.width, dragAction.origX + dx));
          const nextY = Math.max(0, Math.min(100 - reg.height, dragAction.origY + dy));
          return {
            ...reg,
            x: Number(nextX.toFixed(1)),
            y: Number(nextY.toFixed(1)),
          };
        })
      );
      return;
    }

    if (dragAction.kind === 'resize-frame') {
      const dx = coords.x - dragAction.startX;
      const dy = coords.y - dragAction.startY;
      onRegionsChange((prev) =>
        prev.map((reg) => {
          if (reg.id !== dragAction.id) return reg;
          const nextW = Math.max(12, Math.min(100 - reg.x, dragAction.origW + dx));
          const nextH = Math.max(8, Math.min(100 - reg.y, dragAction.origH + dy));
          return {
            ...reg,
            width: Number(nextW.toFixed(1)),
            height: Number(nextH.toFixed(1)),
          };
        })
      );
      return;
    }

    if (dragAction.kind === 'move-fab') {
      const dx = coords.x - dragAction.startX;
      const dy = coords.y - dragAction.startY;
      if (Math.hypot(dx, dy) > 1.2) {
        fabMovedRef.current = true;
      }
      setFabPos({
        x: Math.max(2, Math.min(68, Number((dragAction.origX + dx).toFixed(1)))),
        y: Math.max(2, Math.min(82, Number((dragAction.origY + dy).toFixed(1)))),
      });
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragAction) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (dragAction.kind === 'draw-new' && draftBox) {
      if (draftBox.width >= 4 && draftBox.height >= 4) {
        const newRegion: CropRegion = {
          id: `reg-${Date.now().toString(36)}`,
          label: activeRegionLabel,
          x: Number(draftBox.x.toFixed(1)),
          y: Number(draftBox.y.toFixed(1)),
          width: Number(draftBox.width.toFixed(1)),
          height: Number(draftBox.height.toFixed(1)),
        };
        onRegionsChange((prev) => [...prev, newRegion]);
      }
      setDraftBox(null);
      setDrawMode(false);
    }

    setDragAction(null);
  };

  const handleOneTapTranslate = () => {
    if (isTranslating) return;
    if (streamMode !== 'none') {
      captureVideoFrameAndTranslate(false);
    } else {
      onTranslateNow();
    }
  };

  const handleSelectSample = async (sampleUrl: string, title: string) => {
    stopMediaStream();
    setCaptureNotice(null);
    setImageLoadFailed(false);
    try {
      const resp = await fetch(sampleUrl);
      const blob = await resp.blob();
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          onImageChange(reader.result, title);
        }
      };
      reader.readAsDataURL(blob);
    } catch {
      onImageChange(sampleUrl, title);
    }
  };

  const genderLabel = (g: GenderType) => {
    if (g === 'male') return 'Nam';
    if (g === 'female') return 'Nữ';
    if (g === 'nonbinary') return 'Phi nhị nguyên';
    return 'Chưa rõ giới tính';
  };

  return (
    <div className="space-y-4">
      {/* Primary Action Toolbar: 1-Tap Dịch + Tạo khung di chuyển + Nguồn màn hình */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#151820] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOneTapTranslate}
            disabled={isTranslating || (streamMode === 'none' && !currentImageDataUrl)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-bold text-white shadow-lg shadow-blue-600/25 transition hover:bg-[#2563EB] active:scale-[0.98] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isTranslating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Languages className="h-4 w-4" />}
            {isTranslating ? 'AI đang đọc & dịch...' : regions.length > 0 ? `Dịch trong ${regions.length} khung` : 'Dịch màn hình ngay'}
          </button>

          <button
            type="button"
            onClick={handleCreateMovableFrame}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-600/20 px-3.5 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-600/30 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Tạo khung dịch
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1D222D] px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-[#252C3A] whitespace-nowrap shrink-0"
          >
            <Upload className="h-4 w-4" />
            Ảnh game
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="hidden"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={startScreenShare}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
              streamMode === 'screen'
                ? 'bg-[#3B82F6] text-white'
                : 'bg-[#1D222D] text-slate-300 hover:bg-[#252C3A]'
            }`}
          >
            <MonitorPlay className="h-4 w-4" />
            Quay màn
          </button>

          <button
            type="button"
            onClick={startCameraCapture}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition whitespace-nowrap shrink-0 ${
              streamMode === 'camera'
                ? 'bg-[#3B82F6] text-white'
                : 'bg-[#1D222D] text-slate-300 hover:bg-[#252C3A]'
            }`}
          >
            <Camera className="h-4 w-4" />
            Camera
          </button>

          {streamMode !== 'none' && (
            <>
              <button
                type="button"
                onClick={() => setAutoTranslateLive((v) => !v)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                  autoTranslateLive
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#1D222D] text-slate-200 hover:bg-[#252C3A]'
                }`}
              >
                {autoTranslateLive ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {autoTranslateLive ? 'Tự dịch 4.5s' : 'Tự dịch'}
              </button>
              <button
                type="button"
                onClick={stopMediaStream}
                className="inline-flex min-h-[40px] items-center rounded-xl border border-white/10 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/5 whitespace-nowrap shrink-0"
              >
                Dừng
              </button>
            </>
          )}
        </div>
      </div>

      {captureNotice && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/40 px-4 py-3 text-xs leading-relaxed text-amber-200">
          {captureNotice}
        </div>
      )}

      {errorMessage && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-950/50 px-4 py-3 text-xs leading-relaxed text-rose-200">
          <span>{errorMessage}</span>
          {engineMode === 'cloud' && onSwitchToLocalMode && (
            <button
              type="button"
              onClick={onSwitchToLocalMode}
              className="min-h-[34px] rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 whitespace-nowrap shrink-0"
            >
              Chuyển sang AI Local tải về máy
            </button>
          )}
        </div>
      )}

      {/* Frame Management Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {regions.length > 0 ? (
            <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200">
              Đang bật {regions.length} khung: AI chỉ dịch tiếng Việt bên trong khung (kéo để di chuyển, kéo góc ↘ để chỉnh cỡ)
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">
              Ấn nút <strong>Dịch</strong> nổi trên màn để AI đọc toàn bộ chữ game, hoặc bấm <strong>+ Tạo khung dịch</strong> để chỉ dịch đúng vùng bạn đặt khung.
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {regions.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setFramesLocked((v) => !v)}
                className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                  framesLocked
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                    : 'border-white/10 bg-[#151820] text-slate-300 hover:bg-[#1D222D]'
                }`}
              >
                {framesLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                {framesLocked ? 'Đã khóa khung' : 'Khóa khung'}
              </button>
              <button
                type="button"
                onClick={() => onRegionsChange([])}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-xs text-slate-300 hover:bg-white/5 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Xóa hết ({regions.length})
              </button>
            </>
          )}

          {streamMode === 'none' && (
            <button
              type="button"
              onClick={() => setDrawMode((v) => !v)}
              className={`inline-flex min-h-[36px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                drawMode
                  ? 'border-[#3B82F6] bg-[#3B82F6] text-white'
                  : 'border-white/10 bg-[#151820] text-slate-300 hover:bg-[#1D222D]'
              }`}
            >
              <Crop className="h-3.5 w-3.5" />
              {drawMode ? 'Kéo vẽ trên ảnh...' : 'Vẽ thêm khung'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowOverlayOnScreen((v) => !v)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#151820] px-2.5 py-1 text-xs text-slate-200 hover:bg-[#1D222D] whitespace-nowrap"
          >
            {showOverlayOnScreen ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {showOverlayOnScreen ? 'Hiện phụ đề' : 'Ẩn phụ đề'}
          </button>
        </div>
      </div>

      {/* Interactive Game Screen Canvas with Floating 1-Tap "Dịch" Button + Movable Frames */}
      <div
        ref={containerRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        style={{
          touchAction: drawMode || dragAction ? 'none' : 'auto',
        }}
        className={`relative overflow-hidden rounded-2xl border border-white/10 bg-[#0A0C10] select-none ${
          drawMode ? 'cursor-crosshair' : 'cursor-default'
        }`}
      >
        {streamMode !== 'none' ? (
          <video
            ref={videoRef}
            playsInline
            muted
            className="block w-full max-h-[64vh] object-contain bg-black"
          />
        ) : currentImageDataUrl && !imageLoadFailed ? (
          <img
            src={currentImageDataUrl}
            alt="Màn hình trò chơi đang dịch"
            referrerPolicy="no-referrer"
            onError={() => setImageLoadFailed(true)}
            draggable={false}
            className="block w-full max-h-[64vh] object-contain"
          />
        ) : (
          <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 bg-[#12151C] p-6 text-center">
            <ImagePlus className="h-10 w-10 text-slate-500" />
            <p className="text-sm font-medium text-slate-300">
              Chọn mẫu game bên dưới hoặc tải ảnh chụp màn hình Honor X50 để bắt đầu
            </p>
          </div>
        )}

        {/* Movable & Resizable Translation Frames */}
        {regions.map((reg, idx) => (
          <div
            key={reg.id}
            style={{
              left: `${reg.x}%`,
              top: `${reg.y}%`,
              width: `${reg.width}%`,
              height: `${reg.height}%`,
              touchAction: framesLocked ? 'auto' : 'none',
            }}
            onPointerDown={(e) => {
              if (framesLocked || drawMode) return;
              if ((e.target as HTMLElement).closest('button')) return;
              e.stopPropagation();
              containerRef.current?.setPointerCapture(e.pointerId);
              const coords = getRelativeCoords(e.clientX, e.clientY);
              setDragAction({
                kind: 'move-frame',
                id: reg.id,
                startX: coords.x,
                startY: coords.y,
                origX: reg.x,
                origY: reg.y,
              });
            }}
            className={`absolute z-15 rounded-xl border-2 transition-colors ${
              framesLocked
                ? 'pointer-events-none border-emerald-400/50 bg-emerald-400/5'
                : 'cursor-move border-[#3B82F6] bg-[#3B82F6]/12 shadow-[0_0_0_1px_rgba(0,0,0,0.45)]'
            }`}
          >
            {/* Top Frame Control Header */}
            <div className="pointer-events-auto absolute -top-7 left-0 flex items-center gap-1 rounded-lg bg-[#1D4ED8] px-2 py-0.5 text-[11px] font-semibold text-white shadow">
              {!framesLocked && <Move className="h-3 w-3 opacity-80" />}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCycleFrameLabel(reg.id);
                }}
                title="Chạm để đổi loại khung (Hộp thoại / Tên NV / Kỹ năng)"
                className="hover:underline"
              >
                #{idx + 1} {reg.label}
              </button>
              {!framesLocked && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRegionsChange((prev) => prev.filter((r) => r.id !== reg.id));
                  }}
                  className="ml-1 rounded px-1 hover:bg-black/30"
                  aria-label="Xóa khung"
                >
                  ×
                </button>
              )}
            </div>

            {/* Bottom-right Resize Grip */}
            {!framesLocked && (
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  containerRef.current?.setPointerCapture(e.pointerId);
                  const coords = getRelativeCoords(e.clientX, e.clientY);
                  setDragAction({
                    kind: 'resize-frame',
                    id: reg.id,
                    startX: coords.x,
                    startY: coords.y,
                    origW: reg.width,
                    origH: reg.height,
                  });
                }}
                title="Kéo góc để phóng to / thu nhỏ khung"
                style={{ touchAction: 'none' }}
                className="pointer-events-auto absolute -bottom-2 -right-2 flex h-6 w-6 cursor-nwse-resize items-center justify-center rounded-md border border-white/40 bg-[#2563EB] text-[10px] font-bold text-white shadow"
              >
                ↘
              </div>
            )}
          </div>
        ))}

        {/* Draft region while drawing */}
        {draftBox && (
          <div
            style={{
              left: `${draftBox.x}%`,
              top: `${draftBox.y}%`,
              width: `${draftBox.width}%`,
              height: `${draftBox.height}%`,
            }}
            className="pointer-events-none absolute z-20 rounded-lg border-2 border-dashed border-sky-400 bg-sky-400/15"
          />
        )}

        {/* Floating Draggable 1-Tap "Dịch" + "+ Khung" Pill right on the Screen */}
        <div
          style={{
            left: `${fabPos.x}%`,
            top: `${fabPos.y}%`,
            touchAction: 'none',
          }}
          className="pointer-events-auto absolute z-30 flex items-center gap-1 rounded-full border border-white/25 bg-[#0E131D]/92 p-1 shadow-2xl backdrop-blur-md"
        >
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              fabMovedRef.current = false;
              containerRef.current?.setPointerCapture(e.pointerId);
              const coords = getRelativeCoords(e.clientX, e.clientY);
              setDragAction({
                kind: 'move-fab',
                startX: coords.x,
                startY: coords.y,
                origX: fabPos.x,
                origY: fabPos.y,
              });
            }}
            title="Giữ & kéo để di chuyển nút Dịch"
            className="flex h-9 w-6 cursor-grab items-center justify-center rounded-full text-slate-400 hover:text-white active:cursor-grabbing"
          >
            <GripHorizontal className="h-4 w-4" />
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (!fabMovedRef.current) {
                handleOneTapTranslate();
              }
            }}
            disabled={isTranslating || (streamMode === 'none' && !currentImageDataUrl)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#3B82F6] px-3.5 text-xs font-bold text-white shadow hover:bg-[#2563EB] active:scale-95 disabled:opacity-60 whitespace-nowrap"
          >
            {isTranslating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Languages className="h-3.5 w-3.5" />}
            {isTranslating ? 'Đang dịch...' : 'Dịch'}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleCreateMovableFrame();
            }}
            title="Tạo mới 1 khung dịch di chuyển được"
            className="inline-flex h-9 items-center gap-1 rounded-full bg-emerald-600/90 px-2.5 text-[11px] font-semibold text-white hover:bg-emerald-500 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            Khung
          </button>
        </div>

        {/* AI Translated Subtitle Overlays anchored to screen */}
        {streamMode === 'none' &&
          showOverlayOnScreen &&
          translationResult?.overlays?.map((ov, i) => {
            const [ymin, xmin, ymax, xmax] = ov.box2d ?? [700, 100, 920, 900];
            const top = Math.max(2, Math.min(82, ymin / 10));
            const left = Math.max(2, Math.min(80, xmin / 10));
            const width = Math.max(22, Math.min(96 - left, (xmax - xmin) / 10));
            const height = Math.max(8, Math.min(96 - top, (ymax - ymin) / 10));

            return (
              <div
                key={`${ov.originalText}-${i}`}
                style={{
                  top: `${top}%`,
                  left: `${left}%`,
                  width: `${width}%`,
                  minHeight: `${height}%`,
                }}
                className="pointer-events-auto absolute z-20 flex flex-col justify-between rounded-xl border border-sky-400/40 bg-[#0B0D12]/92 p-2.5 text-left shadow-xl backdrop-blur-md"
              >
                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-400">
                  <span className="font-semibold text-sky-300">
                    {ov.speakerTranslated || ov.speakerOriginal || ov.kind}
                  </span>
                  <span>
                    {genderLabel(ov.detectedGender)} · {ov.pronounUsed}
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium leading-snug text-white sm:text-sm">
                  {ov.translatedText}
                </p>
              </div>
            );
          })}

        {/* Direct On-Screen AI Questions (e.g. Gender Clarification) */}
        {streamMode === 'none' &&
          translationResult?.directQuestions
            ?.filter((q) => !q.resolved)
            .map((q) => {
              const [ymin, xmin] = q.box2d ?? [180, 320];
              const top = Math.max(4, Math.min(60, ymin / 10));
              const left = Math.max(4, Math.min(54, xmin / 10));
              return (
                <div
                  key={q.id}
                  style={{ top: `${top}%`, left: `${left}%` }}
                  className="pointer-events-auto absolute z-30 w-[min(290px,88%)] rounded-2xl border border-amber-400/60 bg-[#141720]/95 p-3.5 shadow-xl backdrop-blur-md"
                >
                  <div className="flex items-start gap-2">
                    <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold text-amber-300">
                        AI hỏi trực tiếp · {q.characterName}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-100">{q.question}</p>
                    </div>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {q.options.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAnswerDirectQuestion(q, opt);
                        }}
                        className="min-h-[36px] rounded-lg border border-amber-400/30 bg-amber-500/15 px-2.5 py-1.5 text-xs font-medium text-amber-100 transition hover:bg-amber-500/30"
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
      </div>

      {/* Quick Sample Picker Strip */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Mẫu game thử nhanh (nhấn để nạp lên khung dịch)</span>
          <span className="hidden sm:inline">
            Mẹo: Bấm nút <strong>Dịch</strong> nổi ở góc ảnh, hoặc bấm <strong>+ Tạo khung dịch</strong> để đặt vùng dịch riêng
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {SAMPLE_GAME_FRAMES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => handleSelectSample(sample.imageUrl, sample.title)}
              className="group flex items-center gap-3 rounded-xl border border-white/10 bg-[#151820] p-2.5 text-left transition hover:border-[#3B82F6]/60 hover:bg-[#191E28]"
            >
              <img
                src={sample.imageUrl}
                alt={sample.title}
                referrerPolicy="no-referrer"
                className="h-14 w-20 shrink-0 rounded-lg object-cover bg-slate-900"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-100 group-hover:text-white">
                  {sample.title}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {sample.languageLabel} · {sample.genre}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Detailed Translation Cards & Character Memory Suggestions below screen */}
      {translationResult && (
        <div className="space-y-4 rounded-2xl border border-white/10 bg-[#151820] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Phụ đề &amp; Kết quả phân tích màn hình</h3>
              <p className="mt-0.5 text-xs text-slate-400">
                {translationResult.sceneSummary} · Ngôn ngữ gốc: {translationResult.detectedGameLanguage.toUpperCase()}
                {translationResult.modelUsed ? ` · Model: ${translationResult.modelUsed}` : ''}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {translationResult.overlays.map((ov, idx) => (
              <div
                key={`${ov.originalText}-${idx}`}
                className="rounded-xl bg-[#1B1F29] p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sky-300">
                      {ov.speakerTranslated || ov.speakerOriginal || 'Hệ thống / UI'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{genderLabel(ov.detectedGender)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Xưng hô: {ov.pronounUsed}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSaveOverlayToScript(ov)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#151820] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/10 whitespace-nowrap shrink-0"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Ghi kịch bản
                  </button>
                </div>
                <p className="mt-2 font-mono text-xs text-slate-400">{ov.originalText}</p>
                <p className="mt-1 text-sm font-medium leading-relaxed text-white">
                  {ov.translatedText}
                </p>
              </div>
            ))}
          </div>

          {translationResult.characterSuggestions?.length > 0 && (
            <div className="border-t border-white/10 pt-3">
              <p className="mb-2 text-xs font-semibold text-slate-300">
                Nhân vật AI phát hiện trên khung hình
              </p>
              <div className="flex flex-wrap gap-2">
                {translationResult.characterSuggestions.map((char, idx) => (
                  <div
                    key={`${char.nameOriginal}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#1B1F29] px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-white">
                        {char.nameTranslated} ({char.nameOriginal})
                      </span>
                      <span className="ml-2 text-slate-400">
                        {genderLabel(char.gender)} · {char.pronouns}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onQuickSaveCharacter(
                          char.nameOriginal,
                          char.nameTranslated,
                          char.gender,
                          char.pronouns,
                          char.visualNotes
                        )
                      }
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#3B82F6]/20 px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:bg-[#3B82F6]/30 whitespace-nowrap shrink-0"
                    >
                      {char.gender === 'unknown' ? <Plus className="h-3 w-3" /> : <Check className="h-3 w-3" />}
                      Nhớ nhân vật
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
