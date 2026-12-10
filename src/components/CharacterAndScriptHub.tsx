import React, { useState } from 'react';
import { BookOpen, Download, Plus, Search, Trash2, Users } from 'lucide-react';
import {
  CharacterMemory,
  GenderType,
  GlossaryTerm,
  ScriptEntry,
} from '../types/gameTranslator';

interface CharacterAndScriptHubProps {
  gameTitle: string;
  characters: CharacterMemory[];
  onUpsertCharacter: (char: Omit<CharacterMemory, 'id' | 'updatedAt'> & { id?: string }) => void;
  onDeleteCharacter: (id: string) => void;
  glossary: GlossaryTerm[];
  onAddGlossaryTerm: (term: Omit<GlossaryTerm, 'id'>) => void;
  onDeleteGlossaryTerm: (id: string) => void;
  scriptEntries: ScriptEntry[];
  onDeleteScriptEntry: (id: string) => void;
  onClearScript: () => void;
}

export const CharacterAndScriptHub: React.FC<CharacterAndScriptHubProps> = ({
  gameTitle,
  characters,
  onUpsertCharacter,
  onDeleteCharacter,
  glossary,
  onAddGlossaryTerm,
  onDeleteGlossaryTerm,
  scriptEntries,
  onDeleteScriptEntry,
  onClearScript,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'characters' | 'script' | 'glossary'>('characters');
  const [searchQuery, setSearchQuery] = useState('');

  // New Character Form
  const [nameOriginal, setNameOriginal] = useState('');
  const [nameTranslated, setNameTranslated] = useState('');
  const [gender, setGender] = useState<GenderType>('female');
  const [pronouns, setPronouns] = useState('Cô ấy - tôi');
  const [visualNotes, setVisualNotes] = useState('');

  // New Glossary Form
  const [termOrig, setTermOrig] = useState('');
  const [termTrans, setTermTrans] = useState('');
  const [termCat, setTermCat] = useState<GlossaryTerm['category']>('skill');

  const handleAddCharacter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameOriginal.trim() && !nameTranslated.trim()) return;
    onUpsertCharacter({
      nameOriginal: nameOriginal.trim() || nameTranslated.trim(),
      nameTranslated: nameTranslated.trim() || nameOriginal.trim(),
      gender,
      pronouns: pronouns.trim() || 'Tôi - bạn',
      visualNotes: visualNotes.trim(),
      gameTitle,
    });
    setNameOriginal('');
    setNameTranslated('');
    setVisualNotes('');
  };

  const handleAddGlossary = (e: React.FormEvent) => {
    e.preventDefault();
    if (!termOrig.trim() || !termTrans.trim()) return;
    onAddGlossaryTerm({
      original: termOrig.trim(),
      translated: termTrans.trim(),
      category: termCat,
    });
    setTermOrig('');
    setTermTrans('');
  };

  const exportScript = (format: 'txt' | 'srt' | 'json') => {
    let content = '';
    const filename = `kich-ban-game-${new Date().toISOString().slice(0, 10)}.${format}`;

    if (format === 'json') {
      content = JSON.stringify({ gameTitle, characters, scriptEntries }, null, 2);
    } else if (format === 'srt') {
      content = scriptEntries
        .map((entry, idx) => {
          const startSec = idx * 4;
          const endSec = startSec + 3;
          const fmt = (s: number) => {
            const hrs = String(Math.floor(s / 3600)).padStart(2, '0');
            const mins = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
            const secs = String(s % 60).padStart(2, '0');
            return `${hrs}:${mins}:${secs},000`;
          };
          return `${idx + 1}\n${fmt(startSec)} --> ${fmt(endSec)}\n[${entry.speakerTranslated || entry.speakerOriginal}] ${entry.translatedText}\n`;
        })
        .join('\n');
    } else {
      content = scriptEntries
        .map(
          (entry) =>
            `[${new Date(entry.timestamp).toLocaleTimeString('vi-VN')}] ${entry.speakerTranslated || entry.speakerOriginal} (${genderText(entry.gender)}):\nGốc: ${entry.originalText}\nDịch: ${entry.translatedText}\n`
        )
        .join('\n');
    }

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const genderText = (g: GenderType) => {
    if (g === 'male') return 'Nam';
    if (g === 'female') return 'Nữ';
    if (g === 'nonbinary') return 'Phi nhị nguyên';
    return 'Chưa rõ';
  };

  const filteredScript = scriptEntries.filter((entry) => {
    const q = searchQuery.toLowerCase();
    if (!q) return true;
    return (
      entry.originalText.toLowerCase().includes(q) ||
      entry.translatedText.toLowerCase().includes(q) ||
      entry.speakerTranslated.toLowerCase().includes(q) ||
      entry.speakerOriginal.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      {/* Sub-tab selector */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#151820] p-1.5 border border-white/10">
        <button
          type="button"
          onClick={() => setActiveSubTab('characters')}
          className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
            activeSubTab === 'characters'
              ? 'bg-[#3B82F6] text-white'
              : 'text-slate-300 hover:bg-white/5'
          }`}
        >
          <Users className="h-4 w-4" />
          Nhớ Nam/Nữ ({characters.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('script')}
          className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
            activeSubTab === 'script'
              ? 'bg-[#3B82F6] text-white'
              : 'text-slate-300 hover:bg-white/5'
          }`}
        >
          <BookOpen className="h-4 w-4" />
          Kịch bản ({scriptEntries.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveSubTab('glossary')}
          className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
            activeSubTab === 'glossary'
              ? 'bg-[#3B82F6] text-white'
              : 'text-slate-300 hover:bg-white/5'
          }`}
        >
          Thuật ngữ ({glossary.length})
        </button>
      </div>

      {/* Tab 1: Character Gender Memory */}
      {activeSubTab === 'characters' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <form
            onSubmit={handleAddCharacter}
            className="space-y-3 rounded-2xl border border-white/10 bg-[#151820] p-4 lg:col-span-5"
          >
            <h3 className="text-sm font-semibold text-white">Thêm / Cập nhật nhân vật</h3>
            <p className="text-xs text-slate-400">
              AI sẽ tự động áp dụng đúng giới tính và ngôi xưng đã lưu mỗi khi thấy nhân vật này xuất hiện trên màn hình.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={nameOriginal}
                onChange={(e) => setNameOriginal(e.target.value)}
                placeholder="Tên gốc (vd: アルス)"
                className="min-h-[44px] rounded-xl border border-white/10 bg-[#0E1015] px-3 text-xs text-white placeholder:text-slate-500 focus:border-[#3B82F6] focus:outline-none"
              />
              <input
                type="text"
                value={nameTranslated}
                onChange={(e) => setNameTranslated(e.target.value)}
                placeholder="Tên dịch (vd: Arus)"
                className="min-h-[44px] rounded-xl border border-white/10 bg-[#0E1015] px-3 text-xs text-white placeholder:text-slate-500 focus:border-[#3B82F6] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as GenderType)}
                className="min-h-[44px] rounded-xl border border-white/10 bg-[#0E1015] px-3 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
              >
                <option value="female">Nữ</option>
                <option value="male">Nam</option>
                <option value="nonbinary">Phi nhị nguyên</option>
                <option value="unknown">Chưa rõ</option>
              </select>
              <input
                type="text"
                value={pronouns}
                onChange={(e) => setPronouns(e.target.value)}
                placeholder="Xưng hô (vd: Huynh - muội)"
                className="min-h-[44px] rounded-xl border border-white/10 bg-[#0E1015] px-3 text-xs text-white placeholder:text-slate-500 focus:border-[#3B82F6] focus:outline-none"
              />
            </div>

            <input
              type="text"
              value={visualNotes}
              onChange={(e) => setVisualNotes(e.target.value)}
              placeholder="Đặc điểm nhận diện (vd: tóc bạc, áo giáp xanh)"
              className="w-full min-h-[44px] rounded-xl border border-white/10 bg-[#0E1015] px-3 text-xs text-white placeholder:text-slate-500 focus:border-[#3B82F6] focus:outline-none"
            />

            <button
              type="submit"
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2563EB]"
            >
              <Plus className="h-4 w-4" />
              Lưu vào bộ nhớ nhân vật
            </button>
          </form>

          <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#151820] p-4 lg:col-span-7">
            <h3 className="text-sm font-semibold text-white">Danh sách nhân vật đã ghi nhớ</h3>
            {characters.length === 0 ? (
              <p className="text-xs text-slate-400">Chưa có nhân vật nào được lưu.</p>
            ) : (
              <div className="divide-y divide-white/10">
                {characters.map((c) => (
                  <div key={c.id} className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-white">
                          {c.nameTranslated} ({c.nameOriginal})
                        </span>
                        <span aria-hidden="true" className="text-slate-500">·</span>
                        <span
                          className={
                            c.gender === 'female'
                              ? 'font-medium text-pink-300'
                              : c.gender === 'male'
                              ? 'font-medium text-sky-300'
                              : 'text-amber-300'
                          }
                        >
                          {genderText(c.gender)}
                        </span>
                        <span aria-hidden="true" className="text-slate-500">·</span>
                        <span className="text-slate-300">Xưng hô: {c.pronouns}</span>
                      </div>
                      {c.visualNotes && (
                        <p className="mt-1 text-xs text-slate-400">{c.visualNotes}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpsertCharacter({
                            ...c,
                            gender: c.gender === 'male' ? 'female' : 'male',
                            pronouns: c.gender === 'male' ? 'Cô - tôi' : 'Anh - tôi',
                          })
                        }
                        className="min-h-[36px] rounded-lg border border-white/10 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10 whitespace-nowrap"
                      >
                        Đổi Nam/Nữ
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCharacter(c.id)}
                        aria-label="Xóa nhân vật"
                        className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Script Recorder */}
      {activeSubTab === 'script' && (
        <div className="space-y-3 rounded-2xl border border-white/10 bg-[#151820] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">Kịch bản &amp; Nhật ký nhận diện</h3>
              <p className="text-xs text-slate-400">
                Tự động lưu từng câu thoại đã dịch, hỗ trợ tìm kiếm và xuất file phụ đề hoặc văn bản.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportScript('txt')}
                disabled={scriptEntries.length === 0}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1D222D] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#252C3A] disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                Xuất .TXT
              </button>
              <button
                type="button"
                onClick={() => exportScript('srt')}
                disabled={scriptEntries.length === 0}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1D222D] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#252C3A] disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                Xuất .SRT
              </button>
              {scriptEntries.length > 0 && (
                <button
                  type="button"
                  onClick={onClearScript}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-rose-500/30 px-3 py-1.5 text-xs text-rose-300 hover:bg-rose-500/10"
                >
                  Xóa hết
                </button>
              )}
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm lời thoại, tên nhân vật trong kịch bản..."
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0E1015] pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-[#3B82F6] focus:outline-none"
            />
          </div>

          {filteredScript.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              Chưa có dòng kịch bản nào. Hãy dịch màn hình hoặc ghi âm hội thoại để lưu vào đây.
            </p>
          ) : (
            <div className="divide-y divide-white/10">
              {filteredScript.map((entry) => (
                <div key={entry.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="font-semibold text-sky-300">
                        {entry.speakerTranslated || entry.speakerOriginal || 'Hệ thống'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{genderText(entry.gender)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        {new Date(entry.timestamp).toLocaleTimeString('vi-VN')}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-xs text-slate-400">{entry.originalText}</p>
                    <p className="mt-1 text-sm font-medium text-white">{entry.translatedText}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteScriptEntry(entry.id)}
                    aria-label="Xóa dòng kịch bản"
                    className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-500 hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Glossary */}
      {activeSubTab === 'glossary' && (
        <div className="space-y-4 rounded-2xl border border-white/10 bg-[#151820] p-4">
          <form onSubmit={handleAddGlossary} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={termOrig}
              onChange={(e) => setTermOrig(e.target.value)}
              placeholder="Từ gốc (vd: Smite)"
              className="min-h-[44px] flex-1 min-w-[140px] rounded-xl border border-white/10 bg-[#0E1015] px-3 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
            />
            <input
              type="text"
              value={termTrans}
              onChange={(e) => setTermTrans(e.target.value)}
              placeholder="Nghĩa cố định (vd: Trừng Phạt)"
              className="min-h-[44px] flex-1 min-w-[140px] rounded-xl border border-white/10 bg-[#0E1015] px-3 text-xs text-white focus:border-[#3B82F6] focus:outline-none"
            />
            <select
              value={termCat}
              onChange={(e) => setTermCat(e.target.value as GlossaryTerm['category'])}
              className="min-h-[44px] rounded-xl border border-white/10 bg-[#0E1015] px-3 text-xs text-white"
            >
              <option value="skill">Kỹ năng</option>
              <option value="item">Vật phẩm</option>
              <option value="lore">Địa danh / Môn phái</option>
              <option value="ui">Giao diện</option>
            </select>
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#3B82F6] px-4 text-xs font-semibold text-white hover:bg-[#2563EB]"
            >
              <Plus className="h-4 w-4" />
              Thêm
            </button>
          </form>

          <div className="divide-y divide-white/10">
            {glossary.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                <div>
                  <span className="font-mono text-slate-300">{item.original}</span>
                  <span className="mx-2 text-slate-500">→</span>
                  <span className="font-semibold text-white">{item.translated}</span>
                  <span className="ml-2 text-slate-400">({item.category})</span>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteGlossaryTerm(item.id)}
                  aria-label="Xóa thuật ngữ"
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-500 hover:text-rose-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
