import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Save, Volume2, VolumeX } from 'lucide-react';
import { LIVE_VOICE_PRESETS, TARGET_LANGUAGES } from '../data/samplesAndLanguages';
import { LiveTranscriptItem } from '../types/gameTranslator';

interface LiveVoiceTranslatorProps {
  targetLanguage: string;
  onTargetLanguageChange: (code: string) => void;
  onSaveTranscriptToScript: (item: LiveTranscriptItem) => void;
}

function floatTo16BitPcmBase64(input: Float32Array): string {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function decodeBase64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export const LiveVoiceTranslator: React.FC<LiveVoiceTranslatorProps> = ({
  targetLanguage,
  onTargetLanguageChange,
  onSaveTranscriptToScript,
}) => {
  const [status, setStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [voicePreset, setVoicePreset] = useState('mirror');
  const [isMutedOutput, setIsMutedOutput] = useState(false);
  const [liveInputText, setLiveInputText] = useState('');
  const [liveOutputText, setLiveOutputText] = useState('');
  const [history, setHistory] = useState<LiveTranscriptItem[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const isMutedRef = useRef<boolean>(false);
  const pendingInputRef = useRef<string>('');
  const pendingOutputRef = useRef<string>('');
  const statusRef = useRef<'idle' | 'connecting' | 'live' | 'error'>('idle');

  useEffect(() => {
    isMutedRef.current = isMutedOutput;
  }, [isMutedOutput]);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const clearScheduledAudio = () => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    activeSourcesRef.current = [];
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  };

  const stopSession = () => {
    clearScheduledAudio();
    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'stop' }));
        }
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    if (pendingInputRef.current.trim() || pendingOutputRef.current.trim()) {
      setHistory((prev) => [
        {
          id: `live-${Date.now()}`,
          sourceText: pendingInputRef.current.trim(),
          translatedText: pendingOutputRef.current.trim(),
          timestamp: Date.now(),
        },
        ...prev,
      ]);
      pendingInputRef.current = '';
      pendingOutputRef.current = '';
      setLiveInputText('');
      setLiveOutputText('');
    }
    setStatus('idle');
  };

  useEffect(() => {
    return () => {
      stopSession();
    };
  }, []);

  const playPcm24kChunk = (base64Audio: string) => {
    if (isMutedRef.current) return;
    const ctx = outputCtxRef.current;
    if (!ctx) return;

    const floatData = decodeBase64PcmToFloat32(base64Audio);
    if (floatData.length === 0) return;

    const buffer = ctx.createBuffer(1, floatData.length, 24000);
    buffer.getChannelData(0).set(floatData);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    if (nextStartTimeRef.current < now) {
      nextStartTimeRef.current = now + 0.02;
    }
    source.start(nextStartTimeRef.current);
    nextStartTimeRef.current += buffer.duration;

    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
    };
  };

  const startSession = async () => {
    setErrorText(null);
    setStatus('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      // 16kHz PCM input, 24kHz PCM output per Live API rules
      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      await inputCtx.resume();
      await outputCtx.resume();

      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;
      nextStartTimeRef.current = outputCtx.currentTime;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live-translate`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            targetLanguageCode: targetLanguage,
            voicePreset,
          })
        );

        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (event) => {
          if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
          if (statusRef.current !== 'live') return;
          const samples = event.inputBuffer.getChannelData(0);
          const base64 = floatTo16BitPcmBase64(samples);
          wsRef.current.send(JSON.stringify({ audio: base64 }));
        };

        source.connect(processor);
        processor.connect(inputCtx.destination);
      };

      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        if (msg.status === 'connected') {
          setStatus('live');
          statusRef.current = 'live';
        } else if (msg.status === 'closed') {
          stopSession();
        } else if (msg.error) {
          setErrorText(msg.error);
          setStatus('error');
          stopSession();
        } else {
          if (msg.inputTranscript) {
            pendingInputRef.current += msg.inputTranscript;
            setLiveInputText(pendingInputRef.current);
          }
          if (msg.outputTranscript) {
            pendingOutputRef.current += msg.outputTranscript;
            setLiveOutputText(pendingOutputRef.current);
          }
          if (msg.audio) {
            playPcm24kChunk(msg.audio);
          }
          if (msg.interrupted) {
            clearScheduledAudio();
            if (pendingInputRef.current.trim() || pendingOutputRef.current.trim()) {
              setHistory((prev) => [
                {
                  id: `live-${Date.now()}`,
                  sourceText: pendingInputRef.current.trim(),
                  translatedText: pendingOutputRef.current.trim(),
                  timestamp: Date.now(),
                },
                ...prev,
              ]);
              pendingInputRef.current = '';
              pendingOutputRef.current = '';
              setLiveInputText('');
              setLiveOutputText('');
            }
          }
        }
      };

      ws.onerror = () => {
        setErrorText('Không thể kết nối WebSocket phiên dịch giọng nói.');
        setStatus('error');
        stopSession();
      };
    } catch {
      setErrorText('Không thể truy cập micro. Hãy cấp quyền Micro để dịch giọng thoại game trực tiếp.');
      setStatus('error');
      stopSession();
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-white/10 bg-[#151820] p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white">
              Dịch giọng nói &amp; Hội thoại trực tiếp
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Thu âm lời thoại cutscene, lồng tiếng NPC hoặc voice chat đồng đội (16kHz PCM) và phát bản dịch tức thì (24kHz).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsMutedOutput((m) => !m)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#1B1F29] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#232836]"
              aria-label={isMutedOutput ? 'Bật loa bản dịch' : 'Tắt loa bản dịch'}
            >
              {isMutedOutput ? <VolumeX className="h-4 w-4 text-amber-400" /> : <Volume2 className="h-4 w-4 text-sky-400" />}
              {isMutedOutput ? 'Đang tắt tiếng' : 'Phát giọng dịch'}
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1.5 text-xs">
            <span className="text-slate-400">Ngôn ngữ dịch đầu ra</span>
            <select
              value={targetLanguage}
              disabled={status === 'live' || status === 'connecting'}
              onChange={(e) => onTargetLanguageChange(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-white/10 bg-[#0E1015] px-3 py-2 text-xs text-white focus:border-[#3B82F6] focus:outline-none disabled:opacity-60"
            >
              {TARGET_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5 text-xs">
            <span className="text-slate-400">Giọng đọc bản dịch</span>
            <select
              value={voicePreset}
              disabled={status === 'live' || status === 'connecting'}
              onChange={(e) => setVoicePreset(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-white/10 bg-[#0E1015] px-3 py-2 text-xs text-white focus:border-[#3B82F6] focus:outline-none disabled:opacity-60"
            >
              {LIVE_VOICE_PRESETS.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          {status === 'live' || status === 'connecting' ? (
            <button
              type="button"
              onClick={stopSession}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-rose-500 active:scale-[0.98]"
            >
              <MicOff className="h-4 w-4" />
              {status === 'connecting' ? 'Đang mở luồng dịch...' : 'Dừng thu âm & dịch'}
            </button>
          ) : (
            <button
              type="button"
              onClick={startSession}
              className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#2563EB] active:scale-[0.98]"
            >
              <Mic className="h-4 w-4" />
              Bắt đầu dịch giọng nói trực tiếp
            </button>
          )}
        </div>

        {status === 'live' && (
          <div className="mt-3 flex items-center gap-2 text-xs text-emerald-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Đang nghe trực tiếp từ micro — hãy mở âm lượng game hoặc nói vào micro</span>
          </div>
        )}

        {errorText && (
          <div className="mt-3 rounded-xl border border-rose-500/30 bg-rose-950/50 px-3.5 py-2.5 text-xs text-rose-200">
            {errorText}
          </div>
        )}
      </div>

      {/* Live stream transcript cards */}
      {(liveInputText || liveOutputText) && (
        <div className="space-y-2 rounded-2xl border border-[#3B82F6]/30 bg-[#151820] p-4">
          <div className="text-[11px] font-semibold text-sky-300">Phiên thoại đang chạy</div>
          {liveInputText && (
            <p className="font-mono text-xs text-slate-300">Nghe được: {liveInputText}</p>
          )}
          {liveOutputText && (
            <p className="text-sm font-medium text-white">Bản dịch: {liveOutputText}</p>
          )}
        </div>
      )}

      {/* History of spoken cutscenes */}
      <div className="rounded-2xl border border-white/10 bg-[#151820] p-4">
        <h3 className="text-sm font-semibold text-white">Nhật ký lời thoại giọng nói</h3>
        {history.length === 0 ? (
          <p className="mt-2 text-xs text-slate-400">
            Chưa có đoạn thoại nào được ghi trong phiên này. Bấm bắt đầu để dịch thoại cutscene hoặc voice chat theo thời gian thực.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {history.map((item) => (
              <div key={item.id} className="rounded-xl bg-[#1B1F29] p-3">
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="tabular-nums">
                    {new Date(item.timestamp).toLocaleTimeString('vi-VN')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSaveTranscriptToScript(item)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10"
                  >
                    <Save className="h-3 w-3" />
                    Lưu kịch bản
                  </button>
                </div>
                {item.sourceText && (
                  <p className="mt-1.5 font-mono text-xs text-slate-400">{item.sourceText}</p>
                )}
                {item.translatedText && (
                  <p className="mt-1 text-sm font-medium text-white">{item.translatedText}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
