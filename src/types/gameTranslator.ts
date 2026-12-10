export type GenderType = 'male' | 'female' | 'nonbinary' | 'unknown';

export type EngineMode = 'cloud' | 'local';

export type CloudModelId = 'auto' | 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';

export type LocalModelId =
  | 'Xenova/nllb-200-distilled-600M'
  | 'onnx-community/SmolLM2-360M-Instruct'
  | 'onnx-community/Qwen2.5-0.5B-Instruct'
  | 'onnx-community/Qwen2.5-1.5B-Instruct';

export interface LocalModelCatalogItem {
  id: LocalModelId;
  name: string;
  task: 'translation' | 'text-generation';
  sizeLabel: string;
  ramRecommendation: string;
  description: string;
  dtype?: string;
}

export interface LocalModelDownloadProgress {
  modelId: LocalModelId;
  status: 'idle' | 'downloading' | 'loading' | 'ready' | 'error';
  percent: number;
  file?: string;
  message?: string;
}

export interface CropRegion {
  id: string;
  label: string;
  /** Normalized percentages 0..100 relative to image container */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CharacterMemory {
  id: string;
  nameOriginal: string;
  nameTranslated: string;
  gender: GenderType;
  pronouns: string;
  visualNotes: string;
  gameTitle: string;
  updatedAt: number;
}

export interface GlossaryTerm {
  id: string;
  original: string;
  translated: string;
  category: 'skill' | 'item' | 'lore' | 'ui';
}

export interface TranslatedOverlay {
  regionId?: string;
  /** [ymin, xmin, ymax, xmax] normalized 0..1000 */
  box2d: [number, number, number, number];
  kind: 'dialogue' | 'ui' | 'skill' | 'quest' | 'choice' | 'nameplate';
  speakerOriginal: string;
  speakerTranslated: string;
  detectedGender: GenderType;
  originalText: string;
  translatedText: string;
  pronounUsed: string;
  needsClarification: boolean;
  clarificationQuestion?: string;
  suggestedChoices?: string[];
}

export interface DirectScreenQuestion {
  id: string;
  /** [ymin, xmin, ymax, xmax] normalized 0..1000 */
  box2d: [number, number, number, number];
  characterName: string;
  question: string;
  questionType: 'gender' | 'tone' | 'term';
  options: Array<{
    label: string;
    genderValue?: GenderType;
    pronouns?: string;
    instruction: string;
  }>;
  resolved?: boolean;
  chosenLabel?: string;
}

export interface FrameTranslationResult {
  sceneSummary: string;
  detectedGameLanguage: string;
  modelUsed?: string;
  overlays: TranslatedOverlay[];
  directQuestions: DirectScreenQuestion[];
  characterSuggestions: Array<{
    nameOriginal: string;
    nameTranslated: string;
    gender: GenderType;
    pronouns: string;
    visualNotes: string;
  }>;
}

export interface ScriptEntry {
  id: string;
  timestamp: number;
  gameTitle: string;
  speakerOriginal: string;
  speakerTranslated: string;
  gender: GenderType;
  originalText: string;
  translatedText: string;
  sceneTag: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  sources?: GroundingSource[];
  appliedActions?: string[];
  attachedImagePreview?: string;
  modelUsed?: string;
}

export interface LiveTranscriptItem {
  id: string;
  sourceText: string;
  translatedText: string;
  timestamp: number;
}

export interface SampleGameFrame {
  id: string;
  title: string;
  genre: string;
  languageLabel: string;
  imageUrl: string;
  description: string;
}
