import {
  CharacterMemory,
  CloudModelId,
  GlossaryTerm,
  LocalModelCatalogItem,
  SampleGameFrame,
} from '../types/gameTranslator';

export const APP_LOGO_URL = '/src/assets/images/app_logo_mark_1796911733776.jpg';

export const CLOUD_MODEL_OPTIONS: Array<{
  id: CloudModelId;
  label: string;
  note: string;
}> = [
  {
    id: 'auto',
    label: 'Tự động (Gemini 4 Flash + dự phòng 3.5 Lite)',
    note: 'Tự chuyển model dự phòng nếu gặp lỗi 503 quá tải',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Flash (Hydrogen)',
    note: 'Nhận diện hình ảnh & ngữ cảnh nhân vật chi tiết nhất',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite',
    note: 'Tốc độ phản hồi cực nhanh, ít bị quá tải',
  },
];

export const LOCAL_MODELS_CATALOG: LocalModelCatalogItem[] = [
  {
    id: 'onnx-community/Qwen2.5-0.5B-Instruct',
    name: 'Qwen 2.5 0.5B Instruct (Đa năng)',
    task: 'text-generation',
    sizeLabel: '~380 MB',
    ramRecommendation: 'RAM 4GB+ · Khuyên dùng cho Honor X50',
    description: 'Model AI tải trực tiếp về máy: vừa dịch game giữ đúng giới tính Nam/Nữ, vừa chat hỏi đáp offline 100%.',
    dtype: 'q4',
  },
  {
    id: 'onnx-community/SmolLM2-360M-Instruct',
    name: 'SmolLM2 360M Instruct (Siêu nhẹ)',
    task: 'text-generation',
    sizeLabel: '~250 MB',
    ramRecommendation: 'RAM 3GB+ · Tiết kiệm pin nhất',
    description: 'Gọn nhẹ nhất, tải nhanh về máy để dịch nhanh và trò chuyện cơ bản không cần mạng.',
    dtype: 'q4',
  },
  {
    id: 'Xenova/nllb-200-distilled-600M',
    name: 'NLLB-200 Đa Ngôn Ngữ (200 thứ tiếng)',
    task: 'translation',
    sizeLabel: '~390 MB',
    ramRecommendation: 'RAM 4GB+ · Chuyên dịch Nhật/Trung/Hàn/Anh',
    description: 'Model chuyên dịch thuật offline 200 ngôn ngữ trực tiếp sang tiếng Việt (không dùng chat tự do).',
    dtype: 'q8',
  },
  {
    id: 'onnx-community/Qwen2.5-1.5B-Instruct',
    name: 'Qwen 2.5 1.5B Instruct (Chất lượng cao)',
    task: 'text-generation',
    sizeLabel: '~980 MB',
    ramRecommendation: 'RAM 8–12GB · Honor X50 cấu hình chuẩn',
    description: 'Hiểu sâu văn phong kiếm hiệp, anime, xưng hô phức tạp hoàn toàn offline trên Honor X50.',
    dtype: 'q4',
  },
];

export const SAMPLE_GAME_FRAMES: SampleGameFrame[] = [
  {
    id: 'sample-jrpg',
    title: 'Học Viện Ánh Trăng (JRPG)',
    genre: 'JRPG / Visual Novel',
    languageLabel: 'Tiếng Nhật',
    imageUrl: '/src/assets/images/game_sample_jrpg_1796911732310.jpg',
    description: 'Nhân vật tóc bạc diện mạo trung tính — thử AI tự hỏi giới tính trên màn hình.',
  },
  {
    id: 'sample-wuxia',
    title: 'Kiếm Vực Thanh Phong (Tiên Hiệp)',
    genre: 'Tiên Hiệp / Kiếm Hiệp',
    languageLabel: 'Tiếng Trung',
    imageUrl: '/src/assets/images/game_sample_wuxia_1796911734092.jpg',
    description: 'Lời thoại cổ trang Trung Văn với ngôi xưng sư tỷ — sư muội.',
  },
  {
    id: 'sample-strategy',
    title: 'Ancient Bridge Tactics (RPG)',
    genre: 'Chiến thuật / RPG',
    languageLabel: 'Tiếng Anh',
    imageUrl: '/src/assets/images/game_sample_strategy_1796911735716.jpg',
    description: 'Màn hình chiến đấu nhiều bảng thông tin: kỹ năng, nhiệm vụ và tên anh hùng.',
  },
];

export const TARGET_LANGUAGES = [
  { code: 'vi', label: 'Tiếng Việt' },
  { code: 'en', label: 'Tiếng Anh (English)' },
  { code: 'ja', label: 'Tiếng Nhật (日本語)' },
  { code: 'zh', label: 'Tiếng Trung (中文)' },
  { code: 'ko', label: 'Tiếng Hàn (한국어)' },
  { code: 'th', label: 'Tiếng Thái (ไทย)' },
  { code: 'id', label: 'Tiếng Indonesia' },
  { code: 'fr', label: 'Tiếng Pháp (Français)' },
  { code: 'de', label: 'Tiếng Đức (Deutsch)' },
  { code: 'es', label: 'Tiếng Tây Ban Nha' },
];

export const SOURCE_LANGUAGE_HINTS = [
  { code: 'auto', label: 'Tự nhận diện ngôn ngữ' },
  { code: 'ja', label: 'Tiếng Nhật (JRPG / Anime)' },
  { code: 'zh', label: 'Tiếng Trung (Tiên hiệp / Tam Quốc)' },
  { code: 'ko', label: 'Tiếng Hàn (MMO / Webtoon)' },
  { code: 'en', label: 'Tiếng Anh (RPG / Chiến thuật)' },
  { code: 'th', label: 'Tiếng Thái' },
];

export const LIVE_VOICE_PRESETS = [
  { id: 'mirror', label: 'Giữ màu giọng gốc (Mirror)' },
  { id: 'Kore', label: 'Kore (Nữ dịu dàng)' },
  { id: 'Zephyr', label: 'Zephyr (Trung tính rõ nét)' },
  { id: 'Puck', label: 'Puck (Nam trẻ trung)' },
  { id: 'Charon', label: 'Charon (Nam trầm ấm)' },
  { id: 'Fenrir', label: 'Fenrir (Nam mạnh mẽ)' },
];

export const GAME_GENRE_PRESETS = [
  'RPG / Visual Novel',
  'Tiên Hiệp / Kiếm Hiệp',
  'JRPG / Anime Gacha',
  'Chiến thuật / Thẻ bài',
  'Hành động / Sinh tồn',
];

export const DEFAULT_CHARACTERS: CharacterMemory[] = [
  {
    id: 'char-liuying',
    nameOriginal: '柳螢',
    nameTranslated: 'Liễu Huỳnh',
    gender: 'female',
    pronouns: 'Sư muội - Đại sư tỷ',
    visualNotes: 'Nữ kiếm tu mặc thanh y cầm kiếm tại Hàn Phong Đình',
    gameTitle: 'Kiếm Vực Thanh Phong',
    updatedAt: Date.now(),
  },
];

export const DEFAULT_GLOSSARY: GlossaryTerm[] = [
  {
    id: 'term-1',
    original: 'Smite',
    translated: 'Trừng Phạt',
    category: 'skill',
  },
  {
    id: 'term-2',
    original: '天穹派',
    translated: 'Thiên Khung Phái',
    category: 'lore',
  },
];
