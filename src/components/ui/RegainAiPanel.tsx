import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookmarkPlus,
  Brain,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Maximize2,
  Minimize2,
  Palette,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  AI_LAB_THEMES,
  AI_PROVIDERS,
  PROVIDER_KEY_GUIDES,
  addAiMemory,
  askRegainAi,
  buildMemoryContextSnippet,
  fetchProviderModels,
  formatVideoTimestamp,
  getCachedProviderModels,
  getProviderMeta,
  hydrateSecureApiKeys,
  isMemoryEnabled,
  loadAiChat,
  loadAiConfig,
  loadAiThemePrefs,
  loadTokenUsage,
  maybeAutoCaptureMemory,
  resetTokenUsage,
  resolveAiTheme,
  saveAiChat,
  saveAiConfig,
  saveAiThemePrefs,
  setMemoryEnabled,
  testAiProvider,
  touchAiConversation,
  type AiLabThemeId,
  type AiModelInfo,
  type AiProviderId,
  type AiThemePreferences,
  type RegainAiConfig,
  type RegainAiMessage,
  type TokenUsageStats,
  type VideoContextInfo,
} from '../../utils/regainAi';
import { useRegain } from '../../context/RegainContext';
import {
  describeAiToolAction,
  executeAiToolAction,
  isSensitiveAiTool,
  parseAiToolActions,
  type AiToolAction,
} from '../../utils/aiTools';

const QUICK_PROMPTS = [
  'Start 25m focus',
  'Block distracting apps',
  'Summarize this lecture',
  'Quiz me (3 MCQs)',
  'Turn on rain sound',
];

function formatTokenCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

interface RegainAiPanelProps {
  video: VideoContextInfo;
  chatId?: string;
  conversationTitle?: string;
  conversationType?: 'solo' | 'team';
  participants?: string[];
  themeId?: AiLabThemeId;
  themePrefs?: AiThemePreferences;
  onThemePrefsChange?: (prefs: AiThemePreferences) => void;
  currentTimeSeconds?: number;
  durationSeconds?: number;
  onTimestampChange?: (seconds: number) => void;
  onClose?: () => void;
  onNotify?: (message: string, type?: 'success' | 'warning' | 'info' | 'error') => void;
}

export function RegainAiPanel({
  video,
  chatId,
  conversationTitle,
  conversationType = 'solo',
  participants = [],
  themeId,
  themePrefs: themePrefsProp,
  onThemePrefsChange,
  currentTimeSeconds,
  durationSeconds,
  onTimestampChange,
  onClose,
  onNotify,
}: RegainAiPanelProps) {
  const regainCtx = useRegain();
  const chatKey = chatId || video.youtubeId || video.title;
  const [localThemePrefs, setLocalThemePrefs] = useState<AiThemePreferences>(() =>
    themePrefsProp ?? { ...loadAiThemePrefs(), ...(themeId ? { themeId } : {}) },
  );
  const activeThemePrefs: AiThemePreferences = themePrefsProp ?? {
    ...localThemePrefs,
    ...(themeId ? { themeId } : {}),
  };
  const labTheme = resolveAiTheme(activeThemePrefs);

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [themeDrawerOpen, setThemeDrawerOpen] = useState(false);
  const [memoryOn, setMemoryOn] = useState<boolean>(() => isMemoryEnabled());
  const teamMembers = useMemo(
    () =>
      conversationType === 'team'
        ? participants.filter((p) => p.toLowerCase() !== 'regain ai')
        : [],
    [conversationType, participants],
  );
  const [activeSender, setActiveSender] = useState<string>(teamMembers[0] || 'You');

  useEffect(() => {
    if (teamMembers.length > 0 && !teamMembers.includes(activeSender)) {
      setActiveSender(teamMembers[0]);
    }
  }, [teamMembers, activeSender]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  const applyThemePrefs = (next: AiThemePreferences) => {
    setLocalThemePrefs(next);
    saveAiThemePrefs(next);
    onThemePrefsChange?.(next);
    window.dispatchEvent(new CustomEvent('regain:ai-updated'));
  };

  const toggleMemory = () => {
    const next = !memoryOn;
    setMemoryOn(next);
    setMemoryEnabled(next);
    onNotify?.(next ? 'AI Memory enabled' : 'AI Memory paused', 'info');
  };

  const [config, setConfig] = useState<RegainAiConfig>(() => loadAiConfig());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [messages, setMessages] = useState<RegainAiMessage[]>(() => loadAiChat(chatKey));
  const [input, setInput] = useState('');
  const [boardNote, setBoardNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [usage, setUsage] = useState<TokenUsageStats>(() => loadTokenUsage());

  // Live searchable model catalog
  const [modelsByProvider, setModelsByProvider] = useState<Partial<Record<AiProviderId, AiModelInfo[]>>>(() => ({
    openrouter: getCachedProviderModels('openrouter') ?? undefined,
    nvidia: getCachedProviderModels('nvidia') ?? undefined,
    gemini: getCachedProviderModels('gemini') ?? undefined,
  }));
  const [modelsLive, setModelsLive] = useState<Partial<Record<AiProviderId, boolean>>>({});
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelSearch, setModelSearch] = useState('');
  const [newArrivalCount, setNewArrivalCount] = useState(0);
  const [testingKey, setTestingKey] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);

  const activeMeta = getProviderMeta(config.provider);
  const activeKey = (config.apiKeys[config.provider] ?? '').trim();
  const activeModel = config.models[config.provider] ?? activeMeta.defaultModel;
  const availableModels = modelsByProvider[config.provider] ?? activeMeta.models;
  const isLiveCatalog = Boolean(modelsLive[config.provider]);

  const loadModelsForProvider = async (
    providerId: AiProviderId,
    cfg: RegainAiConfig,
    notifyNew = false,
  ) => {
    setLoadingModels(true);
    try {
      const { models, live, newCount } = await fetchProviderModels(cfg, providerId);
      setModelsByProvider((prev) => ({ ...prev, [providerId]: models }));
      setModelsLive((prev) => ({ ...prev, [providerId]: live }));
      if (newCount > 0) {
        setNewArrivalCount(newCount);
        if (notifyNew) {
          const pName = getProviderMeta(providerId).shortName;
          onNotify?.(`${newCount} new ${pName} model${newCount === 1 ? '' : 's'} arrived!`, 'success');
        }
      }
    } finally {
      setLoadingModels(false);
    }
  };

  const handleTestConnection = async () => {
    if (!activeKey) {
      setTestResult({ ok: false, message: `Enter your ${activeMeta.shortName} API key first.` });
      return;
    }
    setTestingKey(true);
    setTestResult(null);
    const res = await testAiProvider({ config, availableModels });
    setTestingKey(false);
    setTestResult({ ok: res.ok, message: res.message });
    if (res.ok) {
      onNotify?.(`${activeMeta.shortName} working! (${res.latencyMs}ms)`, 'success');
      // Refresh models right after verifying key
      void loadModelsForProvider(config.provider, config, true);
    } else {
      onNotify?.(res.message, 'error');
    }
  };

  // Reload per-lecture chat when switching videos and hydrate Keystore keys
  useEffect(() => {
    void hydrateSecureApiKeys().then(() => {
      setConfig(loadAiConfig());
    });
    setMessages(loadAiChat(chatKey));
    setErrorMsg(null);
  }, [chatKey]);

  const handleConfirmPendingAction = (msgId: string, actionIdx: number, action: AiToolAction) => {
    const resultLabel = executeAiToolAction(
      action,
      regainCtx,
      chatKey,
      conversationTitle ?? video.title,
    );
    const updated = messages.map((m) => {
      if (m.id !== msgId) return m;
      const remaining = (m.pendingActions ?? []).filter((_, i) => i !== actionIdx);
      const nextContent = resultLabel
        ? `${m.content}${m.content ? '\n\n' : ''}✅ Approved: ${resultLabel}`
        : m.content;
      return {
        ...m,
        content: nextContent,
        pendingActions: remaining.length > 0 ? remaining : undefined,
      };
    });
    setMessages(updated);
    saveAiChat(chatKey, updated);
    if (resultLabel) {
      onNotify?.(resultLabel, 'success');
    }
    window.dispatchEvent(new CustomEvent('regain:ai-updated'));
  };

  const handleCancelPendingAction = (msgId: string, actionIdx: number, action: AiToolAction) => {
    const label = describeAiToolAction(action);
    const updated = messages.map((m) => {
      if (m.id !== msgId) return m;
      const remaining = (m.pendingActions ?? []).filter((_, i) => i !== actionIdx);
      return {
        ...m,
        content: `${m.content}${m.content ? '\n\n' : ''}✕ Cancelled: ${label}`,
        pendingActions: remaining.length > 0 ? remaining : undefined,
      };
    });
    setMessages(updated);
    saveAiChat(chatKey, updated);
    onNotify?.(`Cancelled: ${label}`, 'info');
  };

  // Auto-refresh active provider models on mount (catches new Gemini/OpenRouter/NVIDIA arrivals!)
  useEffect(() => {
    const canFetchPublic = activeMeta.publicModelsList;
    if (canFetchPublic || activeKey) {
      void loadModelsForProvider(config.provider, config, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.provider, activeKey.length > 20]);

  // Fetch models automatically when settings drawer opens
  useEffect(() => {
    if (!settingsOpen) return;
    if (!modelsLive[config.provider] && (activeMeta.publicModelsList || activeKey)) {
      void loadModelsForProvider(config.provider, config, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsOpen]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length, loading]);

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    return availableModels
      .filter((m) => (config.freeOnly ? Boolean(m.isFree) : true))
      .filter((m) => {
        if (!q) return true;
        return (
          m.id.toLowerCase().includes(q) ||
          (m.label?.toLowerCase().includes(q) ?? false) ||
          (m.tier?.toLowerCase().includes(q) ?? false)
        );
      })
      .slice(0, 60);
  }, [availableModels, config.freeOnly, modelSearch]);

  const freeCount = useMemo(
    () => availableModels.filter((m) => m.isFree).length,
    [availableModels],
  );

  const updateConfig = (next: RegainAiConfig) => {
    setConfig(next);
    saveAiConfig(next);
  };

  const handleSelectProvider = (provider: AiProviderId) => {
    const meta = getProviderMeta(provider);
    const next: RegainAiConfig = {
      ...config,
      provider,
      models: {
        ...config.models,
        [provider]: config.models[provider] ?? meta.defaultModel,
      },
    };
    updateConfig(next);
    setModelSearch('');
    setErrorMsg(null);
  };

  const handleKeyChange = (val: string) => {
    updateConfig({
      ...config,
      apiKeys: { ...config.apiKeys, [config.provider]: val },
    });
  };

  const handleModelChange = (val: string) => {
    updateConfig({
      ...config,
      models: { ...config.models, [config.provider]: val },
    });
  };

  const handleSend = async (rawText?: string) => {
    const question = (rawText ?? input).trim();
    if (!question || loading) return;

    const hasAnyKey = Object.values(config.apiKeys).some((k) => Boolean((k ?? '').trim()));
    if (!activeKey && !(config.autoFallback && hasAnyKey)) {
      setSettingsOpen(true);
      setErrorMsg(`Enter your ${activeMeta.shortName} API key below to start asking Freegain AI.`);
      return;
    }

    const sec = Math.max(0, Math.floor(currentTimeSeconds ?? video.currentTimeSeconds ?? 0));
    const dur = Math.max(0, Math.floor(durationSeconds ?? video.durationSeconds ?? 0));
    const hasTs = typeof currentTimeSeconds === 'number' || typeof video.currentTimeSeconds === 'number';
    const tsBadge = hasTs && sec > 0 ? `[${formatVideoTimestamp(sec)}] ` : '';
    const trimmedBoard = boardNote.trim();
    const senderPrefix =
      conversationType === 'team' && teamMembers.length > 0 ? `[${activeSender}]: ` : '';

    setErrorMsg(null);
    const userMsg: RegainAiMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: `${tsBadge}${question}${trimmedBoard ? `\n(Board: ${trimmedBoard})` : ''}`,
      createdAt: new Date().toISOString(),
      senderName: conversationType === 'team' ? activeSender : undefined,
    };
    const nextWithUser = [...messages, userMsg];
    setMessages(nextWithUser);
    saveAiChat(chatKey, nextWithUser);
    touchAiConversation({
      id: chatKey,
      title: conversationTitle,
      subject: video.subject,
      type: conversationType,
      participants: conversationType === 'team' ? [...teamMembers, 'Freegain AI'] : ['You', 'Freegain AI'],
      messages: nextWithUser,
    });
    const captured = maybeAutoCaptureMemory(question, chatKey, conversationTitle ?? video.title);
    if (captured) {
      onNotify?.('Saved to AI Memory', 'success');
    }
    if (!rawText) setInput('');

    const memoryContext = memoryOn ? buildMemoryContextSnippet(chatKey) : undefined;

    setLoading(true);
    try {
      const { reply, providerLabel, tokensUsed, usageStats, usedProvider, fallbackFrom } = await askRegainAi({
        config,
        video: {
          ...video,
          currentTimeSeconds: hasTs ? sec : undefined,
          durationSeconds: dur > 0 ? dur : undefined,
          boardNote: trimmedBoard || undefined,
          memoryContext,
          teamParticipants: conversationType === 'team' ? teamMembers : undefined,
        },
        history: messages,
        question: `${senderPrefix}${question}`,
        availableModels,
      });
      setUsage(usageStats);
      if (fallbackFrom) {
        onNotify?.(
          `Switched to ${getProviderMeta(usedProvider).shortName} (${fallbackFrom} failed)`,
          'warning',
        );
      }
      const { cleanReply, actions } = parseAiToolActions(reply);
      const actionLogs: string[] = [];
      const pendingActions: AiToolAction[] = [];
      for (const act of actions) {
        if (isSensitiveAiTool(act.tool)) {
          pendingActions.push(act);
          continue;
        }
        const resultLabel = executeAiToolAction(
          act,
          regainCtx,
          chatKey,
          conversationTitle ?? video.title,
        );
        if (resultLabel) {
          actionLogs.push(resultLabel);
          onNotify?.(resultLabel, 'success');
        }
      }
      const finalContent = [
        cleanReply,
        actionLogs.length > 0 ? actionLogs.map((l) => `⚡ ${l}`).join('\n') : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const aiMsg: RegainAiMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content:
          finalContent ||
          (actionLogs.length > 0
            ? `⚡ ${actionLogs.join('\n⚡ ')}`
            : pendingActions.length > 0
              ? 'Please confirm the requested action below.'
              : reply),
        createdAt: new Date().toISOString(),
        provider: providerLabel,
        tokensUsed,
        pendingActions: pendingActions.length > 0 ? pendingActions : undefined,
      };
      const finalMessages = [...nextWithUser, aiMsg];
      setMessages(finalMessages);
      saveAiChat(chatKey, finalMessages);
      touchAiConversation({
        id: chatKey,
        title: conversationTitle,
        subject: video.subject,
        type: conversationType,
        participants: conversationType === 'team' ? [...teamMembers, 'Freegain AI'] : ['You', 'Freegain AI'],
        messages: finalMessages,
      });
      window.dispatchEvent(new CustomEvent('regain:ai-updated'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to reach AI provider.';
      setErrorMsg(msg);
      onNotify?.(msg, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleClearChat = () => {
    setMessages([]);
    saveAiChat(chatKey, []);
    touchAiConversation({
      id: chatKey,
      title: conversationTitle,
      subject: video.subject,
      type: conversationType,
      participants: conversationType === 'team' ? [...teamMembers, 'Freegain AI'] : ['You', 'Freegain AI'],
      messages: [],
    });
    setErrorMsg(null);
    window.dispatchEvent(new CustomEvent('regain:ai-updated'));
    onNotify?.('Freegain AI chat cleared', 'info');
  };

  const bubbleRadius =
    activeThemePrefs.bubbleStyle === 'sharp'
      ? { user: '4px', ai: '4px' }
      : activeThemePrefs.bubbleStyle === 'pill'
        ? { user: '18px 18px 4px 18px', ai: '18px 18px 18px 4px' }
        : { user: '12px 12px 3px 12px', ai: '12px 12px 12px 3px' };

  const messageFontSize =
    activeThemePrefs.fontSize === 'compact'
      ? '0.74rem'
      : activeThemePrefs.fontSize === 'comfortable'
        ? '0.9rem'
        : '0.8rem';

  const panelContent = (
    <div
      className={isFullscreen ? 'col' : 'card col'}
      style={{
        gap: 10,
        padding: isFullscreen ? '14px 14px calc(14px + env(safe-area-inset-bottom))' : 12,
        paddingTop: isFullscreen ? 'calc(14px + env(safe-area-inset-top))' : 12,
        marginTop: isFullscreen ? 0 : 4,
        borderColor: isFullscreen ? 'transparent' : labTheme.border,
        background: isFullscreen ? `#090D11` : labTheme.surfaceBg,
        backgroundImage: isFullscreen ? labTheme.surfaceBg : undefined,
        ...(isFullscreen
          ? {
              position: 'fixed',
              inset: 0,
              width: '100vw',
              height: '100dvh',
              zIndex: 99999,
              overflow: 'hidden',
              borderRadius: 0,
            }
          : {}),
      }}
    >
      {/* Header */}
      <div className="row-between" style={{ gap: 6, flexShrink: 0 }}>
        <div className="row" style={{ gap: 7, minWidth: 0, flex: 1 }}>
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: 9,
              background: labTheme.accentSoft,
              color: labTheme.accent,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {conversationType === 'team' ? <Users size={15} /> : <Sparkles size={15} />}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
              <span
                className="font-bold"
                style={{
                  fontSize: '0.86rem',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: isFullscreen ? 200 : 120,
                }}
              >
                {conversationTitle || 'Freegain AI'}
              </span>
              {conversationType === 'team' && (
                <span
                  className="badge"
                  style={{
                    fontSize: '0.58rem',
                    padding: '1px 5px',
                    background: labTheme.accentSoft,
                    color: labTheme.accent,
                    border: `1px solid ${labTheme.border}`,
                  }}
                >
                  Team · {teamMembers.length}
                </span>
              )}
              <span
                className={`badge ${activeKey ? 'badge-primary' : 'badge-amber'}`}
                style={{ fontSize: '0.6rem', padding: '1px 5px' }}
              >
                {activeKey ? activeMeta.shortName : 'Key Needed'}
              </span>
              {config.autoMode && (
                <span
                  className="badge badge-indigo"
                  style={{ fontSize: '0.58rem', padding: '1px 5px', gap: 2 }}
                >
                  <Zap size={9} /> Auto
                </span>
              )}
            </div>
            <div className="text-xs text-muted tabular-nums" style={{ fontSize: '0.66rem' }}>
              {formatTokenCount(usage.tokensToday)} tok today · {memoryOn ? 'Memory ON' : 'Memory OFF'}
            </div>
          </div>
        </div>

        <div className="row" style={{ gap: 4, flexShrink: 0 }}>
          <button
            type="button"
            className="icon-btn"
            style={{
              width: 28,
              height: 28,
              background: memoryOn ? labTheme.accentSoft : undefined,
              color: memoryOn ? labTheme.accent : 'var(--text-muted)',
              borderColor: memoryOn ? labTheme.border : undefined,
            }}
            aria-label="Toggle AI Memory"
            title={memoryOn ? 'AI Memory ON' : 'AI Memory OFF'}
            onClick={toggleMemory}
          >
            <Brain size={13} />
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{
              width: 28,
              height: 28,
              background: themeDrawerOpen ? labTheme.accentSoft : undefined,
              color: themeDrawerOpen ? labTheme.accent : undefined,
              borderColor: themeDrawerOpen ? labTheme.border : undefined,
            }}
            aria-label="Customize chat theme"
            title="Customize theme"
            onClick={() => setThemeDrawerOpen((v) => !v)}
          >
            <Palette size={13} />
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 28, height: 28 }}
            aria-label={isFullscreen ? 'Exit full screen chat' : 'Open full screen chat'}
            title={isFullscreen ? 'Exit full screen' : 'Full screen'}
            onClick={() => setIsFullscreen((v) => !v)}
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              className="icon-btn"
              style={{ width: 28, height: 28 }}
              aria-label="Clear Freegain AI chat"
              onClick={handleClearChat}
            >
              <Trash2 size={13} />
            </button>
          )}
          <button
            type="button"
            className={`btn btn-sm ${settingsOpen ? 'btn-primary' : 'btn-secondary'}`}
            style={{ padding: '4px 8px', fontSize: '0.68rem', gap: 3 }}
            onClick={() => setSettingsOpen((v) => !v)}
          >
            <Settings2 size={12} /> Key
          </button>
          {onClose && !isFullscreen && (
            <button
              type="button"
              className="icon-btn"
              style={{ width: 28, height: 28 }}
              aria-label="Close live AI doubt chat"
              onClick={onClose}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Inline Quick Theme Customizer Drawer */}
      {themeDrawerOpen && (
        <div
          className="col"
          style={{
            gap: 8,
            padding: '9px 10px',
            borderRadius: 12,
            background: 'rgba(9, 13, 17, 0.8)',
            border: `1px solid ${labTheme.border}`,
            flexShrink: 0,
          }}
        >
          <div className="row-between">
            <span className="text-xs font-bold" style={{ color: labTheme.accent }}>
              Chat Theme &amp; Style
            </span>
            <button
              type="button"
              className="badge badge-muted"
              style={{ fontSize: '0.6rem', padding: '2px 6px', cursor: 'pointer' }}
              onClick={() => setThemeDrawerOpen(false)}
            >
              Done
            </button>
          </div>
          <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
            {AI_LAB_THEMES.map((t) => {
              const active = activeThemePrefs.themeId === t.id && !activeThemePrefs.customAccent;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() =>
                    applyThemePrefs({ ...activeThemePrefs, themeId: t.id, customAccent: undefined })
                  }
                  className="badge"
                  style={{
                    fontSize: '0.62rem',
                    padding: '3px 7px',
                    cursor: 'pointer',
                    gap: 4,
                    background: active ? t.accentSoft : 'transparent',
                    color: active ? t.accent : 'var(--text-muted)',
                    border: `1px solid ${active ? t.border : 'var(--border)'}`,
                  }}
                >
                  <span
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      background: t.dot,
                      display: 'inline-block',
                    }}
                  />
                  {t.shortName}
                </button>
              );
            })}
          </div>
          <div className="row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
            <div className="row" style={{ gap: 4 }}>
              <span className="text-xs text-muted" style={{ fontSize: '0.64rem' }}>Bubbles:</span>
              {(['rounded', 'sharp', 'pill'] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  className="badge"
                  onClick={() => applyThemePrefs({ ...activeThemePrefs, bubbleStyle: b })}
                  style={{
                    fontSize: '0.6rem',
                    padding: '2px 6px',
                    cursor: 'pointer',
                    textTransform: 'capitalize',
                    background:
                      activeThemePrefs.bubbleStyle === b ? labTheme.accentSoft : 'transparent',
                    color:
                      activeThemePrefs.bubbleStyle === b ? labTheme.accent : 'var(--text-muted)',
                    border: `1px solid ${
                      activeThemePrefs.bubbleStyle === b ? labTheme.border : 'var(--border)'
                    }`,
                  }}
                >
                  {b}
                </button>
              ))}
            </div>
            <div className="row" style={{ gap: 4 }}>
              <span className="text-xs text-muted" style={{ fontSize: '0.64rem' }}>Text:</span>
              {(['compact', 'normal', 'comfortable'] as const).map((fs) => (
                <button
                  key={fs}
                  type="button"
                  className="badge"
                  onClick={() => applyThemePrefs({ ...activeThemePrefs, fontSize: fs })}
                  style={{
                    fontSize: '0.6rem',
                    padding: '2px 6px',
                    cursor: 'pointer',
                    textTransform: 'capitalize',
                    background:
                      activeThemePrefs.fontSize === fs ? labTheme.accentSoft : 'transparent',
                    color:
                      activeThemePrefs.fontSize === fs ? labTheme.accent : 'var(--text-muted)',
                    border: `1px solid ${
                      activeThemePrefs.fontSize === fs ? labTheme.border : 'var(--border)'
                    }`,
                  }}
                >
                  {fs === 'comfortable' ? 'Large' : fs}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Live Video Timestamp Context Bar */}
      {(typeof currentTimeSeconds === 'number' || typeof video.youtubeId === 'string') && (() => {
        const sec = Math.max(0, Math.floor(currentTimeSeconds ?? 0));
        const dur = Math.max(0, Math.floor(durationSeconds ?? 0));
        const pct = dur > 0 ? Math.min(100, Math.round((sec / dur) * 100)) : null;
        const part =
          pct === null ? '' : pct < 20 ? 'Intro' : pct < 80 ? 'Middle' : 'End';
        return (
          <div
            className="col"
            style={{
              gap: 6,
              padding: '7px 9px',
              borderRadius: 10,
              background: 'rgba(16, 185, 129, 0.08)',
              border: '1px solid rgba(34, 197, 94, 0.28)',
            }}
          >
            <div className="row-between" style={{ gap: 6, flexWrap: 'wrap' }}>
              <div className="row" style={{ gap: 5 }}>
                <Clock size={12} color="var(--primary)" />
                <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--primary)' }}>
                  At {formatVideoTimestamp(sec)}
                  {dur > 0 ? ` / ${formatVideoTimestamp(dur)}` : ''}
                </span>
                {part && (
                  <span className="badge badge-muted" style={{ fontSize: '0.58rem', padding: '1px 5px' }}>
                    {part} · {pct}%
                  </span>
                )}
              </div>
              {onTimestampChange && (
                <div className="row" style={{ gap: 4 }}>
                  <button
                    type="button"
                    className="badge badge-muted"
                    style={{ fontSize: '0.62rem', padding: '2px 6px', cursor: 'pointer' }}
                    onClick={() => onTimestampChange(Math.max(0, sec - 10))}
                  >
                    -10s
                  </button>
                  <button
                    type="button"
                    className="badge badge-muted"
                    style={{ fontSize: '0.62rem', padding: '2px 6px', cursor: 'pointer' }}
                    onClick={() =>
                      onTimestampChange(dur > 0 ? Math.min(dur, sec + 10) : sec + 10)
                    }
                  >
                    +10s
                  </button>
                  {sec > 0 && (
                    <button
                      type="button"
                      className="badge badge-primary"
                      style={{ fontSize: '0.62rem', padding: '2px 6px', cursor: 'pointer' }}
                      onClick={() =>
                        void handleSend(
                          `Explain the concept and derivation happening around ${formatVideoTimestamp(sec)} in this lecture step-by-step.`,
                        )
                      }
                    >
                      Explain here
                    </button>
                  )}
                </div>
              )}
            </div>
            <input
              type="text"
              className="input"
              placeholder="Optional: type equation/step on board (e.g. F = kq1q2/r²)"
              value={boardNote}
              onChange={(e) => setBoardNote(e.target.value)}
              style={{
                padding: '5px 8px',
                fontSize: '0.72rem',
                background: 'rgba(11, 15, 20, 0.55)',
              }}
            />
          </div>
        );
      })()}

      {/* Multi-Provider API Settings & Searchable Model Picker */}
      {settingsOpen && (
        <div
          className="col"
          style={{
            gap: 9,
            padding: 10,
            borderRadius: 12,
            background: 'rgba(11, 15, 20, 0.78)',
            border: '1px solid var(--border)',
          }}
        >
          {/* Provider Pills */}
          <div className="row" style={{ gap: 6 }}>
            <KeyRound size={13} color="var(--primary)" />
            <span className="text-xs font-bold">Provider (Free Tier Marked ●)</span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {AI_PROVIDERS.map((p) => {
              const selected = config.provider === p.id;
              const hasKey = Boolean((config.apiKeys[p.id] ?? '').trim());
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectProvider(p.id)}
                  className={`badge ${selected ? 'badge-primary' : 'badge-muted'}`}
                  style={{
                    fontSize: '0.68rem',
                    padding: '4px 8px',
                    cursor: 'pointer',
                    gap: 4,
                    border: selected
                      ? '1px solid rgba(34, 197, 94, 0.45)'
                      : '1px solid var(--border)',
                  }}
                >
                  {p.hasFreeTier && (
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: 'var(--primary)',
                        display: 'inline-block',
                      }}
                    />
                  )}
                  {p.shortName}
                  {hasKey ? ' ✓' : ''}
                </button>
              );
            })}
          </div>

          {/* API Key Input */}
          <div style={{ position: 'relative' }}>
            <input
              type={showKey ? 'text' : 'password'}
              className="input"
              placeholder={activeMeta.keyPlaceholder}
              value={config.apiKeys[config.provider] ?? ''}
              onChange={(e) => handleKeyChange(e.target.value)}
              style={{
                width: '100%',
                paddingRight: 36,
                paddingTop: 7,
                paddingBottom: 7,
                fontSize: '0.78rem',
              }}
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? 'Hide API key' : 'Show API key'}
              style={{
                position: 'absolute',
                right: 9,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
                display: 'inline-flex',
              }}
            >
              {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>

          {config.provider === 'custom' && (
            <input
              type="text"
              className="input"
              placeholder="https://api.example.com/v1/chat/completions"
              value={config.customBaseUrl}
              onChange={(e) => updateConfig({ ...config, customBaseUrl: e.target.value })}
              style={{ padding: '7px 10px', fontSize: '0.76rem' }}
            />
          )}

          {/* Auto Mode + Free Only + Token Reset */}
          <div className="row-between" style={{ gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => updateConfig({ ...config, autoMode: !config.autoMode })}
              className={`badge ${config.autoMode ? 'badge-indigo' : 'badge-muted'}`}
              style={{
                fontSize: '0.69rem',
                padding: '5px 9px',
                cursor: 'pointer',
                gap: 4,
                border: config.autoMode ? '1px solid rgba(99, 102, 241, 0.45)' : '1px solid var(--border)',
              }}
            >
              <Zap size={11} />
              Auto Mode: {config.autoMode ? 'ON (Token Smart)' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={() => updateConfig({ ...config, freeOnly: !config.freeOnly })}
              className={`badge ${config.freeOnly ? 'badge-primary' : 'badge-muted'}`}
              style={{
                fontSize: '0.69rem',
                padding: '5px 9px',
                cursor: 'pointer',
                border: config.freeOnly ? '1px solid rgba(34, 197, 94, 0.45)' : '1px solid var(--border)',
              }}
            >
              Free Only {freeCount > 0 ? `(${freeCount})` : ''}
            </button>

            <button
              type="button"
              onClick={() => updateConfig({ ...config, autoFallback: !config.autoFallback })}
              className={`badge ${config.autoFallback ? 'badge-primary' : 'badge-muted'}`}
              style={{
                fontSize: '0.69rem',
                padding: '5px 9px',
                cursor: 'pointer',
                border: config.autoFallback ? '1px solid rgba(34, 197, 94, 0.45)' : '1px solid var(--border)',
              }}
            >
              Auto Fallback: {config.autoFallback ? 'ON' : 'OFF'}
            </button>

            <button
              type="button"
              onClick={() => {
                setUsage(resetTokenUsage());
                onNotify?.('Daily token counter reset', 'info');
              }}
              className="text-xs text-muted"
              style={{ fontSize: '0.66rem', textDecoration: 'underline' }}
            >
              Reset tok
            </button>
          </div>

          {!activeKey && (() => {
            const guide = PROVIDER_KEY_GUIDES[config.provider];
            return (
              <div
                className="col"
                style={{
                  gap: 5,
                  padding: '8px 10px',
                  borderRadius: 10,
                  background: 'rgba(99, 102, 241, 0.1)',
                  border: '1px solid rgba(99, 102, 241, 0.3)',
                }}
              >
                <div className="row-between" style={{ gap: 6 }}>
                  <span className="text-xs font-bold" style={{ color: '#C7D2FE' }}>
                    How to get {activeMeta.shortName} key
                  </span>
                  <a
                    href={guide.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="badge badge-indigo"
                    style={{ fontSize: '0.6rem', padding: '2px 7px', gap: 3 }}
                  >
                    <ExternalLink size={10} /> Open
                  </a>
                </div>
                <ol
                  style={{
                    paddingLeft: 16,
                    fontSize: '0.68rem',
                    color: 'var(--text-muted)',
                    lineHeight: 1.4,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                  }}
                >
                  {guide.steps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </div>
            );
          })()}

          {config.autoMode && (
            <div className="text-xs text-muted" style={{ fontSize: '0.67rem', lineHeight: 1.35 }}>
              Auto Mode picks <strong>fast</strong> models for short doubts, <strong>balanced</strong> for lecture Qs, <strong>reasoning</strong> for proofs/MCQs, and conserves tokens after 25k/day.
            </div>
          )}

          {/* Test Connection Row */}
          <div className="row" style={{ gap: 6, alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={testingKey || !activeKey}
              onClick={() => void handleTestConnection()}
              style={{ padding: '4px 10px', fontSize: '0.7rem', gap: 4, flexShrink: 0 }}
            >
              {testingKey ? (
                <Loader2 size={11} style={{ animation: 'spin 1s linear infinite' }} />
              ) : (
                <Zap size={11} />
              )}
              {testingKey ? 'Testing...' : 'Test Key'}
            </button>
            {testResult && (
              <span
                className={`badge ${testResult.ok ? 'badge-primary' : 'badge-coral'}`}
                style={{
                  fontSize: '0.64rem',
                  padding: '2px 7px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  flex: 1,
                  minWidth: 0,
                }}
              >
                {testResult.ok ? `✓ ${testResult.message}` : `✕ ${testResult.message}`}
              </span>
            )}
            {newArrivalCount > 0 && !testResult && (
              <span className="badge badge-indigo" style={{ fontSize: '0.62rem', padding: '2px 7px' }}>
                {newArrivalCount} NEW
              </span>
            )}
          </div>

          {/* Search Models Bar + Refresh */}
          <div className="row" style={{ gap: 6 }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search
                size={13}
                color="var(--text-muted)"
                style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
              />
              <input
                type="text"
                className="input"
                placeholder={`Search ${availableModels.length} models...`}
                value={modelSearch}
                onChange={(e) => setModelSearch(e.target.value)}
                style={{ width: '100%', paddingLeft: 30, paddingTop: 6, paddingBottom: 6, fontSize: '0.74rem' }}
              />
            </div>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 30, height: 30, flexShrink: 0 }}
              aria-label="Fetch live models"
              onClick={() => void loadModelsForProvider(config.provider, config, true)}
            >
              <RefreshCw
                size={13}
                style={loadingModels ? { animation: 'spin 1s linear infinite' } : undefined}
              />
            </button>
          </div>

          {/* Scrollable Searchable Model List */}
          {filteredModels.length > 0 && (
            <div
              className="col"
              style={{
                gap: 4,
                maxHeight: 145,
                overflowY: 'auto',
                padding: 4,
                borderRadius: 10,
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid var(--border)',
              }}
            >
              {filteredModels.map((m) => {
                const isSelected = activeModel === m.id && !config.autoMode;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      updateConfig({
                        ...config,
                        autoMode: false,
                        models: { ...config.models, [config.provider]: m.id },
                      });
                      onNotify?.(`Selected ${m.id}`, 'info');
                    }}
                    className="row-between"
                    style={{
                      padding: '6px 8px',
                      borderRadius: 8,
                      textAlign: 'left',
                      gap: 6,
                      background: isSelected ? 'rgba(34, 197, 94, 0.18)' : 'transparent',
                      border: isSelected ? '1px solid rgba(34, 197, 94, 0.4)' : '1px solid transparent',
                    }}
                  >
                    <span
                      style={{
                        fontSize: '0.71rem',
                        color: 'var(--text)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        flex: 1,
                        minWidth: 0,
                      }}
                    >
                      {m.id}
                    </span>
                    <div className="row" style={{ gap: 4, flexShrink: 0 }}>
                      {m.isNew && (
                        <span className="badge badge-indigo" style={{ fontSize: '0.56rem', padding: '1px 5px' }}>
                          NEW
                        </span>
                      )}
                      {m.isFree && (
                        <span className="badge badge-primary" style={{ fontSize: '0.56rem', padding: '1px 5px' }}>
                          FREE
                        </span>
                      )}
                      {m.tier && (
                        <span className="badge badge-muted" style={{ fontSize: '0.56rem', padding: '1px 5px' }}>
                          {m.tier}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Direct Custom Model ID Input */}
          <input
            type="text"
            className="input"
            placeholder="Or type any custom model ID..."
            value={activeModel}
            onChange={(e) => handleModelChange(e.target.value)}
            style={{ padding: '6px 9px', fontSize: '0.74rem' }}
          />

          <div className="row-between" style={{ gap: 8 }}>
            <span className="text-xs text-muted" style={{ fontSize: '0.66rem', lineHeight: 1.3 }}>
              {activeMeta.keyHint}
              {isLiveCatalog ? ' · Live list' : ' · Built-in list'}. Stored only on device.
            </span>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ padding: '5px 10px', fontSize: '0.72rem', flexShrink: 0 }}
              onClick={() => {
                setSettingsOpen(false);
                if (activeKey) {
                  onNotify?.(`${activeMeta.shortName} ready`, 'success');
                }
              }}
            >
              Done
            </button>
          </div>
        </div>
      )}

      {/* Quick Doubt Chips */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, flexShrink: 0 }}>
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={loading}
            onClick={() => void handleSend(prompt)}
            className="badge badge-muted"
            style={{
              fontSize: '0.69rem',
              padding: '5px 9px',
              cursor: loading ? 'not-allowed' : 'pointer',
              border: '1px solid var(--border)',
              color: 'var(--text)',
            }}
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Chat Messages */}
      {(messages.length > 0 || isFullscreen) && (
        <div
          className="col"
          style={{
            gap: 8,
            flex: isFullscreen ? 1 : undefined,
            maxHeight: isFullscreen ? undefined : 260,
            minHeight: isFullscreen ? 0 : undefined,
            overflowY: 'auto',
            padding: '4px 2px',
          }}
        >
          {messages.length === 0 && isFullscreen && (
            <div
              className="col"
              style={{
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                flex: 1,
                textAlign: 'center',
                padding: '32px 16px',
                color: 'var(--text-muted)',
              }}
            >
              <Sparkles size={28} color={labTheme.accent} />
              <div className="font-bold text-sm" style={{ color: 'var(--text)' }}>
                {conversationTitle || 'Freegain AI Study Chat'}
              </div>
              <div className="text-xs" style={{ maxWidth: 260 }}>
                {conversationType === 'team'
                  ? `Collaborate with ${teamMembers.join(', ')} and Freegain AI. Memory is ${memoryOn ? 'ON' : 'OFF'}.`
                  : `Ask anything! Memory is ${memoryOn ? 'ON — Freegain AI recalls your saved notes & past chats.' : 'OFF.'}`}
              </div>
            </div>
          )}
          {messages.map((m) => (
            <div
              key={m.id}
              style={{
                alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                maxWidth: isFullscreen ? '82%' : '90%',
                padding: '8px 11px',
                borderRadius: m.role === 'user' ? bubbleRadius.user : bubbleRadius.ai,
                background:
                  m.role === 'user' ? labTheme.userBubble : labTheme.aiBubble,
                border:
                  m.role === 'user'
                    ? `1px solid ${labTheme.userBorder}`
                    : '1px solid var(--border)',
                fontSize: messageFontSize,
                lineHeight: 1.48,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {m.role === 'user' && m.senderName && (
                <div
                  className="font-bold"
                  style={{
                    fontSize: '0.62rem',
                    color: labTheme.accent,
                    marginBottom: 2,
                  }}
                >
                  {m.senderName}
                </div>
              )}
              {m.content}
              {m.role === 'assistant' && m.pendingActions && m.pendingActions.length > 0 && (
                <div
                  className="col"
                  style={{
                    gap: 6,
                    marginTop: 8,
                    paddingTop: 8,
                    borderTop: '1px solid var(--border)',
                  }}
                >
                  {m.pendingActions.map((act, idx) => (
                    <div
                      key={`${m.id}-pa-${idx}`}
                      className="row-between"
                      style={{
                        gap: 8,
                        padding: '6px 8px',
                        borderRadius: 10,
                        background: 'rgba(245, 158, 11, 0.1)',
                        border: '1px solid rgba(245, 158, 11, 0.35)',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span
                        className="text-xs font-bold"
                        style={{ color: '#FBBF24', fontSize: '0.68rem', flex: 1 }}
                      >
                        Approve: {describeAiToolAction(act)}
                      </span>
                      <div className="row" style={{ gap: 5, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ padding: '3px 9px', fontSize: '0.66rem' }}
                          onClick={() => handleConfirmPendingAction(m.id, idx, act)}
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ padding: '3px 9px', fontSize: '0.66rem' }}
                          onClick={() => handleCancelPendingAction(m.id, idx, act)}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <div
                className="row-between"
                style={{ gap: 8, marginTop: 4, alignItems: 'center' }}
              >
                <span className="text-xs text-muted" style={{ fontSize: '0.6rem' }}>
                  {m.role === 'assistant' && m.provider ? m.provider : ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    addAiMemory({
                      content: m.content.replace(/^\[\d+:\d+(?::\d+)?\]\s*/, '').slice(0, 260),
                      sourceChatId: chatKey,
                      sourceTitle: conversationTitle ?? video.title,
                    });
                    window.dispatchEvent(new CustomEvent('regain:ai-updated'));
                    onNotify?.('Pinned to AI Memory!', 'success');
                  }}
                  title="Save to AI Memory"
                  aria-label="Save message to AI Memory"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    padding: 2,
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    flexShrink: 0,
                  }}
                >
                  <BookmarkPlus size={11} />
                </button>
              </div>
            </div>
          ))}
          {loading && (
            <div
              className="row"
              style={{
                alignSelf: 'flex-start',
                gap: 6,
                padding: '7px 10px',
                borderRadius: 12,
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid var(--border)',
                fontSize: '0.76rem',
                color: 'var(--text-muted)',
              }}
            >
              <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
              Freegain AI is thinking...
            </div>
          )}
          <div ref={endRef} />
        </div>
      )}

      {errorMsg && (
        <div
          className="text-xs"
          style={{
            padding: '7px 10px',
            borderRadius: 10,
            background: 'rgba(239, 68, 68, 0.14)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#FCA5A5',
            lineHeight: 1.35,
            flexShrink: 0,
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* Team Chat Active Sender Selector */}
      {conversationType === 'team' && teamMembers.length > 1 && (
        <div className="row" style={{ gap: 5, flexWrap: 'wrap', flexShrink: 0 }}>
          <span className="text-xs text-muted" style={{ fontSize: '0.64rem' }}>
            Speaking as:
          </span>
          {teamMembers.map((member) => {
            const active = member === activeSender;
            return (
              <button
                key={member}
                type="button"
                className="badge"
                onClick={() => setActiveSender(member)}
                style={{
                  fontSize: '0.64rem',
                  padding: '3px 8px',
                  cursor: 'pointer',
                  background: active ? labTheme.accentSoft : 'transparent',
                  color: active ? labTheme.accent : 'var(--text-muted)',
                  border: `1px solid ${active ? labTheme.border : 'var(--border)'}`,
                }}
              >
                {member}
              </button>
            );
          })}
        </div>
      )}

      {/* Ask Doubt Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="row"
        style={{ gap: 6, flexShrink: 0 }}
      >
        <input
          type="text"
          className="input"
          placeholder={
            conversationType === 'team'
              ? `Message as ${activeSender}...`
              : 'Ask any doubt (say "remember..." to save to memory)'
          }
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={loading}
          style={{
            flex: 1,
            padding: '9px 12px',
            fontSize: messageFontSize,
          }}
        />
        <button
          type="submit"
          className="btn btn-primary btn-sm"
          disabled={loading || !input.trim()}
          style={{
            padding: '9px 12px',
            flexShrink: 0,
            background: labTheme.accent,
            color: '#090D11',
          }}
          aria-label="Ask Freegain AI"
        >
          {loading ? <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} /> : <Send size={14} />}
        </button>
      </form>
    </div>
  );

  if (isFullscreen && typeof document !== 'undefined') {
    return createPortal(panelContent, document.body);
  }
  return panelContent;
}
