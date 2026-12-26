import { useEffect, useState } from 'react';
import {
  Clock,
  Download,
  FileText,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  askRegainAi,
  formatVideoTimestamp,
  loadAiChat,
  loadAiConfig,
  type VideoContextInfo,
} from '../../utils/regainAi';
import {
  exportLectureNotesPdf,
  getNotesJobStatus,
  loadLectureNotes,
  saveLectureNotes,
  startBackgroundFullClassNotes,
  type LectureNoteItem,
  type LectureNotesRecord,
  type NotesJobStatus,
} from '../../utils/studyNotes';

interface StudyNotesPanelProps {
  video: VideoContextInfo;
  currentTimeSeconds?: number;
  durationSeconds?: number;
  onClose?: () => void;
  onNotify?: (message: string, type?: 'success' | 'warning' | 'info' | 'error') => void;
}

export function StudyNotesPanel({
  video,
  currentTimeSeconds = 0,
  durationSeconds = 0,
  onClose,
  onNotify,
}: StudyNotesPanelProps) {
  const videoKey = video.youtubeId || video.title;
  const [record, setRecord] = useState<LectureNotesRecord>(() =>
    loadLectureNotes(videoKey, {
      title: video.title,
      subject: video.subject,
      channelName: video.channelName,
      youtubeId: video.youtubeId,
    }),
  );
  const [draft, setDraft] = useState('');
  const [generating, setGenerating] = useState<boolean>(() => getNotesJobStatus(videoKey).running);
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    () => getNotesJobStatus(videoKey).error ?? null,
  );

  useEffect(() => {
    setRecord(
      loadLectureNotes(videoKey, {
        title: video.title,
        subject: video.subject,
        channelName: video.channelName,
        youtubeId: video.youtubeId,
      }),
    );
    const job = getNotesJobStatus(videoKey);
    setGenerating(job.running);
    setErrorMsg(job.error ?? null);
  }, [videoKey, video.title, video.subject, video.channelName, video.youtubeId]);

  useEffect(() => {
    const onNotesUpdated = (e: Event) => {
      const detail = (e as CustomEvent<{ videoKey?: string }>).detail;
      if (!detail || detail.videoKey === videoKey) {
        setRecord(
          loadLectureNotes(videoKey, {
            title: video.title,
            subject: video.subject,
            channelName: video.channelName,
            youtubeId: video.youtubeId,
          }),
        );
      }
    };
    const onJob = (e: Event) => {
      const status = (e as CustomEvent<NotesJobStatus>).detail;
      if (status?.videoKey === videoKey) {
        setGenerating(status.running);
        if (status.error) setErrorMsg(status.error);
      }
    };
    window.addEventListener('regain:notes-updated', onNotesUpdated);
    window.addEventListener('regain:notes-job', onJob);
    return () => {
      window.removeEventListener('regain:notes-updated', onNotesUpdated);
      window.removeEventListener('regain:notes-job', onJob);
    };
  }, [videoKey, video.title, video.subject, video.channelName, video.youtubeId]);

  const commit = (next: LectureNotesRecord) => {
    setRecord(next);
    saveLectureNotes(next);
  };

  const handleAddNote = () => {
    const clean = draft.trim();
    if (!clean) return;
    const item: LectureNoteItem = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: clean,
      timestampSeconds: Math.max(0, Math.floor(currentTimeSeconds)),
      createdAt: new Date().toISOString(),
      source: 'manual',
    };
    commit({ ...record, notes: [...record.notes, item] });
    setDraft('');
    onNotify?.('Timestamped note saved', 'success');
  };

  const handleDeleteNote = (id: string) => {
    commit({ ...record, notes: record.notes.filter((n) => n.id !== id) });
  };

  const handleGenerateKeyPoints = () => {
    const config = loadAiConfig();
    const hasAnyKey = Object.values(config.apiKeys).some((k) => Boolean((k ?? '').trim()));
    if (!hasAnyKey) {
      const msg = 'Add an API key in the AI tab first to generate Full Class AI Notes.';
      setErrorMsg(msg);
      onNotify?.(msg, 'warning');
      return;
    }

    setErrorMsg(null);
    const chatHistory = loadAiChat(videoKey).slice(-16);
    const notesContext =
      record.notes.length > 0
        ? record.notes
            .map(
              (n) =>
                `- ${
                  typeof n.timestampSeconds === 'number' && n.timestampSeconds > 0
                    ? `[${formatVideoTimestamp(n.timestampSeconds)}] `
                    : ''
                }${n.text}`,
            )
            .join('\n')
        : 'None written yet.';

    const fullDurationLabel =
      durationSeconds > 0 ? formatVideoTimestamp(Math.floor(durationSeconds)) : 'full lecture';

    const prompt = [
      `Create comprehensive FULL CLASS study notes covering the ENTIRE video lecture (${fullDurationLabel}) from beginning to end so I can export it as a complete PDF revision sheet.`,
      'Include these exact sections with clear headings and concise bullet points:',
      '## Lecture Overview & Goals',
      '## Full Class Notes (Beginning to End)',
      '## Key Formulas & Derivations',
      '## Worked Examples & Exam Tips',
      '## All Key Points Summary',
      '## Quick Revision Checklist',
      '',
      `Student Timestamped Notes:\n${notesContext}`,
    ].join('\n');

    const started = startBackgroundFullClassNotes({
      videoKey,
      title: video.title,
      subject: video.subject,
      channelName: video.channelName,
      youtubeId: video.youtubeId,
      durationSeconds,
      askFn: async () => {
        const res = await askRegainAi({
          config,
          video: {
            ...video,
            currentTimeSeconds: Math.max(0, Math.floor(currentTimeSeconds)),
            durationSeconds: durationSeconds > 0 ? Math.floor(durationSeconds) : undefined,
          },
          history: chatHistory,
          question: prompt,
        });
        window.dispatchEvent(new CustomEvent('regain:ai-updated'));
        return res.reply;
      },
      onDone: () => {
        onNotify?.('Full Class AI Notes ready in background! Tap PDF to export.', 'success');
      },
      onError: (msg) => {
        onNotify?.(msg, 'error');
      },
    });

    if (started) {
      onNotify?.('Generating full-class notes in background — keep watching!', 'info');
    }
  };

  const handleExportPdf = async () => {
    setExporting(true);
    setErrorMsg(null);
    onNotify?.('Preparing PDF in background...', 'info');
    try {
      const res = await exportLectureNotesPdf(record);
      onNotify?.(
        res.opened
          ? `PDF saved to ${res.location}`
          : `PDF saved: ${res.location} (open Files → Downloads → RegainNotes)`,
        'success',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not export PDF.';
      setErrorMsg(msg);
      onNotify?.(msg, 'error');
    } finally {
      setExporting(false);
    }
  };

  const tsLabel = formatVideoTimestamp(Math.max(0, Math.floor(currentTimeSeconds)));

  return (
    <div
      className="card col"
      style={{
        gap: 10,
        padding: 12,
        borderColor: 'rgba(99, 102, 241, 0.36)',
        background:
          'linear-gradient(160deg, rgba(99, 102, 241, 0.09) 0%, rgba(19, 26, 34, 0.97) 55%)',
      }}
    >
      {/* Header */}
      <div className="row-between" style={{ gap: 8 }}>
        <div className="row" style={{ gap: 7, minWidth: 0 }}>
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: 9,
              background: 'rgba(99, 102, 241, 0.16)',
              color: '#818CF8',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <FileText size={15} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="font-bold" style={{ fontSize: '0.88rem' }}>
              AI Notes &amp; Key Points
            </div>
            <div className="text-xs text-muted tabular-nums" style={{ fontSize: '0.67rem' }}>
              {record.notes.length} note{record.notes.length === 1 ? '' : 's'}
              {record.aiSummary ? ' · Key Points Ready' : ''}
            </div>
          </div>
        </div>

        <div className="row" style={{ gap: 5, flexShrink: 0 }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ padding: '5px 10px', fontSize: '0.7rem', gap: 4 }}
            disabled={exporting || (record.notes.length === 0 && !record.aiSummary)}
            onClick={() => void handleExportPdf()}
          >
            {exporting ? (
              <Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} />
            ) : (
              <Download size={12} />
            )}
            {exporting ? 'Saving...' : 'PDF'}
          </button>
          {onClose && (
            <button
              type="button"
              className="icon-btn"
              style={{ width: 28, height: 28 }}
              aria-label="Close AI Notes"
              onClick={onClose}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Add Manual Timestamped Note */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAddNote();
        }}
        className="row"
        style={{ gap: 6 }}
      >
        <input
          type="text"
          className="input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Add note at [${tsLabel}]...`}
          style={{ flex: 1, fontSize: '0.78rem', padding: '8px 10px' }}
        />
        <button
          type="submit"
          className="btn btn-secondary btn-sm"
          disabled={!draft.trim()}
          style={{ padding: '8px 10px', flexShrink: 0 }}
          aria-label="Add timestamped note"
        >
          <Plus size={14} />
        </button>
      </form>

      {/* Timestamped Notes List */}
      {record.notes.length > 0 && (
        <div
          className="col"
          style={{ gap: 6, maxHeight: 150, overflowY: 'auto', paddingRight: 2 }}
        >
          {record.notes.map((n) => (
            <div
              key={n.id}
              className="row-between"
              style={{
                gap: 8,
                padding: '7px 9px',
                borderRadius: 10,
                background: 'rgba(255, 255, 255, 0.04)',
                border: '1px solid var(--border)',
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="row" style={{ gap: 5, marginBottom: 2 }}>
                  <Clock size={10} color="var(--primary)" />
                  <span
                    className="text-xs font-bold tabular-nums"
                    style={{ fontSize: '0.64rem', color: 'var(--primary)' }}
                  >
                    {formatVideoTimestamp(n.timestampSeconds ?? 0)}
                  </span>
                </div>
                <div className="text-xs" style={{ lineHeight: 1.4, wordBreak: 'break-word' }}>
                  {n.text}
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 24, height: 24, flexShrink: 0 }}
                aria-label="Delete note"
                onClick={() => handleDeleteNote(n.id)}
              >
                <Trash2 size={11} />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Generate End-of-Lecture AI Key Points Button */}
      <div className="row" style={{ gap: 6 }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={generating}
          onClick={handleGenerateKeyPoints}
          style={{
            flex: 1,
            gap: 5,
            fontSize: '0.73rem',
            borderColor: 'rgba(99, 102, 241, 0.4)',
            color: '#C7D2FE',
          }}
        >
          {generating ? (
            <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
          ) : (
            <Sparkles size={13} />
          )}
          {generating
            ? 'Generating Full Class Notes (BG)...'
            : record.aiSummary
              ? 'Regenerate Full Class Notes (BG)'
              : 'Generate Full Class Notes (BG)'}
        </button>
      </div>

      {errorMsg && (
        <div
          className="text-xs"
          style={{
            padding: '7px 10px',
            borderRadius: 9,
            background: 'rgba(239, 68, 68, 0.14)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#FCA5A5',
          }}
        >
          {errorMsg}
        </div>
      )}

      {/* AI Key Points Preview */}
      {record.aiSummary && (
        <div
          className="col"
          style={{
            gap: 6,
            padding: '9px 11px',
            borderRadius: 10,
            background: 'rgba(16, 185, 129, 0.06)',
            border: '1px solid rgba(34, 197, 94, 0.28)',
            maxHeight: 220,
            overflowY: 'auto',
          }}
        >
          <div className="row-between">
            <span className="text-xs font-bold" style={{ color: 'var(--primary)' }}>
              All Key Points (Included at End of PDF)
            </span>
          </div>
          <div
            className="text-xs"
            style={{
              whiteSpace: 'pre-wrap',
              lineHeight: 1.5,
              color: 'var(--text)',
              wordBreak: 'break-word',
            }}
          >
            {record.aiSummary}
          </div>
        </div>
      )}
    </div>
  );
}
