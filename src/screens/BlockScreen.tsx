import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Ban,
  BellOff,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Layers,
  Link2,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  MonitorX,
  Move,
  Play,
  Plus,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Tv,
  X,
  SquarePlay as Youtube,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { RegainAiPanel } from '../components/ui/RegainAiPanel';
import { ShieldCustomizationCard } from '../components/ui/ShieldCustomizationCard';
import { StudyNotesPanel } from '../components/ui/StudyNotesPanel';
import {
  clearVideoResumeTime,
  loadVideoResumeTime,
  saveVideoResumeTime,
} from '../utils/studyNotes';
import {
  searchYouTubeLectures,
  type LiveYouTubeSearchResult,
} from '../utils/youtubeSearch';
import { useRegain } from '../context/RegainContext';
import { SEED_YOUTUBE_VIDEOS } from '../data/seedData';
import {
  ALL_PERMISSION_IDS,
  checkAllPermissions,
  countGranted,
  getBlockerStatus,
  getNotificationBlockerStatus,
  getSavedPermissionsCache,
  isNativeAndroid,
  onPermissionsChanged,
  openNotificationListenerSettings,
  setNotificationBlockerEnabled,
  setScreenOrientation,
  testNativeShield,
  type BlockerStatus,
  type NotificationBlockerStatus,
  type PermissionStateMap,
} from '../utils/nativePermissions';
import type {
  AppCategory,
  BlockProtectionSettings,
  BlockedApp,
  WebsiteRule,
  YouTubeVideo,
} from '../types/regain';

const CUSTOM_YT_STORAGE_KEY = 'regain_custom_yt_videos_v1';
const YT_HISTORY_STORAGE_KEY = 'regain_yt_history_v1';

interface YtHistoryEntry extends YouTubeVideo {
  watchedAt: string;
  channelName?: string;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const SEED_YT_ID_MAP: Record<string, string> = Object.fromEntries(
  SEED_YOUTUBE_VIDEOS.filter((v) => v.youtubeId).map((v) => [v.id, v.youtubeId as string]),
);

function resolveYouTubeId(video: YouTubeVideo | null): string | null {
  if (!video) return null;
  return video.youtubeId ?? SEED_YT_ID_MAP[video.id] ?? null;
}

function parseYouTubeUrl(input: string): { id?: string; error?: 'shorts' | 'invalid' } {
  const trimmed = input.trim();
  if (!trimmed) return { error: 'invalid' };
  if (/youtube\.com\/shorts\//i.test(trimmed)) {
    return { error: 'shorts' };
  }
  const patterns = [
    /(?:youtube\.com\/watch\?.*v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/live\/)([a-zA-Z0-9_-]{11})/,
    /^([a-zA-Z0-9_-]{11})$/,
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m?.[1]) return { id: m[1] };
  }
  return { error: 'invalid' };
}

type SubTabId = 'apps' | 'reels' | 'web' | 'youtube';

const SCROLLS_BLOCKED_ESTIMATE: Record<string, number> = {
  instagram: 48,
  youtube: 36,
  snapchat: 22,
  facebook: 14,
};

const CATEGORY_BADGE: Record<AppCategory, { label: string; className: string }> = {
  distracted: { label: 'distracted', className: 'badge-coral' },
  productive: { label: 'productive', className: 'badge-primary' },
  other: { label: 'other', className: 'badge-muted' },
};

const PROTECTION_ITEMS: {
  key: keyof BlockProtectionSettings;
  title: string;
  description: string;
  icon: React.ReactNode;
  accent: string;
}[] = [
  {
    key: 'preventUninstall',
    title: 'Uninstall Prevention',
    description: 'Requires Device Admin lock to prevent bypassing during active study blocks.',
    icon: <Lock size={17} />,
    accent: 'var(--coral)',
  },
  {
    key: 'blockFloatingWindows',
    title: 'Floating Window Blocking',
    description: 'Stops pop-up players and picture-in-picture overlays from distracting you.',
    icon: <Layers size={17} />,
    accent: 'var(--amber)',
  },
  {
    key: 'blockSplitScreen',
    title: 'Split-Screen Blocking',
    description: 'Blocks distracted apps from opening side-by-side next to notes or lectures.',
    icon: <MonitorX size={17} />,
    accent: 'var(--indigo)',
  },
  {
    key: 'focusGuardOverlay',
    title: 'Focus Guard Nudge Overlay',
    description: 'Shows Rega breathing pause and willpower nudge whenever a limit hits.',
    icon: <ShieldAlert size={17} />,
    accent: 'var(--primary)',
  },
];

export function BlockScreen() {
  const {
    state,
    openShieldPreview,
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
    showToast,
  } = useRegain();

  const [subTab, setSubTab] = useState<SubTabId>('apps');
  const [permissions, setPermissions] = useState<PermissionStateMap>(() =>
    getSavedPermissionsCache(),
  );
  const [blockerStatus, setBlockerStatus] = useState<BlockerStatus | null>(null);
  const onNativeAndroid = isNativeAndroid();

  useEffect(() => {
    const refreshStatus = () => {
      void checkAllPermissions().then(setPermissions);
      void getBlockerStatus().then(setBlockerStatus);
    };
    refreshStatus();

    const unsubscribe = onPermissionsChanged((next) => {
      setPermissions(next);
      void getBlockerStatus().then(setBlockerStatus);
    });

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshStatus();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const permissionsGranted = countGranted(permissions);
  const permissionsTotal = ALL_PERMISSION_IDS.length;
  const permissionsComplete = permissionsGranted === permissionsTotal;
  const engineActive = blockerStatus?.accessibilityActive ?? permissions.accessibility;

  // App Limits search & filter state
  const [appSearch, setAppSearch] = useState('');
  const [appFilter, setAppFilter] = useState<'all' | 'blocked' | 'distracted'>('all');

  // Web rule form state
  const [newDomain, setNewDomain] = useState('');
  const [newRuleType, setNewRuleType] = useState<WebsiteRule['type']>('block');
  const [newRuleCategory, setNewRuleCategory] = useState<WebsiteRule['category']>('social');

  // YT Study state
  const [ytSearch, setYtSearch] = useState('');
  const [ytLiveResults, setYtLiveResults] = useState<LiveYouTubeSearchResult[]>([]);
  const [ytSearching, setYtSearching] = useState(false);
  const [ytSearchError, setYtSearchError] = useState<string | null>(null);

  const handleRunYouTubeSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = ytSearch.trim();
    if (!q) {
      setYtLiveResults([]);
      setYtSearchError(null);
      return;
    }
    setYtSearching(true);
    setYtSearchError(null);
    try {
      const results = await searchYouTubeLectures(
        q,
        state.settings.blockProtection.adultSiteFilter,
      );
      setYtLiveResults(results);
      if (results.length === 0) {
        setYtSearchError('No matching full lectures found (Shorts filtered out).');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Search failed.';
      setYtLiveResults([]);
      setYtSearchError(msg);
      showToast(msg, 'warning');
    } finally {
      setYtSearching(false);
    }
  };
  const [ytLinkInput, setYtLinkInput] = useState('');
  const [ytLinkTitle, setYtLinkTitle] = useState('');
  const [customVideos, setCustomVideos] = useState<YouTubeVideo[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_YT_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as YouTubeVideo[]) : [];
    } catch {
      return [];
    }
  });
  const [ytHistory, setYtHistory] = useState<YtHistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(YT_HISTORY_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as YtHistoryEntry[]) : [];
    } catch {
      return [];
    }
  });
  const [addChannelOpen, setAddChannelOpen] = useState(false);
  const [channelName, setChannelName] = useState('');
  const [channelHandle, setChannelHandle] = useState('');
  const [channelSubject, setChannelSubject] = useState('Physics');
  const [selectedVideo, setSelectedVideo] = useState<YouTubeVideo | null>(null);
  const [notifBlocker, setNotifBlocker] = useState<NotificationBlockerStatus>({
    permissionGranted: false,
    enabled: true,
    blockedCount: 0,
    otpAllowedCount: 0,
  });

  useEffect(() => {
    const refreshNotifStatus = () => {
      void getNotificationBlockerStatus().then(setNotifBlocker);
    };
    refreshNotifStatus();
    const onVis = () => {
      if (document.visibilityState === 'visible') refreshNotifStatus();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
  const [playerExpanded, setPlayerExpanded] = useState(false);
  const [playerFullscreen, setPlayerFullscreen] = useState(false);
  const [liveAiOpen, setLiveAiOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [videoTimeSeconds, setVideoTimeSeconds] = useState(0);
  const [videoDurationSeconds, setVideoDurationSeconds] = useState(0);
  const [videoZoom, setVideoZoom] = useState(1);
  const [videoPan, setVideoPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [panMode, setPanMode] = useState(false);
  const panDragRef = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);

  const clampZoom = (z: number) => Math.max(1, Math.min(3, Math.round(z * 100) / 100));

  const adjustVideoZoom = (delta: number) => {
    setVideoZoom((prev) => {
      const next = clampZoom(prev + delta);
      if (next <= 1) {
        setVideoPan({ x: 0, y: 0 });
        setPanMode(false);
      }
      return next;
    });
  };

  const resetVideoZoom = () => {
    setVideoZoom(1);
    setVideoPan({ x: 0, y: 0 });
    setPanMode(false);
  };

  const handlePanPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!panMode || videoZoom <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    panDragRef.current = {
      x: e.clientX,
      y: e.clientY,
      startX: videoPan.x,
      startY: videoPan.y,
    };
  };

  const handlePanPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!panDragRef.current || !panMode || videoZoom <= 1) return;
    const dx = e.clientX - panDragRef.current.x;
    const dy = e.clientY - panDragRef.current.y;
    const maxOffset = (videoZoom - 1) * 260;
    setVideoPan({
      x: Math.max(-maxOffset, Math.min(maxOffset, panDragRef.current.startX + dx)),
      y: Math.max(-maxOffset, Math.min(maxOffset, panDragRef.current.startY + dy)),
    });
  };

  const handlePanPointerUp = () => {
    panDragRef.current = null;
  };

  const handlePinchTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchStartZoomRef.current = videoZoom;
    }
  };

  const handlePinchTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const scale = dist / pinchStartDistRef.current;
      const next = clampZoom(pinchStartZoomRef.current * scale);
      setVideoZoom(next);
      if (next <= 1) setVideoPan({ x: 0, y: 0 });
    }
  };

  const handlePinchTouchEnd = () => {
    pinchStartDistRef.current = null;
  };

  const openNotesDrawer = () => {
    requestCurrentVideoTime();
    setLiveAiOpen(false);
    setNotesOpen(true);
  };

  useEffect(() => {
    resetVideoZoom();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVideo?.id]);

  const subscribeYouTubeEvents = () => {
    try {
      const win = ytIframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage(JSON.stringify({ event: 'listening', id: 'regain-yt', channel: 'widget' }), '*');
      win.postMessage(
        JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'] }),
        '*',
      );
    } catch {
      // Safe fallback
    }
  };

  const requestCurrentVideoTime = () => {
    try {
      const win = ytIframeRef.current?.contentWindow;
      if (!win) return;
      win.postMessage(JSON.stringify({ event: 'command', func: 'getCurrentTime', args: [] }), '*');
      win.postMessage(JSON.stringify({ event: 'command', func: 'getDuration', args: [] }), '*');
    } catch {
      // Safe fallback
    }
  };

  const openLiveAi = () => {
    requestCurrentVideoTime();
    setLiveAiOpen(true);
  };

  const [resumeStartSeconds, setResumeStartSeconds] = useState(0);
  const [inlineNotesVisible, setInlineNotesVisible] = useState(true);
  const lastSavedTsRef = useRef(0);
  const activeVideoKeyRef = useRef<string>('');
  const videoTimeRef = useRef(0);
  const videoDurRef = useRef(0);

  // Load saved resume timestamp whenever switching lectures
  useEffect(() => {
    const key = selectedVideo ? (resolveYouTubeId(selectedVideo) || selectedVideo.title) : '';
    activeVideoKeyRef.current = key;
    const saved = key ? loadVideoResumeTime(key) : 0;
    setResumeStartSeconds(saved);
    setVideoTimeSeconds(saved);
    videoTimeRef.current = saved;
    setVideoDurationSeconds(0);
    videoDurRef.current = 0;
    lastSavedTsRef.current = 0;
  }, [selectedVideo?.id, selectedVideo?.youtubeId]);

  // Save current playback position when leaving/hiding the app
  useEffect(() => {
    const flushProgress = () => {
      if (activeVideoKeyRef.current && videoTimeRef.current >= 3) {
        saveVideoResumeTime(activeVideoKeyRef.current, videoTimeRef.current, videoDurRef.current);
      }
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') flushProgress();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', flushProgress);
    return () => {
      flushProgress();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', flushProgress);
    };
  }, []);

  // Listen for live YouTube iframe infoDelivery events (currentTime & duration)
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (
        typeof event.origin === 'string' &&
        !event.origin.includes('youtube-nocookie.com') &&
        !event.origin.includes('youtube.com')
      ) {
        return;
      }
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (!data || typeof data !== 'object') return;
        const info = (data as { info?: { currentTime?: number; duration?: number } }).info;
        if (info) {
          if (typeof info.duration === 'number' && Number.isFinite(info.duration) && info.duration > 0) {
            setVideoDurationSeconds(info.duration);
            videoDurRef.current = info.duration;
          }
          if (typeof info.currentTime === 'number' && Number.isFinite(info.currentTime)) {
            const safeTs = Math.max(0, info.currentTime);
            setVideoTimeSeconds(safeTs);
            videoTimeRef.current = safeTs;
            const now = Date.now();
            if (activeVideoKeyRef.current && safeTs >= 3 && now - lastSavedTsRef.current >= 2000) {
              lastSavedTsRef.current = now;
              saveVideoResumeTime(activeVideoKeyRef.current, safeTs, videoDurRef.current);
            }
          }
        }
      } catch {
        // Ignore unrelated messages
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const persistHistory = (items: YtHistoryEntry[]) => {
    try {
      localStorage.setItem(YT_HISTORY_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage errors
    }
  };

  const recordInHistory = (video: YouTubeVideo, channelNameOverride?: string) => {
    const ytId = resolveYouTubeId(video);
    const channelObj = state.youtubeChannels.find((c) => c.id === video.channelId);
    const entry: YtHistoryEntry = {
      ...video,
      youtubeId: ytId ?? video.youtubeId,
      watchedAt: new Date().toISOString(),
      channelName: channelNameOverride ?? (video.channelId === 'custom' ? 'Saved Link' : channelObj?.name),
    };
    setYtHistory((prev) => {
      const next = [
        entry,
        ...prev.filter((item) => {
          if (ytId && item.youtubeId) return item.youtubeId !== ytId;
          return item.id !== video.id;
        }),
      ].slice(0, 30);
      persistHistory(next);
      return next;
    });
  };

  const removeHistoryItem = (item: YtHistoryEntry) => {
    setYtHistory((prev) => {
      const next = prev.filter((x) => x.id !== item.id || (item.youtubeId && x.youtubeId !== item.youtubeId));
      persistHistory(next);
      return next;
    });
  };

  const clearYtHistory = () => {
    setYtHistory([]);
    persistHistory([]);
    showToast('Lecture history cleared', 'info');
  };

  const enterLandscapeFullscreen = () => {
    setPlayerFullscreen(true);
    document.body.style.overflow = 'hidden';
    void setScreenOrientation('landscape');
    try {
      const docEl = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      if (docEl.requestFullscreen) {
        void docEl.requestFullscreen().catch(() => {});
      } else if (docEl.webkitRequestFullscreen) {
        void docEl.webkitRequestFullscreen().catch(() => {});
      }
    } catch {
      // Ignore if browser blocks fullscreen request
    }
  };

  const exitLandscapeFullscreen = () => {
    setPlayerFullscreen(false);
    document.body.style.overflow = '';
    void setScreenOrientation('portrait');
    try {
      const doc = document as Document & { webkitExitFullscreen?: () => Promise<void> };
      if (doc.fullscreenElement && doc.exitFullscreen) {
        void doc.exitFullscreen().catch(() => {});
      } else if (doc.webkitExitFullscreen) {
        void doc.webkitExitFullscreen().catch(() => {});
      }
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    if (!playerFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        exitLandscapeFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [playerFullscreen]);

  useEffect(() => {
    return () => {
      document.body.style.overflow = '';
      void setScreenOrientation('portrait');
    };
  }, []);

  const isStrict = state.timer.strictMode || state.settings.strictModeDefault;
  const activeBlocksCount = state.blockedApps.filter((a) => a.isBlockedNow).length;
  const feedBlockedApps = state.blockedApps.filter((a) => a.supportsFeedBlock);
  const feedBlocksEnabledCount = feedBlockedApps.filter((a) => a.blockReelsOrShorts).length;
  const protectionCount = [
    state.settings.blockProtection.preventUninstall,
    state.settings.blockProtection.blockFloatingWindows,
    state.settings.blockProtection.blockSplitScreen,
    state.settings.blockProtection.focusGuardOverlay,
  ].filter(Boolean).length;

  const protectionStatus: { label: string; className: string; icon: React.ReactNode } = isStrict
    ? { label: 'Strict', className: 'badge-amber', icon: <Lock size={11} /> }
    : activeBlocksCount > 0 || feedBlocksEnabledCount >= 2 || protectionCount >= 3
      ? { label: 'Active', className: 'badge-primary', icon: <ShieldCheck size={11} /> }
      : { label: 'Relaxed', className: 'badge-muted', icon: <Shield size={11} /> };

  const appsLimitedCount = state.blockedApps.filter((a) => a.limitMinutes > 0 || a.isBlockedNow).length;
  const timeSavedMinutes = useMemo(() => {
    const fromFeeds = feedBlockedApps.reduce(
      (sum, app) => sum + (app.blockReelsOrShorts ? Math.round((SCROLLS_BLOCKED_ESTIMATE[app.id] ?? 12) * 0.65) : 0),
      0,
    );
    const fromBlocked = activeBlocksCount * 18;
    return fromFeeds + fromBlocked;
  }, [feedBlockedApps, activeBlocksCount]);

  const totalScrollsBlocked = useMemo(
    () =>
      feedBlockedApps.reduce(
        (sum, app) => sum + (app.blockReelsOrShorts ? SCROLLS_BLOCKED_ESTIMATE[app.id] ?? 18 : 0),
        0,
      ),
    [feedBlockedApps],
  );

  const filteredBlockedApps = useMemo(() => {
    const query = appSearch.trim().toLowerCase();
    return state.blockedApps.filter((app) => {
      if (appFilter === 'blocked' && !app.isBlockedNow) return false;
      if (appFilter === 'distracted' && app.category !== 'distracted') return false;
      if (!query) return true;
      return (
        app.name.toLowerCase().includes(query) ||
        app.packageName.toLowerCase().includes(query)
      );
    });
  }, [state.blockedApps, appSearch, appFilter]);

  const handleAdjustLimit = (app: BlockedApp, nextLimit: number) => {
    const clamped = Math.max(0, Math.min(180, nextLimit));
    if (isStrict && (clamped > app.limitMinutes || clamped === 0) && app.limitMinutes > 0) {
      showToast(`Strict Mode locked — cannot raise ${app.name}'s daily limit right now.`, 'warning');
      return;
    }
    updateAppLimit(app.id, clamped);
  };

  const handleToggleAppBlock = (app: BlockedApp) => {
    if (isStrict && app.isBlockedNow) {
      showToast(`Strict Mode locked — finish your focus setup before unblocking ${app.name}.`, 'warning');
      return;
    }
    toggleAppBlocked(app.id);
  };

  const handleAddWebsiteRule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newDomain
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/$/, '');
    if (!cleaned) {
      showToast('Enter a domain like twitch.tv or brilliant.org', 'warning');
      return;
    }
    const labelBase = cleaned.split('/')[0].replace(/^www\./, '');
    addWebsiteRule({
      domain: cleaned,
      label: labelBase,
      type: newRuleType,
      category: newRuleType === 'allow' ? 'study' : newRuleCategory,
      enabled: true,
    });
    setNewDomain('');
  };

  const handleAddChannel = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = channelName.trim();
    if (!trimmedName) {
      showToast('Please enter a channel name.', 'warning');
      return;
    }
    addYouTubeChannel(trimmedName, channelHandle.trim() || trimmedName, channelSubject);
    setChannelName('');
    setChannelHandle('');
    setAddChannelOpen(false);
  };

  const handlePlayYouTubeLink = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseYouTubeUrl(ytLinkInput);
    if (parsed.error === 'shorts') {
      showToast('YouTube Shorts are blocked in Study Mode — paste a full lecture link!', 'warning');
      return;
    }
    if (!parsed.id) {
      showToast('Paste a valid YouTube link (watch, youtu.be, live, or video ID).', 'warning');
      return;
    }
    const newVideo: YouTubeVideo = {
      id: `custom-${parsed.id}`,
      youtubeId: parsed.id,
      channelId: 'custom',
      title: ytLinkTitle.trim() || `Saved Study Lecture (${parsed.id})`,
      duration: 'Lecture',
      views: 'Study Queue',
      subject: state.subjects.find((s) => s.id === state.timer.subjectId)?.name ?? 'Study',
      thumbnailColor: 'linear-gradient(135deg, #065F46, #0F172A)',
    };
    setCustomVideos((prev) => {
      const next = [newVideo, ...prev.filter((v) => v.youtubeId !== parsed.id)].slice(0, 30);
      try {
        localStorage.setItem(CUSTOM_YT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    recordInHistory(newVideo, 'Saved Link');
    setSelectedVideo(newVideo);
    setYtLinkInput('');
    setYtLinkTitle('');
    showToast('Saved to History & loaded in Study Player!', 'success');

    // Auto-fetch real title & channel name when no custom title was entered
    if (!ytLinkTitle.trim()) {
      const ytId = parsed.id;
      void fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${ytId}&format=json`)
        .then((res) => (res.ok ? res.json() : null))
        .then((meta: { title?: string; author_name?: string } | null) => {
          if (!meta?.title) return;
          const updatedVideo: YouTubeVideo = {
            ...newVideo,
            title: meta.title,
            views: meta.author_name ?? 'Study Queue',
          };
          setSelectedVideo((cur) => (cur?.youtubeId === ytId ? updatedVideo : cur));
          setCustomVideos((prev) => {
            const next = prev.map((v) => (v.youtubeId === ytId ? updatedVideo : v));
            try {
              localStorage.setItem(CUSTOM_YT_STORAGE_KEY, JSON.stringify(next));
            } catch {
              // Ignore
            }
            return next;
          });
          setYtHistory((prev) => {
            const next = prev.map((h) =>
              h.youtubeId === ytId
                ? { ...h, title: meta.title ?? h.title, channelName: meta.author_name ?? h.channelName }
                : h,
            );
            persistHistory(next);
            return next;
          });
        })
        .catch(() => {
          // Offline or blocked — keep fallback title
        });
    }
  };

  const allowedChannelIds = useMemo(
    () => new Set(state.youtubeChannels.filter((c) => c.allowed).map((c) => c.id)),
    [state.youtubeChannels],
  );

  const filteredVideos = useMemo(() => {
    const query = ytSearch.trim().toLowerCase();
    const allVideos = [...customVideos, ...state.youtubeVideos];
    return allVideos.filter((video) => {
      if (video.channelId !== 'custom' && !allowedChannelIds.has(video.channelId)) return false;
      if (!query) return true;
      const ch = state.youtubeChannels.find((c) => c.id === video.channelId);
      return (
        video.title.toLowerCase().includes(query) ||
        video.subject.toLowerCase().includes(query) ||
        (ch?.name.toLowerCase().includes(query) ?? false)
      );
    });
  }, [customVideos, state.youtubeVideos, state.youtubeChannels, allowedChannelIds, ytSearch]);

  const blockRules = state.websiteRules.filter((r) => r.type === 'block');
  const allowRules = state.websiteRules.filter((r) => r.type === 'allow');

  const formatMinutes = (mins: number) => {
    if (mins >= 60) {
      const h = Math.floor(mins / 60);
      const m = mins % 60;
      return m > 0 ? `${h}h ${m}m` : `${h}h`;
    }
    return `${mins}m`;
  };

  const selectedVideoChannel = selectedVideo
    ? state.youtubeChannels.find((c) => c.id === selectedVideo.channelId)
    : undefined;

  return (
    <div className="screen">
      {/* Header */}
      <header className="screen-header">
        <div className="col" style={{ gap: 4 }}>
          <div className="row" style={{ gap: 8 }}>
            <h1 className="screen-title">App Blocker</h1>
            <span className={`badge ${protectionStatus.className}`}>
              {protectionStatus.icon}
              {protectionStatus.label}
            </span>
          </div>
          <p className="screen-subtitle">
            {appsLimitedCount} apps limited · {feedBlocksEnabledCount} feeds guarded
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary btn-sm"
          style={{ gap: 6, flexShrink: 0 }}
          onClick={() => {
            const appName = 'Instagram Reels';
            const reason = 'Feed-Only Shield triggered — DMs stay unlocked';
            if (onNativeAndroid) {
              void testNativeShield({
                appName,
                pkg: 'com.instagram.android',
                reason,
                isFeedOnly: true,
              }).then((res) => {
                if (res.launched) {
                  showToast('Launched native Android Block Shield', 'success');
                } else {
                  openShieldPreview(appName, reason);
                }
              });
            } else {
              openShieldPreview(appName, reason);
            }
          }}
        >
          <ShieldAlert size={14} color="var(--primary)" />
          Test Shield
        </button>
      </header>

      {/* Protection Readiness Strip */}
      <button
        type="button"
        className="card"
        onClick={() => window.dispatchEvent(new CustomEvent('regain:open-permissions'))}
        style={{
          padding: '10px 13px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          textAlign: 'left',
          borderColor: permissionsComplete
            ? 'rgba(34, 197, 94, 0.3)'
            : 'rgba(245, 158, 11, 0.36)',
          background: permissionsComplete
            ? 'rgba(16, 185, 129, 0.08)'
            : 'linear-gradient(90deg, rgba(245, 158, 11, 0.12), rgba(19, 26, 34, 0.9))',
        }}
      >
        <div className="row" style={{ gap: 9, minWidth: 0 }}>
          <div
            style={{
              width: 30,
              height: 30,
              borderRadius: 9,
              background: permissionsComplete ? 'var(--primary-soft)' : 'var(--amber-soft)',
              color: permissionsComplete ? 'var(--primary)' : 'var(--amber)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {permissionsComplete ? <ShieldCheck size={16} /> : <ShieldAlert size={16} />}
          </div>
          <div style={{ minWidth: 0 }}>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <span className="font-bold text-sm tabular-nums">
                {permissionsGranted}/{permissionsTotal} Permissions
              </span>
              {onNativeAndroid ? (
                <>
                  <span
                    className={`badge ${blockerStatus?.serviceConnected ? 'badge-primary' : 'badge-amber'}`}
                    style={{ padding: '1px 6px', fontSize: '0.62rem' }}
                  >
                    {blockerStatus?.serviceConnected ? 'Service: Bound' : 'Service: Not Running'}
                  </span>
                  <span
                    className={`badge ${(blockerStatus?.overlayGranted ?? permissions.overlay) ? 'badge-primary' : 'badge-amber'}`}
                    style={{ padding: '1px 6px', fontSize: '0.62rem' }}
                  >
                    Overlay: {(blockerStatus?.overlayGranted ?? permissions.overlay) ? 'OK' : 'Missing'}
                  </span>
                  <span
                    className={`badge ${(blockerStatus?.usageGranted ?? permissions.usage) ? 'badge-primary' : 'badge-amber'}`}
                    style={{ padding: '1px 6px', fontSize: '0.62rem' }}
                  >
                    Usage: {(blockerStatus?.usageGranted ?? permissions.usage) ? 'OK' : 'Missing'}
                  </span>
                  <span
                    className="badge badge-muted tabular-nums"
                    style={{ padding: '1px 6px', fontSize: '0.62rem' }}
                  >
                    {blockerStatus?.blockedCount ?? activeBlocksCount} blocked
                  </span>
                </>
              ) : (
                <span
                  className={`badge ${permissionsComplete ? 'badge-primary' : 'badge-amber'}`}
                  style={{ padding: '1px 6px', fontSize: '0.62rem' }}
                >
                  {permissionsComplete ? 'Protected' : 'Action needed'}
                </span>
              )}
            </div>
            <div className="text-xs text-muted" style={{ marginTop: 2 }}>
              {onNativeAndroid
                ? engineActive && blockerStatus?.serviceConnected
                  ? 'Real-time Accessibility blocking active on this device'
                  : 'Tap Fix to enable Accessibility & required permissions'
                : permissionsComplete
                  ? 'App limits, shields & feed blocking armed'
                  : 'Enable Android permissions for reliable blocking'}
            </div>
          </div>
        </div>

        <span
          className={`btn btn-sm ${permissionsComplete ? 'btn-secondary' : 'btn-primary'}`}
          style={{ padding: '5px 11px', fontSize: '0.73rem', flexShrink: 0 }}
        >
          {permissionsComplete ? 'Manage' : 'Fix'}
        </span>
      </button>

      {/* Sub-navigation Pill Tabs */}
      <nav className="pill-tabs" aria-label="Blocker sections">
        {(
          [
            { id: 'apps', label: 'App Limits' },
            { id: 'reels', label: 'Reels & Shorts' },
            { id: 'web', label: 'Web & Shield' },
            { id: 'youtube', label: 'YT Study' },
          ] as { id: SubTabId; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`pill-tab ${subTab === tab.id ? 'active-primary' : ''}`}
            style={{ fontSize: '0.74rem', padding: '8px 6px' }}
            onClick={() => setSubTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* ================= TAB 1: APP LIMITS ================= */}
      {subTab === 'apps' && (
        <div className="col" style={{ gap: 12 }}>
          {/* Summary Card */}
          <div
            className="card-glass"
            style={{
              background:
                'linear-gradient(135deg, rgba(16, 185, 129, 0.14) 0%, rgba(19, 26, 34, 0.88) 100%)',
              borderColor: 'rgba(34, 197, 94, 0.28)',
            }}
          >
            <div className="row-between" style={{ marginBottom: 12 }}>
              <div className="row" style={{ gap: 8 }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    background: 'var(--primary-soft)',
                    color: 'var(--primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <div className="card-title">Daily Guard Summary</div>
                  <div className="card-caption">
                    {isStrict ? 'Strict Mode locks limit increases' : 'Tap any app to preview block shield'}
                  </div>
                </div>
              </div>
              {isStrict && (
                <span className="badge badge-amber">
                  <Lock size={11} /> Locked
                </span>
              )}
            </div>

            <div className="stat-grid-3">
              <div
                style={{
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: '10px 10px',
                }}
              >
                <div className="stat-value" style={{ fontSize: '1.15rem', color: 'var(--text)' }}>
                  {appsLimitedCount}
                </div>
                <div className="stat-label" style={{ fontSize: '0.7rem' }}>
                  Apps Limited
                </div>
              </div>
              <div
                style={{
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: '10px 10px',
                }}
              >
                <div className="stat-value" style={{ fontSize: '1.15rem', color: 'var(--primary)' }}>
                  {formatMinutes(timeSavedMinutes)}
                </div>
                <div className="stat-label" style={{ fontSize: '0.7rem' }}>
                  Saved Today
                </div>
              </div>
              <div
                style={{
                  background: 'rgba(255,255,255,0.03)',
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: '10px 10px',
                }}
              >
                <div className="stat-value" style={{ fontSize: '1.15rem', color: 'var(--amber)' }}>
                  {activeBlocksCount}
                </div>
                <div className="stat-label" style={{ fontSize: '0.7rem' }}>
                  Blocked Now
                </div>
              </div>
            </div>
          </div>

          {/* Search & Pill Filters */}
          <div className="col" style={{ gap: 8 }}>
            <div style={{ position: 'relative' }}>
              <Search
                size={15}
                color="var(--text-muted)"
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  pointerEvents: 'none',
                }}
              />
              <input
                type="text"
                value={appSearch}
                onChange={(e) => setAppSearch(e.target.value)}
                placeholder="Search installed apps..."
                aria-label="Search installed apps"
                className="input"
                style={{
                  width: '100%',
                  paddingLeft: 36,
                  paddingRight: appSearch ? 34 : 12,
                  paddingTop: 9,
                  paddingBottom: 9,
                  fontSize: '0.84rem',
                  borderRadius: 12,
                  background: 'var(--surface-elevated)',
                  border: '1px solid var(--border)',
                  color: 'var(--text)',
                }}
              />
              {appSearch && (
                <button
                  type="button"
                  onClick={() => setAppSearch('')}
                  aria-label="Clear app search"
                  style={{
                    position: 'absolute',
                    right: 10,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                    display: 'inline-flex',
                    padding: 2,
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="row-between" style={{ gap: 6, flexWrap: 'wrap' }}>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                {(
                  [
                    { id: 'all', label: `All (${state.blockedApps.length})` },
                    { id: 'blocked', label: `Blocked (${activeBlocksCount})` },
                    {
                      id: 'distracted',
                      label: `Distracting (${state.blockedApps.filter((a) => a.category === 'distracted').length})`,
                    },
                  ] as { id: 'all' | 'blocked' | 'distracted'; label: string }[]
                ).map((pill) => {
                  const active = appFilter === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      className={`pill-tab ${active ? 'active-primary' : ''}`}
                      style={{
                        fontSize: '0.73rem',
                        padding: '6px 12px',
                        flex: '0 0 auto',
                        borderRadius: 999,
                      }}
                      onClick={() => setAppFilter(pill.id)}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Unlimited Bulk Actions */}
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ flex: 1, fontSize: '0.74rem', padding: '7px 10px' }}
                onClick={() => setAllAppsBlocked(true, appFilter === 'distracted' ? 'distracted' : 'all')}
              >
                <Ban size={13} />
                {appFilter === 'distracted' ? 'Block All Distracting' : `Block All (${state.blockedApps.length})`}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ flex: 1, fontSize: '0.74rem', padding: '7px 10px' }}
                onClick={() => {
                  if (isStrict) {
                    showToast('Strict Mode locked — disable Strict Mode to unblock all apps.', 'warning');
                    return;
                  }
                  setAllAppsBlocked(false, 'all');
                }}
              >
                <CheckCircle2 size={13} />
                Unblock All
              </button>
            </div>
          </div>

          {/* App List */}
          <div className="col" style={{ gap: 10 }}>
            {filteredBlockedApps.length === 0 ? (
              <div
                className="card col"
                style={{
                  padding: '22px 16px',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: 6,
                }}
              >
                <Smartphone size={22} color="var(--text-muted)" />
                <div className="font-semibold text-sm">No matching apps</div>
                <div className="text-xs text-muted">
                  Try clearing your search or switching the filter pill.
                </div>
              </div>
            ) : (
            filteredBlockedApps.map((app) => {
              const limit = app.limitMinutes;
              const pct = limit > 0 ? Math.min(100, Math.round((app.usedMinutesToday / limit) * 100)) : 0;
              const isOver = limit > 0 && app.usedMinutesToday >= limit;
              const barTone = app.isBlockedNow || isOver ? 'coral' : pct >= 75 ? 'amber' : '';
              const cat = CATEGORY_BADGE[app.category];

              return (
                <div
                  key={app.id}
                  className="card col"
                  style={{
                    gap: 11,
                    padding: 14,
                    borderColor: app.isBlockedNow ? 'rgba(239, 68, 68, 0.34)' : undefined,
                  }}
                >
                  {/* Row 1: Identity + Toggle */}
                  <div className="row-between">
                    <div className="row" style={{ gap: 11, minWidth: 0 }}>
                      <div
                        style={{
                          width: 42,
                          height: 42,
                          borderRadius: 12,
                          background: `${app.color}22`,
                          border: `1px solid ${app.color}44`,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '1.25rem',
                          flexShrink: 0,
                          overflow: 'hidden',
                        }}
                      >
                        {app.iconDataUrl ? (
                          <img
                            src={app.iconDataUrl}
                            alt={app.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 10 }}
                          />
                        ) : (
                          app.iconEmoji
                        )}
                      </div>

                      <div style={{ minWidth: 0 }}>
                        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                          <span className="font-bold" style={{ fontSize: '0.94rem' }}>
                            {app.name}
                          </span>
                          <span className={`badge ${cat.className}`} style={{ padding: '2px 7px', fontSize: '0.66rem' }}>
                            {cat.label}
                          </span>
                          {app.isBlockedNow && (
                            <span className="badge badge-coral" style={{ padding: '2px 7px', fontSize: '0.66rem' }}>
                              <Ban size={10} /> Blocked Now
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-muted tabular-nums" style={{ marginTop: 2 }}>
                          Used <strong>{app.usedMinutesToday}m</strong> /{' '}
                          {limit > 0 ? `${limit}m limit` : 'No cap'}
                          {isOver && !app.isBlockedNow ? ' · Limit reached' : ''}
                        </div>
                      </div>
                    </div>

                    <div className="row" style={{ gap: 8, flexShrink: 0 }}>
                      {isStrict && (
                        <button
                          type="button"
                          onClick={() =>
                            showToast(
                              `Strict Mode protects ${app.name}. Disable Strict Mode to raise limits.`,
                              'warning',
                            )
                          }
                          aria-label={`Strict mode lock on ${app.name}`}
                          style={{ color: 'var(--amber)', display: 'inline-flex', padding: 2 }}
                        >
                          <Lock size={14} />
                        </button>
                      )}
                      <button
                        type="button"
                        className={`toggle-switch ${app.isBlockedNow ? 'strict on' : ''}`}
                        aria-label={`Toggle block for ${app.name}`}
                        aria-pressed={app.isBlockedNow}
                        onClick={() => handleToggleAppBlock(app)}
                      />
                    </div>
                  </div>

                  {/* Row 2: Usage Progress Bar */}
                  <div className="progress-bar" style={{ height: 7 }}>
                    <div
                      className={`progress-bar-fill ${barTone}`}
                      style={{ width: `${app.isBlockedNow ? 100 : pct}%` }}
                    />
                  </div>

                  {/* Row 3: Limit Stepper / Slider + Preview Block */}
                  <div className="row-between" style={{ gap: 10 }}>
                    <div className="row" style={{ gap: 6, flex: 1, minWidth: 0 }}>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 28, height: 28, borderRadius: 8 }}
                        aria-label={`Decrease ${app.name} daily limit`}
                        onClick={() => handleAdjustLimit(app, limit - 5)}
                      >
                        <Minus size={13} />
                      </button>

                      <input
                        type="range"
                        min={0}
                        max={120}
                        step={5}
                        value={Math.min(120, limit)}
                        aria-label={`${app.name} daily limit slider`}
                        onChange={(e) => handleAdjustLimit(app, Number(e.target.value))}
                        style={{
                          flex: 1,
                          minWidth: 60,
                          accentColor: isOver || app.isBlockedNow ? 'var(--coral)' : 'var(--primary)',
                          cursor: 'pointer',
                        }}
                      />

                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 28, height: 28, borderRadius: 8 }}
                        aria-label={`Increase ${app.name} daily limit`}
                        onClick={() => handleAdjustLimit(app, limit + 5)}
                      >
                        {isStrict ? <Lock size={12} color="var(--amber)" /> : <Plus size={13} />}
                      </button>

                      <span
                        className="tabular-nums text-xs font-bold"
                        style={{ width: 34, textAlign: 'right', color: 'var(--text-muted)' }}
                      >
                        {limit > 0 ? `${limit}m` : '∞'}
                      </span>
                    </div>

                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '6px 10px', fontSize: '0.73rem', gap: 5, flexShrink: 0 }}
                      onClick={() =>
                        openShieldPreview(
                          app.name,
                          app.isBlockedNow
                            ? 'Manually blocked by your App Blocker schedule'
                            : isOver
                              ? `Daily limit of ${limit}m reached today`
                              : `Shield preview — ${app.usedMinutesToday}m of ${limit || '∞'}m used`,
                        )
                      }
                    >
                      <Eye size={13} />
                      Preview Block
                    </button>
                  </div>
                </div>
              );
            })
            )}
          </div>
        </div>
      )}

      {/* ================= TAB 2: REELS & SHORTS ================= */}
      {subTab === 'reels' && (
        <div className="col" style={{ gap: 14 }}>
          {/* Signature Freegain Hero Card */}
          <div
            className="card-glass col"
            style={{
              gap: 12,
              background:
                'linear-gradient(135deg, rgba(99, 102, 241, 0.2) 0%, rgba(16, 185, 129, 0.14) 55%, rgba(19, 26, 34, 0.92) 100%)',
              borderColor: 'rgba(99, 102, 241, 0.34)',
            }}
          >
            <div className="row-between">
              <span className="badge badge-indigo">
                <Sparkles size={11} /> Freegain Signature
              </span>
              <span className="badge badge-primary tabular-nums">
                <Zap size={11} /> {totalScrollsBlocked} scrolls blocked
              </span>
            </div>

            <div className="col" style={{ gap: 5 }}>
              <h2 style={{ fontSize: '1.18rem', fontWeight: 800 }}>Feed-Only Blocking</h2>
              <p className="text-sm text-muted" style={{ lineHeight: 1.5 }}>
                Block Reels, Shorts &amp; Spotlight while keeping DMs, chats, and search usable!
              </p>
            </div>

            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span className="badge badge-muted">
                <CheckCircle2 size={11} color="var(--primary)" /> DMs Stay Open
              </span>
              <span className="badge badge-muted">
                <CheckCircle2 size={11} color="var(--primary)" /> Search Works
              </span>
              <span className="badge badge-muted">
                <Ban size={11} color="var(--coral)" /> Infinite Feeds Off
              </span>
            </div>
          </div>

          {/* Toggle Cards for Reels, Shorts, Spotlight, etc. */}
          <div className="col" style={{ gap: 10 }}>
            {feedBlockedApps.map((app) => {
              const feedTitle =
                app.id === 'instagram'
                  ? 'Instagram Reels'
                  : app.id === 'youtube'
                    ? 'YouTube Shorts'
                    : app.id === 'snapchat'
                      ? 'Snapchat Spotlight'
                      : app.id === 'facebook'
                        ? 'Facebook Reels'
                        : `${app.name} ${app.feedBlockLabel ?? 'Feed'}`;
              const blockedScrolls = SCROLLS_BLOCKED_ESTIMATE[app.id] ?? 18;

              return (
                <div
                  key={app.id}
                  className="card col"
                  style={{
                    gap: 10,
                    padding: 14,
                    borderColor: app.blockReelsOrShorts ? 'rgba(34, 197, 94, 0.3)' : undefined,
                  }}
                >
                  <div className="row-between">
                    <div className="row" style={{ gap: 12, minWidth: 0 }}>
                      <div
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 12,
                          background: `${app.color}22`,
                          border: `1px solid ${app.color}44`,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '1.35rem',
                          flexShrink: 0,
                          overflow: 'hidden',
                        }}
                      >
                        {app.iconDataUrl ? (
                          <img
                            src={app.iconDataUrl}
                            alt={app.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 10 }}
                          />
                        ) : (
                          app.iconEmoji
                        )}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="font-bold" style={{ fontSize: '0.96rem' }}>
                          {feedTitle}
                        </div>
                        <div className="text-xs text-muted">
                          {app.blockReelsOrShorts
                            ? 'Feed blocked · DMs & search allowed'
                            : 'Feed currently allowed'}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className={`toggle-switch ${app.blockReelsOrShorts ? 'on' : ''}`}
                      aria-label={`Toggle ${feedTitle} block`}
                      aria-pressed={app.blockReelsOrShorts}
                      onClick={() => toggleAppFeedBlock(app.id)}
                    />
                  </div>

                  <div className="row-between" style={{ paddingTop: 4, borderTop: '1px solid var(--border)' }}>
                    <span
                      className={`badge tabular-nums ${app.blockReelsOrShorts ? 'badge-primary' : 'badge-muted'}`}
                    >
                      {app.blockReelsOrShorts
                        ? `${blockedScrolls} scrolls blocked today`
                        : '0 scrolls blocked (paused)'}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ padding: '4px 8px', fontSize: '0.73rem', gap: 4 }}
                      onClick={() =>
                        openShieldPreview(
                          feedTitle,
                          `Feed-Only Blocking stopped ${feedTitle}. Your DMs & search remain usable.`,
                        )
                      }
                    >
                      <Eye size={12} /> Test
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= TAB 3: WEB & SHIELD ================= */}
      {subTab === 'web' && (
        <div className="col" style={{ gap: 14 }}>
          {/* Block Protection Toggles */}
          <section className="card col" style={{ gap: 12 }}>
            <div className="row-between">
              <div className="row" style={{ gap: 8 }}>
                <Smartphone size={17} color="var(--primary)" />
                <h2 className="card-title">Block Protection</h2>
              </div>
              <span className="badge badge-primary tabular-nums">{protectionCount}/4 Active</span>
            </div>

            <div className="col" style={{ gap: 10 }}>
              {PROTECTION_ITEMS.map((item) => {
                const enabled = state.settings.blockProtection[item.key];
                return (
                  <div
                    key={item.key}
                    className="row-between"
                    style={{
                      padding: '10px 12px',
                      borderRadius: 12,
                      background: 'var(--surface-elevated)',
                      border: `1px solid ${enabled ? 'rgba(34, 197, 94, 0.24)' : 'var(--border)'}`,
                      gap: 12,
                    }}
                  >
                    <div className="row" style={{ gap: 10, minWidth: 0 }}>
                      <div
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 10,
                          background: 'rgba(255,255,255,0.04)',
                          color: item.accent,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        {item.icon}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="font-semibold" style={{ fontSize: '0.88rem' }}>
                          {item.title}
                        </div>
                        <div className="text-xs text-muted" style={{ lineHeight: 1.35 }}>
                          {item.description}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className={`toggle-switch ${enabled ? 'on' : ''}`}
                      aria-label={`Toggle ${item.title}`}
                      aria-pressed={enabled}
                      onClick={() => {
                        toggleBlockProtection(item.key);
                        showToast(
                          `${item.title} ${enabled ? 'disabled' : 'enabled'}`,
                          enabled ? 'info' : 'success',
                        );
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* Focus Notification Shield (Blocks All Except OTP When Focus Timer Is On) */}
          <section
            className="card col"
            style={{
              gap: 10,
              borderColor: notifBlocker.permissionGranted && notifBlocker.enabled
                ? 'rgba(34, 197, 94, 0.36)'
                : 'rgba(245, 158, 11, 0.34)',
            }}
          >
            <div className="row-between" style={{ gap: 8 }}>
              <div className="row" style={{ gap: 8, minWidth: 0 }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    background: notifBlocker.permissionGranted && notifBlocker.enabled
                      ? 'var(--primary-soft)'
                      : 'var(--amber-soft)',
                    color: notifBlocker.permissionGranted && notifBlocker.enabled
                      ? 'var(--primary)'
                      : 'var(--amber)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <BellOff size={17} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div className="card-title" style={{ fontSize: '0.92rem' }}>
                    Focus Notification Shield
                  </div>
                  <div className="text-xs text-muted">
                    Silences all notifications in Focus Mode <strong>except OTP</strong>, calls &amp; alarms
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={notifBlocker.enabled}
                aria-label="Toggle Focus Notification Shield"
                className={`toggle-switch ${notifBlocker.enabled ? 'on' : ''}`}
                onClick={() => {
                  const next = !notifBlocker.enabled;
                  setNotifBlocker((prev) => ({ ...prev, enabled: next }));
                  void setNotificationBlockerEnabled(next);
                  showToast(
                    next
                      ? 'Notifications blocked during Focus (OTP allowed)'
                      : 'Focus notification blocking paused',
                    next ? 'success' : 'info',
                  );
                }}
              />
            </div>

            <div className="row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <span
                  className={`badge ${notifBlocker.permissionGranted ? 'badge-primary' : 'badge-amber'}`}
                  style={{ fontSize: '0.64rem', padding: '2px 7px' }}
                >
                  {notifBlocker.permissionGranted ? 'Listener Ready' : 'Access Needed'}
                </span>
                <span className="badge badge-muted tabular-nums" style={{ fontSize: '0.64rem', padding: '2px 7px' }}>
                  Blocked: {notifBlocker.blockedCount}
                </span>
                <span className="badge badge-teal tabular-nums" style={{ fontSize: '0.64rem', padding: '2px 7px' }}>
                  OTP Allowed: {notifBlocker.otpAllowedCount}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ padding: '5px 10px', fontSize: '0.7rem' }}
                onClick={() => {
                  void openNotificationListenerSettings().then((opened) => {
                    if (!opened) {
                      showToast('Open Android Settings → Notification access → Freegain', 'info');
                    }
                  });
                }}
              >
                {notifBlocker.permissionGranted ? 'Manage Access' : 'Allow Access'}
              </button>
            </div>
          </section>

          <ShieldCustomizationCard onNotify={showToast} />

          {/* Website Blocker Section */}
          <section className="card col" style={{ gap: 12 }}>
            <div className="row-between">
              <div className="row" style={{ gap: 8 }}>
                <Globe size={17} color="var(--teal)" />
                <h2 className="card-title">Website Blocker</h2>
              </div>
              <span className="badge badge-teal tabular-nums">
                {state.websiteRules.filter((r) => r.enabled).length} rules active
              </span>
            </div>
            <p className="text-xs text-muted" style={{ marginTop: -4, lineHeight: 1.4 }}>
              Note: External browser domain rules are saved as study-list preferences only and are not natively blocked in Chrome/Firefox without a local VPN or DNS filter. Use App Blocker above for native Android blocking.
            </p>

            {/* Key Quick Toggles: Adult Filter & Study Browser Allowlist Mode */}
            <div className="stat-grid">
              <button
                type="button"
                className="card-elevated col"
                style={{
                  textAlign: 'left',
                  gap: 6,
                  padding: 12,
                  borderColor: state.settings.blockProtection.adultSiteFilter
                    ? 'rgba(239, 68, 68, 0.36)'
                    : 'var(--border)',
                }}
                onClick={() => {
                  toggleBlockProtection('adultSiteFilter');
                  showToast(
                    state.settings.blockProtection.adultSiteFilter
                      ? 'Always-on adult filter paused'
                      : 'Adult filter ON (even when Focus is OFF)',
                    state.settings.blockProtection.adultSiteFilter ? 'warning' : 'success',
                  );
                }}
              >
                <div className="row-between" style={{ width: '100%' }}>
                  <ShieldAlert
                    size={16}
                    color={state.settings.blockProtection.adultSiteFilter ? 'var(--coral)' : 'var(--text-muted)'}
                  />
                  <span
                    className={`badge ${
                      state.settings.blockProtection.adultSiteFilter ? 'badge-coral' : 'badge-muted'
                    }`}
                    style={{ fontSize: '0.65rem', padding: '2px 7px' }}
                  >
                    {state.settings.blockProtection.adultSiteFilter ? 'ON' : 'OFF'}
                  </span>
                </div>
                <span className="font-bold text-sm">Adult Filter</span>
                <span className="text-xs text-muted">Always-on · even when Focus is OFF</span>
              </button>

              <button
                type="button"
                className="card-elevated col"
                style={{
                  textAlign: 'left',
                  gap: 6,
                  padding: 12,
                  borderColor: state.settings.blockProtection.studyBrowserMode
                    ? 'rgba(34, 197, 94, 0.36)'
                    : 'var(--border)',
                }}
                onClick={() => {
                  toggleBlockProtection('studyBrowserMode');
                  showToast(
                    state.settings.blockProtection.studyBrowserMode
                      ? 'Browser Study Mode turned off'
                      : 'Browser Study Mode active — allowlist only',
                    'success',
                  );
                }}
              >
                <div className="row-between" style={{ width: '100%' }}>
                  <ShieldCheck
                    size={16}
                    color={state.settings.blockProtection.studyBrowserMode ? 'var(--primary)' : 'var(--text-muted)'}
                  />
                  <span
                    className={`badge ${
                      state.settings.blockProtection.studyBrowserMode ? 'badge-primary' : 'badge-muted'
                    }`}
                    style={{ fontSize: '0.65rem', padding: '2px 7px' }}
                  >
                    {state.settings.blockProtection.studyBrowserMode ? 'ON' : 'OFF'}
                  </span>
                </div>
                <span className="font-bold text-sm">Study Allowlist</span>
                <span className="text-xs text-muted">Only study domains</span>
              </button>
            </div>

            {/* Add Custom Domain Form */}
            <form onSubmit={handleAddWebsiteRule} className="col" style={{ gap: 8, paddingTop: 4 }}>
              <div className="row" style={{ gap: 8 }}>
                <input
                  type="text"
                  className="input"
                  placeholder="Add domain (e.g. reddit.com, ncert.nic.in)"
                  value={newDomain}
                  onChange={(e) => setNewDomain(e.target.value)}
                  style={{ flex: 1, padding: '9px 12px', fontSize: '0.84rem' }}
                />
                <button type="submit" className="btn btn-primary btn-sm" style={{ flexShrink: 0 }}>
                  <Plus size={14} /> Add
                </button>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <select
                  className="select"
                  value={newRuleType}
                  onChange={(e) => setNewRuleType(e.target.value as WebsiteRule['type'])}
                  style={{ flex: 1, padding: '7px 10px', fontSize: '0.78rem' }}
                >
                  <option value="block">Blocklist (Block site)</option>
                  <option value="allow">Allowlist (Study site)</option>
                </select>
                {newRuleType === 'block' && (
                  <select
                    className="select"
                    value={newRuleCategory}
                    onChange={(e) => setNewRuleCategory(e.target.value as WebsiteRule['category'])}
                    style={{ flex: 1, padding: '7px 10px', fontSize: '0.78rem' }}
                  >
                    <option value="social">Social</option>
                    <option value="gaming">Gaming</option>
                    <option value="news">News</option>
                    <option value="adult">Adult</option>
                  </select>
                )}
              </div>
            </form>

            {/* Blocklist */}
            <div className="col" style={{ gap: 6, marginTop: 4 }}>
              <span className="text-xs font-bold text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Blocked Domains ({blockRules.length})
              </span>
              {blockRules.map((rule) => (
                <div
                  key={rule.id}
                  className="row-between"
                  style={{
                    padding: '9px 11px',
                    borderRadius: 10,
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div className="col" style={{ gap: 1, minWidth: 0 }}>
                    <div className="row" style={{ gap: 6 }}>
                      <span className="font-semibold text-sm">{rule.label}</span>
                      <span className="badge badge-coral" style={{ fontSize: '0.62rem', padding: '1px 6px' }}>
                        {rule.category}
                      </span>
                    </div>
                    <span className="text-xs text-muted">{rule.domain}</span>
                  </div>
                  <div className="row" style={{ gap: 8, flexShrink: 0 }}>
                    <button
                      type="button"
                      className={`toggle-switch ${rule.enabled ? 'strict on' : ''}`}
                      style={{ transform: 'scale(0.84)' }}
                      aria-label={`Toggle rule ${rule.domain}`}
                      onClick={() => toggleWebsiteRule(rule.id)}
                    />
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 28, height: 28, borderRadius: 8, color: 'var(--text-muted)' }}
                      aria-label={`Remove ${rule.domain}`}
                      onClick={() => {
                        removeWebsiteRule(rule.id);
                        showToast(`Removed ${rule.domain}`, 'info');
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Allowlist */}
            <div className="col" style={{ gap: 6, marginTop: 6 }}>
              <span className="text-xs font-bold text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Study Mode Allowlist ({allowRules.length})
              </span>
              {allowRules.map((rule) => (
                <div
                  key={rule.id}
                  className="row-between"
                  style={{
                    padding: '9px 11px',
                    borderRadius: 10,
                    background: 'var(--surface-elevated)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <div className="col" style={{ gap: 1, minWidth: 0 }}>
                    <div className="row" style={{ gap: 6 }}>
                      <span className="font-semibold text-sm">{rule.label}</span>
                      <span className="badge badge-primary" style={{ fontSize: '0.62rem', padding: '1px 6px' }}>
                        study
                      </span>
                    </div>
                    <span className="text-xs text-muted">{rule.domain}</span>
                  </div>
                  <div className="row" style={{ gap: 8, flexShrink: 0 }}>
                    <button
                      type="button"
                      className={`toggle-switch ${rule.enabled ? 'on' : ''}`}
                      style={{ transform: 'scale(0.84)' }}
                      aria-label={`Toggle allowlist ${rule.domain}`}
                      onClick={() => toggleWebsiteRule(rule.id)}
                    />
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 28, height: 28, borderRadius: 8, color: 'var(--text-muted)' }}
                      aria-label={`Remove ${rule.domain}`}
                      onClick={() => {
                        removeWebsiteRule(rule.id);
                        showToast(`Removed ${rule.domain}`, 'info');
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ================= TAB 4: YT STUDY ================= */}
      {subTab === 'youtube' && (
        <div className="col" style={{ gap: 14 }}>
          {/* Distraction-Free Header Card */}
          <div
            className="card-glass col"
            style={{
              gap: 10,
              background:
                'linear-gradient(135deg, rgba(239, 68, 68, 0.16) 0%, rgba(19, 26, 34, 0.92) 60%, rgba(16, 185, 129, 0.12) 100%)',
              borderColor: 'rgba(239, 68, 68, 0.28)',
            }}
          >
            <div className="row-between">
              <div className="row" style={{ gap: 8 }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    background: 'rgba(239, 68, 68, 0.18)',
                    color: '#FCA5A5',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Youtube size={18} />
                </div>
                <div>
                  <h2 className="card-title">YouTube Study Mode</h2>
                  <p className="text-xs text-muted">Zero Shorts, Zero Homepage, Zero Recommendations</p>
                </div>
              </div>
              <button
                type="button"
                className={`toggle-switch ${state.settings.blockProtection.youtubeStudyMode ? 'on' : ''}`}
                aria-label="Toggle YouTube Study Mode"
                aria-pressed={state.settings.blockProtection.youtubeStudyMode}
                onClick={() => {
                  toggleBlockProtection('youtubeStudyMode');
                  showToast(
                    state.settings.blockProtection.youtubeStudyMode
                      ? 'YouTube Study Mode paused'
                      : 'YouTube Study Mode enabled — pure lectures only',
                    'success',
                  );
                }}
              />
            </div>

            {/* Live YouTube Lecture Search Form (Shorts & adult keywords filtered) */}
            <form onSubmit={(e) => void handleRunYouTubeSearch(e)} className="col" style={{ gap: 7 }}>
              <div className="row" style={{ gap: 7 }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <Search
                    size={15}
                    color="var(--text-muted)"
                    style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                  />
                  <input
                    type="text"
                    className="input"
                    placeholder="Search any YouTube lecture or topic..."
                    value={ytSearch}
                    onChange={(e) => {
                      setYtSearch(e.target.value);
                      if (!e.target.value.trim()) {
                        setYtLiveResults([]);
                        setYtSearchError(null);
                      }
                    }}
                    style={{ paddingLeft: 36, paddingRight: ytSearch ? 30 : 12, paddingTop: 9, paddingBottom: 9, fontSize: '0.84rem' }}
                  />
                  {ytSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setYtSearch('');
                        setYtLiveResults([]);
                        setYtSearchError(null);
                      }}
                      aria-label="Clear search"
                      style={{
                        position: 'absolute',
                        right: 8,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: 2,
                        display: 'inline-flex',
                      }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={ytSearching || !ytSearch.trim()}
                  style={{ flexShrink: 0, padding: '9px 12px', gap: 5 }}
                >
                  {ytSearching ? (
                    <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />
                  ) : (
                    <Search size={13} />
                  )}
                  {ytSearching ? 'Searching' : 'Search'}
                </button>
              </div>

              {ytSearchError && (
                <div
                  className="text-xs"
                  style={{
                    padding: '6px 9px',
                    borderRadius: 9,
                    background: 'rgba(245, 158, 11, 0.12)',
                    border: '1px solid rgba(245, 158, 11, 0.3)',
                    color: '#FCD34D',
                  }}
                >
                  {ytSearchError}
                </div>
              )}

              {ytLiveResults.length > 0 && (
                <div
                  className="col"
                  style={{
                    gap: 6,
                    maxHeight: 240,
                    overflowY: 'auto',
                    padding: 6,
                    borderRadius: 12,
                    background: 'rgba(9, 13, 17, 0.72)',
                    border: '1px solid rgba(34, 197, 94, 0.28)',
                  }}
                >
                  <div className="row-between" style={{ padding: '2px 4px' }}>
                    <span className="text-xs font-bold" style={{ color: 'var(--primary)' }}>
                      YouTube Results ({ytLiveResults.length})
                    </span>
                    <button
                      type="button"
                      className="badge badge-muted"
                      style={{ fontSize: '0.6rem', padding: '1px 6px', cursor: 'pointer' }}
                      onClick={() => setYtLiveResults([])}
                    >
                      Clear
                    </button>
                  </div>
                  {ytLiveResults.map((item) => (
                    <button
                      key={item.youtubeId}
                      type="button"
                      onClick={() => {
                        const subj =
                          state.subjects.find((s) => s.id === state.timer.subjectId)?.name ??
                          state.settings.examGoal ??
                          'Study';
                        const newVid: YouTubeVideo = {
                          id: `yt-search-${item.youtubeId}`,
                          youtubeId: item.youtubeId,
                          channelId: 'custom',
                          title: item.title,
                          duration: item.duration,
                          views: item.channelName,
                          subject: subj,
                          thumbnailColor: 'linear-gradient(135deg, #064E3B 0%, #0F172A 100%)',
                          progressPercent: 0,
                        };
                        setSelectedVideo(newVid);
                        setYtHistory((prev) => {
                          const filtered = prev.filter((h) => h.youtubeId !== item.youtubeId);
                          const next: YtHistoryEntry[] = [
                            {
                              id: `hist-${item.youtubeId}`,
                              youtubeId: item.youtubeId,
                              title: item.title,
                              url: `https://www.youtube.com/watch?v=${item.youtubeId}`,
                              subject: subj,
                              channelId: 'custom',
                              duration: item.duration,
                              views: item.channelName,
                              thumbnailColor: 'linear-gradient(135deg, #064E3B 0%, #0F172A 100%)',
                              watchedAt: new Date().toISOString(),
                            },
                            ...filtered,
                          ].slice(0, 30);
                          persistHistory(next);
                          return next;
                        });
                        showToast(`Playing: ${item.title}`, 'success');
                      }}
                      className="row-between"
                      style={{
                        gap: 8,
                        padding: '8px 9px',
                        borderRadius: 9,
                        border: '1px solid var(--border)',
                        background: 'rgba(255,255,255,0.03)',
                        color: 'inherit',
                        textAlign: 'left',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          className="font-bold text-xs"
                          style={{
                            color: 'var(--text)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {item.title}
                        </div>
                        <div className="text-xs text-muted" style={{ fontSize: '0.64rem', marginTop: 2 }}>
                          {item.channelName} · {item.duration}
                        </div>
                      </div>
                      <Play size={14} color="var(--primary)" fill="currentColor" style={{ flexShrink: 0 }} />
                    </button>
                  ))}
                </div>
              )}
            </form>

            {/* Paste YouTube Lecture Link */}
            <form onSubmit={handlePlayYouTubeLink} className="col" style={{ gap: 7, marginTop: 2 }}>
              <div className="row" style={{ gap: 7 }}>
                <div style={{ position: 'relative', flex: 1 }}>
                  <Link2
                    size={14}
                    color="var(--primary)"
                    style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                  />
                  <input
                    type="text"
                    className="input"
                    placeholder="Paste YouTube lecture link (Shorts blocked)"
                    value={ytLinkInput}
                    onChange={(e) => setYtLinkInput(e.target.value)}
                    style={{ paddingLeft: 33, paddingTop: 8, paddingBottom: 8, fontSize: '0.8rem' }}
                  />
                </div>
                <button type="submit" className="btn btn-primary btn-sm" style={{ flexShrink: 0, padding: '8px 12px' }}>
                  <Play size={13} fill="currentColor" /> Play
                </button>
              </div>
              {ytLinkInput.trim().length > 0 && (
                <input
                  type="text"
                  className="input"
                  placeholder="Optional title (e.g. Calculus Ch. 4 Revision)"
                  value={ytLinkTitle}
                  onChange={(e) => setYtLinkTitle(e.target.value)}
                  style={{ padding: '7px 11px', fontSize: '0.78rem' }}
                />
              )}
            </form>
          </div>

          {/* Allowed Study Channels Chips */}
          <section className="col" style={{ gap: 8 }}>
            <div className="row-between">
              <span className="text-xs font-bold text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Allowed Study Channels ({allowedChannelIds.size}/{state.youtubeChannels.length})
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ padding: '4px 8px', fontSize: '0.75rem', color: 'var(--primary)' }}
                onClick={() => setAddChannelOpen((v) => !v)}
              >
                <Plus size={13} /> Add Channel
              </button>
            </div>

            {addChannelOpen && (
              <form onSubmit={handleAddChannel} className="card col" style={{ gap: 8, padding: 12 }}>
                <div className="row" style={{ gap: 8 }}>
                  <input
                    type="text"
                    className="input"
                    placeholder="Channel name (e.g. Organic Chem Tutor)"
                    value={channelName}
                    onChange={(e) => setChannelName(e.target.value)}
                    style={{ flex: 1, padding: '8px 10px', fontSize: '0.82rem' }}
                  />
                  <select
                    className="select"
                    value={channelSubject}
                    onChange={(e) => setChannelSubject(e.target.value)}
                    style={{ width: 118, padding: '8px 8px', fontSize: '0.78rem' }}
                  >
                    <option value="Physics">Physics</option>
                    <option value="Mathematics">Maths</option>
                    <option value="Chemistry">Chemistry</option>
                    <option value="Biology">Biology</option>
                    <option value="Coding">Coding</option>
                  </select>
                </div>
                <div className="row" style={{ gap: 8 }}>
                  <input
                    type="text"
                    className="input"
                    placeholder="@handle (optional)"
                    value={channelHandle}
                    onChange={(e) => setChannelHandle(e.target.value)}
                    style={{ flex: 1, padding: '8px 10px', fontSize: '0.82rem' }}
                  />
                  <button type="submit" className="btn btn-primary btn-sm">
                    Save
                  </button>
                </div>
              </form>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              {state.youtubeChannels.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => toggleYouTubeChannel(ch.id)}
                  className={`badge ${ch.allowed ? 'badge-primary' : 'badge-muted'}`}
                  style={{
                    padding: '6px 11px',
                    fontSize: '0.76rem',
                    cursor: 'pointer',
                    border: ch.allowed ? '1px solid rgba(34, 197, 94, 0.36)' : '1px solid var(--border)',
                    opacity: ch.allowed ? 1 : 0.65,
                  }}
                >
                  <span>{ch.avatarEmoji}</span>
                  <span>{ch.name}</span>
                  {ch.allowed && <CheckCircle2 size={11} />}
                </button>
              ))}
            </div>
          </section>

          {/* In-App Distraction-Free Study Player (Real YouTube Embed) */}
          {selectedVideo && (() => {
            const ytId = resolveYouTubeId(selectedVideo);
            const embedUrl = ytId
              ? `https://www.youtube-nocookie.com/embed/${ytId}?autoplay=1&rel=0&modestbranding=1&playsinline=1&controls=1&fs=1&enablejsapi=1${
                  resumeStartSeconds > 0 ? `&start=${resumeStartSeconds}` : ''
                }`
              : null;
            const watchUrl = ytId ? `https://www.youtube.com/watch?v=${ytId}` : null;
            const fmtTs = (s: number) => {
              const safe = Math.max(0, Math.floor(s));
              const h = Math.floor(safe / 3600);
              const m = Math.floor((safe % 3600) / 60);
              const sec = safe % 60;
              return h > 0
                ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
                : `${m}:${String(sec).padStart(2, '0')}`;
            };
            return (
              <div
                className="card-glass col"
                style={{
                  gap: 10,
                  padding: 12,
                  borderColor: 'rgba(34, 197, 94, 0.42)',
                  animation: 'fadeIn 0.2s ease-out',
                }}
              >
                <div className="row-between" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <span className="badge badge-primary">
                    <Tv size={11} /> Focus Study Player
                  </span>
                  <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${inlineNotesVisible ? 'btn-primary' : 'btn-secondary'}`}
                      style={{
                        padding: '4px 9px',
                        fontSize: '0.7rem',
                        gap: 4,
                        ...(inlineNotesVisible
                          ? {}
                          : { borderColor: 'rgba(99, 102, 241, 0.45)', color: '#A5B4FC' }),
                      }}
                      onClick={() => {
                        if (playerFullscreen) {
                          openNotesDrawer();
                        } else {
                          setInlineNotesVisible((v) => !v);
                        }
                      }}
                      aria-label="Toggle AI Notes along video"
                    >
                      <FileText size={12} /> Notes
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{
                        padding: '4px 9px',
                        fontSize: '0.7rem',
                        gap: 4,
                        borderColor: 'rgba(34, 197, 94, 0.45)',
                        color: 'var(--primary)',
                      }}
                      onClick={openLiveAi}
                      aria-label="Ask Freegain AI about current moment"
                    >
                      <Sparkles size={12} /> AI
                    </button>
                    {embedUrl && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        style={{ padding: '4px 9px', fontSize: '0.7rem', gap: 4 }}
                        onClick={enterLandscapeFullscreen}
                        aria-label="Open landscape fullscreen"
                      >
                        <Maximize2 size={12} /> Fullscreen
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 28, height: 28 }}
                      onClick={() => setPlayerExpanded((v) => !v)}
                      aria-label={playerExpanded ? 'Shrink study player' : 'Expand study player'}
                    >
                      {playerExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                    </button>
                    {watchUrl && (
                      <a
                        href={watchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="icon-btn"
                        style={{ width: 28, height: 28 }}
                        aria-label="Open lecture on YouTube"
                      >
                        <ExternalLink size={14} />
                      </a>
                    )}
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ width: 28, height: 28 }}
                      onClick={() => {
                        if (activeVideoKeyRef.current && videoTimeRef.current >= 3) {
                          saveVideoResumeTime(
                            activeVideoKeyRef.current,
                            videoTimeRef.current,
                            videoDurRef.current,
                          );
                        }
                        exitLandscapeFullscreen();
                        resetVideoZoom();
                        setSelectedVideo(null);
                        setPlayerExpanded(false);
                      }}
                      aria-label="Close study player"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>

                {embedUrl ? (
                  playerFullscreen ? (
                    <>
                      <div
                        style={{
                          position: 'relative',
                          width: '100%',
                          aspectRatio: '16 / 9',
                          borderRadius: 12,
                          background: '#000',
                          border: '1px solid rgba(255,255,255,0.12)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--text-muted)',
                          fontSize: '0.82rem',
                        }}
                      >
                        Playing in Fullscreen Landscape...
                      </div>
                      {createPortal(
                        <div
                          role="dialog"
                          aria-modal="true"
                          aria-label="Fullscreen landscape study player"
                          style={{
                            position: 'fixed',
                            top: 0,
                            left: 0,
                            width: '100vw',
                            height: '100dvh',
                            minHeight: '100vh',
                            zIndex: 99999,
                            background: '#000',
                            display: 'flex',
                            flexDirection: 'column',
                            overflow: 'hidden',
                            margin: 0,
                            padding: 0,
                          }}
                        >
                          <div
                            style={{
                              position: 'relative',
                              flex: 1,
                              width: '100%',
                              height: '100%',
                              overflow: 'hidden',
                              background: '#000',
                            }}
                          >
                            <div
                              style={{
                                width: '100%',
                                height: '100%',
                                transform: `translate(${videoPan.x}px, ${videoPan.y}px) scale(${videoZoom})`,
                                transformOrigin: 'center center',
                                transition: panDragRef.current ? 'none' : 'transform 0.16s ease-out',
                              }}
                            >
                              <iframe
                                ref={ytIframeRef}
                                key={`${ytId}-fs`}
                                src={embedUrl}
                                title={selectedVideo.title}
                                onLoad={subscribeYouTubeEvents}
                                style={{
                                  width: '100%',
                                  height: '100%',
                                  border: 0,
                                  display: 'block',
                                  background: '#000',
                                }}
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                                referrerPolicy="strict-origin-when-cross-origin"
                                allowFullScreen
                              />
                            </div>
                            {panMode && videoZoom > 1 && (
                              <div
                                onPointerDown={handlePanPointerDown}
                                onPointerMove={handlePanPointerMove}
                                onPointerUp={handlePanPointerUp}
                                onPointerCancel={handlePanPointerUp}
                                onTouchStart={handlePinchTouchStart}
                                onTouchMove={handlePinchTouchMove}
                                onTouchEnd={handlePinchTouchEnd}
                                style={{
                                  position: 'absolute',
                                  inset: 0,
                                  zIndex: 5,
                                  cursor: 'grab',
                                  touchAction: 'none',
                                }}
                              />
                            )}
                          </div>
                          <div
                            style={{
                              position: 'fixed',
                              top: 'max(12px, env(safe-area-inset-top))',
                              right: 'max(12px, env(safe-area-inset-right))',
                              zIndex: 100000,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 8,
                            }}
                          >
                            <button
                              type="button"
                              onClick={openNotesDrawer}
                              aria-label="Open AI Notes and export PDF"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '8px 13px',
                                borderRadius: 999,
                                background: 'rgba(99, 102, 241, 0.92)',
                                color: '#F8FAFC',
                                border: '1px solid rgba(255, 255, 255, 0.25)',
                                backdropFilter: 'blur(10px)',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              <FileText size={14} /> Notes
                            </button>
                            <button
                              type="button"
                              onClick={openLiveAi}
                              aria-label="Ask Freegain AI about this exact derivation"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '8px 14px',
                                borderRadius: 999,
                                background: 'rgba(16, 185, 129, 0.92)',
                                color: '#052214',
                                border: '1px solid rgba(255, 255, 255, 0.25)',
                                backdropFilter: 'blur(10px)',
                                fontSize: '0.78rem',
                                fontWeight: 800,
                                cursor: 'pointer',
                              }}
                            >
                              <Sparkles size={14} /> AI
                            </button>
                            <button
                              type="button"
                              onClick={exitLandscapeFullscreen}
                              aria-label="Exit landscape fullscreen"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                padding: '8px 14px',
                                borderRadius: 999,
                                background: 'rgba(11, 15, 20, 0.82)',
                                color: '#F8FAFC',
                                border: '1px solid rgba(255, 255, 255, 0.28)',
                                backdropFilter: 'blur(10px)',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              <Minimize2 size={14} /> Exit
                            </button>
                          </div>
                          {/* Fullscreen Floating Zoom Bar */}
                          <div
                            style={{
                              position: 'fixed',
                              bottom: 'max(14px, env(safe-area-inset-bottom))',
                              right: 'max(14px, env(safe-area-inset-right))',
                              zIndex: 100000,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              padding: '5px 8px',
                              borderRadius: 999,
                              background: 'rgba(11, 15, 20, 0.82)',
                              border: '1px solid rgba(255, 255, 255, 0.22)',
                              backdropFilter: 'blur(10px)',
                            }}
                          >
                            <button
                              type="button"
                              onClick={() => adjustVideoZoom(-0.25)}
                              disabled={videoZoom <= 1}
                              aria-label="Zoom out video"
                              style={{ background: 'transparent', border: 'none', color: '#F8FAFC', padding: 4, cursor: 'pointer', opacity: videoZoom <= 1 ? 0.4 : 1 }}
                            >
                              <ZoomOut size={15} />
                            </button>
                            <span className="tabular-nums" style={{ fontSize: '0.72rem', fontWeight: 700, color: '#F8FAFC', minWidth: 36, textAlign: 'center' }}>
                              {Math.round(videoZoom * 100)}%
                            </span>
                            <button
                              type="button"
                              onClick={() => adjustVideoZoom(0.25)}
                              disabled={videoZoom >= 3}
                              aria-label="Zoom in video"
                              style={{ background: 'transparent', border: 'none', color: '#F8FAFC', padding: 4, cursor: 'pointer', opacity: videoZoom >= 3 ? 0.4 : 1 }}
                            >
                              <ZoomIn size={15} />
                            </button>
                            {videoZoom > 1 && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setPanMode((v) => !v)}
                                  aria-label="Toggle drag pan mode"
                                  style={{
                                    borderRadius: 999,
                                    padding: '3px 8px',
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    border: '1px solid rgba(255,255,255,0.2)',
                                    background: panMode ? 'rgba(34, 197, 94, 0.85)' : 'transparent',
                                    color: panMode ? '#052214' : '#F8FAFC',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 3,
                                    cursor: 'pointer',
                                  }}
                                >
                                  <Move size={11} /> Pan
                                </button>
                                <button
                                  type="button"
                                  onClick={resetVideoZoom}
                                  aria-label="Reset zoom"
                                  style={{ background: 'transparent', border: 'none', color: '#94A3B8', padding: 4, cursor: 'pointer' }}
                                >
                                  <RotateCcw size={13} />
                                </button>
                              </>
                            )}
                          </div>
                        </div>,
                        document.body,
                      )}
                    </>
                  ) : (
                    <>
                      <div
                        style={{
                          position: 'relative',
                          width: '100%',
                          aspectRatio: playerExpanded ? '4 / 3' : '16 / 9',
                          borderRadius: 12,
                          overflow: 'hidden',
                          background: '#000',
                          border: '1px solid rgba(255,255,255,0.12)',
                        }}
                      >
                        <div
                          style={{
                            width: '100%',
                            height: '100%',
                            transform: `translate(${videoPan.x}px, ${videoPan.y}px) scale(${videoZoom})`,
                            transformOrigin: 'center center',
                            transition: panDragRef.current ? 'none' : 'transform 0.16s ease-out',
                          }}
                        >
                          <iframe
                            ref={ytIframeRef}
                            key={`${ytId}-${resumeStartSeconds}`}
                            src={embedUrl}
                            title={selectedVideo.title}
                            onLoad={subscribeYouTubeEvents}
                            style={{ width: '100%', height: '100%', border: 0 }}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
                            referrerPolicy="strict-origin-when-cross-origin"
                            allowFullScreen
                          />
                        </div>
                        {panMode && videoZoom > 1 && (
                          <div
                            onPointerDown={handlePanPointerDown}
                            onPointerMove={handlePanPointerMove}
                            onPointerUp={handlePanPointerUp}
                            onPointerCancel={handlePanPointerUp}
                            onTouchStart={handlePinchTouchStart}
                            onTouchMove={handlePinchTouchMove}
                            onTouchEnd={handlePinchTouchEnd}
                            style={{
                              position: 'absolute',
                              inset: 0,
                              zIndex: 5,
                              cursor: 'grab',
                              touchAction: 'none',
                            }}
                          />
                        )}
                      </div>

                      {/* Inline Video Zoom Controls */}
                      <div
                        className="row-between"
                        style={{
                          gap: 8,
                          padding: '6px 10px',
                          borderRadius: 10,
                          background: 'rgba(15, 23, 32, 0.78)',
                          border: '1px solid var(--border)',
                          flexWrap: 'wrap',
                        }}
                      >
                        <div className="row" style={{ gap: 6 }}>
                          <ZoomIn size={13} color="var(--primary)" />
                          <span className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                            Video Zoom
                          </span>
                          <span
                            className="badge badge-primary tabular-nums"
                            style={{ fontSize: '0.64rem', padding: '1px 6px' }}
                          >
                            {Math.round(videoZoom * 100)}%
                          </span>
                        </div>
                        <div className="row" style={{ gap: 5 }}>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 26, height: 26 }}
                            disabled={videoZoom <= 1}
                            onClick={() => adjustVideoZoom(-0.25)}
                            aria-label="Zoom out video"
                          >
                            <ZoomOut size={13} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 26, height: 26 }}
                            disabled={videoZoom >= 3}
                            onClick={() => adjustVideoZoom(0.25)}
                            aria-label="Zoom in video"
                          >
                            <ZoomIn size={13} />
                          </button>
                          {videoZoom > 1 && (
                            <>
                              <button
                                type="button"
                                className={`btn btn-sm ${panMode ? 'btn-primary' : 'btn-secondary'}`}
                                style={{ padding: '3px 8px', fontSize: '0.66rem', gap: 3 }}
                                onClick={() => setPanMode((v) => !v)}
                              >
                                <Move size={11} /> {panMode ? 'Dragging' : 'Pan'}
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                style={{ width: 26, height: 26 }}
                                onClick={resetVideoZoom}
                                aria-label="Reset zoom"
                              >
                                <RotateCcw size={12} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </>
                  )
                ) : (
                  <div
                    style={{
                      padding: 20,
                      borderRadius: 12,
                      background: selectedVideo.thumbnailColor,
                      textAlign: 'center',
                      border: '1px solid rgba(255,255,255,0.12)',
                    }}
                  >
                    <div className="text-sm font-bold" style={{ color: '#F8FAFC' }}>
                      No YouTube ID linked for this lecture
                    </div>
                    <div className="text-xs text-muted" style={{ marginTop: 4 }}>
                      Paste a YouTube lecture link above to watch distraction-free.
                    </div>
                  </div>
                )}

                <div className="col" style={{ gap: 4 }}>
                  <div className="font-bold" style={{ fontSize: '0.92rem', lineHeight: 1.3 }}>
                    {selectedVideo.title}
                  </div>
                  <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <span className="text-xs text-muted">
                      {selectedVideo.channelId === 'custom'
                        ? '🔗 Saved Link'
                        : `${selectedVideoChannel?.avatarEmoji ?? '🎓'} ${selectedVideoChannel?.name ?? 'Verified Channel'}`}
                    </span>
                    <span className="badge badge-indigo" style={{ fontSize: '0.64rem', padding: '2px 7px' }}>
                      {selectedVideo.subject}
                    </span>
                    <span className="badge badge-primary" style={{ fontSize: '0.62rem', padding: '2px 7px' }}>
                      No Shorts · No Comments
                    </span>
                    {resumeStartSeconds > 0 && (
                      <>
                        <span className="badge badge-amber tabular-nums" style={{ fontSize: '0.62rem', padding: '2px 7px' }}>
                          Resumed from {fmtTs(resumeStartSeconds)}
                        </span>
                        <button
                          type="button"
                          className="badge badge-muted"
                          style={{ fontSize: '0.62rem', padding: '2px 7px', cursor: 'pointer' }}
                          onClick={() => {
                            if (activeVideoKeyRef.current) {
                              clearVideoResumeTime(activeVideoKeyRef.current);
                            }
                            setResumeStartSeconds(0);
                            setVideoTimeSeconds(0);
                            videoTimeRef.current = 0;
                            showToast('Restarted class from 0:00', 'info');
                          }}
                        >
                          Start Over
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Inline Notes-Taking Along Video (Always visible without covering class!) */}
                {!playerFullscreen && inlineNotesVisible && (
                  <div style={{ marginTop: 4 }}>
                    <StudyNotesPanel
                      video={{
                        title: selectedVideo.title,
                        subject: selectedVideo.subject,
                        channelName: selectedVideoChannel?.name ?? 'YouTube Study',
                        youtubeId: ytId,
                      }}
                      currentTimeSeconds={videoTimeSeconds}
                      durationSeconds={videoDurationSeconds}
                      onClose={() => setInlineNotesVisible(false)}
                      onNotify={showToast}
                    />
                  </div>
                )}
              </div>
            );
          })()}

          {/* Floating AI Notes & Key Points PDF Drawer (non-blocking side panel in fullscreen!) */}
          {notesOpen &&
            createPortal(
              <div
                role="dialog"
                aria-modal="false"
                aria-label="AI Lecture Notes and PDF Export"
                onClick={playerFullscreen ? undefined : () => setNotesOpen(false)}
                style={{
                  position: 'fixed',
                  inset: 0,
                  zIndex: 100010,
                  background: playerFullscreen ? 'transparent' : 'rgba(5, 8, 12, 0.72)',
                  backdropFilter: playerFullscreen ? undefined : 'blur(6px)',
                  pointerEvents: playerFullscreen ? 'none' : 'auto',
                  display: 'flex',
                  alignItems: playerFullscreen ? 'stretch' : 'flex-end',
                  justifyContent: playerFullscreen ? 'flex-end' : 'center',
                  padding: playerFullscreen
                    ? 'max(54px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right)) max(54px, env(safe-area-inset-bottom)) 10px'
                    : '12px 12px max(12px, env(safe-area-inset-bottom))',
                }}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="popup-spring"
                  style={{
                    width: '100%',
                    maxWidth: playerFullscreen ? 360 : 480,
                    maxHeight: playerFullscreen ? '100%' : '84dvh',
                    pointerEvents: 'auto',
                    overflowY: 'auto',
                    borderRadius: 18,
                    boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
                  }}
                >
                  <StudyNotesPanel
                    video={{
                      title: selectedVideo?.title ?? 'General Study Lecture',
                      subject:
                        selectedVideo?.subject ??
                        state.subjects.find((s) => s.id === state.timer.subjectId)?.name ??
                        state.settings.examGoal ??
                        'General Study',
                      channelName: selectedVideoChannel?.name ?? 'YouTube Study',
                      youtubeId: selectedVideo ? resolveYouTubeId(selectedVideo) : null,
                    }}
                    currentTimeSeconds={videoTimeSeconds}
                    durationSeconds={videoDurationSeconds}
                    onClose={() => setNotesOpen(false)}
                    onNotify={showToast}
                  />
                </div>
              </div>,
              document.body,
            )}

          {/* Live Floating Freegain AI Doubt Drawer (works over normal & fullscreen landscape!) */}
          {liveAiOpen &&
            createPortal(
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Live Freegain AI Doubt Chat"
                onClick={() => setLiveAiOpen(false)}
                style={{
                  position: 'fixed',
                  inset: 0,
                  zIndex: 100010,
                  background: 'rgba(5, 8, 12, 0.72)',
                  backdropFilter: 'blur(6px)',
                  display: 'flex',
                  alignItems: playerFullscreen ? 'center' : 'flex-end',
                  justifyContent: playerFullscreen ? 'flex-end' : 'center',
                  padding: playerFullscreen ? 12 : '12px 12px max(12px, env(safe-area-inset-bottom))',
                }}
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="popup-spring"
                  style={{
                    width: '100%',
                    maxWidth: playerFullscreen ? 410 : 480,
                    maxHeight: playerFullscreen ? 'calc(100dvh - 24px)' : '82dvh',
                    overflowY: 'auto',
                    borderRadius: 18,
                    boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
                  }}
                >
                  <RegainAiPanel
                    video={{
                      title: selectedVideo?.title ?? 'General Study Doubt',
                      subject:
                        selectedVideo?.subject ??
                        state.subjects.find((s) => s.id === state.timer.subjectId)?.name ??
                        state.settings.examGoal ??
                        'General Study',
                      channelName:
                        selectedVideo?.channelId === 'custom'
                          ? 'Saved Link'
                          : selectedVideoChannel?.name,
                      youtubeId: resolveYouTubeId(selectedVideo),
                    }}
                    currentTimeSeconds={selectedVideo ? videoTimeSeconds : undefined}
                    durationSeconds={selectedVideo ? videoDurationSeconds : undefined}
                    onTimestampChange={selectedVideo ? setVideoTimeSeconds : undefined}
                    onClose={() => setLiveAiOpen(false)}
                    onNotify={showToast}
                  />
                </div>
              </div>,
              document.body,
            )}

          {/* Freegain AI Doubt Solver (OpenRouter, NVIDIA, Gemini, Groq, OpenAI, Claude, DeepSeek, Mistral, Custom) */}
          <RegainAiPanel
            video={{
              title: selectedVideo?.title ?? 'General Study Doubt',
              subject:
                selectedVideo?.subject ??
                state.subjects.find((s) => s.id === state.timer.subjectId)?.name ??
                state.settings.examGoal ??
                'General Study',
              channelName:
                selectedVideo?.channelId === 'custom'
                  ? 'Saved Link'
                  : selectedVideoChannel?.name,
              youtubeId: resolveYouTubeId(selectedVideo),
            }}
            currentTimeSeconds={selectedVideo ? videoTimeSeconds : undefined}
            durationSeconds={selectedVideo ? videoDurationSeconds : undefined}
            onTimestampChange={selectedVideo ? setVideoTimeSeconds : undefined}
            onNotify={showToast}
          />

          {/* Saved Links & Watch History */}
          {ytHistory.length > 0 && (
            <section className="col" style={{ gap: 8 }}>
              <div className="row-between">
                <span className="row text-xs font-bold text-muted" style={{ gap: 5, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  <Clock size={12} color="var(--primary)" /> Saved &amp; History ({ytHistory.length})
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: '2px 8px', fontSize: '0.72rem', color: 'var(--text-muted)' }}
                  onClick={clearYtHistory}
                >
                  Clear
                </button>
              </div>

              <div className="col" style={{ gap: 7 }}>
                {ytHistory.slice(0, 12).map((item) => {
                  const isActive =
                    (selectedVideo?.youtubeId && item.youtubeId === selectedVideo.youtubeId) ||
                    selectedVideo?.id === item.id;
                  return (
                    <div
                      key={`${item.id}-${item.youtubeId ?? ''}`}
                      className="card row-between"
                      style={{
                        padding: '9px 10px',
                        gap: 10,
                        borderColor: isActive ? 'var(--primary)' : undefined,
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedVideo(item);
                          recordInHistory(item, item.channelName);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          flex: 1,
                          minWidth: 0,
                          textAlign: 'left',
                        }}
                      >
                        <div
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: 9,
                            background: item.thumbnailColor || 'linear-gradient(135deg, #065F46, #0F172A)',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#F8FAFC',
                            flexShrink: 0,
                            border: '1px solid rgba(255,255,255,0.12)',
                          }}
                        >
                          <Play size={13} fill="currentColor" style={{ marginLeft: 1 }} />
                        </div>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            className="font-bold"
                            style={{
                              fontSize: '0.82rem',
                              lineHeight: 1.25,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {item.title}
                          </div>
                          <div className="row" style={{ gap: 6, marginTop: 2 }}>
                            <span className="text-xs text-muted">
                              {item.channelName ?? (item.channelId === 'custom' ? 'Saved Link' : 'Lecture')}
                            </span>
                            <span className="text-xs" style={{ color: 'var(--primary)' }}>
                              · {formatRelativeTime(item.watchedAt)}
                            </span>
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        className="icon-btn"
                        style={{ width: 26, height: 26, flexShrink: 0 }}
                        aria-label={`Remove ${item.title} from history`}
                        onClick={() => removeHistoryItem(item)}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Curated Study Videos List */}
          <section className="col" style={{ gap: 10 }}>
            <span className="text-xs font-bold text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Curated Lectures ({filteredVideos.length})
            </span>

            {filteredVideos.length === 0 ? (
              <div className="empty-state">
                <Youtube size={28} color="var(--text-subtle)" />
                <div className="empty-state-title">No matching study videos</div>
                <div className="empty-state-desc">
                  Enable more study channels above or paste a YouTube lecture link.
                </div>
              </div>
            ) : (
              filteredVideos.map((video) => {
                const channel = state.youtubeChannels.find((c) => c.id === video.channelId);
                const isSelected = selectedVideo?.id === video.id;
                return (
                  <button
                    key={video.id}
                    type="button"
                    className="card"
                    style={{
                      display: 'flex',
                      gap: 12,
                      padding: 10,
                      textAlign: 'left',
                      width: '100%',
                      borderColor: isSelected ? 'var(--primary)' : undefined,
                      transition: 'border-color 0.16s ease, transform 0.14s ease',
                    }}
                    onClick={() => {
                      setSelectedVideo(video);
                      recordInHistory(video, channel?.name);
                    }}
                  >
                    {/* Gradient Thumbnail */}
                    <div
                      style={{
                        position: 'relative',
                        width: 112,
                        height: 74,
                        borderRadius: 10,
                        background: video.thumbnailColor,
                        flexShrink: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                        border: '1px solid rgba(255,255,255,0.08)',
                      }}
                    >
                      <div
                        style={{
                          width: 28,
                          height: 28,
                          borderRadius: '50%',
                          background: 'rgba(255,255,255,0.18)',
                          backdropFilter: 'blur(4px)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: '#FFFFFF',
                        }}
                      >
                        <Play size={13} fill="currentColor" style={{ marginLeft: 1 }} />
                      </div>
                      <span
                        className="tabular-nums"
                        style={{
                          position: 'absolute',
                          bottom: 4,
                          right: 4,
                          fontSize: '0.62rem',
                          fontWeight: 700,
                          color: '#FFFFFF',
                          background: 'rgba(0,0,0,0.72)',
                          padding: '1px 5px',
                          borderRadius: 4,
                        }}
                      >
                        {video.duration}
                      </span>
                      {typeof video.progressPercent === 'number' && (
                        <div
                          style={{
                            position: 'absolute',
                            bottom: 0,
                            left: 0,
                            right: 0,
                            height: 3,
                            background: 'rgba(255,255,255,0.2)',
                          }}
                        >
                          <div
                            style={{
                              width: `${video.progressPercent}%`,
                              height: '100%',
                              background: 'var(--primary)',
                            }}
                          />
                        </div>
                      )}
                    </div>

                    {/* Details */}
                    <div className="col" style={{ gap: 5, flex: 1, minWidth: 0, justifyContent: 'center' }}>
                      <div
                        className="font-bold"
                        style={{
                          fontSize: '0.84rem',
                          lineHeight: 1.3,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {video.title}
                      </div>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <span className="badge badge-muted" style={{ fontSize: '0.64rem', padding: '2px 7px' }}>
                          {channel?.avatarEmoji} {channel?.name ?? 'Channel'}
                        </span>
                        <span className="badge badge-teal" style={{ fontSize: '0.64rem', padding: '2px 7px' }}>
                          {video.subject}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </section>
        </div>
      )}
    </div>
  );
}
