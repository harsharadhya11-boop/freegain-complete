import { jsPDF } from 'jspdf';
import { isNativeAndroid, saveAndOpenPdf } from './nativePermissions';
import { formatVideoTimestamp } from './regainAi';

const YT_PROGRESS_KEY = 'regain_yt_progress_v1';

export interface VideoProgressEntry {
  seconds: number;
  duration: number;
  updatedAt: string;
}

function readAllProgress(): Record<string, VideoProgressEntry> {
  try {
    const raw = localStorage.getItem(YT_PROGRESS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, VideoProgressEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadVideoResumeTime(videoKey: string): number {
  if (!videoKey) return 0;
  const entry = readAllProgress()[videoKey];
  if (!entry || !Number.isFinite(entry.seconds) || entry.seconds < 3) return 0;
  if (entry.duration > 30 && entry.seconds >= entry.duration - 10) return 0;
  return Math.floor(entry.seconds);
}

export function saveVideoResumeTime(videoKey: string, seconds: number, duration = 0): void {
  if (!videoKey || !Number.isFinite(seconds) || seconds < 0) return;
  try {
    const all = readAllProgress();
    all[videoKey] = {
      seconds: Math.floor(seconds),
      duration: Math.max(0, Math.floor(duration)),
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(YT_PROGRESS_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage errors
  }
}

export function clearVideoResumeTime(videoKey: string): void {
  if (!videoKey) return;
  try {
    const all = readAllProgress();
    delete all[videoKey];
    localStorage.setItem(YT_PROGRESS_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage errors
  }
}

export interface LectureNoteItem {
  id: string;
  text: string;
  timestampSeconds?: number;
  createdAt: string;
  source: 'manual' | 'ai';
}

export interface LectureNotesRecord {
  videoKey: string;
  title: string;
  subject: string;
  channelName?: string;
  youtubeId?: string | null;
  notes: LectureNoteItem[];
  aiSummary: string;
  updatedAt: string;
}

const YT_NOTES_KEY = 'regain_yt_notes_v1';

function readAllNotes(): Record<string, LectureNotesRecord> {
  try {
    const raw = localStorage.getItem(YT_NOTES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, LectureNotesRecord>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadLectureNotes(
  videoKey: string,
  meta: { title: string; subject: string; channelName?: string; youtubeId?: string | null },
): LectureNotesRecord {
  const all = readAllNotes();
  const existing = all[videoKey];
  if (existing) {
    return {
      ...existing,
      title: meta.title || existing.title,
      subject: meta.subject || existing.subject,
      channelName: meta.channelName || existing.channelName,
      youtubeId: meta.youtubeId ?? existing.youtubeId,
      notes: Array.isArray(existing.notes) ? existing.notes : [],
      aiSummary: existing.aiSummary ?? '',
    };
  }
  return {
    videoKey,
    title: meta.title,
    subject: meta.subject,
    channelName: meta.channelName,
    youtubeId: meta.youtubeId ?? null,
    notes: [],
    aiSummary: '',
    updatedAt: new Date().toISOString(),
  };
}

export function saveLectureNotes(record: LectureNotesRecord): void {
  try {
    const all = readAllNotes();
    all[record.videoKey] = {
      ...record,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(YT_NOTES_KEY, JSON.stringify(all));
    window.dispatchEvent(
      new CustomEvent('regain:notes-updated', { detail: { videoKey: record.videoKey } }),
    );
  } catch {
    // Ignore storage errors
  }
}

export interface NotesJobStatus {
  videoKey: string;
  running: boolean;
  error?: string;
  doneAt?: string;
}

const notesJobs = new Map<string, NotesJobStatus>();

export function getNotesJobStatus(videoKey: string): NotesJobStatus {
  return notesJobs.get(videoKey) ?? { videoKey, running: false };
}

function setNotesJobStatus(status: NotesJobStatus): void {
  notesJobs.set(status.videoKey, status);
  window.dispatchEvent(
    new CustomEvent('regain:notes-job', { detail: status }),
  );
}

/**
 * Generates comprehensive full-class AI notes in the background without blocking
 * or disturbing video playback. Survives closing the Notes panel or rotating fullscreen.
 */
export function startBackgroundFullClassNotes(params: {
  videoKey: string;
  title: string;
  subject: string;
  channelName?: string;
  youtubeId?: string | null;
  durationSeconds?: number;
  askFn: () => Promise<string>;
  onDone?: (record: LectureNotesRecord) => void;
  onError?: (message: string) => void;
}): boolean {
  const { videoKey } = params;
  if (notesJobs.get(videoKey)?.running) {
    return false;
  }
  setNotesJobStatus({ videoKey, running: true });

  void (async () => {
    try {
      // Yield immediately so video playback never stutters
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      const fullSummary = await params.askFn();
      const latest = loadLectureNotes(videoKey, {
        title: params.title,
        subject: params.subject,
        channelName: params.channelName,
        youtubeId: params.youtubeId,
      });
      const updated: LectureNotesRecord = {
        ...latest,
        aiSummary: fullSummary,
        updatedAt: new Date().toISOString(),
      };
      saveLectureNotes(updated);
      setNotesJobStatus({
        videoKey,
        running: false,
        doneAt: new Date().toISOString(),
      });
      params.onDone?.(updated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Background AI notes failed.';
      setNotesJobStatus({ videoKey, running: false, error: msg });
      params.onError?.(msg);
    }
  })();

  return true;
}

function sanitizePdfFilename(title: string): string {
  const clean = (title || 'lecture-notes')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${clean || 'lecture-notes'}-key-points.pdf`;
}

function stripMarkdownBasic(line: string): string {
  return line
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`(.*?)`/g, '$1')
    .replace(/[\u{1F300}-\u{1FAFF}]/gu, '')
    .trim();
}

/**
 * Generates and saves/opens a formatted PDF containing all timestamped lecture notes
 * and the AI-generated Key Points summary at the end.
 * Runs asynchronously and offloads file writing to a background thread on Android.
 */
export async function exportLectureNotesPdf(
  record: LectureNotesRecord,
): Promise<{ filename: string; location: string; opened: boolean }> {
  // Yield to the UI thread so video playback stays smooth
  await new Promise<void>((resolve) => window.setTimeout(resolve, 0));

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 42;
  const maxWidth = pageWidth - marginX * 2;
  let y = 0;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 54) {
      doc.addPage();
      y = 48;
    }
  };

  // Branded Header Banner
  doc.setFillColor(11, 15, 20);
  doc.rect(0, 0, pageWidth, 108, 'F');
  doc.setFillColor(34, 197, 94);
  doc.rect(0, 104, pageWidth, 4, 'F');

  doc.setTextColor(34, 197, 94);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('FREEGAIN FOCUS  •  AI STUDY NOTES & KEY POINTS', marginX, 34);

  doc.setTextColor(248, 250, 252);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  const titleLines = doc.splitTextToSize(stripMarkdownBasic(record.title), maxWidth);
  doc.text(titleLines.slice(0, 2), marginX, 58);

  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const metaParts = [
    record.subject ? `Subject: ${record.subject}` : '',
    record.channelName ? `Channel: ${record.channelName}` : '',
    `Date: ${new Date().toLocaleDateString()}`,
  ].filter(Boolean);
  doc.text(metaParts.join('   |   '), marginX, 90);

  y = 132;

  if (record.youtubeId) {
    doc.setTextColor(16, 185, 129);
    doc.setFontSize(9);
    doc.text(`Video: https://www.youtube.com/watch?v=${record.youtubeId}`, marginX, y);
    y += 20;
  }

  // Section 1: Timestamped Lecture Notes
  if (record.notes.length > 0) {
    ensureSpace(40);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.text(`Lecture Notes (${record.notes.length})`, marginX, y);
    doc.setDrawColor(34, 197, 94);
    doc.setLineWidth(1.2);
    doc.line(marginX, y + 5, marginX + 125, y + 5);
    y += 22;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.2);

    for (const item of record.notes) {
      const tsPrefix =
        typeof item.timestampSeconds === 'number' && item.timestampSeconds > 0
          ? `[${formatVideoTimestamp(item.timestampSeconds)}] `
          : '';
      const cleanLine = `• ${tsPrefix}${stripMarkdownBasic(item.text)}`;
      const wrapped = doc.splitTextToSize(cleanLine, maxWidth - 8);
      ensureSpace(wrapped.length * 14 + 8);
      doc.setTextColor(30, 41, 59);
      doc.text(wrapped, marginX + 4, y);
      y += wrapped.length * 14 + 6;
    }
    y += 10;
  }

  // Yield before rendering Key Points Summary section
  await new Promise<void>((resolve) => window.setTimeout(resolve, 0));

  // Section 2: All Key Points Summary (At the End)
  ensureSpace(48);
  doc.setFillColor(240, 253, 244);
  doc.roundedRect(marginX - 8, y - 14, maxWidth + 16, 26, 5, 5, 'F');
  doc.setTextColor(21, 128, 61);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text('Key Points Summary (End-of-Lecture Sheet)', marginX, y + 3);
  y += 28;

  const summaryBody = record.aiSummary.trim();
  if (!summaryBody) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'No AI key points generated yet. Tap "Generate Key Points" in YouTube Study Mode to populate this summary.',
      marginX,
      y,
    );
  } else {
    const rawLines = summaryBody.split('\n');
    for (const raw of rawLines) {
      const trimmed = raw.trim();
      if (!trimmed) {
        y += 6;
        continue;
      }
      const isHeading = /^#{1,3}\s+/.test(trimmed) || /^\*\*.+\*\*:?$/.test(trimmed);
      const clean = stripMarkdownBasic(trimmed.replace(/^#{1,3}\s+/, ''));
      if (!clean) continue;

      if (isHeading) {
        ensureSpace(24);
        y += 4;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.setTextColor(15, 23, 42);
        const hLines = doc.splitTextToSize(clean, maxWidth);
        doc.text(hLines, marginX, y);
        y += hLines.length * 14 + 4;
      } else {
        const isBullet = /^[-*•]\s+/.test(clean) || /^\d+[.)]\s+/.test(clean);
        const displayText = isBullet ? clean.replace(/^[-*]\s+/, '• ') : clean;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.setTextColor(51, 65, 85);
        const wrapped = doc.splitTextToSize(displayText, maxWidth - (isBullet ? 10 : 0));
        ensureSpace(wrapped.length * 13.5 + 4);
        doc.text(wrapped, marginX + (isBullet ? 10 : 0), y);
        y += wrapped.length * 13.5 + 4;
      }
    }
  }

  // Page footer with page numbers
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Generated by Freegain Focus  •  Page ${p} of ${totalPages}`,
      pageWidth / 2,
      pageHeight - 24,
      { align: 'center' },
    );
  }

  const filename = sanitizePdfFilename(record.title);
  if (isNativeAndroid()) {
    const base64Data = doc.output('datauristring');
    const saved = await saveAndOpenPdf({ filename, base64Data });
    return {
      filename: saved.filename || filename,
      location: saved.location || `Downloads/RegainNotes/${filename}`,
      opened: saved.opened,
    };
  }

  doc.save(filename);
  return { filename, location: 'Browser Downloads', opened: true };
}
