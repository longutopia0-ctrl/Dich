import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  FunctionDeclaration,
  LiveServerMessage,
  Modality,
  ThinkingLevel,
  Type,
} from '@google/genai';
import { ai, liveAi } from './server/geminiClient.ts';
import { ANDROID_FILES, getAndroidProjectZipBuffer } from './server/androidProjectBuilder.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '18mb' }));

const ALLOWED_CLOUD_MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;
type ValidCloudModel = (typeof ALLOWED_CLOUD_MODELS)[number];

function resolveModelChain(requested?: string): ValidCloudModel[] {
  if (requested === 'gemini-3.5-flash-lite') {
    return ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'];
  }
  return ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'];
}

function isRetryableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('500') ||
    msg.includes('504') ||
    msg.includes('DEADLINE_EXCEEDED')
  );
}

function formatApiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message:
        'API key chưa hợp lệ hoặc thiếu quyền. Hãy kiểm tra Settings > Secrets, hoặc chuyển sang chế độ AI Local tải về máy (không dùng API).',
    };
  }
  if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
    return {
      status: 503,
      message:
        'Máy chủ model AI Cloud đang quá tải tạm thời (503) dù đã tự chuyển model dự phòng. Bạn có thể bấm thử lại sau vài giây hoặc chuyển sang AI Local tải trực tiếp về máy.',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message:
        'Đã chạm giới hạn lượt gọi miễn phí (429). Bạn có thể đợi vài giây hoặc chuyển sang AI Local tải về máy để dịch miễn phí không giới hạn.',
    };
  }
  return { status: 500, message: 'Lỗi xử lý AI từ máy chủ. Vui lòng thử lại hoặc dùng chế độ AI Local.' };
}

async function runWithModelFallback<T>(
  requestedModel: string | undefined,
  executor: (model: ValidCloudModel) => Promise<T>
): Promise<{ result: T; modelUsed: ValidCloudModel }> {
  const chain = resolveModelChain(requestedModel);
  let lastErr: unknown;

  for (const model of chain) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const result = await executor(model);
        return { result, modelUsed: model };
      } catch (err) {
        lastErr = err;
        if (!isRetryableError(err)) {
          throw err;
        }
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 750));
        }
      }
    }
  }

  throw lastErr;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
});

app.get('/api/download/android-project.zip', (_req, res) => {
  const zipBuffer = getAndroidProjectZipBuffer();
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="VietGameLens-Android15-HonorX50.zip"'
  );
  res.setHeader('Content-Length', String(zipBuffer.length));
  res.send(zipBuffer);
});

app.get('/api/download/android-file', (req, res) => {
  const filePath = typeof req.query.path === 'string' ? req.query.path : '';
  const content = ANDROID_FILES[filePath];
  if (!content) {
    return res.status(404).json({ error: 'Không tìm thấy tệp mã nguồn được yêu cầu.' });
  }
  const filename = path.basename(filePath);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(content);
});

app.post('/api/translate-frame', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        error: 'Chưa cấu hình GEMINI_API_KEY trong Settings > Secrets. Bạn vẫn có thể dùng chế độ AI Local tải về máy.',
      });
    }

    const {
      imageBase64,
      mimeType = 'image/jpeg',
      targetLanguage = 'vi',
      sourceLanguageHint = 'auto',
      gameTitle = 'Chưa rõ tên game',
      gameGenre = 'RPG / Visual Novel',
      regions = [],
      knownCharacters = [],
      customGlossary = [],
      quickMode = true,
      userFeedbackNote = '',
      cloudModel = 'auto',
    } = req.body ?? {};

    if (!imageBase64 || typeof imageBase64 !== 'string') {
      return res.status(400).json({ error: 'Thiếu dữ liệu ảnh màn hình trò chơi.' });
    }

    const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;

    const regionsPrompt =
      Array.isArray(regions) && regions.length > 0
        ? `NGƯỜI CHƠI ĐÃ TẠO ${regions.length} KHUNG DỊCH CỐ ĐỊNH TRÊN MÀN HÌNH (tọa độ % 0..100): ${JSON.stringify(regions)}.
CHỈ ĐƯỢC PHÉP ĐỌC VÀ DỊCH SANG TIẾNG VIỆT ĐÚNG PHẦN CHỮ NẰM BÊN TRONG CÁC KHUNG NÀY (gán đúng regionId và box2d khớp từng khung). TUYỆT ĐỐI KHÔNG dịch văn bản nằm ngoài các khung đã tạo.
Nếu có khung nhãn "Tên NV" và khung nhãn "Hộp thoại", hãy dùng tên nhân vật từ khung "Tên NV" làm người nói cho khung "Hộp thoại" và kiểm tra giới tính Nam/Nữ.`
        : 'Người chơi chưa tạo khung riêng (chế độ đọc toàn màn hình). Hãy tự động nhận diện toàn bộ chữ thoại, bảng tên, kỹ năng, nhiệm vụ quan trọng trên màn hình game và trả về tọa độ box2d [ymin, xmin, ymax, xmax] theo thang 0..1000.';

    const memoryPrompt =
      Array.isArray(knownCharacters) && knownCharacters.length > 0
        ? `Hồ sơ nhân vật đã ghi nhớ (BẮT BUỘC tuân thủ giới tính và đại từ xưng hô này): ${JSON.stringify(knownCharacters)}`
        : 'Chưa có nhân vật nào trong bộ nhớ cho game này.';

    const glossaryPrompt =
      Array.isArray(customGlossary) && customGlossary.length > 0
        ? `Thuật ngữ cố định: ${JSON.stringify(customGlossary)}`
        : '';

    const systemInstruction = `Bạn là chuyên gia dịch thuật game trực tiếp trên màn hình di động (đặc biệt tối ưu tiếng Việt tự nhiên theo ngữ cảnh game: Tiên hiệp, JRPG, Anime, Chiến thuật).
Nhiệm vụ của bạn:
1. Nhìn trực tiếp ảnh màn hình game, đọc chữ gốc (Nhật, Trung, Hàn, Anh, Thái, v.v.), dịch sang ngôn ngữ đích (${targetLanguage}).
2. QUAN TRỌNG VỀ GIỚI TÍNH (NAM / NỮ): Quan sát khuôn mặt, trang phục, tên nhân vật và đối chiếu với Hồ sơ nhân vật đã ghi nhớ.
   - Nếu nhận ra rõ Nam hoặc Nữ, hãy dùng ngôi xưng phù hợp (ví dụ: ta/ngươi, huynh/muội, anh/em, cô/cậu, hắn/nàng).
   - Nếu nhân vật trông trung tính (androgynous), mặc giáp kín, hoặc chỉ thấy hộp thoại mà KHÔNG CHẮC chắn nhân vật đang nói là Nam hay Nữ và nhân vật chưa có trong Hồ sơ đã nhớ, BẮT BUỘC đặt needsClarification = true và tạo 1 câu hỏi trong mảng directQuestions gắn đúng tọa độ box2d của nhân vật hoặc bảng tên đó để hỏi trực tiếp người chơi trên màn hình!
3. Nếu thấy thuật ngữ game mơ hồ hoặc giọng điệu cần làm rõ, có thể thêm câu hỏi ngắn vào directQuestions.
4. Trả về đúng JSON theo schema.`;

    const promptText = `Tên game: ${gameTitle}
Thể loại: ${gameGenre}
Ngôn ngữ nguồn gợi ý: ${sourceLanguageHint}
Ngôn ngữ đích: ${targetLanguage}
${regionsPrompt}
${memoryPrompt}
${glossaryPrompt}
${userFeedbackNote ? `Ghi chú bổ sung từ người chơi: ${userFeedbackNote}` : ''}
Hãy phân tích khung hình này, dịch toàn bộ văn bản quan trọng, cập nhật đề xuất nhân vật mới (nếu có) và đặt câu hỏi trực tiếp trên màn hình nếu giới tính hoặc ngữ cảnh chưa rõ ràng.`;

    const { result: response, modelUsed } = await runWithModelFallback(
      cloudModel,
      (model) =>
        ai.models.generateContent({
          model,
          contents: {
            parts: [
              { inlineData: { mimeType, data: cleanBase64 } },
              { text: promptText },
            ],
          },
          config: {
            systemInstruction,
            ...(model === 'gemini-4-hydrogen'
              ? {
                  thinkingConfig: {
                    thinkingLevel: quickMode ? ThinkingLevel.LOW : ThinkingLevel.MEDIUM,
                  },
                }
              : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                sceneSummary: {
                  type: Type.STRING,
                  description: 'Tóm tắt ngắn gọn bối cảnh màn hình game bằng tiếng Việt.',
                },
                detectedGameLanguage: {
                  type: Type.STRING,
                  description: 'Mã ngôn ngữ gốc phát hiện được (vd: ja, zh, en, ko).',
                },
                overlays: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      regionId: { type: Type.STRING },
                      box2d: {
                        type: Type.ARRAY,
                        items: { type: Type.NUMBER },
                        description: '[ymin, xmin, ymax, xmax] thang 0..1000',
                      },
                      kind: { type: Type.STRING },
                      speakerOriginal: { type: Type.STRING },
                      speakerTranslated: { type: Type.STRING },
                      detectedGender: { type: Type.STRING },
                      originalText: { type: Type.STRING },
                      translatedText: { type: Type.STRING },
                      pronounUsed: { type: Type.STRING },
                      needsClarification: { type: Type.BOOLEAN },
                      clarificationQuestion: { type: Type.STRING },
                      suggestedChoices: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                    required: [
                      'box2d',
                      'kind',
                      'speakerOriginal',
                      'speakerTranslated',
                      'detectedGender',
                      'originalText',
                      'translatedText',
                      'pronounUsed',
                      'needsClarification',
                    ],
                  },
                },
                directQuestions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      box2d: {
                        type: Type.ARRAY,
                        items: { type: Type.NUMBER },
                      },
                      characterName: { type: Type.STRING },
                      question: { type: Type.STRING },
                      questionType: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            label: { type: Type.STRING },
                            genderValue: { type: Type.STRING },
                            pronouns: { type: Type.STRING },
                            instruction: { type: Type.STRING },
                          },
                          required: ['label', 'instruction'],
                        },
                      },
                    },
                    required: ['id', 'box2d', 'characterName', 'question', 'questionType', 'options'],
                  },
                },
                characterSuggestions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      nameOriginal: { type: Type.STRING },
                      nameTranslated: { type: Type.STRING },
                      gender: { type: Type.STRING },
                      pronouns: { type: Type.STRING },
                      visualNotes: { type: Type.STRING },
                    },
                    required: ['nameOriginal', 'nameTranslated', 'gender', 'pronouns', 'visualNotes'],
                  },
                },
              },
              required: ['sceneSummary', 'detectedGameLanguage', 'overlays', 'directQuestions', 'characterSuggestions'],
            },
          },
        })
    );

    const jsonStr = (response.text ?? '{}').trim();
    const parsed = JSON.parse(jsonStr);
    res.json({ ...parsed, modelUsed });
  } catch (err) {
    console.error('translate-frame error:', err);
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post('/api/chat', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        error: 'Chưa cấu hình GEMINI_API_KEY trong Settings > Secrets. Bạn có thể chuyển sang AI Local tải về máy.',
      });
    }

    const {
      message,
      history = [],
      imageBase64,
      mimeType = 'image/jpeg',
      targetLanguage = 'vi',
      gameTitle = 'Chưa rõ tên game',
      gameGenre = 'RPG',
      knownCharacters = [],
      recentScript = [],
      useSearchGrounding = true,
      cloudModel = 'auto',
    } = req.body ?? {};

    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Tin nhắn không được để trống.' });
    }

    const saveCharacterGenderDecl: FunctionDeclaration = {
      name: 'saveCharacterGender',
      description: 'Lưu hoặc cập nhật giới tính (male/female/nonbinary/unknown) và cách xưng hô của một nhân vật trong bộ nhớ game.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          nameOriginal: { type: Type.STRING, description: 'Tên gốc nhân vật (vd: アルス, 柳螢, Anya)' },
          nameTranslated: { type: Type.STRING, description: 'Tên dịch tiếng Việt' },
          gender: { type: Type.STRING, description: 'male | female | nonbinary | unknown' },
          pronouns: { type: Type.STRING, description: 'Cách xưng hô (vd: Ta - ngươi, Anh - em, Cô ấy)' },
          visualNotes: { type: Type.STRING, description: 'Ghi chú ngoại hình hoặc vai trò' },
        },
        required: ['nameOriginal', 'nameTranslated', 'gender', 'pronouns'],
      },
    };

    const saveGlossaryTermDecl: FunctionDeclaration = {
      name: 'saveGlossaryTerm',
      description: 'Lưu thuật ngữ, tên kỹ năng, vật phẩm hoặc tên riêng chuẩn vào từ điển của game.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          original: { type: Type.STRING },
          translated: { type: Type.STRING },
          category: { type: Type.STRING, description: 'skill | item | lore | ui' },
        },
        required: ['original', 'translated', 'category'],
      },
    };

    const systemInstruction = `Bạn là trợ lý dịch game thông minh (ViệtGame Lens). Bạn đang trò chuyện với người chơi dùng điện thoại Honor X50 (Android 15).
Thông tin phiên chơi hiện tại:
- Game: ${gameTitle} (${gameGenre})
- Ngôn ngữ dịch đích: ${targetLanguage}
- Bộ nhớ nhân vật hiện có: ${JSON.stringify(knownCharacters)}
- Các câu thoại gần đây đã ghi: ${JSON.stringify(recentScript.slice(-8))}

Khả năng của bạn:
- Nhìn trực tiếp ảnh màn hình game (nếu được đính kèm) để giải thích UI, kỹ năng, lời thoại hoặc hỏi lại giới tính nhân vật.
- Nếu người chơi xác nhận giới tính hoặc tên nhân vật, hãy gọi hàm saveCharacterGender để lưu ngay vào bộ nhớ.
- Nếu thống nhất được thuật ngữ kỹ năng/địa danh, hãy gọi saveGlossaryTerm.
- Nếu cần tra cứu cốt truyện, wiki, giới tính thật của nhân vật trong game hoặc cách dịch chuẩn từ cộng đồng, hãy dùng Google Search để tra cứu chính xác.
- Trả lời ngắn gọn, dễ đọc trên màn hình điện thoại, luôn hỏi lại nếu thấy điểm mơ hồ về giới tính hoặc ngữ cảnh.`;

    const formattedHistory = Array.isArray(history)
      ? history.slice(-8).map((h: { role: string; text: string }) => ({
          role: h.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: h.text }],
        }))
      : [];

    const userParts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (imageBase64 && typeof imageBase64 === 'string') {
      const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
      userParts.push({ inlineData: { mimeType, data: cleanBase64 } });
    }
    userParts.push({ text: message });

    const contents = [
      ...formattedHistory,
      { role: 'user', parts: userParts },
    ];

    const tools = useSearchGrounding
      ? [{ googleSearch: {} }, { functionDeclarations: [saveCharacterGenderDecl, saveGlossaryTermDecl] }]
      : [{ functionDeclarations: [saveCharacterGenderDecl, saveGlossaryTermDecl] }];

    const toolConfig = useSearchGrounding
      ? { includeServerSideToolInvocations: true }
      : undefined;

    const { result: response1, modelUsed } = await runWithModelFallback(
      cloudModel,
      (model) =>
        ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            tools,
            ...(toolConfig ? { toolConfig } : {}),
          },
        })
    );

    const appliedActions: Array<{ type: string; payload: Record<string, unknown> }> = [];
    let finalResponse = response1;

    const functionCalls = response1.functionCalls;
    const previousContent = response1.candidates?.[0]?.content;

    if (functionCalls && functionCalls.length > 0 && previousContent) {
      const functionResponseParts = functionCalls.map((call) => {
        const args = (call.args ?? {}) as Record<string, unknown>;
        appliedActions.push({ type: call.name ?? 'unknown', payload: args });
        return {
          functionResponse: {
            id: call.id,
            name: call.name,
            response: { status: 'saved', data: args },
          },
        };
      });

      const { result: followup } = await runWithModelFallback(modelUsed, (model) =>
        ai.models.generateContent({
          model,
          contents: [
            ...contents,
            previousContent,
            { role: 'user', parts: functionResponseParts },
          ],
          config: {
            systemInstruction,
            tools,
            ...(toolConfig ? { toolConfig } : {}),
          },
        })
      );
      finalResponse = followup;
    }

    const groundingChunks = finalResponse.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources = groundingChunks
      .filter((c) => c.web?.uri)
      .map((c) => ({
        title: c.web?.title || c.web?.uri || 'Nguồn tham khảo',
        uri: c.web?.uri as string,
      }));

    res.json({
      reply: finalResponse.text || 'Đã cập nhật thông tin cho phiên dịch.',
      sources,
      appliedActions,
      modelUsed,
    });
  } catch (err) {
    console.error('chat error:', err);
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

const server = http.createServer(app);

// WebSocket bridge for Real-Time Speech-to-Speech Translation (gemini-4-live-translate)
// Use noServer: true so non-matching upgrade paths (like Vite HMR) are never destroyed by `ws`.
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  if (url.pathname === '/ws/live-translate') {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  }
});

wss.on('connection', (clientWs: WebSocket) => {
  let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let isClosing = false;

  const safeSend = (payload: Record<string, unknown>) => {
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify(payload));
    }
  };

  clientWs.on('message', async (raw) => {
    try {
      const data = JSON.parse(raw.toString());

      if (data.type === 'start') {
        if (!process.env.GEMINI_API_KEY) {
          safeSend({ error: 'Chưa cấu hình GEMINI_API_KEY trong Settings > Secrets.' });
          return;
        }

        if (session) {
          try {
            session.close();
          } catch {
            // ignore
          }
          session = null;
        }

        const targetLanguageCode: string = data.targetLanguageCode || 'vi';
        const voicePreset: string | undefined = data.voicePreset;

        const config: {
          responseModalities: Modality[];
          inputAudioTranscription: Record<string, never>;
          outputAudioTranscription: Record<string, never>;
          translationConfig: {
            targetLanguageCode: string;
            echoTargetLanguage: boolean;
          };
          speechConfig?: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: string };
            };
          };
        } = {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode,
            echoTargetLanguage: false,
          },
        };

        if (voicePreset && voicePreset !== 'mirror') {
          config.speechConfig = {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: voicePreset },
            },
          };
        }

        session = await liveAi.live.connect({
          model: 'gemini-4-live-translate',
          config,
          callbacks: {
            onopen: () => {
              safeSend({ status: 'connected', targetLanguageCode });
            },
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                safeSend({ inputTranscript: content.inputTranscription.text });
              }
              if (content?.outputTranscription?.text) {
                safeSend({ outputTranscript: content.outputTranscription.text });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  safeSend({ audio: part.inlineData.data });
                }
              }
              if (content?.interrupted) {
                safeSend({ interrupted: true });
              }
            },
            onerror: (err) => {
              console.error('Gemini Live Translate error:', err);
              safeSend({ error: 'Kết nối phiên dịch trực tiếp gặp sự cố. Hãy thử kết nối lại.' });
            },
            onclose: () => {
              if (!isClosing) {
                safeSend({ status: 'closed' });
              }
            },
          },
        });
      } else if (data.audio && session) {
        session.sendRealtimeInput({
          audio: {
            data: data.audio,
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      } else if (data.type === 'stop' && session) {
        session.close();
        session = null;
        safeSend({ status: 'closed' });
      }
    } catch (err) {
      console.error('WS live-translate error:', err);
      const { message } = formatApiError(err);
      safeSend({ error: message });
    }
  });

  clientWs.on('close', () => {
    isClosing = true;
    if (session) {
      try {
        session.close();
      } catch {
        // ignore
      }
      session = null;
    }
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server },
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`ViệtGame Lens server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
