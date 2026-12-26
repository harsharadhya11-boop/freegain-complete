import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { INITIAL_REGAIN_STATE } from '../data/seedData';
import type {
  AmbientSound,
  BlockedApp,
  BlockProtectionSettings,
  PomodoroPhase,
  RegainSettings,
  RegainState,
  ScheduleBlock,
  TabId,
  TimerMode,
  TimerTheme,
  ToastItem,
  WebsiteRule,
} from '../types/regain';
import { audioEngine } from '../utils/audioEngine';
import {
  cancelPhaseAlarm,
  getInstalledApps,
  getNativeUsageStats,
  isNativeAndroid,
  resolveAppPackageName,
  schedulePhaseAlarm,
  stopAlarmSound,
  syncBlockerConfig,
  syncWidgetState,
  triggerPhaseAlarmNow,
} from '../utils/nativePermissions';
import { getLocalDateKey, getLocalDayLabel, getYesterdayLocalDateKey } from '../utils/dateKey';

const STORAGE_KEY = 'regain_focus_state_v2';

function sanitizeStateForStorage(state: RegainState): RegainState {
  return {
    ...state,
    blockedApps: state.blockedApps.map(({ iconDataUrl: _icon, ...rest }) => rest),
  };
}

function upsertDailyUsage(
  usage: RegainState['dailyUsage'],
  todayKey: string,
  updater: (current: RegainState['dailyUsage'][number]) => RegainState['dailyUsage'][number],
): RegainState['dailyUsage'] {
  const existingIdx = usage.findIndex((p) => p.date === todayKey);
  if (existingIdx >= 0) {
    return usage.map((p, idx) => (idx === existingIdx ? updater(p) : p));
  }
  const freshPoint = updater({
    day: getLocalDayLabel(),
    date: todayKey,
    distractedMinutes: 0,
    productiveMinutes: 0,
    otherMinutes: 0,
    focusMinutes: 0,
  });
  return [...usage, freshPoint].slice(-30);
}

interface ShieldPreviewState {
  open: boolean;
  appName: string;
  reason: string;
}

interface RegainContextValue {
  state: RegainState;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
  toasts: ToastItem[];
  showToast: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;

  // Modals & Overlays
  scheduleOpen: boolean;
  setScheduleOpen: (open: boolean) => void;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  onboardingOpen: boolean;
  setOnboardingOpen: (open: boolean) => void;
  shieldPreview: ShieldPreviewState;
  openShieldPreview: (appName: string, reason?: string) => void;
  closeShieldPreview: () => void;

  // Timer actions
  setTimerMode: (mode: TimerMode) => void;
  setTimerSubject: (subjectId: string) => void;
  setCustomTimerMinutes: (minutes: number) => void;
  toggleTimerStrictMode: () => void;
  startTimer: () => void;
  pauseTimer: () => void;
  resetTimer: (force?: boolean) => void;
  completeCurrentSession: () => void;
  skipPomodoroPhase: () => void;

  // Audio & Theme & Settings
  updateSettings: (patch: Partial<RegainSettings>) => void;
  setTimerTheme: (theme: TimerTheme) => void;
  setAmbientSound: (sound: AmbientSound) => void;
  setSoundVolume: (volume: number) => void;
  toggleColorMode: () => void;
  completeOnboarding: (data: { userName: string; examGoal: string; targetYear: number; dailyGoalMinutes: number }) => void;

  // Blocker actions
  updateAppLimit: (appId: string, limitMinutes: number) => void;
  toggleAppBlocked: (appId: string) => void;
  setAllAppsBlocked: (blocked: boolean, filter?: 'all' | 'distracted') => void;
  toggleAppFeedBlock: (appId: string) => void;
  toggleBlockProtection: (key: keyof BlockProtectionSettings) => void;
  toggleWebsiteRule: (ruleId: string) => void;
  addWebsiteRule: (rule: Omit<WebsiteRule, 'id'>) => void;
  removeWebsiteRule: (ruleId: string) => void;
  toggleYouTubeChannel: (channelId: string) => void;
  addYouTubeChannel: (name: string, handle: string, subject: string) => void;

  // Groups actions
  toggleJoinGroup: (groupId: string) => void;
  nudgeBuddy: (groupId: string, buddyId: string) => void;
  reactToBuddy: (groupId: string, buddyId: string) => void;
  setActiveFocusGroup: (groupId: string | null) => void;

  // Schedule CRUD
  addScheduleBlock: (block: Omit<ScheduleBlock, 'id'>) => void;
  updateScheduleBlock: (id: string, patch: Partial<ScheduleBlock>) => void;
  deleteScheduleBlock: (id: string) => void;
  toggleScheduleBlock: (id: string) => void;

  // Reset
  resetAllData: () => void;
}

const RegainContext = createContext<RegainContextValue | null>(null);

function isTikTokApp(app: { id?: string; packageName?: string }): boolean {
  const id = (app.id ?? '').toLowerCase();
  const pkg = (app.packageName ?? '').toLowerCase();
  return (
    id === 'tiktok' ||
    pkg === 'com.zhiliaoapp.musically' ||
    pkg === 'com.ss.android.ugc.trill'
  );
}

const CATEGORY_COLORS: Record<BlockedApp['category'], string[]> = {
  distracted: ['#EF4444', '#F97316', '#E1306C', '#EC4899', '#F59E0B'],
  productive: ['#22C55E', '#10B981', '#14B8A6', '#38BDF8', '#6366F1'],
  other: ['#64748B', '#8B5CF6', '#0EA5E9', '#6366F1', '#94A3B8'],
};

function getAccentColorForApp(category: BlockedApp['category'], packageName: string): string {
  const palette = CATEGORY_COLORS[category] ?? CATEGORY_COLORS.other;
  let hash = 0;
  for (let i = 0; i < packageName.length; i += 1) {
    hash = (hash * 31 + packageName.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length];
}

function loadState(): RegainState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_REGAIN_STATE;
    const parsed = JSON.parse(raw) as Partial<RegainState>;
    const todayKey = getLocalDateKey();
    const sessions = Array.isArray(parsed.sessions) ? parsed.sessions : [];
    const groups = Array.isArray(parsed.groups) ? parsed.groups : [];
    const scheduleBlocks = Array.isArray(parsed.scheduleBlocks) ? parsed.scheduleBlocks : [];
    const rawBlockedApps = Array.isArray(parsed.blockedApps)
      ? parsed.blockedApps
      : INITIAL_REGAIN_STATE.blockedApps;
    const blockedApps = rawBlockedApps.filter((app) => !isTikTokApp(app));
    const dailyUsage =
      Array.isArray(parsed.dailyUsage) && parsed.dailyUsage.length > 0
        ? parsed.dailyUsage
        : INITIAL_REGAIN_STATE.dailyUsage;
    const realTodayFocus = sessions
      .filter((s) => s.completedAt && getLocalDateKey(new Date(s.completedAt)) === todayKey)
      .reduce((sum, s) => sum + (Number.isFinite(s.durationMinutes) ? s.durationMinutes : 0), 0);

    return {
      ...INITIAL_REGAIN_STATE,
      ...parsed,
      sessions,
      groups,
      scheduleBlocks,
      blockedApps,
      dailyUsage,
      todayFocusMinutes: realTodayFocus,
      settings: {
        ...INITIAL_REGAIN_STATE.settings,
        ...(parsed.settings ?? {}),
        blockProtection: {
          ...INITIAL_REGAIN_STATE.settings.blockProtection,
          ...(parsed.settings?.blockProtection ?? {}),
        },
      },
      timer: {
        ...INITIAL_REGAIN_STATE.timer,
        ...(parsed.timer ?? {}),
        activeGroupId:
          parsed.timer?.activeGroupId && groups.some((g) => g.id === parsed.timer?.activeGroupId)
            ? parsed.timer.activeGroupId
            : null,
        status:
          parsed.timer?.status === 'running' &&
          (parsed.timer?.endAtMs || parsed.timer?.startedAtMs)
            ? 'running'
            : parsed.timer?.status === 'running'
              ? 'paused'
              : (parsed.timer?.status ?? 'idle'),
      },
    };
  } catch {
    return INITIAL_REGAIN_STATE;
  }
}

export function RegainProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<RegainState>(loadState);
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(() => !loadState().settings.onboardingCompleted);
  const [shieldPreview, setShieldPreview] = useState<ShieldPreviewState>({
    open: false,
    appName: 'Instagram',
    reason: 'Reels Feed Blocked — Stay in Focus Mode',
  });

  const nudgeCountRef = useRef(0);
  const lastPersistRef = useRef<string>('');
  const pendingCompletionRef = useRef<{
    playChime: boolean;
    alarmTitle?: string;
    message: string | null;
    type: ToastItem['type'];
    unlockedStamps: string[];
  } | null>(null);
  const [completionSeq, setCompletionSeq] = useState(0);

  // Track active schedule window every 30s so scheduled blockApps windows auto-enable blocking
  const [scheduleTick, setScheduleTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setScheduleTick((t) => t + 1), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const hasActiveScheduleBlock = useMemo(() => {
    const now = new Date();
    const dow = now.getDay();
    const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return state.scheduleBlocks.some(
      (b) =>
        b.enabled &&
        b.blockApps &&
        b.days.includes(dow) &&
        b.startTime <= hhmm &&
        hhmm < b.endTime,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.scheduleBlocks, scheduleTick]);

  // Persist sanitized state without base64 icons and without writing on every 1s timer tick
  const persistSignature = useMemo(() => {
    const sanitized = sanitizeStateForStorage(state);
    return JSON.stringify({
      ...sanitized,
      timer: {
        ...sanitized.timer,
        secondsLeft: sanitized.timer.status === 'running' ? 0 : sanitized.timer.secondsLeft,
        elapsedSeconds: sanitized.timer.status === 'running' ? 0 : sanitized.timer.elapsedSeconds,
      },
    });
  }, [state]);

  useEffect(() => {
    if (persistSignature === lastPersistRef.current) return;
    lastPersistRef.current = persistSignature;
    const handle = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitizeStateForStorage(state)));
      } catch {
        // Ignore storage quota errors
      }
    }, 250);
    return () => window.clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [persistSignature]);

  // Apply color mode to document root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', state.settings.colorMode);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', state.settings.colorMode === 'dark' ? '#0B0F14' : '#F4F7FA');
    }
  }, [state.settings.colorMode]);

  // Sync Web Audio API ambient sound with timer running state
  useEffect(() => {
    if (state.timer.status === 'running' && state.settings.ambientSound !== 'none') {
      audioEngine.play(state.settings.ambientSound, state.settings.soundVolume);
    } else if (state.timer.status !== 'running') {
      audioEngine.stop();
    }
  }, [state.timer.status, state.settings.ambientSound, state.settings.soundVolume]);

  // Track latest secondsLeft without triggering native blocker sync every 1-second tick
  const secondsLeftRef = useRef(state.timer.secondsLeft);
  secondsLeftRef.current = state.timer.secondsLeft;

  // Serialize only rule-relevant fields so usage stat refreshes don't re-sync unnecessarily
  const appsRuleSignature = useMemo(
    () =>
      JSON.stringify(
        state.blockedApps.map((app) => {
          const blockFeedOnly = app.supportsFeedBlock && app.blockReelsOrShorts;
          return {
            id: app.id,
            name: app.name,
            packageName: resolveAppPackageName(app),
            enabled: app.isBlockedNow || app.limitMinutes > 0 || blockFeedOnly,
            blockedNow: app.isBlockedNow,
            dailyLimitMinutes: app.limitMinutes,
            blockFeedOnly,
            feedLabel: app.feedBlockLabel ?? 'Feed',
            category: app.category,
          };
        }),
      ),
    [state.blockedApps],
  );

  // Sync blocker config to native Android AccessibilityService whenever rules/timer state transition
  useEffect(() => {
    const apps = state.blockedApps.map((app) => {
      const blockFeedOnly = app.supportsFeedBlock && app.blockReelsOrShorts;
      return {
        id: app.id,
        name: app.name,
        packageName: resolveAppPackageName(app),
        enabled: app.isBlockedNow || app.limitMinutes > 0 || blockFeedOnly,
        blockedNow: app.isBlockedNow,
        dailyLimitMinutes: app.limitMinutes,
        blockFeedOnly,
        feedLabel: app.feedBlockLabel ?? 'Feed',
        category: app.category,
      };
    });

    const isBreakPhase =
      state.timer.mode === 'pomodoro' && state.timer.phase !== 'focus';
    const focusTimerActive =
      !isBreakPhase && (state.timer.status === 'running' || hasActiveScheduleBlock);
    const focusEndsAtMs =
      !isBreakPhase && state.timer.status === 'running' && state.timer.mode !== 'stopwatch'
        ? (state.timer.endAtMs ?? Date.now() + secondsLeftRef.current * 1000)
        : 0;
    const masterEnabled = focusTimerActive;

    void syncBlockerConfig({
      masterEnabled,
      strictMode: state.timer.strictMode,
      focusTimerActive,
      focusEndsAtMs,
      adultFilterEnabled: state.settings.blockProtection.adultSiteFilter,
      apps,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    appsRuleSignature,
    hasActiveScheduleBlock,
    state.timer.status,
    state.timer.mode,
    state.timer.phase,
    state.timer.strictMode,
    state.timer.endAtMs,
    state.timer.customTimerMinutes,
    state.settings.blockProtection,
  ]);

  // Sync live focus metrics to native Android home-screen widget
  useEffect(() => {
    const activeSubject = state.subjects.find((s) => s.id === state.timer.subjectId);
    const activeLabel =
      state.timer.status === 'running'
        ? activeSubject?.name ?? 'Focusing'
        : state.todayFocusMinutes > 0
          ? `${state.todayFocusMinutes}m focused`
          : 'Ready';

    void syncWidgetState({
      todayFocusMinutes: state.todayFocusMinutes,
      dailyGoalMinutes: state.settings.dailyGoalMinutes,
      streakDays: state.streakDays,
      isTimerRunning: state.timer.status === 'running',
      activeLabel,
    });
  }, [
    state.todayFocusMinutes,
    state.settings.dailyGoalMinutes,
    state.streakDays,
    state.timer.status,
    state.timer.subjectId,
    state.subjects,
  ]);

  // Fetch real Android installed apps and device app usage stats on mount and when returning to foreground
  useEffect(() => {
    if (!isNativeAndroid()) return;

    let cancelled = false;
    const refreshInstalledAppsAndUsage = async () => {
      const installed = await getInstalledApps();
      if (cancelled) return;

      if (installed && installed.length > 0) {
        setState((prev) => {
          const existingByPkg = new Map<string, BlockedApp>();
          for (const app of prev.blockedApps) {
            const pkg = app.packageName || resolveAppPackageName(app);
            if (pkg) {
              existingByPkg.set(pkg.toLowerCase(), app);
            }
          }

          const nextApps: BlockedApp[] = installed
            .filter((info) => !isTikTokApp({ id: info.packageName, packageName: info.packageName }))
            .map((info) => {
              const existing = existingByPkg.get(info.packageName.toLowerCase());
              const id = existing?.id ?? info.packageName;
              const category = existing?.category ?? info.category;
              return {
                id,
                name: info.name,
                packageName: info.packageName,
                iconEmoji: existing?.iconEmoji ?? '📱',
                iconDataUrl: info.iconDataUrl || existing?.iconDataUrl,
                color: existing?.color ?? getAccentColorForApp(category, info.packageName),
                category,
                usedMinutesToday: existing?.usedMinutesToday ?? 0,
                limitMinutes: existing?.limitMinutes ?? 0,
                isBlockedNow: existing?.isBlockedNow ?? false,
                supportsFeedBlock: info.supportsFeedBlock,
                feedBlockLabel: info.feedBlockLabel || existing?.feedBlockLabel,
                blockReelsOrShorts: existing
                  ? existing.blockReelsOrShorts
                  : info.supportsFeedBlock,
              };
            });

          return { ...prev, blockedApps: nextApps };
        });
      }

      const { stats } = await getNativeUsageStats();
      if (cancelled || !stats || Object.keys(stats).length === 0) return;

      setState((prev) => {
        let changed = false;
        const nextApps = prev.blockedApps.map((app) => {
          const pkg = resolveAppPackageName(app);
          const minutes = stats[pkg] ?? stats[app.packageName] ?? stats[app.id];
          if (typeof minutes === 'number' && Number.isFinite(minutes)) {
            const rounded = Math.max(0, Math.round(minutes));
            if (rounded !== app.usedMinutesToday) {
              changed = true;
              return { ...app, usedMinutesToday: rounded };
            }
          }
          return app;
        });

        const liveDistracted = nextApps
          .filter((a) => a.category === 'distracted')
          .reduce((sum, a) => sum + a.usedMinutesToday, 0);
        const liveOther = nextApps
          .filter((a) => a.category === 'other')
          .reduce((sum, a) => sum + a.usedMinutesToday, 0);
        const todayKey = getLocalDateKey();
        const existingToday = prev.dailyUsage.find((p) => p.date === todayKey);
        let nextUsage = prev.dailyUsage;
        if (
          !existingToday ||
          existingToday.distractedMinutes !== liveDistracted ||
          existingToday.otherMinutes !== liveOther
        ) {
          changed = true;
          nextUsage = upsertDailyUsage(prev.dailyUsage, todayKey, (point) => ({
            ...point,
            distractedMinutes: liveDistracted,
            otherMinutes: liveOther,
          }));
        }

        return changed ? { ...prev, blockedApps: nextApps, dailyUsage: nextUsage } : prev;
      });
    };

    void refreshInstalledAppsAndUsage();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshInstalledAppsAndUsage();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const showToast = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const openShieldPreview = useCallback((appName: string, reason = 'Daily limit reached or Strict Mode active') => {
    setShieldPreview({ open: true, appName, reason });
  }, []);

  const closeShieldPreview = useCallback(() => {
    setShieldPreview((prev) => ({ ...prev, open: false }));
  }, []);

  const recordCompletedFocus = useCallback(
    (prev: RegainState, minutesEarned: number): { next: RegainState; unlockedStampTitles: string[] } => {
      const safeMinutes = Math.max(1, Math.round(minutesEarned));
      const todayKey = getLocalDateKey();
      const yesterdayKey = getYesterdayLocalDateKey();
      const nextStreak =
        prev.lastFocusDate === todayKey
          ? Math.max(1, prev.streakDays)
          : prev.lastFocusDate === yesterdayKey
            ? prev.streakDays + 1
            : 1;
      const nextLongest = Math.max(prev.longestStreak, nextStreak);
      const nextTodayFocus = prev.todayFocusMinutes + safeMinutes;

      const newSession = {
        id: `s-${Date.now()}`,
        subjectId: prev.timer.subjectId,
        mode: prev.timer.mode,
        durationMinutes: safeMinutes,
        completedAt: new Date().toISOString(),
        strictMode: prev.timer.strictMode,
      };

      const nextSessions = [newSession, ...prev.sessions];

      // Update today's usage chart entry by local date key (append if rolled over)
      const nextUsage = upsertDailyUsage(prev.dailyUsage, todayKey, (point) => ({
        ...point,
        focusMinutes: point.focusMinutes + safeMinutes,
        productiveMinutes: point.productiveMinutes + safeMinutes,
      }));

      // Unlock eligible Study Stamps
      const hour = new Date().getHours();
      const strictCount = nextSessions.filter((s) => s.strictMode).length;
      const unlockedStampTitles: string[] = [];

      const nextStamps = prev.stamps.map((stamp) => {
        if (stamp.unlocked) return stamp;
        let shouldUnlock = false;
        const distractedToday = prev.blockedApps
          .filter((a) => a.category === 'distracted')
          .reduce((sum, a) => sum + a.usedMinutesToday, 0);
        if (stamp.id === 'st-first' && nextSessions.length >= 1) shouldUnlock = true;
        if (stamp.id === 'st-7day' && nextStreak >= 7) shouldUnlock = true;
        if (stamp.id === 'st-strict' && strictCount >= 3) shouldUnlock = true;
        if (stamp.id === 'st-night' && (hour >= 21 || hour < 4)) shouldUnlock = true;
        if (stamp.id === 'st-zero' && nextSessions.length >= 1 && distractedToday < 60) shouldUnlock = true;
        if (stamp.id === 'st-group' && nextSessions.length >= 10) shouldUnlock = true;
        if (stamp.id === 'st-deep' && nextTodayFocus >= 240) shouldUnlock = true;
        if (shouldUnlock) {
          unlockedStampTitles.push(stamp.title);
          return { ...stamp, unlocked: true, unlockedAt: new Date().toISOString() };
        }
        return stamp;
      });

      return {
        unlockedStampTitles,
        next: {
          ...prev,
          streakDays: nextStreak,
          longestStreak: nextLongest,
          lastFocusDate: todayKey,
          todayFocusMinutes: nextTodayFocus,
          sessions: nextSessions,
          dailyUsage: nextUsage,
          stamps: nextStamps,
        },
      };
    },
    [],
  );

  // Schedule/cancel native Android AlarmManager so break & focus alarms ring when locked or closed
  useEffect(() => {
    if (!isNativeAndroid()) return;
    if (
      state.timer.status === 'running' &&
      state.timer.mode !== 'stopwatch' &&
      typeof state.timer.endAtMs === 'number' &&
      state.timer.endAtMs > Date.now()
    ) {
      const isBreak = state.timer.mode === 'pomodoro' && state.timer.phase !== 'focus';
      const title = isBreak
        ? 'Break Complete — Back to Focus!'
        : state.timer.mode === 'pomodoro'
          ? 'Focus Complete — Break Time!'
          : 'Focus Timer Complete!';
      const body = isBreak
        ? 'Your break is over. Tap to start your next study sprint.'
        : state.timer.mode === 'pomodoro'
          ? 'Awesome work! Step back and enjoy your break.'
          : 'Your deep focus session has ended. Great job!';
      void schedulePhaseAlarm({
        triggerAtMs: state.timer.endAtMs,
        title,
        body,
        phase: state.timer.phase,
        isBreak,
      });
    } else {
      void cancelPhaseAlarm();
    }
  }, [state.timer.status, state.timer.mode, state.timer.phase, state.timer.endAtMs]);

  // Deliver completion alarm, chime, and toasts outside setState updater (safe under React 18 StrictMode)
  useEffect(() => {
    if (completionSeq === 0) return;
    const evt = pendingCompletionRef.current;
    if (!evt) return;
    pendingCompletionRef.current = null;
    if (evt.playChime) {
      if (isNativeAndroid()) {
        void triggerPhaseAlarmNow({
          title: evt.alarmTitle || 'Timer Complete!',
          body: evt.message || 'Swipe right to turn off alarm.',
        });
      } else {
        audioEngine.playCompletionChime();
      }
    }
    if (evt.message) showToast(evt.message, evt.type);
    evt.unlockedStamps.forEach((title) =>
      showToast(`Study Stamp unlocked: ${title}!`, 'success'),
    );
  }, [completionSeq, showToast]);

  // Drift-free wall-clock timer loop (accurate even across sleep, lock screen, or throttling)
  useEffect(() => {
    if (state.timer.status !== 'running') return;

    const reconcileTick = () => {
      setState((prev) => {
        if (prev.timer.status !== 'running') return prev;
        const now = Date.now();

        if (prev.timer.mode === 'stopwatch') {
          const anchor = prev.timer.startedAtMs ?? now - prev.timer.elapsedSeconds * 1000;
          const nextElapsed = Math.max(0, Math.floor((now - anchor) / 1000));
          if (nextElapsed === prev.timer.elapsedSeconds && prev.timer.startedAtMs === anchor) {
            return prev;
          }
          return {
            ...prev,
            timer: {
              ...prev.timer,
              startedAtMs: anchor,
              elapsedSeconds: nextElapsed,
            },
          };
        }

        const deadline = prev.timer.endAtMs ?? now + prev.timer.secondsLeft * 1000;
        const nextLeft = Math.max(0, Math.ceil((deadline - now) / 1000));
        const nextElapsed = Math.max(0, prev.timer.totalPhaseSeconds - nextLeft);

        if (nextLeft > 0) {
          if (
            nextLeft === prev.timer.secondsLeft &&
            nextElapsed === prev.timer.elapsedSeconds &&
            prev.timer.endAtMs === deadline
          ) {
            return prev;
          }
          return {
            ...prev,
            timer: {
              ...prev.timer,
              endAtMs: deadline,
              secondsLeft: nextLeft,
              elapsedSeconds: nextElapsed,
            },
          };
        }

        // Phase / Timer completed! Queue side effects for the dedicated effect.
        if (prev.timer.mode === 'timer') {
          const earned = Math.max(1, Math.round(prev.timer.totalPhaseSeconds / 60));
          const { next, unlockedStampTitles } = recordCompletedFocus(prev, earned);
          pendingCompletionRef.current = {
            playChime: true,
            alarmTitle: 'Focus Timer Complete!',
            message: `Deep focus complete! +${earned}m logged.`,
            type: 'success',
            unlockedStamps: unlockedStampTitles,
          };
          setCompletionSeq((s) => s + 1);
          return {
            ...next,
            timer: {
              ...next.timer,
              status: 'idle',
              secondsLeft: next.timer.customTimerMinutes * 60,
              totalPhaseSeconds: next.timer.customTimerMinutes * 60,
              elapsedSeconds: 0,
              endAtMs: null,
              startedAtMs: null,
            },
          };
        }

        // Pomodoro phase transition
        if (prev.timer.phase === 'focus') {
          const earned = prev.settings.pomodoroFocusMinutes;
          const { next, unlockedStampTitles } = recordCompletedFocus(prev, earned);
          const nextCycles = prev.timer.completedCycles + 1;
          const isLongBreak = nextCycles % prev.settings.pomodoroCyclesBeforeLongBreak === 0;
          const nextPhase: PomodoroPhase = isLongBreak ? 'longBreak' : 'shortBreak';
          const breakMinutes = isLongBreak
            ? prev.settings.pomodoroLongBreakMinutes
            : prev.settings.pomodoroShortBreakMinutes;
          const breakSeconds = breakMinutes * 60;

          pendingCompletionRef.current = {
            playChime: true,
            alarmTitle: 'Focus Complete — Break Time!',
            message: isLongBreak
              ? `Cycle ${nextCycles} done! Enjoy a ${breakMinutes}m long break.`
              : `Focus complete (+${earned}m)! Time for a ${breakMinutes}m break.`,
            type: 'success',
            unlockedStamps: unlockedStampTitles,
          };
          setCompletionSeq((s) => s + 1);

          return {
            ...next,
            timer: {
              ...next.timer,
              phase: nextPhase,
              completedCycles: nextCycles,
              status: prev.settings.autoStartBreaks ? 'running' : 'idle',
              secondsLeft: breakSeconds,
              totalPhaseSeconds: breakSeconds,
              elapsedSeconds: 0,
              endAtMs: prev.settings.autoStartBreaks ? now + breakSeconds * 1000 : null,
              startedAtMs: null,
            },
          };
        }

        // Break finished -> back to focus
        const focusSeconds = prev.settings.pomodoroFocusMinutes * 60;
        pendingCompletionRef.current = {
          playChime: true,
          alarmTitle: 'Break Complete — Back to Focus!',
          message: 'Break complete! Ready for your next focus sprint.',
          type: 'info',
          unlockedStamps: [],
        };
        setCompletionSeq((s) => s + 1);
        return {
          ...prev,
          timer: {
            ...prev.timer,
            phase: 'focus',
            status: prev.settings.autoStartFocus ? 'running' : 'idle',
            secondsLeft: focusSeconds,
            totalPhaseSeconds: focusSeconds,
            elapsedSeconds: 0,
            endAtMs: prev.settings.autoStartFocus ? now + focusSeconds * 1000 : null,
            startedAtMs: null,
          },
        };
      });
    };

    reconcileTick();
    const intervalId = window.setInterval(reconcileTick, 250);
    const onResume = () => {
      if (document.visibilityState === 'visible') {
        reconcileTick();
      }
    };
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', reconcileTick);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', reconcileTick);
    };
  }, [state.timer.status, recordCompletedFocus]);

  const setTimerMode = useCallback(
    (mode: TimerMode) => {
      setState((prev) => {
        if (prev.timer.status === 'running' && prev.timer.strictMode) {
          showToast('Strict Mode is locked — finish the session before switching modes.', 'warning');
          return prev;
        }
        void cancelPhaseAlarm();
        const total =
          mode === 'pomodoro'
            ? prev.settings.pomodoroFocusMinutes * 60
            : mode === 'timer'
              ? prev.timer.customTimerMinutes * 60
              : 0;
        return {
          ...prev,
          timer: {
            ...prev.timer,
            mode,
            phase: 'focus',
            status: 'idle',
            secondsLeft: total,
            totalPhaseSeconds: total,
            elapsedSeconds: 0,
            endAtMs: null,
            startedAtMs: null,
          },
        };
      });
    },
    [showToast],
  );

  const setTimerSubject = useCallback((subjectId: string) => {
    setState((prev) => ({
      ...prev,
      timer: { ...prev.timer, subjectId },
    }));
  }, []);

  const setCustomTimerMinutes = useCallback((minutes: number) => {
    const safe = Math.max(5, Math.min(180, minutes));
    setState((prev) => ({
      ...prev,
      timer: {
        ...prev.timer,
        customTimerMinutes: safe,
        ...(prev.timer.mode === 'timer' && prev.timer.status === 'idle'
          ? { secondsLeft: safe * 60, totalPhaseSeconds: safe * 60, endAtMs: null }
          : {}),
      },
    }));
  }, []);

  const toggleTimerStrictMode = useCallback(() => {
    setState((prev) => {
      if (prev.timer.status === 'running' && prev.timer.strictMode) {
        showToast('Cannot disable Strict Mode while a locked session is active.', 'warning');
        return prev;
      }
      const nextVal = !prev.timer.strictMode;
      showToast(
        nextVal ? 'Strict Mode armed — distracting apps & early exit locked.' : 'Strict Mode turned off.',
        nextVal ? 'warning' : 'info',
      );
      return {
        ...prev,
        timer: { ...prev.timer, strictMode: nextVal },
      };
    });
  }, [showToast]);

  const startTimer = useCallback(() => {
    void stopAlarmSound();
    setState((prev) => {
      const now = Date.now();
      if (prev.timer.mode === 'stopwatch') {
        return {
          ...prev,
          timer: {
            ...prev.timer,
            status: 'running',
            startedAtMs: now - prev.timer.elapsedSeconds * 1000,
            endAtMs: null,
          },
        };
      }
      const safeLeft = Math.max(1, prev.timer.secondsLeft);
      return {
        ...prev,
        timer: {
          ...prev.timer,
          status: 'running',
          secondsLeft: safeLeft,
          endAtMs: now + safeLeft * 1000,
          startedAtMs: null,
        },
      };
    });
  }, []);

  const pauseTimer = useCallback(() => {
    void stopAlarmSound();
    setState((prev) => {
      if (prev.timer.strictMode && prev.timer.status === 'running') {
        showToast('Strict Mode active! Pausing is discouraged — stay locked in.', 'warning');
        return prev;
      }
      const now = Date.now();
      if (prev.timer.mode === 'stopwatch') {
        const elapsed = prev.timer.startedAtMs
          ? Math.max(0, Math.floor((now - prev.timer.startedAtMs) / 1000))
          : prev.timer.elapsedSeconds;
        return {
          ...prev,
          timer: { ...prev.timer, status: 'paused', elapsedSeconds: elapsed, startedAtMs: null },
        };
      }
      const left = prev.timer.endAtMs
        ? Math.max(0, Math.ceil((prev.timer.endAtMs - now) / 1000))
        : prev.timer.secondsLeft;
      return {
        ...prev,
        timer: {
          ...prev.timer,
          status: 'paused',
          secondsLeft: left,
          elapsedSeconds: Math.max(0, prev.timer.totalPhaseSeconds - left),
          endAtMs: null,
        },
      };
    });
  }, [showToast]);

  const resetTimer = useCallback(
    (force = false) => {
      void stopAlarmSound();
      void cancelPhaseAlarm();
      setState((prev) => {
        if (!force && prev.timer.strictMode && prev.timer.status === 'running') {
          showToast('Strict Mode guard: hold or confirm reset to break your lock.', 'error');
          return prev;
        }
        const total =
          prev.timer.mode === 'pomodoro'
            ? (prev.timer.phase === 'focus'
                ? prev.settings.pomodoroFocusMinutes
                : prev.timer.phase === 'shortBreak'
                  ? prev.settings.pomodoroShortBreakMinutes
                  : prev.settings.pomodoroLongBreakMinutes) * 60
            : prev.timer.mode === 'timer'
              ? prev.timer.customTimerMinutes * 60
              : 0;
        return {
          ...prev,
          timer: {
            ...prev.timer,
            status: 'idle',
            secondsLeft: total,
            totalPhaseSeconds: total,
            elapsedSeconds: 0,
            endAtMs: null,
            startedAtMs: null,
          },
        };
      });
    },
    [showToast],
  );

  const completeCurrentSession = useCallback(() => {
    void stopAlarmSound();
    void cancelPhaseAlarm();
    let earned = 0;
    let unlocked: string[] = [];
    setState((prev) => {
      const elapsedMin = Math.floor(prev.timer.elapsedSeconds / 60);
      earned = prev.timer.mode === 'stopwatch'
        ? Math.max(1, elapsedMin)
        : elapsedMin >= 1
          ? elapsedMin
          : Math.max(1, Math.round(prev.timer.totalPhaseSeconds / 60));

      const { next, unlockedStampTitles } = recordCompletedFocus(prev, earned);
      unlocked = unlockedStampTitles;
      const total =
        next.timer.mode === 'pomodoro'
          ? next.settings.pomodoroFocusMinutes * 60
          : next.timer.mode === 'timer'
            ? next.timer.customTimerMinutes * 60
            : 0;
      return {
        ...next,
        timer: {
          ...next.timer,
          phase: 'focus',
          status: 'idle',
          secondsLeft: total,
          totalPhaseSeconds: total,
          elapsedSeconds: 0,
          endAtMs: null,
          startedAtMs: null,
        },
      };
    });
    audioEngine.playCompletionChime();
    showToast(`Session saved! +${earned}m added to your focus streak.`, 'success');
    unlocked.forEach((title) => showToast(`Study Stamp unlocked: ${title}!`, 'success'));
  }, [recordCompletedFocus, showToast]);

  const skipPomodoroPhase = useCallback(() => {
    void stopAlarmSound();
    void cancelPhaseAlarm();
    setState((prev) => {
      if (prev.timer.mode !== 'pomodoro') return prev;
      const nextPhase: PomodoroPhase = prev.timer.phase === 'focus' ? 'shortBreak' : 'focus';
      const mins =
        nextPhase === 'focus'
          ? prev.settings.pomodoroFocusMinutes
          : prev.settings.pomodoroShortBreakMinutes;
      return {
        ...prev,
        timer: {
          ...prev.timer,
          phase: nextPhase,
          status: 'idle',
          secondsLeft: mins * 60,
          totalPhaseSeconds: mins * 60,
          elapsedSeconds: 0,
          endAtMs: null,
          startedAtMs: null,
        },
      };
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<RegainSettings>) => {
    setState((prev) => {
      const nextSettings = { ...prev.settings, ...patch };
      const shouldUpdateTimer =
        prev.timer.mode === 'pomodoro' &&
        prev.timer.status === 'idle' &&
        prev.timer.phase === 'focus' &&
        typeof patch.pomodoroFocusMinutes === 'number';
      return {
        ...prev,
        settings: nextSettings,
        timer: shouldUpdateTimer
          ? {
              ...prev.timer,
              secondsLeft: nextSettings.pomodoroFocusMinutes * 60,
              totalPhaseSeconds: nextSettings.pomodoroFocusMinutes * 60,
            }
          : prev.timer,
      };
    });
  }, []);

  const setTimerTheme = useCallback((theme: TimerTheme) => {
    updateSettings({ timerTheme: theme });
    showToast(`Theme changed to ${theme.charAt(0).toUpperCase() + theme.slice(1)}`, 'info');
  }, [updateSettings, showToast]);

  const setAmbientSound = useCallback((sound: AmbientSound) => {
    updateSettings({ ambientSound: sound });
    if (sound === 'none') {
      audioEngine.stop();
      showToast('Focus audio muted', 'info');
    } else {
      audioEngine.play(sound, state.settings.soundVolume);
      showToast(`Playing ${sound} ambience`, 'info');
    }
  }, [updateSettings, showToast, state.settings.soundVolume]);

  const setSoundVolume = useCallback((volume: number) => {
    audioEngine.setVolume(volume);
    updateSettings({ soundVolume: volume });
  }, [updateSettings]);

  const toggleColorMode = useCallback(() => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        colorMode: prev.settings.colorMode === 'dark' ? 'light' : 'dark',
      },
    }));
  }, []);

  const completeOnboarding = useCallback(
    (data: { userName: string; examGoal: string; targetYear: number; dailyGoalMinutes: number }) => {
      setState((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...data,
          onboardingCompleted: true,
        },
      }));
      setOnboardingOpen(false);
      showToast(`Welcome, ${data.userName}! Rega is ready to help you crush ${data.examGoal} ${data.targetYear}.`, 'success');
    },
    [showToast],
  );

  // Blocker actions
  const updateAppLimit = useCallback((appId: string, limitMinutes: number) => {
    setState((prev) => ({
      ...prev,
      blockedApps: prev.blockedApps.map((app) =>
        app.id === appId ? { ...app, limitMinutes: Math.max(0, limitMinutes) } : app,
      ),
    }));
  }, []);

  const blockedAppsRef = useRef(state.blockedApps);
  blockedAppsRef.current = state.blockedApps;

  const toggleAppBlocked = useCallback(
    (appId: string) => {
      const target = blockedAppsRef.current.find((a) => a.id === appId);
      const nextBlocked = target ? !target.isBlockedNow : false;
      setState((prev) => ({
        ...prev,
        blockedApps: prev.blockedApps.map((app) =>
          app.id === appId ? { ...app, isBlockedNow: !app.isBlockedNow } : app,
        ),
      }));
      if (target) {
        showToast(
          nextBlocked ? `${target.name} is now blocked immediately` : `${target.name} unblocked`,
          nextBlocked ? 'success' : 'info',
        );
      }
    },
    [showToast],
  );

  const setAllAppsBlocked = useCallback(
    (blocked: boolean, filter: 'all' | 'distracted' = 'all') => {
      let changedCount = 0;
      setState((prev) => {
        const nextApps = prev.blockedApps.map((app) => {
          const matches = filter === 'all' || app.category === 'distracted';
          if (!matches || app.isBlockedNow === blocked) return app;
          changedCount += 1;
          return { ...app, isBlockedNow: blocked };
        });
        return { ...prev, blockedApps: nextApps };
      });
      if (changedCount > 0) {
        showToast(
          blocked
            ? filter === 'distracted'
              ? `Blocked ${changedCount} distracting apps during focus`
              : `Blocked all ${changedCount} installed apps during focus`
            : `Unblocked ${changedCount} apps`,
          blocked ? 'success' : 'info',
        );
      }
    },
    [showToast],
  );

  const toggleAppFeedBlock = useCallback(
    (appId: string) => {
      setState((prev) => {
        const nextApps = prev.blockedApps.map((app) =>
          app.id === appId ? { ...app, blockReelsOrShorts: !app.blockReelsOrShorts } : app,
        );
        const feedBlockedCount = nextApps.filter((a) => a.supportsFeedBlock && a.blockReelsOrShorts).length;
        const nextStamps = prev.stamps.map((s) =>
          s.id === 'st-reel' && !s.unlocked && feedBlockedCount >= 3
            ? { ...s, unlocked: true, unlockedAt: new Date().toISOString() }
            : s,
        );
        return { ...prev, blockedApps: nextApps, stamps: nextStamps };
      });
      showToast('Feed blocker rule updated', 'success');
    },
    [showToast],
  );

  const toggleBlockProtection = useCallback((key: keyof BlockProtectionSettings) => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        blockProtection: {
          ...prev.settings.blockProtection,
          [key]: !prev.settings.blockProtection[key],
        },
      },
    }));
  }, []);

  const toggleWebsiteRule = useCallback((ruleId: string) => {
    setState((prev) => ({
      ...prev,
      websiteRules: prev.websiteRules.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r)),
    }));
  }, []);

  const addWebsiteRule = useCallback(
    (rule: Omit<WebsiteRule, 'id'>) => {
      setState((prev) => ({
        ...prev,
        websiteRules: [{ ...rule, id: `w-${Date.now()}` }, ...prev.websiteRules],
      }));
      showToast(`Added ${rule.domain} to ${rule.type === 'block' ? 'Blocklist' : 'Allowlist'}`, 'success');
    },
    [showToast],
  );

  const removeWebsiteRule = useCallback((ruleId: string) => {
    setState((prev) => ({
      ...prev,
      websiteRules: prev.websiteRules.filter((r) => r.id !== ruleId),
    }));
  }, []);

  const toggleYouTubeChannel = useCallback((channelId: string) => {
    setState((prev) => ({
      ...prev,
      youtubeChannels: prev.youtubeChannels.map((ch) =>
        ch.id === channelId ? { ...ch, allowed: !ch.allowed } : ch,
      ),
    }));
  }, []);

  const addYouTubeChannel = useCallback(
    (name: string, handle: string, subject: string) => {
      const cleanHandle = handle.startsWith('@') ? handle : `@${handle.replace(/\s+/g, '')}`;
      setState((prev) => ({
        ...prev,
        youtubeChannels: [
          {
            id: `ch-${Date.now()}`,
            name,
            handle: cleanHandle,
            subject,
            subscribers: 'Verified',
            avatarEmoji: '📺',
            color: '#22C55E',
            allowed: true,
          },
          ...prev.youtubeChannels,
        ],
      }));
      showToast(`Added ${name} to Study Mode allowlist`, 'success');
    },
    [showToast],
  );

  // Groups actions
  const toggleJoinGroup = useCallback(
    (groupId: string) => {
      let message = '';
      setState((prev) => ({
        ...prev,
        groups: prev.groups.map((g) => {
          if (g.id !== groupId) return g;
          const nextJoined = !g.joined;
          message = nextJoined ? `Joined ${g.name}!` : `Left ${g.name}.`;
          return {
            ...g,
            joined: nextJoined,
            membersCount: g.membersCount + (nextJoined ? 1 : -1),
          };
        }),
      }));
      if (message) showToast(message, 'success');
    },
    [showToast],
  );

  const nudgeBuddy = useCallback(
    (groupId: string, buddyId: string) => {
      nudgeCountRef.current += 1;
      let buddyName = 'buddy';
      setState((prev) => {
        const nextGroups = prev.groups.map((g) =>
          g.id !== groupId
            ? g
            : {
                ...g,
                buddies: g.buddies.map((b) => {
                  if (b.id !== buddyId) return b;
                  buddyName = b.name.split(' ')[0];
                  return { ...b, lastNudgedAt: new Date().toISOString() };
                }),
              },
        );
        const nextStamps = prev.stamps.map((s) =>
          s.id === 'st-group' && !s.unlocked && nudgeCountRef.current >= 5
            ? { ...s, unlocked: true, unlockedAt: new Date().toISOString() }
            : s,
        );
        return { ...prev, groups: nextGroups, stamps: nextStamps };
      });
      showToast(`Nudged ${buddyName} to jump back into focus!`, 'warning');
    },
    [showToast],
  );

  const reactToBuddy = useCallback(
    (groupId: string, buddyId: string) => {
      nudgeCountRef.current += 1;
      setState((prev) => ({
        ...prev,
        groups: prev.groups.map((g) =>
          g.id !== groupId
            ? g
            : {
                ...g,
                buddies: g.buddies.map((b) =>
                  b.id === buddyId ? { ...b, reactions: b.reactions + 1 } : b,
                ),
              },
        ),
      }));
      showToast('Sent focus cheer 🔥', 'success');
    },
    [showToast],
  );

  const setActiveFocusGroup = useCallback((groupId: string | null) => {
    setState((prev) => ({
      ...prev,
      timer: { ...prev.timer, activeGroupId: groupId },
    }));
  }, []);

  // Schedule CRUD
  const addScheduleBlock = useCallback(
    (block: Omit<ScheduleBlock, 'id'>) => {
      setState((prev) => ({
        ...prev,
        scheduleBlocks: [...prev.scheduleBlocks, { ...block, id: `sch-${Date.now()}` }],
      }));
      showToast(`Scheduled "${block.title}"`, 'success');
    },
    [showToast],
  );

  const updateScheduleBlock = useCallback((id: string, patch: Partial<ScheduleBlock>) => {
    setState((prev) => ({
      ...prev,
      scheduleBlocks: prev.scheduleBlocks.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  }, []);

  const deleteScheduleBlock = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        scheduleBlocks: prev.scheduleBlocks.filter((b) => b.id !== id),
      }));
      showToast('Schedule block removed', 'info');
    },
    [showToast],
  );

  const toggleScheduleBlock = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      scheduleBlocks: prev.scheduleBlocks.map((b) => (b.id === id ? { ...b, enabled: !b.enabled } : b)),
    }));
  }, []);

  const resetAllData = useCallback(() => {
    audioEngine.stop();
    localStorage.removeItem(STORAGE_KEY);
    setState(INITIAL_REGAIN_STATE);
    showToast('App data reset to default', 'info');
  }, [showToast]);

  const value = useMemo<RegainContextValue>(
    () => ({
      state,
      activeTab,
      setActiveTab,
      toasts,
      showToast,
      dismissToast,
      scheduleOpen,
      setScheduleOpen,
      settingsOpen,
      setSettingsOpen,
      onboardingOpen,
      setOnboardingOpen,
      shieldPreview,
      openShieldPreview,
      closeShieldPreview,
      setTimerMode,
      setTimerSubject,
      setCustomTimerMinutes,
      toggleTimerStrictMode,
      startTimer,
      pauseTimer,
      resetTimer,
      completeCurrentSession,
      skipPomodoroPhase,
      updateSettings,
      setTimerTheme,
      setAmbientSound,
      setSoundVolume,
      toggleColorMode,
      completeOnboarding,
      updateAppLimit,
      toggleAppBlocked,
      setAllAppsBlocked,
      toggleAppFeedBlock,
      toggleBlockProtection,
      toggleWebsiteRule,
      addWebsiteRule,
      removeWebsiteRule,
      toggleYouTubeChannel,
      addYouTubeChannel,
      toggleJoinGroup,
      nudgeBuddy,
      reactToBuddy,
      setActiveFocusGroup,
      addScheduleBlock,
      updateScheduleBlock,
      deleteScheduleBlock,
      toggleScheduleBlock,
      resetAllData,
    }),
    [
      state,
      activeTab,
      toasts,
      showToast,
      dismissToast,
      scheduleOpen,
      settingsOpen,
      onboardingOpen,
      shieldPreview,
      openShieldPreview,
      closeShieldPreview,
      setTimerMode,
      setTimerSubject,
      setCustomTimerMinutes,
      toggleTimerStrictMode,
      startTimer,
      pauseTimer,
      resetTimer,
      completeCurrentSession,
      skipPomodoroPhase,
      updateSettings,
      setTimerTheme,
      setAmbientSound,
      setSoundVolume,
      toggleColorMode,
      completeOnboarding,
      updateAppLimit,
      toggleAppBlocked,
      setAllAppsBlocked,
      toggleAppFeedBlock,
      toggleBlockProtection,
      toggleWebsiteRule,
      addWebsiteRule,
      removeWebsiteRule,
      toggleYouTubeChannel,
      addYouTubeChannel,
      toggleJoinGroup,
      nudgeBuddy,
      reactToBuddy,
      setActiveFocusGroup,
      addScheduleBlock,
      updateScheduleBlock,
      deleteScheduleBlock,
      toggleScheduleBlock,
      resetAllData,
    ],
  );

  return <RegainContext.Provider value={value}>{children}</RegainContext.Provider>;
}

export function useRegain(): RegainContextValue {
  const ctx = useContext(RegainContext);
  if (!ctx) {
    throw new Error('useRegain must be used within a RegainProvider');
  }
  return ctx;
}
