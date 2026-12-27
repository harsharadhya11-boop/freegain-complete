import { Capacitor, registerPlugin } from '@capacitor/core';

export type PermissionId =
  | 'usage'
  | 'overlay'
  | 'accessibility'
  | 'notifications'
  | 'battery';

export type PermissionStateMap = Record<PermissionId, boolean>;

export interface PermissionMeta {
  id: PermissionId;
  title: string;
  androidLabel: string;
  whyNeeded: string;
  privacyNote: string;
  steps: string[];
  accent: string;
  softBg: string;
}

export const APP_PACKAGE_MAP: Record<string, string> = {
  instagram: 'com.instagram.android',
  youtube: 'com.google.android.youtube',
  snapchat: 'com.snapchat.android',
  reddit: 'com.reddit.frontpage',
  x: 'com.twitter.android',
  twitter: 'com.twitter.android',
  'x-twitter': 'com.twitter.android',
  'x / twitter': 'com.twitter.android',
  facebook: 'com.facebook.katana',
  netflix: 'com.netflix.mediaclient',
};

export interface InstalledAppInfo {
  packageName: string;
  name: string;
  iconDataUrl: string;
  category: 'distracted' | 'productive' | 'other';
  supportsFeedBlock: boolean;
  feedBlockLabel: string;
}

export interface BlockerAppSyncItem {
  id: string;
  name: string;
  packageName: string;
  enabled: boolean;
  blockedNow?: boolean;
  dailyLimitMinutes: number;
  blockFeedOnly: boolean;
  feedLabel: string;
  category?: string;
}

export interface SyncBlockerConfigOpts {
  masterEnabled: boolean;
  strictMode: boolean;
  focusTimerActive: boolean;
  focusEndsAtMs: number;
  adultFilterEnabled?: boolean;
  apps: BlockerAppSyncItem[];
}

export interface BlockerStatus {
  accessibilityActive: boolean;
  serviceConnected?: boolean;
  overlayGranted: boolean;
  usageGranted: boolean;
  blockedCount: number;
  syncedAppsCount: number;
  focusTimerActive: boolean;
}

export interface TestNativeShieldOpts {
  appName: string;
  pkg: string;
  reason: string;
  isFeedOnly: boolean;
}

export interface SyncWidgetStateOpts {
  todayFocusMinutes: number;
  dailyGoalMinutes: number;
  streakDays: number;
  isTimerRunning: boolean;
  activeLabel: string;
  aiKeysCount?: number;
  aiTokensToday?: number;
}

export interface RegainPermissionsNative {
  checkPermissions(): Promise<PermissionStateMap>;
  openPermissionSetting(opts: { permission: PermissionId }): Promise<{ opened: boolean }>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  syncBlockerConfig(opts: SyncBlockerConfigOpts): Promise<{ synced: boolean; count: number }>;
  getBlockerStatus(): Promise<BlockerStatus>;
  getNativeUsageStats(): Promise<{ stats: Record<string, number> }>;
  getInstalledApps(): Promise<{ apps: InstalledAppInfo[] }>;
  grantTemporaryUnlock(opts: { packageName: string; minutes: number }): Promise<{ unlocked: boolean }>;
  testNativeShield(opts: TestNativeShieldOpts): Promise<{ launched: boolean }>;
  syncWidgetState(opts: SyncWidgetStateOpts): Promise<{ updated: boolean }>;
  requestPinWidget(): Promise<{ supported: boolean; requested: boolean }>;
  setScreenOrientation(opts: { mode: 'landscape' | 'portrait' | 'auto' }): Promise<{ applied: boolean }>;
  schedulePhaseAlarm(opts: SchedulePhaseAlarmOpts): Promise<{ scheduled: boolean }>;
  cancelPhaseAlarm(): Promise<{ cancelled: boolean }>;
  stopAlarmSound(): Promise<{ stopped: boolean }>;
  triggerPhaseAlarmNow(opts: { title: string; body: string }): Promise<{ triggered: boolean }>;
  saveAndOpenPdf(opts: { filename: string; base64Data: string }): Promise<{ saved: boolean; opened: boolean; location: string; filename: string }>;
  getNotificationBlockerStatus(): Promise<NotificationBlockerStatus>;
  setNotificationBlockerEnabled(opts: { enabled: boolean }): Promise<{ enabled: boolean }>;
  openNotificationListenerSettings(): Promise<{ opened: boolean }>;
  getAlarmRingtone(): Promise<{ uri: string; name: string }>;
  pickAlarmRingtone(): Promise<{ cancelled?: boolean; uri: string; name: string }>;
  clearAlarmRingtone(): Promise<{ uri: string; name: string }>;
  syncShieldQuotes(opts: { quotesByCategory: Record<string, string[]> }): Promise<{ synced: boolean }>;
  saveSecureApiKeys(opts: { apiKeys: Record<string, string> }): Promise<{ saved: boolean }>;
  loadSecureApiKeys(): Promise<{ apiKeys: Record<string, string> }>;
}

const RegainPermissions = registerPlugin<RegainPermissionsNative>('RegainPermissions');

const SIM_STORAGE_KEY = 'regain_permissions_sim_v1';
const PERMISSIONS_CHANGED_EVENT = 'regain:permissions-changed';

export const ALL_PERMISSION_IDS: PermissionId[] = [
  'usage',
  'overlay',
  'accessibility',
  'notifications',
  'battery',
];

export const EMPTY_PERMISSIONS: PermissionStateMap = {
  usage: false,
  overlay: false,
  accessibility: false,
  notifications: false,
  battery: false,
};

export const PERMISSION_META: PermissionMeta[] = [
  {
    id: 'usage',
    title: 'Usage Access',
    androidLabel: 'PACKAGE_USAGE_STATS',
    whyNeeded: 'Tracks daily app screen time and enforces your app limits accurately.',
    privacyNote: 'On-device only',
    steps: [
      'Tap Open Settings to launch Usage Access.',
      'Find and select Freegain in the app list.',
      'Toggle "Permit usage access" ON and return here.',
    ],
    accent: 'var(--primary)',
    softBg: 'var(--primary-soft)',
  },
  {
    id: 'overlay',
    title: 'Display Over Other Apps',
    androidLabel: 'SYSTEM_ALERT_WINDOW',
    whyNeeded: 'Shows the Rega Focus Shield overlay the moment a limit is reached.',
    privacyNote: 'On-device only',
    steps: [
      'Tap Open Settings to open Draw Over Other Apps.',
      'Scroll to Freegain in the installed apps list.',
      'Switch "Allow display over other apps" ON.',
    ],
    accent: 'var(--indigo)',
    softBg: 'var(--indigo-soft)',
  },
  {
    id: 'accessibility',
    title: 'Accessibility Service',
    androidLabel: 'BIND_ACCESSIBILITY_SERVICE',
    whyNeeded: 'Detects Reels, Shorts & Spotlight feeds so DMs and search stay open.',
    privacyNote: 'On-device only · No text reading',
    steps: [
      'Tap Open Settings to go to Accessibility.',
      'Open "Installed apps" or "Downloaded services".',
      'Select Freegain Feed Guard and toggle it ON.',
      'Confirm the prompt to enable feed-only blocking.',
    ],
    accent: 'var(--teal)',
    softBg: 'var(--teal-soft)',
  },
  {
    id: 'notifications',
    title: 'Notifications',
    androidLabel: 'POST_NOTIFICATIONS',
    whyNeeded: 'Sends gentle break chimes, schedule reminders, and streak alerts.',
    privacyNote: 'On-device only',
    steps: [
      'Tap Grant to accept the system notification prompt.',
      'If dismissed previously, open App Info → Notifications.',
      'Enable "Allow notifications" for Freegain.',
    ],
    accent: 'var(--amber)',
    softBg: 'var(--amber-soft)',
  },
  {
    id: 'battery',
    title: 'Battery Unrestricted',
    androidLabel: 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS',
    whyNeeded: 'Keeps focus timers and app blocks reliable in the background.',
    privacyNote: 'On-device only · Minimal draw',
    steps: [
      'Tap Open Settings to open Battery Optimization.',
      'Choose "Allow" or set Freegain to "Unrestricted".',
      'On Xiaomi/Oppo/Realme, also enable Autostart if shown.',
    ],
    accent: 'var(--primary-strong)',
    softBg: 'var(--primary-soft)',
  },
];

let memoryCache: PermissionStateMap | null = null;

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

function normalizeMap(raw?: Partial<PermissionStateMap> | null): PermissionStateMap {
  return {
    usage: Boolean(raw?.usage),
    overlay: Boolean(raw?.overlay),
    accessibility: Boolean(raw?.accessibility),
    notifications: Boolean(raw?.notifications),
    battery: Boolean(raw?.battery),
  };
}

function readSimStore(): PermissionStateMap {
  try {
    const raw = window.localStorage.getItem(SIM_STORAGE_KEY);
    if (!raw) {
      // Seed realistic web-preview defaults so the setup nudge is visible (3/5)
      const initial: PermissionStateMap = {
        usage: true,
        overlay: true,
        accessibility: false,
        notifications: true,
        battery: false,
      };
      window.localStorage.setItem(SIM_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<PermissionStateMap>;
    return normalizeMap(parsed);
  } catch {
    return { ...EMPTY_PERMISSIONS };
  }
}

function writeSimStore(map: PermissionStateMap): void {
  try {
    window.localStorage.setItem(SIM_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function emitPermissionsChanged(map: PermissionStateMap): void {
  memoryCache = { ...map };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<PermissionStateMap>(PERMISSIONS_CHANGED_EVENT, {
        detail: { ...map },
      }),
    );
  }
}

export function getSavedPermissionsCache(): PermissionStateMap {
  if (memoryCache) return { ...memoryCache };
  if (isNativeAndroid()) {
    return { ...EMPTY_PERMISSIONS };
  }
  const sim = readSimStore();
  memoryCache = { ...sim };
  return { ...sim };
}

export function countGranted(map: PermissionStateMap): number {
  return ALL_PERMISSION_IDS.reduce((acc, id) => acc + (map[id] ? 1 : 0), 0);
}

export async function checkAllPermissions(): Promise<PermissionStateMap> {
  if (isNativeAndroid()) {
    try {
      const result = await RegainPermissions.checkPermissions();
      const normalized = normalizeMap(result);
      emitPermissionsChanged(normalized);
      return normalized;
    } catch {
      const fallback = memoryCache ? { ...memoryCache } : { ...EMPTY_PERMISSIONS };
      return fallback;
    }
  }

  const sim = readSimStore();
  emitPermissionsChanged(sim);
  return sim;
}

export async function openOrGrantPermission(id: PermissionId): Promise<PermissionStateMap> {
  if (isNativeAndroid()) {
    try {
      if (id === 'notifications') {
        const res = await RegainPermissions.requestNotificationPermission();
        if (!res?.granted) {
          await RegainPermissions.openPermissionSetting({ permission: 'notifications' });
        }
      } else {
        await RegainPermissions.openPermissionSetting({ permission: id });
      }
    } catch {
      try {
        await RegainPermissions.openPermissionSetting({ permission: id });
      } catch {
        // Safely ignore if settings activity cannot be resolved
      }
    }
    return checkAllPermissions();
  }

  // Interactive web preview: toggle so users can test full 5/5 and incomplete flows
  const current = readSimStore();
  const next: PermissionStateMap = {
    ...current,
    [id]: !current[id],
  };
  writeSimStore(next);
  emitPermissionsChanged(next);
  return next;
}

export function onPermissionsChanged(
  cb: (map: PermissionStateMap) => void,
): () => void {
  if (typeof window === 'undefined') return () => {};

  const handleCustom = (event: Event) => {
    const custom = event as CustomEvent<PermissionStateMap>;
    if (custom.detail) {
      cb(normalizeMap(custom.detail));
    } else {
      cb(getSavedPermissionsCache());
    }
  };

  const handleStorage = (event: StorageEvent) => {
    if (event.key === SIM_STORAGE_KEY && !isNativeAndroid()) {
      const next = readSimStore();
      memoryCache = { ...next };
      cb(next);
    }
  };

  window.addEventListener(PERMISSIONS_CHANGED_EVENT, handleCustom);
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener(PERMISSIONS_CHANGED_EVENT, handleCustom);
    window.removeEventListener('storage', handleStorage);
  };
}

export function resolveAppPackageName(app: {
  id: string;
  name: string;
  packageName?: string;
}): string {
  const byId = APP_PACKAGE_MAP[app.id.toLowerCase()];
  if (byId) return byId;
  const byName = APP_PACKAGE_MAP[app.name.toLowerCase()];
  if (byName) return byName;
  if (app.packageName && app.packageName.includes('.')) return app.packageName;
  return app.id;
}

export async function syncBlockerConfig(
  opts: SyncBlockerConfigOpts,
): Promise<{ synced: boolean; count: number }> {
  if (!isNativeAndroid()) {
    return { synced: true, count: opts.apps.length };
  }
  try {
    return await RegainPermissions.syncBlockerConfig(opts);
  } catch {
    return { synced: false, count: 0 };
  }
}

export async function getBlockerStatus(): Promise<BlockerStatus> {
  if (!isNativeAndroid()) {
    const sim = readSimStore();
    return {
      accessibilityActive: sim.accessibility,
      serviceConnected: sim.accessibility,
      overlayGranted: sim.overlay,
      usageGranted: sim.usage,
      blockedCount: 0,
      syncedAppsCount: 0,
      focusTimerActive: false,
    };
  }
  try {
    return await RegainPermissions.getBlockerStatus();
  } catch {
    return {
      accessibilityActive: false,
      serviceConnected: false,
      overlayGranted: false,
      usageGranted: false,
      blockedCount: 0,
      syncedAppsCount: 0,
      focusTimerActive: false,
    };
  }
}

export async function getNativeUsageStats(): Promise<{ stats: Record<string, number> }> {
  if (!isNativeAndroid()) {
    return { stats: {} };
  }
  try {
    const res = await RegainPermissions.getNativeUsageStats();
    return { stats: res?.stats ?? {} };
  } catch {
    return { stats: {} };
  }
}

export async function getInstalledApps(): Promise<InstalledAppInfo[] | null> {
  if (!isNativeAndroid()) {
    return null;
  }
  try {
    const res = await RegainPermissions.getInstalledApps();
    return Array.isArray(res?.apps) ? res.apps : [];
  } catch {
    return null;
  }
}

export async function grantTemporaryUnlock(
  packageName: string,
  minutes: number,
): Promise<{ unlocked: boolean }> {
  if (!isNativeAndroid()) {
    return { unlocked: true };
  }
  try {
    return await RegainPermissions.grantTemporaryUnlock({ packageName, minutes });
  } catch {
    return { unlocked: false };
  }
}

export async function testNativeShield(
  opts: TestNativeShieldOpts,
): Promise<{ launched: boolean }> {
  if (!isNativeAndroid()) {
    return { launched: false };
  }
  try {
    return await RegainPermissions.testNativeShield(opts);
  } catch {
    return { launched: false };
  }
}

export async function syncWidgetState(
  opts: SyncWidgetStateOpts,
): Promise<{ updated: boolean }> {
  if (!isNativeAndroid()) {
    return { updated: false };
  }
  try {
    return await RegainPermissions.syncWidgetState(opts);
  } catch {
    return { updated: false };
  }
}

export async function requestPinWidget(): Promise<{ supported: boolean; requested: boolean }> {
  if (!isNativeAndroid()) {
    return { supported: false, requested: false };
  }
  try {
    return await RegainPermissions.requestPinWidget();
  } catch {
    return { supported: false, requested: false };
  }
}

export async function setScreenOrientation(
  mode: 'landscape' | 'portrait' | 'auto',
): Promise<{ applied: boolean }> {
  if (isNativeAndroid()) {
    try {
      return await RegainPermissions.setScreenOrientation({ mode });
    } catch {
      return { applied: false };
    }
  }
  try {
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (o: string) => Promise<void>; unlock?: () => void })
      | undefined;
    if (!orientation) return { applied: false };
    if (mode === 'landscape' && orientation.lock) {
      await orientation.lock('landscape');
      return { applied: true };
    }
    if (mode === 'portrait' && orientation.lock) {
      await orientation.lock('portrait');
      return { applied: true };
    }
    if (orientation.unlock) {
      orientation.unlock();
      return { applied: true };
    }
  } catch {
    // Browsers may reject orientation lock outside fullscreen gesture
  }
  return { applied: false };
}

export interface SchedulePhaseAlarmOpts {
  triggerAtMs: number;
  title: string;
  body: string;
  phase: 'focus' | 'shortBreak' | 'longBreak';
  isBreak: boolean;
}

export async function schedulePhaseAlarm(
  opts: SchedulePhaseAlarmOpts,
): Promise<{ scheduled: boolean }> {
  if (!isNativeAndroid()) {
    return { scheduled: false };
  }
  try {
    return await RegainPermissions.schedulePhaseAlarm(opts);
  } catch {
    return { scheduled: false };
  }
}

export async function cancelPhaseAlarm(): Promise<{ cancelled: boolean }> {
  if (!isNativeAndroid()) {
    return { cancelled: false };
  }
  try {
    return await RegainPermissions.cancelPhaseAlarm();
  } catch {
    return { cancelled: false };
  }
}

export async function stopAlarmSound(): Promise<{ stopped: boolean }> {
  if (!isNativeAndroid()) {
    return { stopped: false };
  }
  try {
    return await RegainPermissions.stopAlarmSound();
  } catch {
    return { stopped: false };
  }
}

export async function triggerPhaseAlarmNow(opts: {
  title: string;
  body: string;
}): Promise<{ triggered: boolean }> {
  if (!isNativeAndroid()) {
    return { triggered: false };
  }
  try {
    return await RegainPermissions.triggerPhaseAlarmNow(opts);
  } catch {
    return { triggered: false };
  }
}

export async function saveAndOpenPdf(opts: {
  filename: string;
  base64Data: string;
}): Promise<{ saved: boolean; opened: boolean; location: string; filename: string }> {
  if (!isNativeAndroid()) {
    return { saved: false, opened: false, location: '', filename: opts.filename };
  }
  return await RegainPermissions.saveAndOpenPdf(opts);
}

export interface NotificationBlockerStatus {
  permissionGranted: boolean;
  enabled: boolean;
  blockedCount: number;
  otpAllowedCount: number;
}

export async function getNotificationBlockerStatus(): Promise<NotificationBlockerStatus> {
  if (!isNativeAndroid()) {
    return { permissionGranted: false, enabled: true, blockedCount: 0, otpAllowedCount: 0 };
  }
  try {
    return await RegainPermissions.getNotificationBlockerStatus();
  } catch {
    return { permissionGranted: false, enabled: true, blockedCount: 0, otpAllowedCount: 0 };
  }
}

export async function setNotificationBlockerEnabled(enabled: boolean): Promise<boolean> {
  if (!isNativeAndroid()) {
    return enabled;
  }
  try {
    const res = await RegainPermissions.setNotificationBlockerEnabled({ enabled });
    return Boolean(res?.enabled);
  } catch {
    return enabled;
  }
}

export async function openNotificationListenerSettings(): Promise<boolean> {
  if (!isNativeAndroid()) {
    return false;
  }
  try {
    const res = await RegainPermissions.openNotificationListenerSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}

export async function getAlarmRingtone(): Promise<{ uri: string; name: string }> {
  if (!isNativeAndroid()) {
    return { uri: '', name: 'System Default Alarm' };
  }
  try {
    return await RegainPermissions.getAlarmRingtone();
  } catch {
    return { uri: '', name: 'System Default Alarm' };
  }
}

export async function pickAlarmRingtone(): Promise<{ cancelled?: boolean; uri: string; name: string }> {
  if (!isNativeAndroid()) {
    return { cancelled: true, uri: '', name: 'System Default Alarm' };
  }
  try {
    return await RegainPermissions.pickAlarmRingtone();
  } catch {
    return { cancelled: true, uri: '', name: 'System Default Alarm' };
  }
}

export async function clearAlarmRingtone(): Promise<{ uri: string; name: string }> {
  if (!isNativeAndroid()) {
    return { uri: '', name: 'System Default Alarm' };
  }
  try {
    return await RegainPermissions.clearAlarmRingtone();
  } catch {
    return { uri: '', name: 'System Default Alarm' };
  }
}

export async function syncShieldQuotes(
  quotesByCategory: Record<string, string[]>,
): Promise<boolean> {
  if (!isNativeAndroid()) {
    return false;
  }
  try {
    const res = await RegainPermissions.syncShieldQuotes({ quotesByCategory });
    return Boolean(res?.synced);
  } catch {
    return false;
  }
}

export async function saveSecureApiKeys(
  apiKeys: Record<string, string>,
): Promise<boolean> {
  if (!isNativeAndroid()) {
    return false;
  }
  try {
    const res = await RegainPermissions.saveSecureApiKeys({ apiKeys });
    return Boolean(res?.saved);
  } catch {
    return false;
  }
}

export async function loadSecureApiKeys(): Promise<Record<string, string> | null> {
  if (!isNativeAndroid()) {
    return null;
  }
  try {
    const res = await RegainPermissions.loadSecureApiKeys();
    return res?.apiKeys ?? {};
  } catch {
    return null;
  }
}
