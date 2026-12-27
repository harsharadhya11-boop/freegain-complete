import { AI_TOOLS_SYSTEM_PROMPT, type AiToolAction } from './aiTools';
import { getLocalDateKey } from './dateKey';
import {
  isNativeAndroid,
  loadSecureApiKeys,
  saveSecureApiKeys,
} from './nativePermissions';

export type AiProviderId =
  | 'openrouter'
  | 'nvidia'
  | 'gemini'
  | 'groq'
  | 'openai'
  | 'anthropic'
  | 'deepseek'
  | 'mistral'
  | 'custom';

export interface AiModelInfo {
  id: string;
  label?: string;
  isFree?: boolean;
  isNew?: boolean;
  contextLength?: number;
  tier?: 'fast' | 'balanced' | 'reasoning';
}

export interface AiProviderMeta {
  id: AiProviderId;
  name: string;
  shortName: string;
  baseUrl: string;
  modelsUrl?: string;
  defaultModel: string;
  hasFreeTier: boolean;
  publicModelsList?: boolean;
  models: AiModelInfo[];
  keyPlaceholder: string;
  keyHint: string;
}

const NON_CHAT_KEYWORDS = [
  'embed',
  'clip',
  'whisper',
  'tts',
  'imagen',
  'veo',
  'lyria',
  'nano-banana',
  'audio',
  'live-preview',
  'safety-guard',
  'nemoguard',
  'topic-control',
  'video-detector',
  'gliner',
  'pii',
  'translate',
  'aqa',
  'rerank',
  'moderation',
  'dall-e',
  'sora',
  'realtime',
  'transcribe',
];

function isChatCapableModelId(id: string): boolean {
  const lower = id.toLowerCase();
  return !NON_CHAT_KEYWORDS.some((kw) => lower.includes(kw));
}

const RETIRED_GEMINI_PREFIXES = [
  'gemini-1.0',
  'gemini-1.5',
  'gemini-2.0',
  'gemini-2.5-pro',
  'gemini-2.5-flash',
  'gemini-3-pro-preview',
  'gemini-4-argon',
];

export function isRetiredGeminiModel(id: string): boolean {
  const lower = (id || '').toLowerCase();
  if (!lower) return true;
  return RETIRED_GEMINI_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

export const AI_PROVIDERS: AiProviderMeta[] = [
  {
    id: 'openrouter',
    name: 'OpenRouter',
    shortName: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    modelsUrl: 'https://openrouter.ai/api/v1/models',
    defaultModel: 'openrouter/free',
    hasFreeTier: true,
    publicModelsList: true,
    models: [
      { id: 'openrouter/free', isFree: true, tier: 'balanced' },
      { id: 'google/gemma-4-31b-it:free', isFree: true, tier: 'balanced' },
      { id: 'google/gemma-4-26b-a4b-it:free', isFree: true, tier: 'fast' },
      { id: 'nvidia/nemotron-3.5-lightning:free', isFree: true, tier: 'fast' },
      { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', isFree: true, tier: 'reasoning' },
      { id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free', isFree: true, tier: 'reasoning' },
      { id: 'z-ai/glm-5.3:free', isFree: true, tier: 'balanced' },
      { id: 'liquid/lfm-3-1.7b:free', isFree: true, tier: 'fast' },
    ],
    keyPlaceholder: 'sk-or-v1-...',
    keyHint: 'Live catalog (480+ models) at openrouter.ai/keys',
  },
  {
    id: 'nvidia',
    name: 'NVIDIA NIM',
    shortName: 'NVIDIA',
    baseUrl: 'https://integrate.api.nvidia.com/v1/chat/completions',
    modelsUrl: 'https://integrate.api.nvidia.com/v1/models',
    defaultModel: 'nvidia/nemotron-3.5-lightning-30b-a3b',
    hasFreeTier: true,
    publicModelsList: true,
    models: [
      { id: 'nvidia/nemotron-3.5-lightning-30b-a3b', isFree: true, tier: 'fast' },
      { id: 'nvidia/nemotron-3.5-bolt-e4b', isFree: true, tier: 'fast' },
      { id: 'nvidia/nemotron-3-ultra-550b-a55b', isFree: true, tier: 'reasoning' },
      { id: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning', isFree: true, tier: 'reasoning' },
      { id: 'nvidia/nemotron-3.5-super-vl-120b-a12b', isFree: true, tier: 'balanced' },
      { id: 'google/gemma-3-12b-it', isFree: true, tier: 'balanced' },
      { id: 'google/gemma-3-4b-it', isFree: true, tier: 'fast' },
      { id: 'qwen/qwen4-35b-a3b', isFree: true, tier: 'balanced' },
      { id: 'moonshotai/kimi-k3.1-pro', isFree: true, tier: 'reasoning' },
      { id: 'minimaxai/minimax-m3.1-flash', isFree: true, tier: 'fast' },
      { id: 'z-ai/glm-5.3-flash', isFree: true, tier: 'fast' },
    ],
    keyPlaceholder: 'nvapi-...',
    keyHint: 'Free credits at build.nvidia.com',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    shortName: 'Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
    modelsUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
    defaultModel: 'gemini-3.8-flash',
    hasFreeTier: true,
    models: [
      { id: 'gemini-3.8-flash', isFree: true, tier: 'balanced' },
      { id: 'gemini-3.7-flash', isFree: true, tier: 'balanced' },
      { id: 'gemini-3.6-flash', isFree: true, tier: 'fast' },
      { id: 'gemini-3.5-flash-lite', isFree: true, tier: 'fast' },
      { id: 'gemini-3.1-flash-lite', isFree: true, tier: 'fast' },
      { id: 'gemini-3.1-pro-preview', isFree: true, tier: 'reasoning' },
      { id: 'gemini-4-carbon', isFree: false, tier: 'reasoning' },
      { id: 'gemini-4-neon', isFree: false, tier: 'fast' },
      { id: 'gemini-flash-latest', isFree: true, tier: 'balanced' },
      { id: 'gemini-flash-lite-latest', isFree: true, tier: 'fast' },
    ],
    keyPlaceholder: 'AIza...',
    keyHint: 'Auto-syncs newest models with your aistudio.google.com key',
  },
  {
    id: 'groq',
    name: 'Groq',
    shortName: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    modelsUrl: 'https://api.groq.com/openai/v1/models',
    defaultModel: 'llama-3.3-70b-versatile',
    hasFreeTier: true,
    models: [
      { id: 'llama-3.1-8b-instant', isFree: true, tier: 'fast' },
      { id: 'gemma2-9b-it', isFree: true, tier: 'fast' },
      { id: 'llama-3.3-70b-versatile', isFree: true, tier: 'balanced' },
      { id: 'deepseek-r1-distill-llama-70b', isFree: true, tier: 'reasoning' },
    ],
    keyPlaceholder: 'gsk_...',
    keyHint: 'Fast free tier at console.groq.com/keys',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    shortName: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    modelsUrl: 'https://api.openai.com/v1/models',
    defaultModel: 'gpt-4o-mini',
    hasFreeTier: false,
    models: [
      { id: 'gpt-4o-mini', isFree: false, tier: 'fast' },
      { id: 'gpt-4.1-mini', isFree: false, tier: 'balanced' },
      { id: 'gpt-4o', isFree: false, tier: 'reasoning' },
    ],
    keyPlaceholder: 'sk-...',
    keyHint: 'Get a key at platform.openai.com/api-keys',
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    shortName: 'Claude',
    baseUrl: 'https://api.anthropic.com/v1/messages',
    defaultModel: 'claude-3-5-haiku-20241022',
    hasFreeTier: false,
    models: [
      { id: 'claude-3-5-haiku-20241022', isFree: false, tier: 'fast' },
      { id: 'claude-3-5-sonnet-20241022', isFree: false, tier: 'reasoning' },
    ],
    keyPlaceholder: 'sk-ant-...',
    keyHint: 'Get a key at console.anthropic.com',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    shortName: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/chat/completions',
    modelsUrl: 'https://api.deepseek.com/models',
    defaultModel: 'deepseek-chat',
    hasFreeTier: false,
    models: [
      { id: 'deepseek-chat', isFree: false, tier: 'balanced' },
      { id: 'deepseek-reasoner', isFree: false, tier: 'reasoning' },
    ],
    keyPlaceholder: 'sk-...',
    keyHint: 'Get a key at platform.deepseek.com',
  },
  {
    id: 'mistral',
    name: 'Mistral',
    shortName: 'Mistral',
    baseUrl: 'https://api.mistral.ai/v1/chat/completions',
    modelsUrl: 'https://api.mistral.ai/v1/models',
    defaultModel: 'mistral-small-latest',
    hasFreeTier: true,
    models: [
      { id: 'mistral-small-latest', isFree: true, tier: 'fast' },
      { id: 'mistral-medium-latest', isFree: true, tier: 'balanced' },
      { id: 'mistral-large-latest', isFree: false, tier: 'reasoning' },
    ],
    keyPlaceholder: 'API key...',
    keyHint: 'Free Experiment tier at console.mistral.ai',
  },
  {
    id: 'custom',
    name: 'Custom (OpenAI-Compatible)',
    shortName: 'Custom',
    baseUrl: '',
    defaultModel: '',
    hasFreeTier: false,
    models: [],
    keyPlaceholder: 'Bearer API key...',
    keyHint: 'Works with Together, Fireworks, Perplexity, Ollama, etc.',
  },
];

export const DEFAULT_FALLBACK_ORDER: AiProviderId[] = [
  'openrouter',
  'nvidia',
  'gemini',
  'groq',
  'mistral',
  'deepseek',
  'openai',
  'anthropic',
  'custom',
];

export interface ProviderKeyGuide {
  url: string;
  urlLabel: string;
  badge: string;
  steps: string[];
}

export const PROVIDER_KEY_GUIDES: Record<AiProviderId, ProviderKeyGuide> = {
  openrouter: {
    url: 'https://openrouter.ai/keys',
    urlLabel: 'openrouter.ai/keys',
    badge: 'Free Models Available',
    steps: [
      'Open openrouter.ai/keys and sign in with Google or GitHub.',
      'Tap "Create Key", give it a name like "Freegain Study".',
      'Copy the key starting with sk-or-v1-...',
      'Paste it in Freegain AI and keep "Free Only" ON to use free models.',
    ],
  },
  nvidia: {
    url: 'https://build.nvidia.com',
    urlLabel: 'build.nvidia.com',
    badge: 'Free Developer Credits',
    steps: [
      'Go to build.nvidia.com and create a free NVIDIA developer account.',
      'Open any model (e.g. Nemotron) and tap "Get API Key".',
      'Copy the generated key starting with nvapi-...',
      'Paste it in Freegain AI — live NVIDIA models load automatically.',
    ],
  },
  gemini: {
    url: 'https://aistudio.google.com/apikey',
    urlLabel: 'aistudio.google.com/apikey',
    badge: 'Free Tier',
    steps: [
      'Open aistudio.google.com/apikey and sign in with your Google Account.',
      'Tap "Create API key" (select or create a free project).',
      'Copy the key starting with AIza...',
      'Paste it here — Freegain auto-refreshes newest Gemini 3.x / 4.x models!',
    ],
  },
  groq: {
    url: 'https://console.groq.com/keys',
    urlLabel: 'console.groq.com/keys',
    badge: 'Fast Free Tier',
    steps: [
      'Open console.groq.com/keys and sign in.',
      'Tap "Create API Key" and enter a name like "Freegain".',
      'Copy the key starting with gsk_...',
      'Paste it here for ultra-fast responses.',
    ],
  },
  mistral: {
    url: 'https://console.mistral.ai',
    urlLabel: 'console.mistral.ai',
    badge: 'Free Experiment Tier',
    steps: [
      'Sign in at console.mistral.ai and pick the free Experiment plan.',
      'Go to "API Keys" → "Create new key".',
      'Copy and paste the key into Freegain AI.',
    ],
  },
  deepseek: {
    url: 'https://platform.deepseek.com',
    urlLabel: 'platform.deepseek.com',
    badge: 'Low-Cost Paid',
    steps: [
      'Sign in at platform.deepseek.com.',
      'Go to "API Keys" → "Create new API key".',
      'Copy the sk-... key and paste it into Freegain AI.',
    ],
  },
  openai: {
    url: 'https://platform.openai.com/api-keys',
    urlLabel: 'platform.openai.com/api-keys',
    badge: 'Paid API',
    steps: [
      'Sign in at platform.openai.com/api-keys.',
      'Tap "Create new secret key" (billing credits required).',
      'Copy the sk-... key and paste it into Freegain AI.',
    ],
  },
  anthropic: {
    url: 'https://console.anthropic.com',
    urlLabel: 'console.anthropic.com',
    badge: 'Paid API',
    steps: [
      'Sign in at console.anthropic.com.',
      'Open "API Keys" → "Create Key".',
      'Copy the sk-ant-... key and paste it into Freegain AI.',
    ],
  },
  custom: {
    url: 'https://openrouter.ai/docs',
    urlLabel: 'OpenAI-Compatible Docs',
    badge: 'Any Provider',
    steps: [
      'Copy your provider’s /v1/chat/completions Base URL.',
      'Enter your API key and exact Model ID.',
      'Tap "Test Key" to verify the endpoint responds.',
    ],
  },
};

export type AiLabThemeId = 'emerald' | 'violet' | 'cyan' | 'amber' | 'rose' | 'obsidian';

export type AiBubbleStyle = 'rounded' | 'sharp' | 'pill';
export type AiChatFontSize = 'compact' | 'normal' | 'comfortable';

export interface AiThemePreferences {
  themeId: AiLabThemeId;
  customAccent?: string;
  bubbleStyle: AiBubbleStyle;
  fontSize: AiChatFontSize;
}

export interface AiLabThemeMeta {
  id: AiLabThemeId;
  name: string;
  shortName: string;
  accent: string;
  accentSoft: string;
  border: string;
  surfaceBg: string;
  userBubble: string;
  userBorder: string;
  aiBubble: string;
  dot: string;
}

export const AI_LAB_THEMES: AiLabThemeMeta[] = [
  {
    id: 'emerald',
    name: 'Emerald Lab',
    shortName: 'Emerald',
    accent: '#22C55E',
    accentSoft: 'rgba(34, 197, 94, 0.14)',
    border: 'rgba(34, 197, 94, 0.34)',
    surfaceBg: 'linear-gradient(160deg, rgba(16, 185, 129, 0.1) 0%, rgba(19, 26, 34, 0.96) 55%)',
    userBubble: 'rgba(34, 197, 94, 0.2)',
    userBorder: 'rgba(34, 197, 94, 0.38)',
    aiBubble: 'rgba(255, 255, 255, 0.06)',
    dot: '#22C55E',
  },
  {
    id: 'violet',
    name: 'Cyber Violet',
    shortName: 'Violet',
    accent: '#A78BFA',
    accentSoft: 'rgba(139, 92, 246, 0.18)',
    border: 'rgba(139, 92, 246, 0.4)',
    surfaceBg: 'linear-gradient(160deg, rgba(139, 92, 246, 0.15) 0%, rgba(13, 10, 26, 0.96) 55%)',
    userBubble: 'rgba(139, 92, 246, 0.26)',
    userBorder: 'rgba(167, 139, 250, 0.45)',
    aiBubble: 'rgba(139, 92, 246, 0.09)',
    dot: '#8B5CF6',
  },
  {
    id: 'cyan',
    name: 'Ocean Cyan',
    shortName: 'Cyan',
    accent: '#22D3EE',
    accentSoft: 'rgba(6, 182, 212, 0.16)',
    border: 'rgba(34, 211, 238, 0.38)',
    surfaceBg: 'linear-gradient(160deg, rgba(6, 182, 212, 0.14) 0%, rgba(6, 19, 28, 0.96) 55%)',
    userBubble: 'rgba(6, 182, 212, 0.24)',
    userBorder: 'rgba(34, 211, 238, 0.44)',
    aiBubble: 'rgba(6, 182, 212, 0.08)',
    dot: '#06B6D4',
  },
  {
    id: 'amber',
    name: 'Amber Terminal',
    shortName: 'Amber',
    accent: '#FBBF24',
    accentSoft: 'rgba(245, 158, 11, 0.16)',
    border: 'rgba(245, 158, 11, 0.38)',
    surfaceBg: 'linear-gradient(160deg, rgba(245, 158, 11, 0.13) 0%, rgba(20, 16, 8, 0.96) 55%)',
    userBubble: 'rgba(245, 158, 11, 0.22)',
    userBorder: 'rgba(251, 191, 36, 0.42)',
    aiBubble: 'rgba(245, 158, 11, 0.08)',
    dot: '#F59E0B',
  },
  {
    id: 'rose',
    name: 'Neon Rose',
    shortName: 'Rose',
    accent: '#FB7185',
    accentSoft: 'rgba(244, 63, 94, 0.16)',
    border: 'rgba(251, 113, 133, 0.4)',
    surfaceBg: 'linear-gradient(160deg, rgba(244, 63, 94, 0.14) 0%, rgba(24, 10, 18, 0.96) 55%)',
    userBubble: 'rgba(244, 63, 94, 0.24)',
    userBorder: 'rgba(251, 113, 133, 0.46)',
    aiBubble: 'rgba(244, 63, 94, 0.08)',
    dot: '#F43F5E',
  },
  {
    id: 'obsidian',
    name: 'Obsidian Mono',
    shortName: 'Obsidian',
    accent: '#E2E8F0',
    accentSoft: 'rgba(148, 163, 184, 0.14)',
    border: 'rgba(148, 163, 184, 0.32)',
    surfaceBg: 'linear-gradient(160deg, rgba(51, 65, 85, 0.22) 0%, rgba(9, 13, 17, 0.98) 55%)',
    userBubble: 'rgba(148, 163, 184, 0.2)',
    userBorder: 'rgba(203, 213, 225, 0.36)',
    aiBubble: 'rgba(255, 255, 255, 0.05)',
    dot: '#94A3B8',
  },
];

const AI_THEME_KEY = 'regain_ai_theme_v1';
const AI_THEME_PREFS_KEY = 'regain_ai_theme_prefs_v1';

export function getAiLabTheme(id: AiLabThemeId): AiLabThemeMeta {
  return AI_LAB_THEMES.find((t) => t.id === id) ?? AI_LAB_THEMES[0];
}

export function loadAiTheme(): AiLabThemeId {
  try {
    const raw = localStorage.getItem(AI_THEME_KEY) as AiLabThemeId | null;
    if (raw && AI_LAB_THEMES.some((t) => t.id === raw)) return raw;
  } catch {
    // Ignore storage errors
  }
  return 'violet';
}

export function saveAiTheme(id: AiLabThemeId): void {
  try {
    localStorage.setItem(AI_THEME_KEY, id);
  } catch {
    // Ignore storage errors
  }
}

export function loadAiThemePrefs(): AiThemePreferences {
  const fallbackTheme = loadAiTheme();
  try {
    const raw = localStorage.getItem(AI_THEME_PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AiThemePreferences>;
      const validTheme =
        parsed.themeId && AI_LAB_THEMES.some((t) => t.id === parsed.themeId)
          ? parsed.themeId
          : fallbackTheme;
      const validBubble: AiBubbleStyle =
        parsed.bubbleStyle === 'sharp' || parsed.bubbleStyle === 'pill'
          ? parsed.bubbleStyle
          : 'rounded';
      const validFont: AiChatFontSize =
        parsed.fontSize === 'compact' || parsed.fontSize === 'comfortable'
          ? parsed.fontSize
          : 'normal';
      return {
        themeId: validTheme,
        customAccent:
          typeof parsed.customAccent === 'string' && /^#[0-9a-fA-F]{6}$/.test(parsed.customAccent)
            ? parsed.customAccent
            : undefined,
        bubbleStyle: validBubble,
        fontSize: validFont,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return { themeId: fallbackTheme, bubbleStyle: 'rounded', fontSize: 'normal' };
}

export function saveAiThemePrefs(prefs: AiThemePreferences): void {
  saveAiTheme(prefs.themeId);
  try {
    localStorage.setItem(AI_THEME_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

function hexToRgb(hex: string): string | null {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

export function resolveAiTheme(prefs: AiThemePreferences): AiLabThemeMeta {
  const base = getAiLabTheme(prefs.themeId);
  if (!prefs.customAccent) return base;
  const rgb = hexToRgb(prefs.customAccent);
  if (!rgb) return base;
  return {
    ...base,
    accent: prefs.customAccent,
    accentSoft: `rgba(${rgb}, 0.16)`,
    border: `rgba(${rgb}, 0.4)`,
    userBubble: `rgba(${rgb}, 0.24)`,
    userBorder: `rgba(${rgb}, 0.46)`,
    surfaceBg: `linear-gradient(160deg, rgba(${rgb}, 0.14) 0%, rgba(13, 15, 22, 0.96) 55%)`,
    dot: prefs.customAccent,
  };
}

export function countSavedApiKeys(config: RegainAiConfig): number {
  return Object.values(config.apiKeys).filter((k) => Boolean((k ?? '').trim())).length;
}

export interface RegainAiConfig {
  provider: AiProviderId;
  apiKeys: Partial<Record<AiProviderId, string>>;
  models: Partial<Record<AiProviderId, string>>;
  autoMode: boolean;
  autoFallback: boolean;
  freeOnly: boolean;
  customBaseUrl: string;
}

export interface RegainAiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  provider?: string;
  tokensUsed?: number;
  senderName?: string;
  pendingActions?: AiToolAction[];
}

export interface VideoContextInfo {
  title: string;
  subject: string;
  channelName?: string;
  youtubeId?: string | null;
  currentTimeSeconds?: number;
  durationSeconds?: number;
  boardNote?: string;
  memoryContext?: string;
  teamParticipants?: string[];
}

export interface TokenUsageStats {
  date: string;
  tokensToday: number;
  requestsToday: number;
}

interface CachedProviderModels {
  models: AiModelInfo[];
  fetchedAt: number;
}

const AI_CONFIG_KEY = 'regain_ai_config_v1';
const AI_CHATS_KEY = 'regain_ai_chats_v1';
const AI_USAGE_KEY = 'regain_ai_usage_v1';
const AI_MODELS_CACHE_KEY = 'regain_ai_models_cache_v2';

export function formatVideoTimestamp(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(secs)}`;
  return `${mins}:${pad(secs)}`;
}

function todayIsoDate(): string {
  return getLocalDateKey();
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

export function loadTokenUsage(): TokenUsageStats {
  const today = todayIsoDate();
  try {
    const raw = localStorage.getItem(AI_USAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TokenUsageStats>;
      if (parsed.date === today) {
        return {
          date: today,
          tokensToday: Number(parsed.tokensToday) || 0,
          requestsToday: Number(parsed.requestsToday) || 0,
        };
      }
    }
  } catch {
    // Ignore storage errors
  }
  return { date: today, tokensToday: 0, requestsToday: 0 };
}

export function addTokenUsage(tokens: number): TokenUsageStats {
  const current = loadTokenUsage();
  const next: TokenUsageStats = {
    date: todayIsoDate(),
    tokensToday: current.tokensToday + Math.max(0, Math.round(tokens)),
    requestsToday: current.requestsToday + 1,
  };
  try {
    localStorage.setItem(AI_USAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function resetTokenUsage(): TokenUsageStats {
  const fresh: TokenUsageStats = {
    date: todayIsoDate(),
    tokensToday: 0,
    requestsToday: 0,
  };
  try {
    localStorage.setItem(AI_USAGE_KEY, JSON.stringify(fresh));
  } catch {
    // Ignore storage errors
  }
  return fresh;
}

let nativeApiKeysCache: Partial<Record<AiProviderId, string>> | null = null;
let nativeHydratePromise: Promise<Partial<Record<AiProviderId, string>>> | null = null;

function toStringRecord(
  keys: Partial<Record<AiProviderId, string>>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(keys)) {
    if (typeof v === 'string' && v.trim()) {
      out[k] = v;
    }
  }
  return out;
}

export function validateCustomBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Enter a Base URL for your Custom OpenAI-compatible provider.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Custom Base URL is not a valid URL.');
  }
  const protocol = parsed.protocol.toLowerCase();
  const host = parsed.hostname.toLowerCase();
  const isLocal = host === 'localhost' || host === '127.0.0.1';
  if (protocol === 'https:') {
    return trimmed;
  }
  if (protocol === 'http:' && isLocal) {
    return trimmed;
  }
  throw new Error(
    'Custom Base URL must use https:// (http:// is only allowed for localhost or 127.0.0.1).',
  );
}

export async function hydrateSecureApiKeys(): Promise<Partial<Record<AiProviderId, string>>> {
  if (!isNativeAndroid()) {
    return loadAiConfig().apiKeys;
  }
  if (nativeApiKeysCache !== null) {
    return nativeApiKeysCache;
  }
  if (!nativeHydratePromise) {
    nativeHydratePromise = (async () => {
      const stored = (await loadSecureApiKeys()) ?? {};
      let merged: Partial<Record<AiProviderId, string>> = { ...stored };

      // One-time migration: move any legacy plaintext keys out of localStorage into Keystore
      try {
        const raw = localStorage.getItem(AI_CONFIG_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<RegainAiConfig>;
          const legacyKeys = parsed.apiKeys ?? {};
          if (Object.keys(legacyKeys).length > 0) {
            merged = { ...legacyKeys, ...merged };
            await saveSecureApiKeys(toStringRecord(merged));
            localStorage.setItem(
              AI_CONFIG_KEY,
              JSON.stringify({ ...parsed, apiKeys: {} }),
            );
          }
        }
      } catch {
        // Ignore storage errors
      }

      nativeApiKeysCache = merged;
      window.dispatchEvent(new CustomEvent('regain:ai-updated'));
      return merged;
    })();
  }
  return nativeHydratePromise;
}

export function loadAiConfig(): RegainAiConfig {
  try {
    const raw = localStorage.getItem(AI_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RegainAiConfig>;
      const models = { ...(parsed.models ?? {}) };
      // Automatically migrate retired Gemini models to latest live Gemini 3.8 Flash
      if (models.gemini && isRetiredGeminiModel(models.gemini)) {
        models.gemini = 'gemini-3.8-flash';
      }
      // Migrate old stale OpenRouter free default
      if (
        models.openrouter === 'meta-llama/llama-3.3-70b-instruct:free' ||
        models.openrouter === 'google/gemini-2.0-flash-exp:free'
      ) {
        models.openrouter = 'openrouter/free';
      }
      const apiKeys = isNativeAndroid()
        ? (nativeApiKeysCache ?? parsed.apiKeys ?? {})
        : (parsed.apiKeys ?? {});
      return {
        provider: parsed.provider ?? 'openrouter',
        apiKeys,
        models,
        autoMode: parsed.autoMode ?? true,
        autoFallback: parsed.autoFallback ?? true,
        freeOnly: parsed.freeOnly ?? true,
        customBaseUrl: parsed.customBaseUrl ?? '',
      };
    }
  } catch {
    // Ignore storage errors
  }
  return {
    provider: 'openrouter',
    apiKeys: isNativeAndroid() ? (nativeApiKeysCache ?? {}) : {},
    models: {},
    autoMode: true,
    autoFallback: true,
    freeOnly: true,
    customBaseUrl: '',
  };
}

export function saveAiConfig(config: RegainAiConfig): void {
  try {
    if (isNativeAndroid()) {
      nativeApiKeysCache = { ...config.apiKeys };
      void saveSecureApiKeys(toStringRecord(config.apiKeys));
      // Do NOT persist plaintext BYOK API keys in localStorage on Android
      localStorage.setItem(
        AI_CONFIG_KEY,
        JSON.stringify({ ...config, apiKeys: {} }),
      );
      return;
    }
    localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

export function getProviderMeta(id: AiProviderId): AiProviderMeta {
  return AI_PROVIDERS.find((p) => p.id === id) ?? AI_PROVIDERS[0];
}

export function loadAiChat(chatKey: string): RegainAiMessage[] {
  try {
    const raw = localStorage.getItem(AI_CHATS_KEY);
    if (!raw) return [];
    const all = JSON.parse(raw) as Record<string, RegainAiMessage[]>;
    return Array.isArray(all[chatKey]) ? all[chatKey] : [];
  } catch {
    return [];
  }
}

export function saveAiChat(chatKey: string, messages: RegainAiMessage[]): void {
  try {
    const raw = localStorage.getItem(AI_CHATS_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, RegainAiMessage[]>) : {};
    all[chatKey] = messages.slice(-60);
    localStorage.setItem(AI_CHATS_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage errors
  }
}

export function deleteAiChatMessages(chatKey: string): void {
  try {
    const raw = localStorage.getItem(AI_CHATS_KEY);
    if (!raw) return;
    const all = JSON.parse(raw) as Record<string, RegainAiMessage[]>;
    delete all[chatKey];
    localStorage.setItem(AI_CHATS_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage errors
  }
}

// ==================== AI MEMORY BANK ====================
export interface MemoryItem {
  id: string;
  content: string;
  sourceChatId?: string;
  sourceTitle?: string;
  createdAt: string;
  pinned?: boolean;
}

const AI_MEMORY_KEY = 'regain_ai_memory_v1';
const AI_MEMORY_ENABLED_KEY = 'regain_ai_memory_enabled_v1';

export function isMemoryEnabled(): boolean {
  try {
    const raw = localStorage.getItem(AI_MEMORY_ENABLED_KEY);
    if (raw === null) return true;
    return raw === 'true';
  } catch {
    return true;
  }
}

export function setMemoryEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(AI_MEMORY_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function loadAiMemories(): MemoryItem[] {
  try {
    const raw = localStorage.getItem(AI_MEMORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as MemoryItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAiMemories(items: MemoryItem[]): void {
  try {
    localStorage.setItem(AI_MEMORY_KEY, JSON.stringify(items.slice(0, 80)));
  } catch {
    // Ignore storage errors
  }
}

export function addAiMemory(params: {
  content: string;
  sourceChatId?: string;
  sourceTitle?: string;
  pinned?: boolean;
}): MemoryItem[] {
  const clean = params.content.trim().slice(0, 280);
  if (!clean) return loadAiMemories();
  const current = loadAiMemories();
  // Avoid exact case-insensitive duplicate
  if (current.some((m) => m.content.toLowerCase() === clean.toLowerCase())) {
    return current;
  }
  const item: MemoryItem = {
    id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    content: clean,
    sourceChatId: params.sourceChatId,
    sourceTitle: params.sourceTitle,
    createdAt: new Date().toISOString(),
    pinned: Boolean(params.pinned),
  };
  const next = [item, ...current];
  writeAiMemories(next);
  return next;
}

export function deleteAiMemory(id: string): MemoryItem[] {
  const next = loadAiMemories().filter((m) => m.id !== id);
  writeAiMemories(next);
  return next;
}

export function togglePinAiMemory(id: string): MemoryItem[] {
  const next = loadAiMemories().map((m) =>
    m.id === id ? { ...m, pinned: !m.pinned } : m,
  );
  writeAiMemories(next);
  return next;
}

export function clearAiMemories(): MemoryItem[] {
  writeAiMemories([]);
  return [];
}

const MEMORY_TRIGGER_RE =
  /\b(remember\b|my name is\b|i am preparing for\b|i'm preparing for\b|my exam is\b|i am weak in\b|i'm weak in\b|i struggle with\b|always explain\b|prefer\b.*explanation|keep replies\b)/i;

export function maybeAutoCaptureMemory(
  userText: string,
  sourceChatId?: string,
  sourceTitle?: string,
): MemoryItem | null {
  if (!isMemoryEnabled()) return null;
  const clean = userText.replace(/^\[\d+:\d+(?::\d+)?\]\s*/, '').trim();
  if (clean.length < 8 || clean.length > 260) return null;
  if (!MEMORY_TRIGGER_RE.test(clean)) return null;
  const before = loadAiMemories();
  const after = addAiMemory({
    content: clean,
    sourceChatId,
    sourceTitle,
  });
  return after.length > before.length ? after[0] : null;
}

// ==================== CONVERSATIONS & TEAM CHATS ====================
export interface AiConversation {
  id: string;
  title: string;
  type: 'solo' | 'team';
  subject: string;
  participants: string[];
  createdAt: string;
  updatedAt: string;
  lastMessagePreview: string;
  messageCount: number;
  youtubeId?: string | null;
}

const AI_CONVERSATIONS_KEY = 'regain_ai_conversations_v1';

export function loadAiConversations(): AiConversation[] {
  try {
    const raw = localStorage.getItem(AI_CONVERSATIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AiConversation[];
      if (Array.isArray(parsed)) {
        return parsed.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      }
    }
  } catch {
    // Ignore storage errors
  }
  return [];
}

function writeAiConversations(list: AiConversation[]): void {
  try {
    const sorted = [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    localStorage.setItem(AI_CONVERSATIONS_KEY, JSON.stringify(sorted.slice(0, 100)));
  } catch {
    // Ignore storage errors
  }
}

export function migrateLegacyChatsToDirectory(defaultSubject = 'General Study'): AiConversation[] {
  const existing = loadAiConversations();
  const existingIds = new Set(existing.map((c) => c.id));
  const added: AiConversation[] = [];
  try {
    const raw = localStorage.getItem(AI_CHATS_KEY);
    if (raw) {
      const all = JSON.parse(raw) as Record<string, RegainAiMessage[]>;
      for (const [chatId, msgs] of Object.entries(all)) {
        if (existingIds.has(chatId) || !Array.isArray(msgs) || msgs.length === 0) continue;
        const firstUser = msgs.find((m) => m.role === 'user');
        const lastMsg = msgs[msgs.length - 1];
        const cleanTitle = firstUser
          ? firstUser.content.replace(/^\[\d+:\d+(?::\d+)?\]\s*/, '').slice(0, 42)
          : chatId;
        added.push({
          id: chatId,
          title: cleanTitle || 'Previous Study Chat',
          type: 'solo',
          subject: defaultSubject,
          participants: ['You', 'Freegain AI'],
          createdAt: msgs[0].createdAt ?? new Date().toISOString(),
          updatedAt: lastMsg.createdAt ?? new Date().toISOString(),
          lastMessagePreview: (lastMsg.content ?? '').slice(0, 80),
          messageCount: msgs.length,
        });
      }
    }
  } catch {
    // Ignore storage errors
  }
  if (added.length > 0) {
    const merged = [...added, ...existing];
    writeAiConversations(merged);
    return merged.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
  return existing;
}

export function createAiConversation(params: {
  title?: string;
  type: 'solo' | 'team';
  subject: string;
  participants?: string[];
  youtubeId?: string | null;
}): AiConversation {
  const now = new Date().toISOString();
  const cleanParticipants =
    params.type === 'team'
      ? Array.from(
          new Set(
            (params.participants ?? ['You', 'Partner'])
              .map((p) => p.trim())
              .filter(Boolean),
          ),
        )
      : ['You'];
  if (cleanParticipants.length === 0) cleanParticipants.push('You');

  const conv: AiConversation = {
    id: `${params.type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title:
      params.title?.trim() ||
      (params.type === 'team'
        ? `${params.subject} Team Chat`
        : `${params.subject} Chat`),
    type: params.type,
    subject: params.subject || 'General Study',
    participants: [...cleanParticipants, 'Freegain AI'],
    createdAt: now,
    updatedAt: now,
    lastMessagePreview:
      params.type === 'team'
        ? `Team: ${cleanParticipants.join(', ')}`
        : 'New conversation started',
    messageCount: 0,
    youtubeId: params.youtubeId ?? null,
  };
  const next = [conv, ...loadAiConversations()];
  writeAiConversations(next);
  return conv;
}

export function touchAiConversation(params: {
  id: string;
  title?: string;
  subject?: string;
  type?: 'solo' | 'team';
  participants?: string[];
  messages: RegainAiMessage[];
}): void {
  const list = loadAiConversations();
  const idx = list.findIndex((c) => c.id === params.id);
  const last = params.messages[params.messages.length - 1];
  const now = new Date().toISOString();
  const firstUser = params.messages.find((m) => m.role === 'user');
  const autoTitle = firstUser
    ? firstUser.content.replace(/^\[\d+:\d+(?::\d+)?\]\s*/, '').slice(0, 44)
    : undefined;

  if (idx >= 0) {
    const prev = list[idx];
    const shouldAutoRename =
      prev.messageCount === 0 &&
      (prev.title.endsWith(' Chat') || prev.title === 'New Chat') &&
      Boolean(autoTitle);
    list[idx] = {
      ...prev,
      title: params.title ?? (shouldAutoRename && autoTitle ? autoTitle : prev.title),
      updatedAt: last?.createdAt ?? now,
      lastMessagePreview: last ? last.content.replace(/\s+/g, ' ').slice(0, 88) : prev.lastMessagePreview,
      messageCount: params.messages.length,
    };
    writeAiConversations(list);
  } else if (params.messages.length > 0) {
    list.unshift({
      id: params.id,
      title: params.title ?? autoTitle ?? 'Study Chat',
      type: params.type ?? 'solo',
      subject: params.subject ?? 'General Study',
      participants: params.participants ?? ['You', 'Freegain AI'],
      createdAt: params.messages[0].createdAt ?? now,
      updatedAt: last?.createdAt ?? now,
      lastMessagePreview: last ? last.content.replace(/\s+/g, ' ').slice(0, 88) : '',
      messageCount: params.messages.length,
    });
    writeAiConversations(list);
  }
}

export function deleteAiConversation(id: string): AiConversation[] {
  deleteAiChatMessages(id);
  const next = loadAiConversations().filter((c) => c.id !== id);
  writeAiConversations(next);
  return next;
}

export function buildMemoryContextSnippet(excludeChatId?: string): string {
  if (!isMemoryEnabled()) return '';
  const memories = loadAiMemories();
  const sortedMemories = [
    ...memories.filter((m) => m.pinned),
    ...memories.filter((m) => !m.pinned),
  ].slice(0, 12);

  const recentConvs = loadAiConversations()
    .filter((c) => c.id !== excludeChatId && c.messageCount > 0)
    .slice(0, 4);

  const parts: string[] = [];
  if (sortedMemories.length > 0) {
    parts.push(
      'Saved Memory About This Student (recall naturally when relevant):',
      ...sortedMemories.map((m) => `- ${m.content}`),
    );
  }
  if (recentConvs.length > 0) {
    parts.push(
      'Recent Past Conversations (for continuity if referenced):',
      ...recentConvs.map(
        (c) =>
          `- [${c.type === 'team' ? 'Team' : 'Solo'}] "${c.title}" (${c.subject}): ${c.lastMessagePreview}`,
      ),
    );
  }
  return parts.join('\n');
}

function readModelsCache(): Partial<Record<AiProviderId, CachedProviderModels>> {
  try {
    const raw = localStorage.getItem(AI_MODELS_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<Record<AiProviderId, CachedProviderModels>>;
  } catch {
    return {};
  }
}

function writeModelsCache(
  providerId: AiProviderId,
  models: AiModelInfo[],
): void {
  try {
    const cache = readModelsCache();
    cache[providerId] = { models, fetchedAt: Date.now() };
    localStorage.setItem(AI_MODELS_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedProviderModels(providerId: AiProviderId): AiModelInfo[] | null {
  const entry = readModelsCache()[providerId];
  return entry && Array.isArray(entry.models) && entry.models.length > 0
    ? entry.models
    : null;
}

function inferTierFromId(id: string): AiModelInfo['tier'] {
  const lower = id.toLowerCase();
  if (
    lower.includes('r1') ||
    lower.includes('reason') ||
    lower.includes('nemotron-3-ultra') ||
    lower.includes('sonnet') ||
    lower.includes('pro') ||
    lower.includes('large') ||
    lower.includes('carbon') ||
    lower.includes('550b')
  ) {
    return 'reasoning';
  }
  if (
    lower.includes('8b') ||
    lower.includes('4b') ||
    lower.includes('1.7b') ||
    lower.includes('mini') ||
    lower.includes('haiku') ||
    lower.includes('lite') ||
    lower.includes('instant') ||
    lower.includes('small') ||
    lower.includes('9b') ||
    lower.includes('lightning') ||
    lower.includes('bolt') ||
    lower.includes('neon')
  ) {
    return 'fast';
  }
  return 'balanced';
}

function markNewModels(
  previous: AiModelInfo[] | null,
  fresh: AiModelInfo[],
): { models: AiModelInfo[]; newCount: number } {
  if (!previous || previous.length === 0) {
    return { models: fresh, newCount: 0 };
  }
  const prevIds = new Set(previous.map((m) => m.id));
  let newCount = 0;
  const marked = fresh.map((m) => {
    const isNew = !prevIds.has(m.id);
    if (isNew) newCount += 1;
    return isNew ? { ...m, isNew: true } : m;
  });
  // Put newly arrived models right at the top so students spot them immediately
  marked.sort((a, b) => Number(Boolean(b.isNew)) - Number(Boolean(a.isNew)));
  return { models: marked, newCount };
}

export async function fetchProviderModels(
  config: RegainAiConfig,
  providerId: AiProviderId = config.provider,
): Promise<{ models: AiModelInfo[]; live: boolean; newCount: number }> {
  const meta = getProviderMeta(providerId);
  const apiKey = (config.apiKeys[providerId] ?? '').trim();
  const previous = getCachedProviderModels(providerId);

  try {
    if (providerId === 'openrouter') {
      const res = await fetch('https://openrouter.ai/api/v1/models');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        data?: Array<{
          id?: string;
          name?: string;
          context_length?: number;
          pricing?: { prompt?: string; completion?: string };
        }>;
      };
      const fresh: AiModelInfo[] = (data.data ?? [])
        .filter((m): m is { id: string; name?: string; context_length?: number; pricing?: { prompt?: string; completion?: string } } =>
          Boolean(m.id && isChatCapableModelId(m.id)),
        )
        .map((m) => {
          const promptCost = Number(m.pricing?.prompt ?? '1');
          const completionCost = Number(m.pricing?.completion ?? '1');
          const isFree =
            m.id.endsWith(':free') || (promptCost === 0 && completionCost === 0);
          return {
            id: m.id,
            label: m.name,
            isFree,
            contextLength: m.context_length,
            tier: inferTierFromId(m.id),
          };
        })
        .sort((a, b) => Number(Boolean(b.isFree)) - Number(Boolean(a.isFree)) || a.id.localeCompare(b.id));
      if (fresh.length > 0) {
        const { models, newCount } = markNewModels(previous, fresh);
        writeModelsCache(providerId, models);
        return { models, live: true, newCount };
      }
    }

    if (providerId === 'nvidia') {
      const headers: Record<string, string> = {};
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
      const res = await fetch('https://integrate.api.nvidia.com/v1/models', { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { data?: Array<{ id?: string }> };
      const fresh: AiModelInfo[] = (data.data ?? [])
        .filter((m): m is { id: string } => Boolean(m.id && isChatCapableModelId(m.id)))
        .map((m) => ({
          id: m.id,
          isFree: true,
          tier: inferTierFromId(m.id),
        }))
        .sort((a, b) => a.id.localeCompare(b.id));
      if (fresh.length > 0) {
        const { models, newCount } = markNewModels(previous, fresh);
        writeModelsCache(providerId, models);
        return { models, live: true, newCount };
      }
    }

    if (providerId === 'gemini' && apiKey) {
      const res = await fetch(`${meta.modelsUrl}?pageSize=100`, {
        headers: { 'x-goog-api-key': apiKey },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        models?: Array<{
          name?: string;
          displayName?: string;
          inputTokenLimit?: number;
          supportedGenerationMethods?: string[];
        }>;
      };
      const fresh: AiModelInfo[] = (data.models ?? [])
        .filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
        .map((m) => {
          const id = (m.name ?? '').replace(/^models\//, '');
          return {
            id,
            label: m.displayName,
            isFree: !id.includes('carbon') && !id.includes('neon'),
            contextLength: m.inputTokenLimit,
            tier: inferTierFromId(id),
          };
        })
        .filter((m) => Boolean(m.id && isChatCapableModelId(m.id) && !isRetiredGeminiModel(m.id)))
        // Put newest Gemini versions first (4.x -> 3.8 -> 3.7 -> 3.6 -> 3.5 -> ...)
        .sort((a, b) => b.id.localeCompare(a.id, undefined, { numeric: true }));
      if (fresh.length > 0) {
        const { models, newCount } = markNewModels(previous, fresh);
        writeModelsCache(providerId, models);
        return { models, live: true, newCount };
      }
    }

    const openaiModelsUrl =
      providerId === 'custom'
        ? validateCustomBaseUrl(config.customBaseUrl).replace(
            /\/chat\/completions\/?$/i,
            '/models',
          )
        : meta.modelsUrl;

    if (
      openaiModelsUrl &&
      apiKey &&
      providerId !== 'openrouter' &&
      providerId !== 'nvidia' &&
      providerId !== 'gemini'
    ) {
      const res = await fetch(openaiModelsUrl, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        data?: Array<{ id?: string }>;
      };
      const fresh: AiModelInfo[] = (data.data ?? [])
        .filter((m): m is { id: string } => Boolean(m.id && isChatCapableModelId(m.id)))
        .map((m) => ({
          id: m.id,
          isFree: meta.hasFreeTier || m.id.endsWith(':free'),
          tier: inferTierFromId(m.id),
        }))
        .sort((a, b) => a.id.localeCompare(b.id));
      if (fresh.length > 0) {
        const { models, newCount } = markNewModels(previous, fresh);
        writeModelsCache(providerId, models);
        return { models, live: true, newCount };
      }
    }
  } catch {
    // Fall back gracefully to cached or built-in catalog
  }

  return { models: previous ?? meta.models, live: false, newCount: 0 };
}

export function selectAutoModel(params: {
  provider: AiProviderId;
  availableModels: AiModelInfo[];
  freeOnly: boolean;
  estimatedInputTokens: number;
  tokensUsedToday: number;
  question: string;
}): { modelId: string; tier: AiModelInfo['tier'] } {
  const meta = getProviderMeta(params.provider);
  const poolSource =
    params.availableModels.length > 0 ? params.availableModels : meta.models;

  const freePool = poolSource.filter((m) => m.isFree);
  const pool =
    params.freeOnly && freePool.length > 0 ? freePool : poolSource;

  if (pool.length === 0) {
    return { modelId: meta.defaultModel, tier: 'balanced' };
  }

  const lowerQ = params.question.toLowerCase();
  const wantsDeepReasoning =
    lowerQ.includes('derive') ||
    lowerQ.includes('proof') ||
    lowerQ.includes('mcq') ||
    lowerQ.includes('quiz') ||
    lowerQ.includes('step by step') ||
    lowerQ.includes('explain in detail') ||
    lowerQ.includes('numerical');

  let targetTier: AiModelInfo['tier'] = 'balanced';
  if (params.tokensUsedToday > 25_000) {
    targetTier = 'fast';
  } else if (wantsDeepReasoning || params.estimatedInputTokens > 650) {
    targetTier = 'reasoning';
  } else if (params.estimatedInputTokens < 180) {
    targetTier = 'fast';
  }

  const exact = pool.find((m) => (m.tier ?? inferTierFromId(m.id)) === targetTier);
  if (exact) return { modelId: exact.id, tier: targetTier };

  const balanced = pool.find((m) => (m.tier ?? inferTierFromId(m.id)) === 'balanced');
  if (balanced) return { modelId: balanced.id, tier: 'balanced' };

  return { modelId: pool[0].id, tier: pool[0].tier ?? 'balanced' };
}

function buildSystemPrompt(video: VideoContextInfo): string {
  const sec = Math.max(0, Math.floor(video.currentTimeSeconds ?? 0));
  const dur = Math.max(0, Math.floor(video.durationSeconds ?? 0));
  const hasTimestamp = typeof video.currentTimeSeconds === 'number' && video.currentTimeSeconds >= 0;
  const tsLabel = hasTimestamp ? formatVideoTimestamp(sec) : '';
  const durLabel = dur > 0 ? formatVideoTimestamp(dur) : '';
  const pct = dur > 0 ? Math.min(100, Math.round((sec / dur) * 100)) : null;
  const sectionHint =
    pct === null
      ? ''
      : pct < 20
        ? 'beginning / intro'
        : pct < 80
          ? 'middle of lecture'
          : 'final part / wrap-up';

  const urlLine = video.youtubeId
    ? `YouTube URL: https://www.youtube.com/watch?v=${video.youtubeId}${sec > 0 ? `&t=${sec}s` : ''}`
    : '';
  const timestampLine = hasTimestamp
    ? `Current Video Position: ${tsLabel}${durLabel ? ` / ${durLabel}` : ''}${pct !== null ? ` (${pct}% — ${sectionHint})` : ''}`
    : '';
  const boardLine = video.boardNote?.trim()
    ? `What the student sees on screen / derivation step: ${video.boardNote.trim()}`
    : '';
  const teamLine =
    video.teamParticipants && video.teamParticipants.length > 0
      ? `Team Study Chat Members: ${video.teamParticipants.join(', ')}. Address members by name when they ask questions (messages may start with "[Name]:"). Encourage collaboration and summarize decisions for the team.`
      : '';
  const memoryLine = video.memoryContext?.trim()
    ? `\n--- Memory & Continuity ---\n${video.memoryContext.trim()}\n--- End Memory ---`
    : '';

  return [
    'You are Freegain AI, a friendly, clear, distraction-free study tutor built into the Freegain Focus app.',
    'Help the student solve doubts specifically related to the lecture and exact derivation/concept they are watching right now.',
    `Lecture Title: ${video.title}`,
    `Subject: ${video.subject}`,
    video.channelName ? `Channel: ${video.channelName}` : '',
    urlLine,
    timestampLine,
    boardLine,
    teamLine,
    memoryLine,
    'Guidelines:',
    '- Acknowledge the exact point in the lecture they are paused at (e.g., middle/timestamp) and explain the likely concept or derivation step clearly.',
    '- Walk through derivations step-by-step in simple, student-friendly language.',
    '- Highlight key formulas, definitions, sign conventions, and exam tips concisely.',
    '- If the student asks for a quiz, give 3 short MCQs with answers hidden at the bottom.',
    '- Be honest that you cannot directly see video frames unless the student mentions the equation/step, and ask a brief clarifying question only if needed.',
    AI_TOOLS_SYSTEM_PROMPT,
  ]
    .filter(Boolean)
    .join('\n');
}

export async function testAiProvider(params: {
  config: RegainAiConfig;
  availableModels?: AiModelInfo[];
}): Promise<{ ok: boolean; latencyMs: number; model: string; message: string }> {
  const started = Date.now();
  try {
    const res = await askRegainAi({
      config: { ...params.config, autoFallback: false },
      video: { title: 'Connection Check', subject: 'General' },
      history: [],
      question: 'Reply with only the word OK.',
      availableModels: params.availableModels,
    });
    const latencyMs = Date.now() - started;
    return {
      ok: true,
      latencyMs,
      model: res.providerLabel,
      message: `Connected (${latencyMs}ms)`,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - started,
      model: params.config.models[params.config.provider] ?? '',
      message: err instanceof Error ? err.message : 'Connection failed',
    };
  }
}

export async function askRegainAi(params: {
  config: RegainAiConfig;
  video: VideoContextInfo;
  history: RegainAiMessage[];
  question: string;
  availableModels?: AiModelInfo[];
}): Promise<{
  reply: string;
  providerLabel: string;
  tokensUsed: number;
  usageStats: TokenUsageStats;
  usedProvider: AiProviderId;
  fallbackFrom?: string;
}> {
  const { config, video, history, question, availableModels = [] } = params;
  const primaryProvider = config.provider;

  // Build ordered list: active provider first, then every other provider with a saved API key
  const candidates: AiProviderId[] = [primaryProvider];
  if (config.autoFallback) {
    for (const p of DEFAULT_FALLBACK_ORDER) {
      if (p === primaryProvider) continue;
      if ((config.apiKeys[p] ?? '').trim()) {
        candidates.push(p);
      }
    }
  }

  const errors: string[] = [];
  for (let i = 0; i < candidates.length; i += 1) {
    const providerId = candidates[i];
    const providerMeta = getProviderMeta(providerId);
    const providerModels =
      providerId === primaryProvider && availableModels.length > 0
        ? availableModels
        : getCachedProviderModels(providerId) ?? providerMeta.models;
    try {
      const result = await askSingleProvider({
        config: { ...config, provider: providerId },
        video,
        history,
        question,
        availableModels: providerModels,
      });
      return {
        ...result,
        usedProvider: providerId,
        fallbackFrom: i > 0 ? getProviderMeta(primaryProvider).shortName : undefined,
        providerLabel:
          i > 0
            ? `${result.providerLabel} (Fallback from ${getProviderMeta(primaryProvider).shortName})`
            : result.providerLabel,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Request failed';
      errors.push(`${providerMeta.shortName}: ${msg}`);
    }
  }

  throw new Error(
    errors.length > 1
      ? `All configured AI providers failed:\n• ${errors.join('\n• ')}`
      : errors[0] ?? 'No AI provider API key configured.',
  );
}

const AI_REQUEST_TIMEOUT_MS = 30_000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = AI_REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(`Request timed out after ${Math.round(timeoutMs / 1000)}s. Please try again or check your connection.`);
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

function sanitizeAlternatingHistory(
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  question: string,
): Array<{ role: 'user' | 'assistant'; content: string }> {
  const combined: Array<{ role: 'user' | 'assistant'; content: string }> = [
    ...history,
    { role: 'user', content: question },
  ];
  const merged: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  for (const msg of combined) {
    const text = (msg.content ?? '').trim();
    if (!text) continue;
    // Drop leading assistant/model messages so conversation always starts with user
    if (merged.length === 0 && msg.role !== 'user') continue;
    const prev = merged[merged.length - 1];
    if (prev && prev.role === msg.role) {
      prev.content = `${prev.content}\n\n${text}`;
    } else {
      merged.push({ role: msg.role, content: text });
    }
  }
  return merged;
}

async function askSingleProvider(params: {
  config: RegainAiConfig;
  video: VideoContextInfo;
  history: RegainAiMessage[];
  question: string;
  availableModels?: AiModelInfo[];
}): Promise<{ reply: string; providerLabel: string; tokensUsed: number; usageStats: TokenUsageStats }> {
  const { config, video, history, question, availableModels = [] } = params;
  const meta = getProviderMeta(config.provider);
  const apiKey = (config.apiKeys[config.provider] ?? '').trim();

  if (!apiKey) {
    throw new Error(`Add your ${meta.shortName} API key in Freegain AI settings first.`);
  }

  const systemPrompt = buildSystemPrompt(video);
  const recentHistory = history.slice(-10).map((m) => ({
    role: m.role,
    content: m.content,
  }));
  const alternatingMessages = sanitizeAlternatingHistory(recentHistory, question);

  const estimatedInputTokens = estimateTokens(
    systemPrompt + '\n' + alternatingMessages.map((m) => m.content).join('\n'),
  );
  const usageBefore = loadTokenUsage();

  let model = (config.models[config.provider] ?? meta.defaultModel).trim();
  if (config.provider === 'gemini' && isRetiredGeminiModel(model)) {
    model = meta.defaultModel;
  }
  let autoTag = '';
  if (config.autoMode) {
    const picked = selectAutoModel({
      provider: config.provider,
      availableModels,
      freeOnly: config.freeOnly,
      estimatedInputTokens,
      tokensUsedToday: usageBefore.tokensToday,
      question,
    });
    if (picked.modelId) {
      model = picked.modelId;
      autoTag = ` · Auto (${picked.tier})`;
    }
  }

  if (!model) {
    throw new Error(`Enter or select a model for ${meta.shortName}.`);
  }

  if (config.provider === 'gemini') {
    const endpoint = `${meta.baseUrl}/${encodeURIComponent(model)}:generateContent`;
    const contents = alternatingMessages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));
    // Omit temperature for Gemini 3.8+/4 compatibility across all current endpoints
    const res = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { maxOutputTokens: 1024 },
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini error (${res.status}): ${extractErrorMessage(errText)}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { totalTokenCount?: number };
    };
    const reply = data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim();
    if (!reply) throw new Error('Gemini returned an empty response.');
    const tokensUsed =
      data.usageMetadata?.totalTokenCount ??
      estimatedInputTokens + estimateTokens(reply);
    const usageStats = addTokenUsage(tokensUsed);
    return {
      reply,
      providerLabel: `Gemini · ${model}${autoTag} · ${tokensUsed} tok`,
      tokensUsed,
      usageStats,
    };
  }

  if (config.provider === 'anthropic') {
    const res = await fetchWithTimeout(meta.baseUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        system: systemPrompt,
        messages: alternatingMessages,
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Claude error (${res.status}): ${extractErrorMessage(errText)}`);
    }
    const data = (await res.json()) as {
      content?: Array<{ type?: string; text?: string }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    const reply = data.content
      ?.filter((b) => b.type === 'text')
      .map((b) => b.text ?? '')
      .join('')
      .trim();
    if (!reply) throw new Error('Claude returned an empty response.');
    const tokensUsed =
      (data.usage?.input_tokens ?? 0) + (data.usage?.output_tokens ?? 0) ||
      estimatedInputTokens + estimateTokens(reply);
    const usageStats = addTokenUsage(tokensUsed);
    return {
      reply,
      providerLabel: `Claude · ${model}${autoTag} · ${tokensUsed} tok`,
      tokensUsed,
      usageStats,
    };
  }

  // OpenRouter, NVIDIA NIM, Groq, OpenAI, DeepSeek, Mistral, and Custom OpenAI-compatible
  const endpoint =
    config.provider === 'custom'
      ? validateCustomBaseUrl(config.customBaseUrl)
      : meta.baseUrl;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (config.provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://regainapp.ai';
    headers['X-Title'] = 'Freegain Study AI';
  }

  const res = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        ...recentHistory,
        { role: 'user', content: question },
      ],
      temperature: 0.5,
      max_tokens: 1024,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`${meta.shortName} error (${res.status}): ${extractErrorMessage(errText)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { total_tokens?: number };
  };
  const reply = data.choices?.[0]?.message?.content?.trim();
  if (!reply) throw new Error(`${meta.shortName} returned an empty response.`);
  const tokensUsed =
    data.usage?.total_tokens ?? estimatedInputTokens + estimateTokens(reply);
  const usageStats = addTokenUsage(tokensUsed);
  return {
    reply,
    providerLabel: `${meta.shortName} · ${model}${autoTag} · ${tokensUsed} tok`,
    tokensUsed,
    usageStats,
  };
}

function extractErrorMessage(raw: string): string {
  if (!raw) return 'Request failed';
  try {
    const parsed = JSON.parse(raw) as {
      error?: { message?: string } | string;
      message?: string;
      detail?: string;
    };
    if (typeof parsed.error === 'string') return parsed.error;
    if (parsed.error?.message) return parsed.error.message;
    if (parsed.message) return parsed.message;
    if (parsed.detail) return parsed.detail;
  } catch {
    // Plain text error
  }
  return raw.slice(0, 140);
}
