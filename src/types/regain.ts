export type TabId = 'home' | 'focus' | 'block' | 'ai' | 'stats';

export type TimerMode = 'pomodoro' | 'timer' | 'stopwatch';

export type PomodoroPhase = 'focus' | 'shortBreak' | 'longBreak';

export type TimerTheme = 'aurora' | 'space' | 'rain' | 'minimal';

export type AmbientSound = 'none' | 'lofi' | 'rain' | 'whitenoise' | 'space' | 'binaural';

export type RegaMood = 'happy' | 'focus' | 'strict' | 'celebrate' | 'guard' | 'sleep';

export type AppCategory = 'distracted' | 'productive' | 'other';

export interface SubjectTag {
  id: string;
  name: string;
  color: string;
  targetMinutes?: number;
}

export interface FocusSession {
  id: string;
  subjectId: string;
  mode: TimerMode;
  durationMinutes: number;
  completedAt: string; // ISO string
  strictMode: boolean;
  notes?: string;
}

export interface BlockedApp {
  id: string;
  name: string;
  packageName: string;
  iconEmoji: string;
  iconDataUrl?: string;
  color: string;
  category: AppCategory;
  usedMinutesToday: number;
  limitMinutes: number; // 0 = unlimited / no cap
  isBlockedNow: boolean;
  supportsFeedBlock: boolean;
  feedBlockLabel?: string; // e.g., "Reels", "Shorts", "Spotlight"
  blockReelsOrShorts: boolean;
}

export interface WebsiteRule {
  id: string;
  domain: string;
  label: string;
  type: 'block' | 'allow';
  category: 'social' | 'news' | 'adult' | 'gaming' | 'study';
  enabled: boolean;
}

export interface YouTubeChannel {
  id: string;
  name: string;
  handle: string;
  subject: string;
  subscribers: string;
  avatarEmoji: string;
  color: string;
  allowed: boolean;
}

export interface YouTubeVideo {
  id: string;
  youtubeId?: string;
  channelId: string;
  title: string;
  duration: string;
  views: string;
  subject: string;
  thumbnailColor: string;
  progressPercent?: number;
}

export interface StudyBuddy {
  id: string;
  name: string;
  avatarEmoji: string;
  exam: string;
  status: 'focusing' | 'break' | 'idle';
  focusMinutesToday: number;
  streakDays: number;
  currentSubject?: string;
  lastNudgedAt?: string;
  reactions: number;
}

export interface FocusGroup {
  id: string;
  name: string;
  exam: string;
  description: string;
  membersCount: number;
  liveFocusingCount: number;
  totalHoursToday: number;
  color: string;
  badge: string;
  joined: boolean;
  buddies: StudyBuddy[];
}

export interface ScheduleBlock {
  id: string;
  title: string;
  subjectId: string;
  startTime: string; // "06:30"
  endTime: string;   // "08:30"
  days: number[];    // 0 = Sun ... 6 = Sat
  strictMode: boolean;
  alarmEnabled: boolean;
  blockApps: boolean;
  enabled: boolean;
}

export interface StudyStamp {
  id: string;
  title: string;
  description: string;
  icon: string;
  color: string;
  unlocked: boolean;
  unlockedAt?: string;
  requirement: string;
}

export interface DailyUsagePoint {
  day: string;
  date: string;
  distractedMinutes: number;
  productiveMinutes: number;
  otherMinutes: number;
  focusMinutes: number;
}

export interface BlockProtectionSettings {
  preventUninstall: boolean;
  blockFloatingWindows: boolean;
  blockSplitScreen: boolean;
  focusGuardOverlay: boolean;
  adultSiteFilter: boolean;
  studyBrowserMode: boolean;
  youtubeStudyMode: boolean;
}

export interface RegainSettings {
  userName: string;
  examGoal: string;
  targetYear: number;
  dailyGoalMinutes: number;
  colorMode: 'dark' | 'light';
  timerTheme: TimerTheme;
  ambientSound: AmbientSound;
  soundVolume: number; // 0..1
  pomodoroFocusMinutes: number;
  pomodoroShortBreakMinutes: number;
  pomodoroLongBreakMinutes: number;
  pomodoroCyclesBeforeLongBreak: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  strictModeDefault: boolean;
  eveningStreakReminder: boolean;
  isPro: boolean;
  onboardingCompleted: boolean;
  blockProtection: BlockProtectionSettings;
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'warning' | 'error' | 'info';
}

export interface ActiveTimerState {
  mode: TimerMode;
  phase: PomodoroPhase;
  status: 'idle' | 'running' | 'paused';
  secondsLeft: number;       // For pomodoro / timer
  totalPhaseSeconds: number; // For progress ring calculation
  elapsedSeconds: number;    // For stopwatch & total focused
  completedCycles: number;
  subjectId: string;
  strictMode: boolean;
  customTimerMinutes: number;
  activeGroupId: string | null;
  endAtMs?: number | null;     // Wall-clock deadline for countdown modes (prevents drift)
  startedAtMs?: number | null; // Wall-clock anchor for stopwatch mode (prevents drift)
}

export interface RegainState {
  streakDays: number;
  longestStreak: number;
  lastFocusDate: string | null;
  todayFocusMinutes: number;
  subjects: SubjectTag[];
  sessions: FocusSession[];
  blockedApps: BlockedApp[];
  websiteRules: WebsiteRule[];
  youtubeChannels: YouTubeChannel[];
  youtubeVideos: YouTubeVideo[];
  groups: FocusGroup[];
  scheduleBlocks: ScheduleBlock[];
  stamps: StudyStamp[];
  dailyUsage: DailyUsagePoint[];
  settings: RegainSettings;
  timer: ActiveTimerState;
}
