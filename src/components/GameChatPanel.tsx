import React, { useState } from 'react';
import { ExternalLink, Globe, Image as ImageIcon, Loader2, Send } from 'lucide-react';
import { ChatMessage } from '../types/gameTranslator';

interface GameChatPanelProps {
  messages: ChatMessage[];
  isSending: boolean;
  onSendMessage: (text: string, options: { attachFrame: boolean; useSearch: boolean }) => void;
  hasCurrentFrame: boolean;
  engineMode: 'cloud' | 'local';
  activeModelLabel: string;
}

const QUICK_PROMPTS = [
  'Nhìn ảnh màn hình và cho biết nhân vật đang nói là nam hay nữ?',
  'Tra cứu cốt truyện và tên tiếng Việt chuẩn của nhân vật này trên web',
  'Giải thích bảng kỹ năng / nhiệm vụ đang hiển thị trên màn hình',
  'Đổi toàn bộ cách xưng hô sang văn phong kiếm hiệp cổ trang',
];

export const GameChatPanel: React.FC<GameChatPanelProps> = ({
  messages,
  isSending,
  onSendMessage,
  hasCurrentFrame,
  engineMode,
  activeModelLabel,
}) => {
  const [input, setInput] = useState('');
  const [attachFrame, setAttachFrame] = useState(true);
  const [useSearch, setUseSearch] = useState(true);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    onSendMessage(trimmed, { attachFrame: attachFrame && hasCurrentFrame, useSearch });
    setInput('');
  };

  return (
    <div className="flex h-full min-h-[500px] flex-col rounded-2xl border border-white/10 bg-[#151820]">
      {/* Chat header */}
      <div className="border-b border-white/10 px-4 py-3">
        <h2 className="text-sm font-semibold text-white">Trò chuyện &amp; Tra cứu cùng AI</h2>
        <p className="mt-0.5 text-xs text-slate-400">
          {engineMode === 'local'
            ? `Đang chạy AI Local trên máy (${activeModelLabel}) — không gọi API.`
            : `Đang dùng ${activeModelLabel} · Hỗ trợ tra cứu web & nhìn ảnh màn hình.`}
        </p>
      </div>

      {/* Messages list */}
      <div className="flex-1 space-y-3 overflow-y-auto p-4 max-h-[55vh] lg:max-h-[460px]">
        {messages.length === 0 ? (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-slate-400">
              Bạn có thể gửi ảnh màn hình đang chơi, hỏi AI phân tích giới tính nhân vật để nhớ xưng hô, hoặc bật tra cứu web để tìm wiki chuẩn của game.
            </p>
            <div className="space-y-1.5">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() =>
                    onSendMessage(prompt, {
                      attachFrame: attachFrame && hasCurrentFrame,
                      useSearch,
                    })
                  }
                  className="block w-full min-h-[40px] rounded-xl border border-white/10 bg-[#1B1F29] px-3 py-2 text-left text-xs text-slate-200 transition hover:border-[#3B82F6]/50 hover:bg-[#222836]"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed sm:text-sm ${
                  msg.role === 'user'
                    ? 'bg-[#3B82F6] text-white'
                    : 'border border-white/10 bg-[#1B1F29] text-slate-100'
                }`}
              >
                {msg.attachedImagePreview && (
                  <img
                    src={msg.attachedImagePreview}
                    alt="Khung hình đính kèm"
                    referrerPolicy="no-referrer"
                    className="mb-2 max-h-28 rounded-lg object-cover"
                  />
                )}
                <p className="whitespace-pre-wrap">{msg.text}</p>

                {msg.appliedActions && msg.appliedActions.length > 0 && (
                  <div className="mt-2 border-t border-white/10 pt-2 text-[11px] text-emerald-300">
                    {msg.appliedActions.map((act, idx) => (
                      <div key={idx}>Đã cập nhật bộ nhớ: {act}</div>
                    ))}
                  </div>
                )}

                {msg.sources && msg.sources.length > 0 && (
                  <div className="mt-2 border-t border-white/10 pt-2 space-y-1">
                    <div className="text-[11px] font-semibold text-slate-400">Nguồn tra cứu web:</div>
                    {msg.sources.slice(0, 4).map((src, i) => (
                      <a
                        key={`${src.uri}-${i}`}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-[11px] text-sky-300 hover:underline truncate"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0" />
                        <span className="truncate">{src.title}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
              <span className="mt-1 px-1 text-[10px] text-slate-500 tabular-nums">
                {new Date(msg.timestamp).toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                {msg.modelUsed ? ` · ${msg.modelUsed}` : ''}
              </span>
            </div>
          ))
        )}

        {isSending && (
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-[#3B82F6]" />
            <span>AI đang phân tích &amp; tra cứu thông tin game...</span>
          </div>
        )}
      </div>

      {/* Input controls */}
      <form onSubmit={handleSubmit} className="border-t border-white/10 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAttachFrame((v) => !v)}
            disabled={!hasCurrentFrame}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium transition whitespace-nowrap shrink-0 ${
              attachFrame && hasCurrentFrame
                ? 'bg-[#3B82F6]/20 text-sky-300 border border-[#3B82F6]/40'
                : 'bg-[#1B1F29] text-slate-400 border border-white/10'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            {attachFrame && hasCurrentFrame ? 'Đang gửi kèm màn hình' : 'Không kèm ảnh'}
          </button>

          {engineMode === 'cloud' && (
            <button
              type="button"
              onClick={() => setUseSearch((v) => !v)}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium transition whitespace-nowrap shrink-0 ${
                useSearch
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-[#1B1F29] text-slate-400 border border-white/10'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              {useSearch ? 'Đang bật tra cứu Web' : 'Tắt tra cứu Web'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Hỏi AI về nhân vật, giới tính, cốt truyện..."
            className="min-h-[44px] flex-1 rounded-xl border border-white/10 bg-[#0E1015] px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#3B82F6] focus:outline-none sm:text-sm"
          />
          <button
            type="submit"
            disabled={!input.trim() || isSending}
            aria-label="Gửi tin nhắn"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#3B82F6] px-4 text-white transition hover:bg-[#2563EB] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
