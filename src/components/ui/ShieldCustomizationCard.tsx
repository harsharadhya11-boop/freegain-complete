import { useEffect, useState } from 'react';
import {
  Bell,
  Loader2,
  Music,
  Plus,
  Quote,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  clearAlarmRingtone,
  getAlarmRingtone,
  pickAlarmRingtone,
  syncShieldQuotes,
  triggerPhaseAlarmNow,
} from '../../utils/nativePermissions';
import { askRegainAi, loadAiConfig } from '../../utils/regainAi';

const QUOTES_STORAGE_KEY = 'freegain_shield_quotes_v1';

type QuoteCategory = 'distracted' | 'other' | 'default';

const CATEGORY_LABELS: Record<QuoteCategory, string> = {
  distracted: 'Distracting Apps',
  other: 'Other Apps',
  default: 'General',
};

const DEFAULT_QUOTES: Record<QuoteCategory, string[]> = {
  distracted: [
    "Don't trade your future goals for 5 minutes of scrolling.",
    'One focused hour now beats ten distracted hours later.',
  ],
  other: [
    'Pause for 3 seconds: do you really need this app right now?',
  ],
  default: [
    'Stay focused — protect your streak and finish what you started.',
  ],
};

function loadSavedQuotes(): Record<QuoteCategory, string[]> {
  try {
    const raw = localStorage.getItem(QUOTES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<QuoteCategory, string[]>>;
      return {
        distracted: Array.isArray(parsed.distracted) ? parsed.distracted : DEFAULT_QUOTES.distracted,
        other: Array.isArray(parsed.other) ? parsed.other : DEFAULT_QUOTES.other,
        default: Array.isArray(parsed.default) ? parsed.default : DEFAULT_QUOTES.default,
      };
    }
  } catch {
    // Ignore storage errors
  }
  return { ...DEFAULT_QUOTES };
}

interface ShieldCustomizationCardProps {
  onNotify: (message: string, type?: 'success' | 'warning' | 'info' | 'error') => void;
}

export function ShieldCustomizationCard({ onNotify }: ShieldCustomizationCardProps) {
  const [ringtoneName, setRingtoneName] = useState('System Default Alarm');
  const [ringtoneUri, setRingtoneUri] = useState('');
  const [quotes, setQuotes] = useState<Record<QuoteCategory, string[]>>(loadSavedQuotes);
  const [selectedCategory, setSelectedCategory] = useState<QuoteCategory>('distracted');
  const [draftQuote, setDraftQuote] = useState('');
  const [generatingAi, setGeneratingAi] = useState(false);

  useEffect(() => {
    void getAlarmRingtone().then((res) => {
      setRingtoneName(res.name || 'System Default Alarm');
      setRingtoneUri(res.uri || '');
    });
    void syncShieldQuotes(quotes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistQuotes = (next: Record<QuoteCategory, string[]>) => {
    setQuotes(next);
    try {
      localStorage.setItem(QUOTES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    void syncShieldQuotes(next);
  };

  const handlePickRingtone = async () => {
    const res = await pickAlarmRingtone();
    if (!res.cancelled) {
      setRingtoneName(res.name || 'System Default Alarm');
      setRingtoneUri(res.uri || '');
      onNotify(`Alarm ringtone set: ${res.name}`, 'success');
    }
  };

  const handleResetRingtone = async () => {
    const res = await clearAlarmRingtone();
    setRingtoneName(res.name || 'System Default Alarm');
    setRingtoneUri('');
    onNotify('Reset to system default alarm ringtone', 'info');
  };

  const handleAddQuote = () => {
    const clean = draftQuote.trim();
    if (!clean) return;
    const current = quotes[selectedCategory] ?? [];
    if (current.includes(clean)) {
      setDraftQuote('');
      return;
    }
    persistQuotes({
      ...quotes,
      [selectedCategory]: [clean, ...current].slice(0, 12),
    });
    setDraftQuote('');
    onNotify(`Added quote for ${CATEGORY_LABELS[selectedCategory]}`, 'success');
  };

  const handleDeleteQuote = (cat: QuoteCategory, idx: number) => {
    persistQuotes({
      ...quotes,
      [cat]: (quotes[cat] ?? []).filter((_, i) => i !== idx),
    });
  };

  const handleGenerateAiQuotes = async () => {
    const config = loadAiConfig();
    const hasAnyKey = Object.values(config.apiKeys).some((k) => Boolean((k ?? '').trim()));
    if (!hasAnyKey) {
      onNotify('Add an API key in the AI tab first to generate AI quotes.', 'warning');
      return;
    }
    setGeneratingAi(true);
    try {
      const catDesc =
        selectedCategory === 'distracted'
          ? 'social media / distracting apps (Instagram, YouTube Shorts, games)'
          : selectedCategory === 'other'
            ? 'general non-essential phone apps'
            : 'any blocked app during a study sprint';
      const res = await askRegainAi({
        config,
        video: { title: 'Shield Motivation Quotes', subject: 'Focus Discipline' },
        history: [],
        question: `Write exactly 3 short, punchy, original motivational quotes (max 14 words each) to show on an app-blocking shield when a student tries to open ${catDesc}. Return one quote per line with no numbering or extra text.`,
      });
      const lines = res.reply
        .split('\n')
        .map((l) => l.replace(/^[-*•\d.)\s]+/, '').replace(/^["'“”]+|["'“”]+$/g, '').trim())
        .filter((l) => l.length >= 10 && l.length <= 130)
        .slice(0, 3);
      if (lines.length === 0) {
        onNotify('AI did not return usable quotes. Try again.', 'warning');
        return;
      }
      const existing = quotes[selectedCategory] ?? [];
      const merged = Array.from(new Set([...lines, ...existing])).slice(0, 12);
      persistQuotes({ ...quotes, [selectedCategory]: merged });
      onNotify(`Added ${lines.length} AI quotes for ${CATEGORY_LABELS[selectedCategory]}!`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to generate AI quotes', 'error');
    } finally {
      setGeneratingAi(false);
    }
  };

  const activeList = quotes[selectedCategory] ?? [];

  return (
    <section className="card col" style={{ gap: 14 }}>
      {/* Custom Alarm Ringtone */}
      <div className="col" style={{ gap: 8 }}>
        <div className="row-between" style={{ gap: 8 }}>
          <div className="row" style={{ gap: 8, minWidth: 0 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                background: 'var(--indigo-soft)',
                color: '#818CF8',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Music size={16} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="card-title" style={{ fontSize: '0.92rem' }}>
                Custom Alarm Ringtone
              </div>
              <div
                className="text-xs text-muted"
                style={{
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                <Bell size={10} style={{ display: 'inline', marginRight: 4, verticalAlign: -1 }} />
                {ringtoneName} · Swipe right to stop
              </div>
            </div>
          </div>

          <div className="row" style={{ gap: 5, flexShrink: 0 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ padding: '5px 9px', fontSize: '0.7rem' }}
              onClick={() => {
                void triggerPhaseAlarmNow({
                  title: 'Test Alarm — Swipe to Stop',
                  body: `Playing: ${ringtoneName}`,
                });
                onNotify('Triggered alarm preview — swipe right to stop', 'info');
              }}
            >
              Test
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ padding: '5px 10px', fontSize: '0.7rem' }}
              onClick={() => void handlePickRingtone()}
            >
              Choose
            </button>
            {ringtoneUri && (
              <button
                type="button"
                className="icon-btn"
                style={{ width: 28, height: 28 }}
                onClick={() => void handleResetRingtone()}
                aria-label="Reset alarm ringtone to default"
                title="Reset to default"
              >
                <RotateCcw size={13} />
              </button>
            )}
          </div>
        </div>
      </div>

      <div style={{ height: 1, background: 'var(--border)' }} />

      {/* Custom & AI Shield Motivation Quotes */}
      <div className="col" style={{ gap: 9 }}>
        <div className="row-between" style={{ gap: 8 }}>
          <div className="row" style={{ gap: 7 }}>
            <Quote size={16} color="var(--primary)" />
            <div>
              <div className="card-title" style={{ fontSize: '0.92rem' }}>
                Shield Motivation Quotes
              </div>
              <div className="text-xs text-muted">
                Shown on block shield based on app category
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={generatingAi}
            onClick={() => void handleGenerateAiQuotes()}
            style={{
              padding: '5px 10px',
              fontSize: '0.7rem',
              gap: 4,
              borderColor: 'rgba(34, 197, 94, 0.4)',
              color: 'var(--primary)',
            }}
          >
            {generatingAi ? (
              <Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} />
            ) : (
              <Sparkles size={12} />
            )}
            AI Quotes
          </button>
        </div>

        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {(['distracted', 'other', 'default'] as QuoteCategory[]).map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                className="badge"
                onClick={() => setSelectedCategory(cat)}
                style={{
                  cursor: 'pointer',
                  fontSize: '0.66rem',
                  padding: '4px 9px',
                  background: active ? 'var(--primary-soft)' : 'transparent',
                  color: active ? 'var(--primary)' : 'var(--text-muted)',
                  border: `1px solid ${active ? 'rgba(34, 197, 94, 0.4)' : 'var(--border)'}`,
                }}
              >
                {CATEGORY_LABELS[cat]} ({(quotes[cat] ?? []).length})
              </button>
            );
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAddQuote();
          }}
          className="row"
          style={{ gap: 6 }}
        >
          <input
            type="text"
            className="input"
            value={draftQuote}
            onChange={(e) => setDraftQuote(e.target.value)}
            placeholder={`Add custom quote for ${CATEGORY_LABELS[selectedCategory]}...`}
            style={{ flex: 1, fontSize: '0.78rem', padding: '8px 10px' }}
          />
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={!draftQuote.trim()}
            style={{ padding: '8px 10px', flexShrink: 0 }}
            aria-label="Add quote"
          >
            <Plus size={14} />
          </button>
        </form>

        <div className="col" style={{ gap: 6, maxHeight: 150, overflowY: 'auto' }}>
          {activeList.map((q, i) => (
            <div
              key={`${selectedCategory}-${i}`}
              className="row-between"
              style={{
                gap: 8,
                padding: '7px 10px',
                borderRadius: 10,
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid var(--border)',
              }}
            >
              <span className="text-xs" style={{ lineHeight: 1.4, flex: 1 }}>
                “{q}”
              </span>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 24, height: 24, flexShrink: 0 }}
                aria-label="Delete quote"
                onClick={() => handleDeleteQuote(selectedCategory, i)}
              >
                <Trash2 size={11} />
              </button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
