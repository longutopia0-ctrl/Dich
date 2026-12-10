import { createWorker } from 'tesseract.js';
import {
  CharacterMemory,
  CropRegion,
  DirectScreenQuestion,
  FrameTranslationResult,
  GlossaryTerm,
  LocalModelDownloadProgress,
  LocalModelId,
  TranslatedOverlay,
} from '../types/gameTranslator';
import { LOCAL_MODELS_CATALOG } from '../data/samplesAndLanguages';

let workerInstance: Worker | null = null;
let reqCounter = 0;

type PendingResolver = {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  onProgress?: (p: LocalModelDownloadProgress) => void;
};

const pendingRequests = new Map<string, PendingResolver>();

function getWorker(): Worker {
  if (!workerInstance) {
    workerInstance = new Worker(new URL('../workers/localAi.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerInstance.onmessage = (event: MessageEvent) => {
      const data = event.data;
      const pending = pendingRequests.get(data.id);
      if (!pending) return;

      if (data.type === 'progress') {
        pending.onProgress?.({
          modelId: data.modelId,
          status: data.status,
          percent: data.percent ?? 0,
          file: data.file,
        });
      } else if (data.type === 'result') {
        pendingRequests.delete(data.id);
        pending.resolve(data);
      } else if (data.type === 'error') {
        pendingRequests.delete(data.id);
        pending.reject(new Error(data.error || 'Lỗi xử lý AI Local trên thiết bị.'));
      }
    };
    workerInstance.onerror = (err) => {
      const error = new Error(err.message || 'Web Worker AI Local gặp lỗi.');
      for (const [id, p] of pendingRequests.entries()) {
        p.reject(error);
        pendingRequests.delete(id);
      }
    };
  }
  return workerInstance;
}

function postToWorker<T>(
  payload: Record<string, unknown>,
  onProgress?: (p: LocalModelDownloadProgress) => void
): Promise<T> {
  const id = `local-${++reqCounter}`;
  const worker = getWorker();
  return new Promise<T>((resolve, reject) => {
    pendingRequests.set(id, {
      resolve: resolve as (v: unknown) => void,
      reject,
      onProgress,
    });
    worker.postMessage({ id, ...payload });
  });
}

export async function inspectCachedLocalModels(): Promise<LocalModelId[]> {
  if (typeof window === 'undefined' || !('caches' in window)) return [];
  try {
    const cacheNames = await window.caches.keys();
    const matched: Set<LocalModelId> = new Set();
    for (const name of cacheNames) {
      if (!name.includes('transformers')) continue;
      const cache = await window.caches.open(name);
      const keys = await cache.keys();
      for (const req of keys) {
        for (const item of LOCAL_MODELS_CATALOG) {
          if (req.url.includes(item.id) || req.url.includes(encodeURIComponent(item.id))) {
            if (req.url.endsWith('.onnx') || req.url.includes('onnx')) {
              matched.add(item.id);
            }
          }
        }
      }
    }
    return Array.from(matched);
  } catch {
    return [];
  }
}

export async function clearLocalModelCache(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  const cacheNames = await window.caches.keys();
  for (const name of cacheNames) {
    if (name.includes('transformers')) {
      await window.caches.delete(name);
    }
  }
}

export async function downloadLocalModel(
  modelId: LocalModelId,
  onProgress: (p: LocalModelDownloadProgress) => void
): Promise<void> {
  const spec = LOCAL_MODELS_CATALOG.find((m) => m.id === modelId);
  if (!spec) throw new Error('Không tìm thấy thông tin model local.');

  onProgress({ modelId, status: 'downloading', percent: 2, message: 'Đang kết nối tải model về bộ nhớ máy...' });
  await postToWorker(
    {
      type: 'load',
      modelId: spec.id,
      task: spec.task,
      dtype: spec.dtype,
    },
    onProgress
  );
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể đọc ảnh để quét OCR cục bộ.'));
    img.src = src;
  });
}

function cropImageToDataUrl(
  img: HTMLImageElement,
  regionPct: { x: number; y: number; width: number; height: number }
): string {
  const sx = Math.max(0, Math.round((regionPct.x / 100) * img.naturalWidth));
  const sy = Math.max(0, Math.round((regionPct.y / 100) * img.naturalHeight));
  const sw = Math.max(16, Math.round((regionPct.width / 100) * img.naturalWidth));
  const sh = Math.max(16, Math.round((regionPct.height / 100) * img.naturalHeight));

  const scale = sw < 600 ? 2 : 1;
  const canvas = document.createElement('canvas');
  canvas.width = sw * scale;
  canvas.height = sh * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

function mapSourceHintToTesseract(hint: string): string {
  if (hint === 'ja') return 'jpn+eng';
  if (hint === 'zh') return 'chi_sim+chi_tra+eng';
  if (hint === 'ko') return 'kor+eng';
  if (hint === 'en') return 'eng';
  return 'eng+jpn+chi_sim';
}

function detectLanguageCodeFromText(text: string): string {
  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(text)) return 'ja';
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh';
  if (/[\uAC00-\uD7AF]/.test(text)) return 'ko';
  return 'en';
}

function parseSpeakerAndDialogue(raw: string): { speaker: string; body: string } {
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  const bracketMatch = cleaned.match(/^[【\[「]([^】\]」]{1,24})[】\]」]\s*(.+)$/);
  if (bracketMatch) {
    return { speaker: bracketMatch[1].trim(), body: bracketMatch[2].trim() };
  }
  const colonMatch = cleaned.match(/^([A-Za-z\u00C0-\u1EF9\u3040-\u30FF\u4E00-\u9FFF]{2,20})\s*[:：]\s*(.+)$/);
  if (colonMatch) {
    return { speaker: colonMatch[1].trim(), body: colonMatch[2].trim() };
  }
  return { speaker: '', body: cleaned };
}

export async function translateFrameLocally(params: {
  modelId: LocalModelId;
  imageDataUrl: string;
  regions: CropRegion[];
  sourceLanguageHint: string;
  targetLanguage: string;
  knownCharacters: CharacterMemory[];
  customGlossary: GlossaryTerm[];
  onProgress?: (p: LocalModelDownloadProgress) => void;
}): Promise<FrameTranslationResult> {
  const spec = LOCAL_MODELS_CATALOG.find((m) => m.id === params.modelId);
  if (!spec) throw new Error('Model local chưa được chọn.');

  // 1. Ensure model is loaded into browser Worker first
  await postToWorker(
    { type: 'load', modelId: spec.id, task: spec.task, dtype: spec.dtype },
    params.onProgress
  );

  // 2. Local OCR on user-drawn regions OR default dialogue region
  const img = await loadHtmlImage(params.imageDataUrl);
  const scanRegions: Array<CropRegion> =
    params.regions.length > 0
      ? params.regions
      : [
          { id: 'auto-dialogue', label: 'Hộp thoại', x: 5, y: 66, width: 90, height: 31 },
          { id: 'auto-side', label: 'Thông tin phụ', x: 66, y: 5, width: 32, height: 70 },
        ];

  const tessLang = mapSourceHintToTesseract(params.sourceLanguageHint);
  const ocrWorker = await createWorker(tessLang);

  const extractedBlocks: Array<{
    region: CropRegion;
    text: string;
  }> = [];

  try {
    for (const reg of scanRegions) {
      const cropUrl = cropImageToDataUrl(img, reg);
      if (!cropUrl) continue;
      const { data } = await ocrWorker.recognize(cropUrl);
      const txt = (data.text || '').trim();
      if (txt.length >= 2) {
        extractedBlocks.push({ region: reg, text: txt });
      }
    }
  } finally {
    await ocrWorker.terminate();
  }

  if (extractedBlocks.length === 0) {
    return {
      sceneSummary: 'AI Local OCR chưa đọc được chữ rõ trên vùng chọn. Hãy kéo khung khoanh sát vào hộp thoại game.',
      detectedGameLanguage: params.sourceLanguageHint === 'auto' ? 'en' : params.sourceLanguageHint,
      modelUsed: `${spec.name} (Offline Local)`,
      overlays: [],
      directQuestions: [],
      characterSuggestions: [],
    };
  }

  let explicitSpeaker = '';
  const bodyBlocks: Array<{ region: CropRegion; text: string }> = [];
  for (const blk of extractedBlocks) {
    if (blk.region.label === 'Tên NV') {
      explicitSpeaker = blk.text.replace(/\s+/g, ' ').trim();
    } else {
      bodyBlocks.push(blk);
    }
  }
  const blocksToTranslate = bodyBlocks.length > 0 ? bodyBlocks : extractedBlocks;

  const overlays: TranslatedOverlay[] = [];
  const directQuestions: DirectScreenQuestion[] = [];
  const characterSuggestions: FrameTranslationResult['characterSuggestions'] = [];

  for (const block of blocksToTranslate) {
    const { speaker: parsedSpeaker, body } = parseSpeakerAndDialogue(block.text);
    const speaker = explicitSpeaker || parsedSpeaker;
    const detectedLang =
      params.sourceLanguageHint !== 'auto'
        ? params.sourceLanguageHint
        : detectLanguageCodeFromText(block.text);

    const matchedChar = speaker
      ? params.knownCharacters.find(
          (c) =>
            c.nameOriginal.toLowerCase() === speaker.toLowerCase() ||
            c.nameTranslated.toLowerCase() === speaker.toLowerCase()
        )
      : undefined;

    const gender = matchedChar?.gender ?? 'unknown';
    const pronouns = matchedChar?.pronouns ?? 'Tôi - bạn';
    const genderRule =
      matchedChar && matchedChar.gender !== 'unknown'
        ? `Character ${matchedChar.nameTranslated} is ${matchedChar.gender}. Use pronouns: ${matchedChar.pronouns}.`
        : '';

    const glossaryHint = params.customGlossary
      .slice(0, 6)
      .map((g) => `${g.original}=${g.translated}`)
      .join(', ');

    const res = await postToWorker<{ translated: string }>({
      type: 'translate',
      modelId: spec.id,
      task: spec.task,
      dtype: spec.dtype,
      text: body,
      sourceLang: detectedLang,
      targetLang: params.targetLanguage,
      speakerInfo: matchedChar?.nameTranslated || speaker,
      genderRule,
      glossaryHint,
    });

    let finalTranslated = res.translated || body;
    if (matchedChar?.gender === 'female') {
      finalTranslated = finalTranslated.replace(/\b(anh ấy|hắn ta|hắn|cậu ấy)\b/gi, 'cô ấy');
    } else if (matchedChar?.gender === 'male') {
      finalTranslated = finalTranslated.replace(/\b(cô ấy|nàng ta|nàng|chị ấy)\b/gi, 'anh ấy');
    }

    const box2d: [number, number, number, number] = [
      Math.round(block.region.y * 10),
      Math.round(block.region.x * 10),
      Math.round((block.region.y + block.region.height) * 10),
      Math.round((block.region.x + block.region.width) * 10),
    ];

    const needsClarification = Boolean(speaker && !matchedChar);

    overlays.push({
      regionId: block.region.id,
      box2d,
      kind: block.region.label === 'Kỹ năng' ? 'skill' : 'dialogue',
      speakerOriginal: speaker,
      speakerTranslated: matchedChar?.nameTranslated || speaker,
      detectedGender: gender,
      originalText: block.text,
      translatedText: finalTranslated,
      pronounUsed: pronouns,
      needsClarification,
    });

    if (needsClarification && speaker) {
      directQuestions.push({
        id: `q-local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        box2d: [Math.max(50, box2d[0] - 260), Math.min(520, box2d[1] + 80), box2d[0], box2d[3]],
        characterName: speaker,
        question: `AI Local chưa có dữ liệu giới tính của "${speaker}". Đây là Nam hay Nữ để nhớ xưng hô?`,
        questionType: 'gender',
        options: [
          {
            label: 'Nam (Anh / Hắn)',
            genderValue: 'male',
            pronouns: 'Anh - tôi',
            instruction: `${speaker} là Nam`,
          },
          {
            label: 'Nữ (Cô / Nàng)',
            genderValue: 'female',
            pronouns: 'Cô - tôi',
            instruction: `${speaker} là Nữ`,
          },
        ],
      });

      characterSuggestions.push({
        nameOriginal: speaker,
        nameTranslated: speaker,
        gender: 'unknown',
        pronouns: 'Tôi - bạn',
        visualNotes: 'Phát hiện bởi AI Local OCR trên thiết bị',
      });
    }
  }

  return {
    sceneSummary: `Đã quét OCR cục bộ & dịch offline trên máy bằng ${spec.name}.`,
    detectedGameLanguage: detectLanguageCodeFromText(extractedBlocks[0].text),
    modelUsed: `${spec.name} (Offline Local)`,
    overlays,
    directQuestions,
    characterSuggestions,
  };
}

export async function chatLocally(params: {
  modelId: LocalModelId;
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  gameTitle: string;
  gameGenre: string;
  targetLanguage: string;
  knownCharacters: CharacterMemory[];
  onProgress?: (p: LocalModelDownloadProgress) => void;
}): Promise<{ reply: string; modelUsed: string }> {
  const spec = LOCAL_MODELS_CATALOG.find((m) => m.id === params.modelId);
  if (!spec) throw new Error('Model local chưa được chọn.');

  const charSummary = params.knownCharacters
    .map((c) => `${c.nameTranslated} (${c.gender}, ${c.pronouns})`)
    .join('; ');

  const systemInstruction = `You are a concise game translation assistant running locally offline. Game: ${params.gameTitle} (${params.gameGenre}). Target language: ${params.targetLanguage}. Known characters: ${charSummary || 'None'}. Answer in Vietnamese clearly and briefly.`;

  const formatted = [
    ...params.history.slice(-4).map((m) => ({ role: m.role, content: m.text })),
    { role: 'user', content: params.message },
  ];

  const res = await postToWorker<{ reply: string }>(
    {
      type: 'chat',
      modelId: spec.id,
      task: spec.task,
      dtype: spec.dtype,
      messages: formatted,
      systemInstruction,
      targetLang: params.targetLanguage,
    },
    params.onProgress
  );

  return {
    reply: res.reply,
    modelUsed: `${spec.name} (Offline Local)`,
  };
}
