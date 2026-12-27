import { saveAiTheme } from './regainAi';
import { setNotificationBlockerEnabled } from './nativePermissions';
import { addAiMemory } from './regainAi';
import type {
  AmbientSound,
  BlockProtectionSettings,
  BlockedApp,
  ScheduleBlock,
  SubjectTag,
  TabId,
  TimerMode,
  TimerTheme,
} from '../types/regain';
import type { AiLabThemeId } from './regainAi';

export interface AiToolAction {
  tool: string;
  [key: string]: unknown;
}

export const SENSITIVE_AI_TOOLS = new Set<string>([
  'unblock_app',
  'toggle_adult_filter',
  'toggle_notification_shield',
  'reset_focus',
]);

export function isSensitiveAiTool(tool: string): boolean {
  return SENSITIVE_AI_TOOLS.has(tool);
}

export function describeAiToolAction(action: AiToolAction): string {
  switch (action.tool) {
    case 'unblock_app': {
      const target = String(action.name ?? 'app').trim() || 'app';
      return target.toLowerCase() === 'all' ? 'Unblock ALL apps' : `Unblock ${target}`;
    }
    case 'toggle_adult_filter':
      return `Turn Always-On Adult Filter ${action.enabled ? 'ON' : 'OFF'}`;
    case 'toggle_notification_shield':
      return `Turn Notification Shield ${action.enabled ? 'ON' : 'OFF'}`;
    case 'reset_focus':
      return 'Reset Focus Timer';
    default:
      return action.tool.replace(/_/g, ' ');
  }
}

export const AI_TOOLS_SYSTEM_PROMPT = [
  '',
  '--- Freegain App Control Tools ---',
  'You can directly control the Freegain app when the user asks! Append one or more action tags on their own line:',
  '[[ACTION:{"tool":"<name>", ...params}]]',
  'Available tools:',
  '- start_focus: {"tool":"start_focus","minutes":25,"mode":"pomodoro"|"timer"|"stopwatch","strict":false,"subject":"Physics"}',
  '- pause_focus: {"tool":"pause_focus"}',
  '- reset_focus: {"tool":"reset_focus"}',
  '- skip_phase: {"tool":"skip_phase"} (switches focus <-> break in Pomodoro)',
  '- set_timer_mode: {"tool":"set_timer_mode","mode":"pomodoro"|"timer"|"stopwatch","minutes":50}',
  '- set_theme: {"tool":"set_theme","theme":"aurora"|"space"|"rain"|"minimal","colorMode":"dark"|"light"}',
  '- set_ai_theme: {"tool":"set_ai_theme","themeId":"emerald"|"violet"|"cyan"|"amber"|"rose"|"obsidian"}',
  '- set_sound: {"tool":"set_sound","sound":"none"|"lofi"|"rain"|"whitenoise"|"space"|"binaural"}',
  '- block_app: {"tool":"block_app","name":"Instagram"|"distracting"|"all"}',
  '- unblock_app: {"tool":"unblock_app","name":"Instagram"|"all"}',
  '- toggle_adult_filter: {"tool":"toggle_adult_filter","enabled":true|false}',
  '- toggle_notification_shield: {"tool":"toggle_notification_shield","enabled":true|false}',
  '- open_tab: {"tool":"open_tab","tab":"home"|"focus"|"block"|"ai"|"stats"}',
  '- add_schedule: {"tool":"add_schedule","title":"Evening Physics","startTime":"18:00","endTime":"20:00","strictMode":false,"blockApps":true}',
  '- save_memory: {"tool":"save_memory","content":"Short note to remember"}',
  'Only emit [[ACTION:...]] when the user clearly asks to change/start/control something in the app, and briefly confirm what you did.',
  '--- End Tools ---',
].join('\n');

const ACTION_TAG_RE = /\[\[ACTION:(\{[\s\S]*?\})\]\]/g;

export function parseAiToolActions(rawReply: string): {
  cleanReply: string;
  actions: AiToolAction[];
} {
  const actions: AiToolAction[] = [];
  const cleanReply = rawReply
    .replace(ACTION_TAG_RE, (_match, jsonStr: string) => {
      try {
        const parsed = JSON.parse(jsonStr.trim()) as AiToolAction;
        if (parsed && typeof parsed.tool === 'string') {
          actions.push(parsed);
        }
      } catch {
        // Ignore malformed action tags safely
      }
      return '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { cleanReply, actions };
}

export interface RegainToolContext {
  state: {
    blockedApps: BlockedApp[];
    subjects: SubjectTag[];
    settings: {
      colorMode: 'dark' | 'light';
      blockProtection: BlockProtectionSettings;
    };
    timer: {
      strictMode: boolean;
      subjectId: string;
    };
  };
  startTimer: () => void;
  pauseTimer: () => void;
  resetTimer: (force?: boolean) => void;
  skipPomodoroPhase: () => void;
  setTimerMode: (mode: TimerMode) => void;
  setTimerSubject: (subjectId: string) => void;
  setCustomTimerMinutes: (minutes: number) => void;
  toggleTimerStrictMode: () => void;
  setTimerTheme: (theme: TimerTheme) => void;
  setAmbientSound: (sound: AmbientSound) => void;
  toggleColorMode: () => void;
  toggleAppBlocked: (appId: string) => void;
  setAllAppsBlocked: (blocked: boolean, filter?: 'all' | 'distracted') => void;
  toggleBlockProtection: (key: keyof BlockProtectionSettings) => void;
  setActiveTab: (tab: TabId) => void;
  addScheduleBlock: (block: Omit<ScheduleBlock, 'id'>) => void;
}

const VALID_MODES = new Set<TimerMode>(['pomodoro', 'timer', 'stopwatch']);
const VALID_TIMER_THEMES = new Set<TimerTheme>(['aurora', 'space', 'rain', 'minimal']);
const VALID_AI_THEMES = new Set<AiLabThemeId>(['emerald', 'violet', 'cyan', 'amber', 'rose', 'obsidian']);
const VALID_SOUNDS = new Set<AmbientSound>(['none', 'lofi', 'rain', 'whitenoise', 'space', 'binaural']);
const VALID_TABS = new Set<TabId>(['home', 'focus', 'block', 'ai', 'stats']);

export function executeAiToolAction(
  action: AiToolAction,
  ctx: RegainToolContext,
  chatKey?: string,
  chatTitle?: string,
): string | null {
  switch (action.tool) {
    case 'start_focus': {
      const mode = typeof action.mode === 'string' && VALID_MODES.has(action.mode as TimerMode)
        ? (action.mode as TimerMode)
        : undefined;
      if (mode) ctx.setTimerMode(mode);
      const mins = Number(action.minutes);
      if (Number.isFinite(mins) && mins >= 5 && mins <= 180) {
        if (!mode || mode === 'timer') {
          ctx.setTimerMode('timer');
          ctx.setCustomTimerMinutes(Math.round(mins));
        }
      }
      if (typeof action.subject === 'string' && action.subject.trim()) {
        const q = action.subject.trim().toLowerCase();
        const match = ctx.state.subjects.find((s) => s.name.toLowerCase().includes(q));
        if (match) ctx.setTimerSubject(match.id);
      }
      if (typeof action.strict === 'boolean' && action.strict !== ctx.state.timer.strictMode) {
        ctx.toggleTimerStrictMode();
      }
      // Small defer so mode/duration state settles before starting
      window.setTimeout(() => ctx.startTimer(), 40);
      return `Started ${Number.isFinite(mins) && mins > 0 ? `${Math.round(mins)}m ` : ''}Focus`;
    }

    case 'pause_focus':
      ctx.pauseTimer();
      return 'Paused Focus timer';

    case 'reset_focus':
      ctx.resetTimer(false);
      return 'Reset Focus timer';

    case 'skip_phase':
      ctx.skipPomodoroPhase();
      return 'Switched Focus / Break phase';

    case 'set_timer_mode': {
      const mode = action.mode as TimerMode;
      if (VALID_MODES.has(mode)) {
        ctx.setTimerMode(mode);
        const mins = Number(action.minutes);
        if (mode === 'timer' && Number.isFinite(mins) && mins >= 5 && mins <= 180) {
          ctx.setCustomTimerMinutes(Math.round(mins));
        }
        return `Timer set to ${mode}${Number.isFinite(mins) && mins >= 5 ? ` (${Math.round(mins)}m)` : ''}`;
      }
      return null;
    }

    case 'set_theme': {
      const parts: string[] = [];
      if (typeof action.theme === 'string' && VALID_TIMER_THEMES.has(action.theme as TimerTheme)) {
        ctx.setTimerTheme(action.theme as TimerTheme);
        parts.push(`timer theme → ${action.theme}`);
      }
      if (
        (action.colorMode === 'dark' || action.colorMode === 'light') &&
        action.colorMode !== ctx.state.settings.colorMode
      ) {
        ctx.toggleColorMode();
        parts.push(`mode → ${action.colorMode}`);
      }
      return parts.length > 0 ? `Updated ${parts.join(', ')}` : null;
    }

    case 'set_ai_theme': {
      const themeId = action.themeId as AiLabThemeId;
      if (VALID_AI_THEMES.has(themeId)) {
        saveAiTheme(themeId);
        window.dispatchEvent(new CustomEvent('regain:ai-updated'));
        return `AI Lab theme → ${themeId}`;
      }
      return null;
    }

    case 'set_sound': {
      const sound = action.sound as AmbientSound;
      if (VALID_SOUNDS.has(sound)) {
        ctx.setAmbientSound(sound);
        return `Ambient sound → ${sound}`;
      }
      return null;
    }

    case 'block_app': {
      const target = String(action.name ?? '').trim().toLowerCase();
      if (!target) return null;
      if (target === 'all') {
        ctx.setAllAppsBlocked(true, 'all');
        return 'Blocked all apps';
      }
      if (target === 'distracting' || target === 'social') {
        ctx.setAllAppsBlocked(true, 'distracted');
        return 'Blocked all distracting apps';
      }
      const match = ctx.state.blockedApps.find(
        (a) => a.name.toLowerCase().includes(target) || a.packageName.toLowerCase().includes(target),
      );
      if (match) {
        if (!match.isBlockedNow) ctx.toggleAppBlocked(match.id);
        return `Blocked ${match.name}`;
      }
      return `App "${action.name}" not found`;
    }

    case 'unblock_app': {
      const target = String(action.name ?? '').trim().toLowerCase();
      if (!target) return null;
      if (target === 'all') {
        ctx.setAllAppsBlocked(false, 'all');
        return 'Unblocked all apps';
      }
      const match = ctx.state.blockedApps.find(
        (a) => a.name.toLowerCase().includes(target) || a.packageName.toLowerCase().includes(target),
      );
      if (match) {
        if (match.isBlockedNow) ctx.toggleAppBlocked(match.id);
        return `Unblocked ${match.name}`;
      }
      return `App "${action.name}" not found`;
    }

    case 'toggle_adult_filter': {
      const want = Boolean(action.enabled);
      if (want !== ctx.state.settings.blockProtection.adultSiteFilter) {
        ctx.toggleBlockProtection('adultSiteFilter');
      }
      return `Always-on Adult Filter ${want ? 'ON' : 'OFF'}`;
    }

    case 'toggle_notification_shield': {
      const want = Boolean(action.enabled);
      void setNotificationBlockerEnabled(want);
      return `Notification Shield (OTP allowed) ${want ? 'ON' : 'OFF'}`;
    }

    case 'open_tab': {
      const tab = action.tab as TabId;
      if (VALID_TABS.has(tab)) {
        ctx.setActiveTab(tab);
        return `Opened ${tab.toUpperCase()} tab`;
      }
      return null;
    }

    case 'add_schedule': {
      const title = String(action.title ?? 'Study Block').trim();
      const startTime = typeof action.startTime === 'string' ? action.startTime : '18:00';
      const endTime = typeof action.endTime === 'string' ? action.endTime : '20:00';
      ctx.addScheduleBlock({
        title,
        subjectId: ctx.state.timer.subjectId || ctx.state.subjects[0]?.id || 'physics',
        startTime,
        endTime,
        days: [0, 1, 2, 3, 4, 5, 6],
        strictMode: Boolean(action.strictMode),
        alarmEnabled: true,
        blockApps: action.blockApps !== false,
        enabled: true,
      });
      return `Added schedule "${title}" (${startTime}–${endTime})`;
    }

    case 'save_memory': {
      const content = String(action.content ?? '').trim();
      if (!content) return null;
      addAiMemory({ content, sourceChatId: chatKey, sourceTitle: chatTitle });
      window.dispatchEvent(new CustomEvent('regain:ai-updated'));
      return 'Saved to AI Memory';
    }

    default:
      return null;
  }
}
