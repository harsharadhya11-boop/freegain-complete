import { useEffect, useMemo, useState } from 'react';
import {
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  FlaskConical,
  History,
  KeyRound,
  Loader2,
  MessageSquarePlus,
  Palette,
  Pin,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  XCircle,
  Zap,
} from 'lucide-react';
import { RegainAiPanel } from '../components/ui/RegainAiPanel';
import { useRegain } from '../context/RegainContext';
import { syncWidgetState } from '../utils/nativePermissions';
import {
  AI_LAB_THEMES,
  AI_PROVIDERS,
  DEFAULT_FALLBACK_ORDER,
  PROVIDER_KEY_GUIDES,
  addAiMemory,
  clearAiMemories,
  countSavedApiKeys,
  createAiConversation,
  deleteAiConversation,
  deleteAiMemory,
  getAiLabTheme,
  getProviderMeta,
  hydrateSecureApiKeys,
  isMemoryEnabled,
  loadAiConfig,
  loadAiConversations,
  loadAiMemories,
  loadAiThemePrefs,
  loadTokenUsage,
  migrateLegacyChatsToDirectory,
  resetTokenUsage,
  resolveAiTheme,
  saveAiConfig,
  saveAiThemePrefs,
  setMemoryEnabled,
  testAiProvider,
  togglePinAiMemory,
  type AiConversation,
  type AiLabThemeId,
  type AiProviderId,
  type AiThemePreferences,
  type MemoryItem,
  type RegainAiConfig,
} from '../utils/regainAi';

type AiSubTab = 'chat' | 'chats' | 'memory' | 'lab' | 'guides';

export function AiModeScreen() {
  const { state, showToast } = useRegain();
  const [subTab, setSubTab] = useState<AiSubTab>('chat');
  const [themePrefs, setThemePrefs] = useState<AiThemePreferences>(() => loadAiThemePrefs());
  const [showThemeDetails, setShowThemeDetails] = useState(false);
  const [config, setConfig] = useState<RegainAiConfig>(() => loadAiConfig());
  const [visibleKeys, setVisibleKeys] = useState<Partial<Record<AiProviderId, boolean>>>({});
  const [openGuideId, setOpenGuideId] = useState<AiProviderId | null>('openrouter');
  const [testingId, setTestingId] = useState<AiProviderId | null>(null);
  const [testingAll, setTestingAll] = useState(false);
  const [healthResults, setHealthResults] = useState<
    Partial<Record<AiProviderId, { ok: boolean; message: string }>>
  >({});

  // Conversations & Team Chats
  const [conversations, setConversations] = useState<AiConversation[]>(() =>
    migrateLegacyChatsToDirectory('General Study'),
  );
  const [activeConvId, setActiveConvId] = useState<string | null>(() => {
    const list = migrateLegacyChatsToDirectory('General Study');
    return list[0]?.id ?? null;
  });
  const [chatSearch, setChatSearch] = useState('');
  const [chatFilter, setChatFilter] = useState<'all' | 'solo' | 'team'>('all');
  const [teamCreatorOpen, setTeamCreatorOpen] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [teamMembersInput, setTeamMembersInput] = useState('You, Partner');

  // AI Memory Bank
  const [memories, setMemories] = useState<MemoryItem[]>(() => loadAiMemories());
  const [memoryOn, setMemoryOn] = useState<boolean>(() => isMemoryEnabled());
  const [newMemoryText, setNewMemoryText] = useState('');

  const labTheme = resolveAiTheme(themePrefs);
  const configuredProviders = DEFAULT_FALLBACK_ORDER.filter((id) =>
    Boolean((config.apiKeys[id] ?? '').trim()),
  );
  const usage = loadTokenUsage();

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) ?? null,
    [conversations, activeConvId],
  );

  const filteredConversations = useMemo(() => {
    const q = chatSearch.trim().toLowerCase();
    return conversations.filter((c) => {
      if (chatFilter !== 'all' && c.type !== chatFilter) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.subject.toLowerCase().includes(q) ||
        c.lastMessagePreview.toLowerCase().includes(q) ||
        c.participants.some((p) => p.toLowerCase().includes(q))
      );
    });
  }, [conversations, chatSearch, chatFilter]);

  const pushWidgetSync = (cfg: RegainAiConfig) => {
    const activeSubject =
      state.subjects.find((s) => s.id === state.timer.subjectId)?.name ?? 'Focus';
    void syncWidgetState({
      todayFocusMinutes: state.todayFocusMinutes,
      dailyGoalMinutes: state.settings.dailyGoalMinutes,
      streakDays: state.streakDays,
      isTimerRunning: state.timer.status === 'running',
      activeLabel: activeSubject,
      aiKeysCount: countSavedApiKeys(cfg),
      aiTokensToday: loadTokenUsage().tokensToday,
    });
  };

  useEffect(() => {
    void hydrateSecureApiKeys();
    const onUpdated = () => {
      const fresh = loadAiConfig();
      setConfig(fresh);
      setConversations(loadAiConversations());
      setMemories(loadAiMemories());
      setMemoryOn(isMemoryEnabled());
      setThemePrefs(loadAiThemePrefs());
      pushWidgetSync(fresh);
    };
    window.addEventListener('regain:ai-updated', onUpdated);
    return () => window.removeEventListener('regain:ai-updated', onUpdated);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.todayFocusMinutes, state.settings.dailyGoalMinutes, state.streakDays, state.timer.status]);

  const updateConfig = (next: RegainAiConfig) => {
    setConfig(next);
    saveAiConfig(next);
    pushWidgetSync(next);
  };

  const applyThemePrefs = (next: AiThemePreferences, announce = false) => {
    setThemePrefs(next);
    saveAiThemePrefs(next);
    window.dispatchEvent(new CustomEvent('regain:ai-updated'));
    if (announce) {
      showToast(`AI Theme: ${getAiLabTheme(next.themeId).name}`, 'info');
    }
  };

  const handleThemeChange = (nextTheme: AiLabThemeId) => {
    applyThemePrefs({ ...themePrefs, themeId: nextTheme, customAccent: undefined }, true);
  };

  const handleStartNewSoloChat = () => {
    const subj =
      state.subjects.find((s) => s.id === state.timer.subjectId)?.name ??
      state.settings.examGoal ??
      'General Study';
    const conv = createAiConversation({
      title: 'New Chat',
      type: 'solo',
      subject: subj,
    });
    setConversations(loadAiConversations());
    setActiveConvId(conv.id);
    setSubTab('chat');
    showToast('Started a new solo chat', 'success');
  };

  const handleCreateTeamChat = () => {
    const subj =
      state.subjects.find((s) => s.id === state.timer.subjectId)?.name ??
      state.settings.examGoal ??
      'Study Group';
    const parsedMembers = teamMembersInput
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean);
    const conv = createAiConversation({
      title: teamName.trim() || `${subj} Team Chat`,
      type: 'team',
      subject: subj,
      participants: parsedMembers.length > 0 ? parsedMembers : ['You', 'Partner'],
    });
    setConversations(loadAiConversations());
    setActiveConvId(conv.id);
    setTeamName('');
    setTeamCreatorOpen(false);
    setSubTab('chat');
    showToast(`Team chat "${conv.title}" created!`, 'success');
  };

  const handleDeleteConversation = (id: string) => {
    const next = deleteAiConversation(id);
    setConversations(next);
    if (activeConvId === id) {
      setActiveConvId(next[0]?.id ?? null);
    }
    showToast('Conversation deleted', 'info');
  };

  const handleAddMemory = () => {
    const clean = newMemoryText.trim();
    if (!clean) return;
    const next = addAiMemory({ content: clean, sourceTitle: 'Manual Note', pinned: true });
    setMemories(next);
    setNewMemoryText('');
    showToast('Saved to AI Memory', 'success');
  };

  const handleToggleMemoryEnabled = () => {
    const next = !memoryOn;
    setMemoryOn(next);
    setMemoryEnabled(next);
    window.dispatchEvent(new CustomEvent('regain:ai-updated'));
    showToast(next ? 'AI Memory enabled' : 'AI Memory paused', 'info');
  };

  const handleTestSingle = async (id: AiProviderId) => {
    const key = (config.apiKeys[id] ?? '').trim();
    if (!key) {
      showToast(`Paste your ${getProviderMeta(id).shortName} key first`, 'warning');
      return;
    }
    setTestingId(id);
    const res = await testAiProvider({
      config: { ...config, provider: id, autoFallback: false },
    });
    setHealthResults((prev) => ({ ...prev, [id]: { ok: res.ok, message: res.message } }));
    setTestingId(null);
    showToast(
      res.ok
        ? `${getProviderMeta(id).shortName} connected (${res.latencyMs}ms)`
        : res.message,
      res.ok ? 'success' : 'error',
    );
  };

  const handleTestAllKeys = async () => {
    if (configuredProviders.length === 0) {
      showToast('Add at least one API key in the Lab first!', 'warning');
      return;
    }
    setTestingAll(true);
    const nextResults: Partial<Record<AiProviderId, { ok: boolean; message: string }>> = {};
    for (const id of configuredProviders) {
      const res = await testAiProvider({
        config: { ...config, provider: id, autoFallback: false },
      });
      nextResults[id] = { ok: res.ok, message: res.message };
      setHealthResults({ ...nextResults });
    }
    setTestingAll(false);
    const okCount = Object.values(nextResults).filter((r) => r?.ok).length;
    showToast(
      `${okCount}/${configuredProviders.length} configured AI provider${configuredProviders.length === 1 ? '' : 's'} working`,
      okCount > 0 ? 'success' : 'error',
    );
  };

  const activeSubject =
    state.subjects.find((s) => s.id === state.timer.subjectId)?.name ??
    state.settings.examGoal ??
    'General Study';

  return (
    <div
      className="screen col"
      style={{
        gap: 14,
        background: `radial-gradient(ellipse 90% 40% at 50% -10%, ${labTheme.accentSoft}, transparent 65%)`,
      }}
    >
      {/* Header */}
      <header className="screen-header">
        <div className="row" style={{ gap: 10 }}>
          <div
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              background: labTheme.accentSoft,
              border: `1px solid ${labTheme.border}`,
              color: labTheme.accent,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <FlaskConical size={20} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.2rem', fontWeight: 800 }}>Freegain AI Lab</h1>
            <p className="text-xs text-muted tabular-nums">
              {configuredProviders.length} key{configuredProviders.length === 1 ? '' : 's'} ·{' '}
              {usage.tokensToday >= 1000
                ? `${(usage.tokensToday / 1000).toFixed(1)}k`
                : usage.tokensToday}{' '}
              tok today
            </p>
          </div>
        </div>

        <button
          type="button"
          className="badge"
          style={{
            padding: '6px 10px',
            fontSize: '0.7rem',
            cursor: 'pointer',
            gap: 4,
            background: config.autoFallback ? labTheme.accentSoft : 'rgba(255,255,255,0.06)',
            color: config.autoFallback ? labTheme.accent : 'var(--text-muted)',
            border: `1px solid ${config.autoFallback ? labTheme.border : 'var(--border)'}`,
          }}
          onClick={() =>
            updateConfig({ ...config, autoFallback: !config.autoFallback })
          }
        >
          <ShieldCheck size={12} />
          Fallback {config.autoFallback ? 'ON' : 'OFF'}
        </button>
      </header>

      {/* AI Lab & Chat Theme Customizer */}
      <div
        className="col"
        style={{
          padding: '9px 11px',
          borderRadius: 12,
          background: 'var(--surface)',
          border: `1px solid ${labTheme.border}`,
          gap: 8,
        }}
      >
        <div className="row-between" style={{ gap: 8 }}>
          <div className="row" style={{ gap: 5 }}>
            <Palette size={13} color={labTheme.accent} />
            <span className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
              Theme &amp; Style
            </span>
          </div>
          <button
            type="button"
            className="badge"
            onClick={() => setShowThemeDetails((v) => !v)}
            style={{
              fontSize: '0.62rem',
              padding: '3px 7px',
              cursor: 'pointer',
              background: showThemeDetails ? labTheme.accentSoft : 'transparent',
              color: showThemeDetails ? labTheme.accent : 'var(--text-muted)',
              border: `1px solid ${showThemeDetails ? labTheme.border : 'var(--border)'}`,
            }}
          >
            {showThemeDetails ? 'Hide Style' : 'Customize'}
          </button>
        </div>

        <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
          {AI_LAB_THEMES.map((t) => {
            const active = themePrefs.themeId === t.id && !themePrefs.customAccent;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleThemeChange(t.id)}
                className="badge"
                style={{
                  fontSize: '0.64rem',
                  padding: '4px 8px',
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

        {showThemeDetails && (
          <div
            className="col"
            style={{
              gap: 8,
              paddingTop: 8,
              borderTop: '1px solid var(--border)',
            }}
          >
            <div className="row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
              <div className="row" style={{ gap: 5 }}>
                <span className="text-xs text-muted">Custom accent:</span>
                <input
                  type="color"
                  value={themePrefs.customAccent ?? labTheme.dot}
                  onChange={(e) =>
                    applyThemePrefs({ ...themePrefs, customAccent: e.target.value })
                  }
                  aria-label="Pick custom accent color"
                  style={{
                    width: 26,
                    height: 22,
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    padding: 0,
                  }}
                />
                {themePrefs.customAccent && (
                  <button
                    type="button"
                    className="badge badge-muted"
                    style={{ fontSize: '0.6rem', padding: '2px 6px', cursor: 'pointer' }}
                    onClick={() => applyThemePrefs({ ...themePrefs, customAccent: undefined })}
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="row" style={{ gap: 4 }}>
                <span className="text-xs text-muted">Bubbles:</span>
                {(['rounded', 'sharp', 'pill'] as const).map((b) => (
                  <button
                    key={b}
                    type="button"
                    className="badge"
                    onClick={() => applyThemePrefs({ ...themePrefs, bubbleStyle: b })}
                    style={{
                      fontSize: '0.62rem',
                      padding: '3px 7px',
                      cursor: 'pointer',
                      textTransform: 'capitalize',
                      background:
                        themePrefs.bubbleStyle === b ? labTheme.accentSoft : 'transparent',
                      color:
                        themePrefs.bubbleStyle === b ? labTheme.accent : 'var(--text-muted)',
                      border: `1px solid ${
                        themePrefs.bubbleStyle === b ? labTheme.border : 'var(--border)'
                      }`,
                    }}
                  >
                    {b}
                  </button>
                ))}
              </div>
            </div>

            <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
              <span className="text-xs text-muted">Chat text size:</span>
              {(['compact', 'normal', 'comfortable'] as const).map((fs) => (
                <button
                  key={fs}
                  type="button"
                  className="badge"
                  onClick={() => applyThemePrefs({ ...themePrefs, fontSize: fs })}
                  style={{
                    fontSize: '0.62rem',
                    padding: '3px 7px',
                    cursor: 'pointer',
                    textTransform: 'capitalize',
                    background:
                      themePrefs.fontSize === fs ? labTheme.accentSoft : 'transparent',
                    color:
                      themePrefs.fontSize === fs ? labTheme.accent : 'var(--text-muted)',
                    border: `1px solid ${
                      themePrefs.fontSize === fs ? labTheme.border : 'var(--border)'
                    }`,
                  }}
                >
                  {fs === 'comfortable' ? 'Large' : fs}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Sub-navigation Pill Tabs */}
      <nav
        className="pill-tabs"
        aria-label="AI Lab sections"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 4 }}
      >
        {(
          [
            { id: 'chat', label: 'Chat' },
            { id: 'chats', label: `Chats (${conversations.length})` },
            { id: 'memory', label: `Memory (${memories.length})` },
            { id: 'lab', label: `Keys (${configuredProviders.length})` },
            { id: 'guides', label: 'Guides' },
          ] as { id: AiSubTab; label: string }[]
        ).map((tab) => {
          const isActive = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className="pill-tab"
              onClick={() => setSubTab(tab.id)}
              style={{
                fontSize: '0.66rem',
                padding: '7px 3px',
                background: isActive ? labTheme.accentSoft : undefined,
                color: isActive ? labTheme.accent : undefined,
                border: isActive ? `1px solid ${labTheme.border}` : undefined,
                fontWeight: isActive ? 700 : 600,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* ================= TAB 1: CHAT ================= */}
      {subTab === 'chat' && (
        <div className="col" style={{ gap: 10 }}>
          {/* Quick New Chat / Team Chat Action Row */}
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleStartNewSoloChat}
              style={{
                flex: 1,
                fontSize: '0.72rem',
                padding: '7px 10px',
                gap: 5,
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
              }}
            >
              <MessageSquarePlus size={13} color={labTheme.accent} /> New Chat
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setTeamCreatorOpen((v) => !v)}
              style={{
                flex: 1,
                fontSize: '0.72rem',
                padding: '7px 10px',
                gap: 5,
                background: teamCreatorOpen ? labTheme.accentSoft : 'var(--surface)',
                border: `1px solid ${teamCreatorOpen ? labTheme.border : 'var(--border)'}`,
                color: teamCreatorOpen ? labTheme.accent : 'var(--text)',
              }}
            >
              <Users size={13} color={labTheme.accent} /> New Team Chat
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setSubTab('chats')}
              style={{
                fontSize: '0.72rem',
                padding: '7px 10px',
                gap: 5,
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text-muted)',
              }}
              title="Browse previous conversations"
            >
              <History size={13} /> History
            </button>
          </div>

          {/* Inline Team Chat Creator */}
          {teamCreatorOpen && (
            <div
              className="card col"
              style={{
                gap: 8,
                padding: 12,
                borderColor: labTheme.border,
                background: labTheme.surfaceBg,
              }}
            >
              <div className="row-between">
                <div className="row" style={{ gap: 6 }}>
                  <Users size={14} color={labTheme.accent} />
                  <span className="font-bold text-sm">Start a Team Study Chat</span>
                </div>
                <button
                  type="button"
                  className="badge badge-muted"
                  style={{ fontSize: '0.62rem', padding: '2px 7px', cursor: 'pointer' }}
                  onClick={() => setTeamCreatorOpen(false)}
                >
                  Cancel
                </button>
              </div>
              <input
                type="text"
                className="input"
                placeholder="Team chat name (e.g. Physics Doubt Squad)"
                value={teamName}
                onChange={(e) => setTeamName(e.target.value)}
                style={{ fontSize: '0.78rem', padding: '8px 10px' }}
              />
              <input
                type="text"
                className="input"
                placeholder="Members separated by commas (e.g. You, Rahul, Ananya)"
                value={teamMembersInput}
                onChange={(e) => setTeamMembersInput(e.target.value)}
                style={{ fontSize: '0.78rem', padding: '8px 10px' }}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleCreateTeamChat}
                style={{
                  background: labTheme.accent,
                  color: '#090D11',
                  fontWeight: 700,
                }}
              >
                Create Team Chat with Freegain AI
              </button>
            </div>
          )}

          <RegainAiPanel
            chatId={activeConversation?.id ?? `${activeSubject} Study Session`}
            conversationTitle={activeConversation?.title ?? `${activeSubject} Study Session`}
            conversationType={activeConversation?.type ?? 'solo'}
            participants={activeConversation?.participants ?? []}
            themePrefs={themePrefs}
            onThemePrefsChange={(next) => applyThemePrefs(next)}
            video={{
              title: activeConversation?.title ?? `${activeSubject} Study Session`,
              subject: activeConversation?.subject ?? activeSubject,
              channelName: 'Freegain AI Lab',
            }}
            onNotify={(msg, type) => {
              const fresh = loadAiConfig();
              setConfig(fresh);
              setConversations(loadAiConversations());
              setMemories(loadAiMemories());
              pushWidgetSync(fresh);
              showToast(msg, type);
            }}
          />

          <button
            type="button"
            className="card row-between"
            onClick={() => setSubTab('lab')}
            style={{
              padding: '11px 14px',
              borderColor: labTheme.border,
              background: labTheme.surfaceBg,
            }}
          >
            <div className="row" style={{ gap: 9 }}>
              <KeyRound size={16} color={labTheme.accent} />
              <div style={{ textAlign: 'left' }}>
                <div className="font-bold text-sm">Manage API Keys in Lab</div>
                <div className="text-xs text-muted">
                  {configuredProviders.length} active · Auto Fallback {config.autoFallback ? 'ON' : 'OFF'}
                </div>
              </div>
            </div>
            <Sparkles size={15} color={labTheme.accent} />
          </button>
        </div>
      )}

      {/* ================= TAB 2: PREVIOUS CONVERSATIONS & TEAM CHATS ================= */}
      {subTab === 'chats' && (
        <div className="col" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 6 }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search
                size={13}
                color="var(--text-muted)"
                style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }}
              />
              <input
                type="text"
                className="input"
                placeholder="Search past chats or team members..."
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
                style={{ padding: '8px 10px 8px 30px', fontSize: '0.78rem' }}
              />
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={handleStartNewSoloChat}
              style={{
                background: labTheme.accentSoft,
                color: labTheme.accent,
                border: `1px solid ${labTheme.border}`,
                padding: '7px 10px',
                fontSize: '0.72rem',
                flexShrink: 0,
              }}
            >
              + Chat
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setSubTab('chat');
                setTeamCreatorOpen(true);
              }}
              style={{
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                color: 'var(--text)',
                padding: '7px 10px',
                fontSize: '0.72rem',
                flexShrink: 0,
              }}
            >
              + Team
            </button>
          </div>

          <div className="row" style={{ gap: 6 }}>
            {(['all', 'solo', 'team'] as const).map((f) => {
              const active = chatFilter === f;
              return (
                <button
                  key={f}
                  type="button"
                  className="badge"
                  onClick={() => setChatFilter(f)}
                  style={{
                    fontSize: '0.66rem',
                    padding: '4px 10px',
                    cursor: 'pointer',
                    textTransform: 'capitalize',
                    background: active ? labTheme.accentSoft : 'transparent',
                    color: active ? labTheme.accent : 'var(--text-muted)',
                    border: `1px solid ${active ? labTheme.border : 'var(--border)'}`,
                  }}
                >
                  {f}
                </button>
              );
            })}
          </div>

          {filteredConversations.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 16px' }}>
              <History size={26} color="var(--text-subtle)" />
              <div className="empty-state-title" style={{ fontSize: '0.9rem' }}>
                No saved conversations yet
              </div>
              <div className="empty-state-desc">
                Start a solo study chat or create a team chat with friends &amp; Freegain AI.
              </div>
            </div>
          ) : (
            <div className="col" style={{ gap: 8 }}>
              {filteredConversations.map((conv) => {
                const isSelected = conv.id === activeConvId;
                return (
                  <div
                    key={conv.id}
                    className="card row-between"
                    style={{
                      padding: '11px 12px',
                      gap: 10,
                      borderColor: isSelected ? labTheme.border : undefined,
                      background: isSelected ? labTheme.accentSoft : undefined,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveConvId(conv.id);
                        setSubTab('chat');
                      }}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        textAlign: 'left',
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        color: 'inherit',
                        cursor: 'pointer',
                      }}
                    >
                      <div className="row" style={{ gap: 6, marginBottom: 3 }}>
                        {conv.type === 'team' ? (
                          <Users size={13} color={labTheme.accent} style={{ flexShrink: 0 }} />
                        ) : (
                          <Sparkles size={13} color="var(--text-muted)" style={{ flexShrink: 0 }} />
                        )}
                        <span
                          className="font-bold text-sm"
                          style={{
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {conv.title}
                        </span>
                        <span
                          className="badge"
                          style={{
                            fontSize: '0.58rem',
                            padding: '1px 5px',
                            background: conv.type === 'team' ? labTheme.accentSoft : 'rgba(255,255,255,0.06)',
                            color: conv.type === 'team' ? labTheme.accent : 'var(--text-muted)',
                            border: `1px solid ${conv.type === 'team' ? labTheme.border : 'var(--border)'}`,
                            flexShrink: 0,
                          }}
                        >
                          {conv.type === 'team' ? 'Team' : 'Solo'}
                        </span>
                      </div>
                      <div
                        className="text-xs text-muted"
                        style={{
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {conv.lastMessagePreview || 'Empty conversation'}
                      </div>
                      <div className="text-xs text-muted tabular-nums" style={{ fontSize: '0.62rem', marginTop: 3 }}>
                        {conv.subject} · {conv.messageCount} msg{conv.messageCount === 1 ? '' : 's'}
                      </div>
                    </button>

                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 28, height: 28, flexShrink: 0 }}
                      aria-label={`Delete ${conv.title}`}
                      onClick={() => handleDeleteConversation(conv.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: AI MEMORY BANK ================= */}
      {subTab === 'memory' && (
        <div className="col" style={{ gap: 10 }}>
          <div
            className="card col"
            style={{
              gap: 10,
              padding: 13,
              borderColor: labTheme.border,
              background: labTheme.surfaceBg,
            }}
          >
            <div className="row-between" style={{ gap: 8 }}>
              <div className="row" style={{ gap: 7 }}>
                <Brain size={16} color={labTheme.accent} />
                <div>
                  <h2 className="card-title" style={{ fontSize: '0.94rem' }}>
                    AI Memory Bank
                  </h2>
                  <p className="text-xs text-muted">
                    Recalls your saved goals, preferences &amp; past chats automatically.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="badge"
                onClick={handleToggleMemoryEnabled}
                style={{
                  cursor: 'pointer',
                  fontSize: '0.68rem',
                  padding: '5px 9px',
                  background: memoryOn ? labTheme.accentSoft : 'rgba(255,255,255,0.06)',
                  color: memoryOn ? labTheme.accent : 'var(--text-muted)',
                  border: `1px solid ${memoryOn ? labTheme.border : 'var(--border)'}`,
                }}
              >
                {memoryOn ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="row" style={{ gap: 6 }}>
              <input
                type="text"
                className="input"
                placeholder='Add memory (e.g. "I am weak in Organic Chemistry")'
                value={newMemoryText}
                onChange={(e) => setNewMemoryText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddMemory();
                }}
                style={{ flex: 1, fontSize: '0.78rem', padding: '8px 10px' }}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleAddMemory}
                disabled={!newMemoryText.trim()}
                style={{
                  background: labTheme.accent,
                  color: '#090D11',
                  fontWeight: 700,
                  padding: '8px 12px',
                  flexShrink: 0,
                }}
              >
                Save
              </button>
            </div>

            {memories.length > 0 && (
              <div className="row-between">
                <span className="text-xs text-muted tabular-nums">
                  {memories.length} saved memor{memories.length === 1 ? 'y' : 'ies'}
                </span>
                <button
                  type="button"
                  className="badge badge-muted"
                  style={{ fontSize: '0.62rem', padding: '2px 7px', cursor: 'pointer' }}
                  onClick={() => {
                    setMemories(clearAiMemories());
                    showToast('AI Memory cleared', 'info');
                  }}
                >
                  Clear All
                </button>
              </div>
            )}
          </div>

          {memories.length === 0 ? (
            <div className="empty-state" style={{ padding: '24px 16px' }}>
              <Brain size={26} color="var(--text-subtle)" />
              <div className="empty-state-title" style={{ fontSize: '0.9rem' }}>
                No memories stored yet
              </div>
              <div className="empty-state-desc">
                Add a note above, say &ldquo;remember...&rdquo; in chat, or tap the bookmark icon on any message.
              </div>
            </div>
          ) : (
            <div className="col" style={{ gap: 8 }}>
              {memories.map((mem) => (
                <div
                  key={mem.id}
                  className="card row-between"
                  style={{
                    padding: '10px 12px',
                    gap: 10,
                    borderColor: mem.pinned ? labTheme.border : undefined,
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="text-sm" style={{ lineHeight: 1.4, wordBreak: 'break-word' }}>
                      {mem.content}
                    </div>
                    {mem.sourceTitle && (
                      <div className="text-xs text-muted" style={{ fontSize: '0.62rem', marginTop: 3 }}>
                        From: {mem.sourceTitle}
                      </div>
                    )}
                  </div>
                  <div className="row" style={{ gap: 4, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{
                        width: 28,
                        height: 28,
                        color: mem.pinned ? labTheme.accent : 'var(--text-muted)',
                        borderColor: mem.pinned ? labTheme.border : undefined,
                      }}
                      title={mem.pinned ? 'Unpin memory' : 'Pin memory'}
                      onClick={() => setMemories(togglePinAiMemory(mem.id))}
                    >
                      <Pin size={12} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 28, height: 28 }}
                      title="Delete memory"
                      onClick={() => setMemories(deleteAiMemory(mem.id))}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: DEDICATED API KEY LAB ================= */}
      {subTab === 'lab' && (
        <div className="col" style={{ gap: 12 }}>
          {/* Lab Control Bar */}
          <div
            className="card col"
            style={{
              gap: 10,
              padding: 13,
              borderColor: labTheme.border,
              background: labTheme.surfaceBg,
            }}
          >
            <div className="row-between" style={{ gap: 8 }}>
              <div>
                <h2 className="card-title" style={{ fontSize: '0.94rem' }}>
                  API Key Vault &amp; Health
                </h2>
                <p className="text-xs text-muted">
                  All keys stay 100% on-device. Synced live to your home-screen widget.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                disabled={testingAll || configuredProviders.length === 0}
                onClick={() => void handleTestAllKeys()}
                style={{
                  padding: '6px 11px',
                  fontSize: '0.72rem',
                  gap: 5,
                  flexShrink: 0,
                  background: labTheme.accentSoft,
                  color: labTheme.accent,
                  border: `1px solid ${labTheme.border}`,
                }}
              >
                {testingAll ? (
                  <Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} />
                ) : (
                  <Zap size={12} />
                )}
                {testingAll ? 'Testing...' : 'Test All'}
              </button>
            </div>

            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="badge"
                onClick={() => updateConfig({ ...config, autoMode: !config.autoMode })}
                style={{
                  cursor: 'pointer',
                  fontSize: '0.68rem',
                  padding: '5px 9px',
                  background: config.autoMode ? labTheme.accentSoft : 'transparent',
                  color: config.autoMode ? labTheme.accent : 'var(--text-muted)',
                  border: `1px solid ${config.autoMode ? labTheme.border : 'var(--border)'}`,
                }}
              >
                Auto Mode: {config.autoMode ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                className="badge"
                onClick={() => updateConfig({ ...config, freeOnly: !config.freeOnly })}
                style={{
                  cursor: 'pointer',
                  fontSize: '0.68rem',
                  padding: '5px 9px',
                  background: config.freeOnly ? labTheme.accentSoft : 'transparent',
                  color: config.freeOnly ? labTheme.accent : 'var(--text-muted)',
                  border: `1px solid ${config.freeOnly ? labTheme.border : 'var(--border)'}`,
                }}
              >
                Free Only: {config.freeOnly ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                className="badge badge-muted"
                onClick={() => {
                  resetTokenUsage();
                  pushWidgetSync(config);
                  showToast('Daily token counter reset', 'info');
                }}
                style={{ cursor: 'pointer', fontSize: '0.68rem', padding: '5px 9px' }}
              >
                Reset Tokens
              </button>
            </div>
          </div>

          {/* Individual Provider Vault Cards */}
          <div className="col" style={{ gap: 9 }}>
            {DEFAULT_FALLBACK_ORDER.map((id, idx) => {
              const meta = getProviderMeta(id);
              const keyVal = config.apiKeys[id] ?? '';
              const hasKey = keyVal.trim().length > 0;
              const isActive = config.provider === id;
              const health = healthResults[id];
              const isShown = Boolean(visibleKeys[id]);

              return (
                <div
                  key={id}
                  className="card col"
                  style={{
                    gap: 8,
                    padding: 12,
                    borderColor: isActive ? labTheme.border : undefined,
                    background: isActive ? labTheme.accentSoft : undefined,
                  }}
                >
                  <div className="row-between" style={{ gap: 6 }}>
                    <div className="row" style={{ gap: 7, minWidth: 0 }}>
                      <span
                        className="tabular-nums text-xs text-muted"
                        style={{ width: 14, fontWeight: 700 }}
                      >
                        {idx + 1}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
                          <span className="font-bold" style={{ fontSize: '0.86rem' }}>
                            {meta.name}
                          </span>
                          {meta.hasFreeTier && (
                            <span
                              className="badge badge-primary"
                              style={{ fontSize: '0.56rem', padding: '1px 5px' }}
                            >
                              FREE
                            </span>
                          )}
                          {isActive && (
                            <span
                              className="badge"
                              style={{
                                fontSize: '0.56rem',
                                padding: '1px 5px',
                                background: labTheme.accent,
                                color: '#07140D',
                              }}
                            >
                              ACTIVE
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {health ? (
                      health.ok ? (
                        <CheckCircle2 size={16} color="var(--primary)" />
                      ) : (
                        <XCircle size={16} color="var(--coral)" />
                      )
                    ) : hasKey ? (
                      <span className="badge badge-primary" style={{ fontSize: '0.6rem', padding: '2px 7px' }}>
                        Saved
                      </span>
                    ) : (
                      <span className="badge badge-muted" style={{ fontSize: '0.6rem', padding: '2px 7px' }}>
                        No Key
                      </span>
                    )}
                  </div>

                  {/* Key Input Row */}
                  <div style={{ position: 'relative' }}>
                    <input
                      type={isShown ? 'text' : 'password'}
                      className="input"
                      placeholder={meta.keyPlaceholder}
                      value={keyVal}
                      onChange={(e) =>
                        updateConfig({
                          ...config,
                          apiKeys: { ...config.apiKeys, [id]: e.target.value },
                        })
                      }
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
                      onClick={() =>
                        setVisibleKeys((prev) => ({ ...prev, [id]: !prev[id] }))
                      }
                      aria-label={isShown ? 'Hide key' : 'Show key'}
                      style={{
                        position: 'absolute',
                        right: 9,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: 'var(--text-muted)',
                        display: 'inline-flex',
                      }}
                    >
                      {isShown ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>

                  {id === 'custom' && (
                    <input
                      type="text"
                      className="input"
                      placeholder="https://api.example.com/v1/chat/completions"
                      value={config.customBaseUrl}
                      onChange={(e) =>
                        updateConfig({ ...config, customBaseUrl: e.target.value })
                      }
                      style={{ padding: '6px 9px', fontSize: '0.74rem' }}
                    />
                  )}

                  {health && (
                    <div
                      className="text-xs"
                      style={{
                        fontSize: '0.68rem',
                        color: health.ok ? 'var(--primary)' : '#FCA5A5',
                      }}
                    >
                      {health.message}
                    </div>
                  )}

                  <div className="row-between" style={{ gap: 6 }}>
                    <div className="row" style={{ gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={testingId === id || !hasKey}
                        onClick={() => void handleTestSingle(id)}
                        style={{ padding: '4px 9px', fontSize: '0.7rem', gap: 4 }}
                      >
                        {testingId === id ? (
                          <Loader2 size={11} style={{ animation: 'spin 1s linear infinite' }} />
                        ) : (
                          <Zap size={11} />
                        )}
                        Test
                      </button>
                      {!isActive && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => {
                            updateConfig({ ...config, provider: id });
                            showToast(`Active AI set to ${meta.shortName}`, 'success');
                          }}
                          style={{
                            padding: '4px 9px',
                            fontSize: '0.7rem',
                            background: labTheme.accentSoft,
                            color: labTheme.accent,
                            border: `1px solid ${labTheme.border}`,
                          }}
                        >
                          Use Active
                        </button>
                      )}
                    </div>

                    <div className="row" style={{ gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '4px 7px', fontSize: '0.68rem' }}
                        onClick={() => {
                          setOpenGuideId(id);
                          setSubTab('guides');
                        }}
                      >
                        Guide
                      </button>
                      {hasKey && (
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 26, height: 26 }}
                          aria-label={`Remove ${meta.name} key`}
                          onClick={() => {
                            const nextKeys = { ...config.apiKeys };
                            delete nextKeys[id];
                            updateConfig({ ...config, apiKeys: nextKeys });
                            setHealthResults((prev) => {
                              const copy = { ...prev };
                              delete copy[id];
                              return copy;
                            });
                            showToast(`Removed ${meta.shortName} key`, 'info');
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= TAB 3: API KEY GUIDES ================= */}
      {subTab === 'guides' && (
        <section className="col" style={{ gap: 9 }}>
          <div className="row" style={{ gap: 7 }}>
            <KeyRound size={15} color={labTheme.accent} />
            <h2 className="card-title" style={{ fontSize: '0.95rem' }}>
              How to Get API Keys (Tutorial)
            </h2>
          </div>

          <div className="col" style={{ gap: 8 }}>
            {AI_PROVIDERS.filter((p) => p.id !== 'custom').map((p) => {
              const guide = PROVIDER_KEY_GUIDES[p.id];
              const isOpen = openGuideId === p.id;
              return (
                <div
                  key={p.id}
                  className="card col"
                  style={{
                    padding: 0,
                    overflow: 'hidden',
                    gap: 0,
                    borderColor: isOpen ? labTheme.border : undefined,
                  }}
                >
                  <button
                    type="button"
                    className="row-between"
                    onClick={() => setOpenGuideId(isOpen ? null : p.id)}
                    style={{
                      width: '100%',
                      padding: '11px 13px',
                      textAlign: 'left',
                      gap: 8,
                    }}
                  >
                    <div className="row" style={{ gap: 8, minWidth: 0 }}>
                      <span className="font-bold" style={{ fontSize: '0.86rem' }}>
                        {p.name}
                      </span>
                      <span
                        className={`badge ${p.hasFreeTier ? 'badge-primary' : 'badge-muted'}`}
                        style={{ fontSize: '0.6rem', padding: '2px 7px' }}
                      >
                        {guide.badge}
                      </span>
                    </div>
                    {isOpen ? (
                      <ChevronUp size={16} color="var(--text-muted)" />
                    ) : (
                      <ChevronDown size={16} color="var(--text-muted)" />
                    )}
                  </button>

                  {isOpen && (
                    <div
                      className="col"
                      style={{
                        padding: '0 13px 13px',
                        gap: 9,
                        borderTop: '1px solid var(--border)',
                      }}
                    >
                      <ol
                        style={{
                          paddingLeft: 18,
                          marginTop: 10,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                          fontSize: '0.78rem',
                          color: 'var(--text-muted)',
                          lineHeight: 1.45,
                        }}
                      >
                        {guide.steps.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ol>

                      <div className="row" style={{ gap: 8 }}>
                        <a
                          href={guide.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-sm"
                          style={{
                            gap: 6,
                            fontSize: '0.74rem',
                            background: labTheme.accent,
                            color: '#07140D',
                            fontWeight: 700,
                          }}
                        >
                          <ExternalLink size={13} />
                          Open {guide.urlLabel}
                        </a>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: '0.74rem' }}
                          onClick={() => setSubTab('lab')}
                        >
                          Paste in Lab
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
