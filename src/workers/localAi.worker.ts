import { env, pipeline } from '@huggingface/transformers';

// Always cache downloaded models directly inside browser Cache Storage for offline on-device use
env.allowLocalModels = false;
env.useBrowserCache = true;

type PipelineInstance = (
  input: unknown,
  options?: Record<string, unknown>
) => Promise<unknown>;

const loadedPipelines = new Map<string, { task: 'translation' | 'text-generation'; pipe: PipelineInstance }>();

const NLLB_LANG_MAP: Record<string, string> = {
  vi: 'vie_Latn',
  en: 'eng_Latn',
  ja: 'jpn_Jpan',
  zh: 'zho_Hans',
  ko: 'kor_Hang',
  th: 'tha_Thai',
  fr: 'fra_Latn',
  de: 'deu_Deu',
  es: 'spa_Latn',
  id: 'ind_Latn',
};

const LANG_NAME_MAP: Record<string, string> = {
  vi: 'Vietnamese',
  en: 'English',
  ja: 'Japanese',
  zh: 'Chinese',
  ko: 'Korean',
  th: 'Thai',
  fr: 'French',
  de: 'German',
  es: 'Spanish',
  id: 'Indonesian',
};

async function supportsWebGpu(): Promise<boolean> {
  try {
    const nav = self.navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } };
    if (!nav?.gpu) return false;
    const adapter = await nav.gpu.requestAdapter();
    return Boolean(adapter);
  } catch {
    return false;
  }
}

async function getOrLoadModel(
  modelId: string,
  task: 'translation' | 'text-generation',
  dtype: string | undefined,
  requestId: string
): Promise<PipelineInstance> {
  const existing = loadedPipelines.get(modelId);
  if (existing) {
    return existing.pipe;
  }

  const useWebGpu = task === 'text-generation' && (await supportsWebGpu());
  const device: 'webgpu' | 'wasm' = useWebGpu ? 'webgpu' : 'wasm';

  const loadWithDevice = async (targetDevice: 'webgpu' | 'wasm') => {
    const options: Record<string, unknown> = {
      device: targetDevice,
      progress_callback: (progressInfo: {
        status?: string;
        progress?: number;
        file?: string;
        loaded?: number;
        total?: number;
      }) => {
        const pct =
          typeof progressInfo.progress === 'number'
            ? Math.round(progressInfo.progress)
            : progressInfo.loaded && progressInfo.total
            ? Math.round((progressInfo.loaded / progressInfo.total) * 100)
            : 0;
        self.postMessage({
          id: requestId,
          type: 'progress',
          modelId,
          status: progressInfo.status === 'ready' ? 'ready' : 'downloading',
          percent: Math.min(100, Math.max(0, pct)),
          file: progressInfo.file,
        });
      },
    };
    if (dtype) {
      options.dtype = dtype;
    }
    const created = await (pipeline as unknown as (
      t: string,
      m: string,
      o: Record<string, unknown>
    ) => Promise<PipelineInstance>)(task, modelId, options);
    return created;
  };

  let pipe: PipelineInstance;
  try {
    pipe = await loadWithDevice(device);
  } catch {
    // Fallback cleanly to WASM if WebGPU shader/adapter fails on mobile GPU
    pipe = await loadWithDevice('wasm');
  }

  loadedPipelines.set(modelId, { task, pipe });
  self.postMessage({
    id: requestId,
    type: 'progress',
    modelId,
    status: 'ready',
    percent: 100,
  });
  return pipe;
}

function extractAssistantReply(output: unknown): string {
  if (Array.isArray(output) && output.length > 0) {
    const first = output[0] as { generated_text?: unknown; translation_text?: string };
    if (typeof first.translation_text === 'string') {
      return first.translation_text.trim();
    }
    if (Array.isArray(first.generated_text)) {
      const lastMsg = first.generated_text[first.generated_text.length - 1] as { content?: string } | undefined;
      if (lastMsg && typeof lastMsg.content === 'string') {
        return lastMsg.content.trim();
      }
    }
    if (typeof first.generated_text === 'string') {
      return first.generated_text.trim();
    }
  }
  return '';
}

self.onmessage = async (event: MessageEvent) => {
  const payload = event.data;
  const { id, type } = payload;

  try {
    if (type === 'load') {
      await getOrLoadModel(payload.modelId, payload.task, payload.dtype, id);
      self.postMessage({ id, type: 'result', ok: true, modelId: payload.modelId });
      return;
    }

    if (type === 'translate') {
      const { modelId, task, dtype, text, sourceLang, targetLang, speakerInfo, genderRule, glossaryHint } =
        payload;
      const pipe = await getOrLoadModel(modelId, task, dtype, id);

      if (task === 'translation') {
        const srcNllb = NLLB_LANG_MAP[sourceLang] || 'eng_Latn';
        const tgtNllb = NLLB_LANG_MAP[targetLang] || 'vie_Latn';
        const out = await pipe(text, {
          src_lang: srcNllb,
          tgt_lang: tgtNllb,
          max_new_tokens: 180,
        });
        const translated = extractAssistantReply(out);
        self.postMessage({ id, type: 'result', translated: translated || text });
        return;
      }

      const tgtName = LANG_NAME_MAP[targetLang] || 'Vietnamese';
      const systemMsg = `You are a fast game dialogue translator. Translate the game text accurately into natural ${tgtName}. Output ONLY the translated text without quotes or explanations.`;
      const userMsg = `${speakerInfo ? `Speaker: ${speakerInfo}\n` : ''}${genderRule ? `Pronoun/Gender rule: ${genderRule}\n` : ''}${glossaryHint ? `Terms: ${glossaryHint}\n` : ''}Game text to translate:\n${text}`;

      const out = await pipe(
        [
          { role: 'system', content: systemMsg },
          { role: 'user', content: userMsg },
        ],
        {
          max_new_tokens: 180,
          do_sample: false,
        }
      );
      const translated = extractAssistantReply(out);
      self.postMessage({ id, type: 'result', translated: translated || text });
      return;
    }

    if (type === 'chat') {
      const { modelId, task, dtype, messages, systemInstruction, targetLang } = payload;
      const pipe = await getOrLoadModel(modelId, task, dtype, id);

      if (task === 'translation') {
        const lastUser = messages[messages.length - 1]?.content || '';
        const out = await pipe(lastUser, {
          src_lang: 'eng_Latn',
          tgt_lang: NLLB_LANG_MAP[targetLang] || 'vie_Latn',
          max_new_tokens: 180,
        });
        const reply = extractAssistantReply(out);
        self.postMessage({
          id,
          type: 'result',
          reply: `${reply}\n\n(Lưu ý: NLLB-200 là model chuyên dịch thuật. Để trò chuyện hỏi đáp tự do offline, hãy chọn Qwen 2.5 hoặc SmolLM2.)`,
        });
        return;
      }

      const chatMessages = [
        { role: 'system', content: systemInstruction },
        ...messages.slice(-6),
      ];
      const out = await pipe(chatMessages, {
        max_new_tokens: 240,
        do_sample: true,
        temperature: 0.6,
      });
      const reply = extractAssistantReply(out);
      self.postMessage({ id, type: 'result', reply: reply || 'Đã xử lý xong trên model cục bộ.' });
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    self.postMessage({ id, type: 'error', error: message });
  }
};
