import React from 'react';
import { CheckCircle2, Cloud, Cpu, Download, HardDrive, Loader2, Trash2 } from 'lucide-react';
import { CLOUD_MODEL_OPTIONS, LOCAL_MODELS_CATALOG } from '../data/samplesAndLanguages';
import {
  CloudModelId,
  EngineMode,
  LocalModelDownloadProgress,
  LocalModelId,
} from '../types/gameTranslator';

interface ModelManagerPanelProps {
  engineMode: EngineMode;
  onEngineModeChange: (mode: EngineMode) => void;
  cloudModel: CloudModelId;
  onCloudModelChange: (id: CloudModelId) => void;
  localModel: LocalModelId;
  onLocalModelChange: (id: LocalModelId) => void;
  cachedLocalModels: LocalModelId[];
  downloadProgress: LocalModelDownloadProgress | null;
  onDownloadLocalModel: (id: LocalModelId) => void;
  onClearLocalCache: () => void;
}

export const ModelManagerPanel: React.FC<ModelManagerPanelProps> = ({
  engineMode,
  onEngineModeChange,
  cloudModel,
  onCloudModelChange,
  localModel,
  onLocalModelChange,
  cachedLocalModels,
  downloadProgress,
  onDownloadLocalModel,
  onClearLocalCache,
}) => {
  return (
    <div className="space-y-4 rounded-2xl border border-white/10 bg-[#151820] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            Quản lý Model AI (Cloud API &amp; AI Local tải trực tiếp về máy)
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            AI Local tải thẳng bộ trọng số ONNX vào bộ nhớ thiết bị Honor X50 / trình duyệt và chạy hoàn toàn offline, không gọi API.
          </p>
        </div>

        <div className="flex items-center gap-1.5 rounded-xl bg-[#0E1015] p-1 border border-white/10">
          <button
            type="button"
            onClick={() => onEngineModeChange('cloud')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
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
            onClick={() => onEngineModeChange('local')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              engineMode === 'local'
                ? 'bg-emerald-600 text-white'
                : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <HardDrive className="h-3.5 w-3.5" />
            AI Local (Offline)
          </button>
        </div>
      </div>

      {/* Cloud Models */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-slate-300">Model Cloud (Có tự động dự phòng khi gặp lỗi 503)</div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {CLOUD_MODEL_OPTIONS.map((opt) => {
            const active = engineMode === 'cloud' && cloudModel === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onEngineModeChange('cloud');
                  onCloudModelChange(opt.id);
                }}
                className={`rounded-xl border p-3 text-left transition ${
                  active
                    ? 'border-[#3B82F6] bg-[#3B82F6]/15'
                    : 'border-white/10 bg-[#1B1F29] hover:border-white/25'
                }`}
              >
                <div className="text-xs font-semibold text-white">{opt.label}</div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{opt.note}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Downloadable Local ONNX Models */}
      <div className="space-y-2.5 border-t border-white/10 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-emerald-300">
              Model AI Local tải trực tiếp về máy (Không dùng API · Chạy WebGPU/WASM + Tesseract OCR)
            </div>
          </div>
          {cachedLocalModels.length > 0 && (
            <button
              type="button"
              onClick={onClearLocalCache}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-500/30 px-2.5 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Xóa bộ nhớ model ({cachedLocalModels.length})
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {LOCAL_MODELS_CATALOG.map((item) => {
            const isSelected = engineMode === 'local' && localModel === item.id;
            const isCached = cachedLocalModels.includes(item.id);
            const isDownloadingThis =
              downloadProgress?.modelId === item.id &&
              (downloadProgress.status === 'downloading' || downloadProgress.status === 'loading');

            return (
              <div
                key={item.id}
                className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                  isSelected
                    ? 'border-emerald-500 bg-emerald-500/10'
                    : 'border-white/10 bg-[#1B1F29]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onEngineModeChange('local');
                        onLocalModelChange(item.id);
                      }}
                      className="text-left"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                        <Cpu className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        <span>{item.name}</span>
                      </div>
                    </button>
                    <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                      {item.sizeLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-300">{item.ramRecommendation}</p>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{item.description}</p>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                  {isCached ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Đã tải trên máy · Sẵn sàng offline
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">Chưa tải về bộ nhớ máy</span>
                  )}

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onEngineModeChange('local');
                        onLocalModelChange(item.id);
                      }}
                      className={`min-h-[34px] rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                        isSelected
                          ? 'bg-emerald-600 text-white'
                          : 'border border-white/10 bg-[#151820] text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      {isSelected ? 'Đang chọn' : 'Chọn dùng'}
                    </button>

                    <button
                      type="button"
                      disabled={isDownloadingThis}
                      onClick={() => {
                        onEngineModeChange('local');
                        onLocalModelChange(item.id);
                        onDownloadLocalModel(item.id);
                      }}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#3B82F6] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#2563EB] disabled:opacity-60"
                    >
                      {isDownloadingThis ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      {isCached ? 'Nạp lại' : 'Tải về máy'}
                    </button>
                  </div>
                </div>

                {isDownloadingThis && downloadProgress && (
                  <div className="mt-2.5 space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-sky-300">
                      <span className="truncate max-w-[200px]">
                        {downloadProgress.file || downloadProgress.message || 'Đang tải trọng số...'}
                      </span>
                      <span className="font-mono tabular-nums">{downloadProgress.percent}%</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/40">
                      <div
                        className="h-full bg-emerald-400 transition-all duration-150"
                        style={{ width: `${downloadProgress.percent}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
