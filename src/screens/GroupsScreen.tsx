import { useMemo, useState } from 'react';
import {
  Bell,
  Check,
  Clock,
  Crown,
  Flame,
  Plus,
  Search,
  Sparkles,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { RegaAvatar } from '../components/ui/RegaAvatar';
import { useRegain } from '../context/RegainContext';
import type { FocusGroup, StudyBuddy } from '../types/regain';

type GroupsSubTab = 'rooms' | 'squad' | 'leaderboard';

interface BuddyWithGroup extends StudyBuddy {
  groupId: string;
  groupName: string;
  groupColor: string;
  idleMinutes: number;
}

interface LeaderboardEntry {
  id: string;
  name: string;
  avatarEmoji: string;
  exam: string;
  streakDays: number;
  focusMinutes: number;
  isYou: boolean;
  status: 'focusing' | 'break' | 'idle';
}

const ACCENT_OPTIONS = ['#22C55E', '#14B8A6', '#6366F1', '#38BDF8', '#F59E0B', '#EC4899'];
const REACTION_EMOJIS = ['🔥', '💪', '👏'] as const;

function formatMinutes(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function getAvgFocusHours(group: FocusGroup): string {
  // Realistic per-active-member daily average derived from live room stats
  const activePool = Math.max(1, group.liveFocusingCount * 1.9);
  const avg = Math.min(7.4, Math.max(1.8, group.totalHoursToday / activePool));
  return avg.toFixed(1);
}

function getIdleMinutes(buddyId: string): number {
  const hash = buddyId.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return 8 + (hash % 37);
}

export function GroupsScreen() {
  const { state, toggleJoinGroup, nudgeBuddy, reactToBuddy, setActiveFocusGroup, setActiveTab, showToast } =
    useRegain();

  const [subTab, setSubTab] = useState<GroupsSubTab>('rooms');
  const [searchQuery, setSearchQuery] = useState('');
  const [squadFilter, setSquadFilter] = useState<'joined' | 'all'>('joined');
  const [leaderboardPeriod, setLeaderboardPeriod] = useState<'today' | 'week'>('today');

  // Local state for newly created custom rooms (keeps context untouched)
  const [customGroups, setCustomGroups] = useState<FocusGroup[]>([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<'create' | 'invite'>('create');
  const [newName, setNewName] = useState('');
  const [newExam, setNewExam] = useState(state.settings.examGoal || 'JEE');
  const [newDesc, setNewDesc] = useState('');
  const [newColor, setNewColor] = useState(ACCENT_OPTIONS[0]);
  const [inviteCode, setInviteCode] = useState('');

  // Track local nudged / reaction feedback states
  const [localNudged, setLocalNudged] = useState<Record<string, boolean>>({});
  const [activeBurst, setActiveBurst] = useState<Record<string, string>>({});

  const allGroups = useMemo(() => [...customGroups, ...state.groups], [customGroups, state.groups]);

  const totalLive = useMemo(
    () => allGroups.reduce((sum, g) => sum + g.liveFocusingCount, 0),
    [allGroups],
  );

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allGroups;
    return allGroups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.exam.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q),
    );
  }, [allGroups, searchQuery]);

  const buddies = useMemo<BuddyWithGroup[]>(() => {
    const source = squadFilter === 'joined' ? allGroups.filter((g) => g.joined) : allGroups;
    const list: BuddyWithGroup[] = [];
    source.forEach((group) => {
      group.buddies.forEach((b) => {
        list.push({
          ...b,
          groupId: group.id,
          groupName: group.name,
          groupColor: group.color,
          idleMinutes: getIdleMinutes(b.id),
        });
      });
    });
    // Sort focusing first, then break, then idle, tie-break by focus minutes
    const order = { focusing: 0, break: 1, idle: 2 };
    return list.sort((a, b) => order[a.status] - order[b.status] || b.focusMinutesToday - a.focusMinutesToday);
  }, [allGroups, squadFilter]);

  const leaderboardEntries = useMemo<LeaderboardEntry[]>(() => {
    const multiplier = leaderboardPeriod === 'week' ? 5.6 : 1;
    const youMinutes =
      leaderboardPeriod === 'week'
        ? Math.max(
            state.todayFocusMinutes,
            state.dailyUsage.reduce((sum, d) => sum + d.focusMinutes, 0),
          )
        : state.todayFocusMinutes;

    const entries: LeaderboardEntry[] = [];
    allGroups.forEach((g) => {
      g.buddies.forEach((b) => {
        const weeklyBoost = 0.85 + ((b.streakDays % 7) * 0.05);
        entries.push({
          id: b.id,
          name: b.name,
          avatarEmoji: b.avatarEmoji,
          exam: b.exam,
          streakDays: b.streakDays,
          focusMinutes: Math.round(b.focusMinutesToday * multiplier * (leaderboardPeriod === 'week' ? weeklyBoost : 1)),
          isYou: false,
          status: b.status,
        });
      });
    });

    entries.push({
      id: 'you-live',
      name: state.settings.userName || 'You',
      avatarEmoji: '🦉',
      exam: `${state.settings.examGoal} ${state.settings.targetYear}`,
      streakDays: state.streakDays,
      focusMinutes: youMinutes,
      isYou: true,
      status: state.timer.status === 'running' ? 'focusing' : 'idle',
    });

    return entries.sort((a, b) => b.focusMinutes - a.focusMinutes || b.streakDays - a.streakDays);
  }, [allGroups, leaderboardPeriod, state.dailyUsage, state.settings, state.streakDays, state.timer.status, state.todayFocusMinutes]);

  const handleToggleJoin = (group: FocusGroup) => {
    const isCustom = customGroups.some((g) => g.id === group.id);
    if (isCustom) {
      setCustomGroups((prev) =>
        prev.map((g) =>
          g.id === group.id
            ? { ...g, joined: !g.joined, membersCount: Math.max(1, g.membersCount + (g.joined ? -1 : 1)) }
            : g,
        ),
      );
      showToast(group.joined ? `Left ${group.name}.` : `Joined ${group.name}!`, 'success');
      return;
    }
    toggleJoinGroup(group.id);
  };

  const handleStudyTogether = (group: FocusGroup) => {
    if (!group.joined) {
      handleToggleJoin(group);
    }
    setActiveFocusGroup(group.id);
    showToast(`Focusing with ${group.name} (${group.liveFocusingCount.toLocaleString()} live)`, 'success');
    setActiveTab('focus');
  };

  const handleNudge = (buddy: BuddyWithGroup) => {
    const isCustom = customGroups.some((g) => g.id === buddy.groupId);
    setLocalNudged((prev) => ({ ...prev, [buddy.id]: true }));
    if (isCustom) {
      showToast(`Nudged ${buddy.name.split(' ')[0]} to jump back into focus!`, 'warning');
    } else {
      nudgeBuddy(buddy.groupId, buddy.id);
    }
  };

  const handleReact = (buddy: BuddyWithGroup, emoji: string) => {
    const isCustom = customGroups.some((g) => g.id === buddy.groupId);
    setActiveBurst((prev) => ({ ...prev, [buddy.id]: emoji }));
    window.setTimeout(() => {
      setActiveBurst((prev) => {
        if (prev[buddy.id] !== emoji) return prev;
        const next = { ...prev };
        delete next[buddy.id];
        return next;
      });
    }, 650);

    if (isCustom) {
      showToast(`Sent ${emoji} to ${buddy.name.split(' ')[0]}!`, 'success');
    } else {
      reactToBuddy(buddy.groupId, buddy.id);
    }
  };

  const handleCreateGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (createMode === 'invite') {
      const code = inviteCode.trim().toUpperCase();
      if (code.length < 4) {
        showToast('Enter a valid invite code (at least 4 characters).', 'warning');
        return;
      }
      const joinedRoom: FocusGroup = {
        id: `grp-invite-${Date.now()}`,
        name: `Study Room ${code}`,
        exam: state.settings.examGoal || 'General',
        description: `Private invite-only room joined with code ${code}.`,
        membersCount: 14,
        liveFocusingCount: 5,
        totalHoursToday: 26,
        color: '#14B8A6',
        badge: '🔑 Invite',
        joined: true,
        buddies: [
          {
            id: `b-inv-${Date.now()}`,
            name: 'Karan Mehta',
            avatarEmoji: '🎧',
            exam: state.settings.examGoal || 'JEE',
            status: 'focusing',
            focusMinutesToday: 140,
            streakDays: 9,
            currentSubject: 'Revision',
            reactions: 4,
          },
        ],
      };
      setCustomGroups((prev) => [joinedRoom, ...prev]);
      setInviteCode('');
      setCreateOpen(false);
      showToast(`Joined private room "${joinedRoom.name}"!`, 'success');
      return;
    }

    const trimmedName = newName.trim();
    if (!trimmedName) {
      showToast('Give your study group a name.', 'warning');
      return;
    }

    const created: FocusGroup = {
      id: `grp-custom-${Date.now()}`,
      name: trimmedName,
      exam: newExam.trim() || 'Focus',
      description: newDesc.trim() || 'Private accountability squad focused on distraction-free sprints.',
      membersCount: 1,
      liveFocusingCount: 1,
      totalHoursToday: Math.max(1, Math.round(state.todayFocusMinutes / 60)),
      color: newColor,
      badge: '✨ New Room',
      joined: true,
      buddies: [],
    };
    setCustomGroups((prev) => [created, ...prev]);
    setNewName('');
    setNewDesc('');
    setCreateOpen(false);
    showToast(`Created "${created.name}"! Invite friends anytime.`, 'success');
  };

  const youRankIndex = leaderboardEntries.findIndex((e) => e.isYou);
  const youEntry = leaderboardEntries[youRankIndex];
  const podiumOrder = [leaderboardEntries[1], leaderboardEntries[0], leaderboardEntries[2]].filter(Boolean);
  const podiumRanks = [2, 1, 3];

  const focusingCountInSquad = buddies.filter((b) => b.status === 'focusing').length;

  return (
    <div className="screen">
      {/* Header */}
      <header className="screen-header">
        <div>
          <h1 className="screen-title">Study Groups</h1>
          <div className="row" style={{ gap: 6, marginTop: 3 }}>
            <span
              className="animate-pulse-ring"
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: 'var(--primary)',
                boxShadow: '0 0 8px var(--primary-glow)',
                display: 'inline-block',
                flexShrink: 0,
              }}
            />
            <span className="screen-subtitle tabular-nums" style={{ marginTop: 0 }}>
              {totalLive >= 2400 ? `${(Math.floor(totalLive / 100) * 100).toLocaleString()}+` : '2,400+'} studying now
            </span>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-sm"
          onClick={() => setCreateOpen((prev) => !prev)}
          style={{
            borderRadius: 'var(--radius-full)',
            background: createOpen ? 'var(--surface-elevated)' : 'var(--primary-soft)',
            color: createOpen ? 'var(--text)' : 'var(--primary)',
            border: `1px solid ${createOpen ? 'var(--border-strong)' : 'rgba(34, 197, 94, 0.35)'}`,
            padding: '8px 13px',
            whiteSpace: 'nowrap',
          }}
        >
          {createOpen ? <X size={15} /> : <Plus size={15} />}
          <span>{createOpen ? 'Close' : 'Join / Create'}</span>
        </button>
      </header>

      {/* Inline Join / Create Group Drawer */}
      {createOpen && (
        <section
          className="card-glass col"
          style={{
            gap: 12,
            borderColor: 'rgba(34, 197, 94, 0.28)',
            animation: 'slideDown 0.22s var(--ease-out)',
          }}
        >
          <div className="row-between">
            <div>
              <h2 className="card-title">Create or Join a Room</h2>
              <p className="card-caption">Study privately with friends or start an exam squad.</p>
            </div>
            <div
              className="pill-tabs"
              style={{ width: 'auto', padding: 3, gap: 2, background: 'var(--bg)' }}
            >
              <button
                type="button"
                className={`pill-tab ${createMode === 'create' ? 'active-primary' : ''}`}
                onClick={() => setCreateMode('create')}
                style={{ padding: '5px 10px', fontSize: '0.75rem' }}
              >
                Create
              </button>
              <button
                type="button"
                className={`pill-tab ${createMode === 'invite' ? 'active-primary' : ''}`}
                onClick={() => setCreateMode('invite')}
                style={{ padding: '5px 10px', fontSize: '0.75rem' }}
              >
                Invite Code
              </button>
            </div>
          </div>

          <form onSubmit={handleCreateGroup} className="col" style={{ gap: 10 }}>
            {createMode === 'create' ? (
              <>
                <div className="row" style={{ gap: 8 }}>
                  <input
                    className="input"
                    type="text"
                    placeholder="Group name (e.g. 5AM JEE Club)"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    style={{ flex: 2 }}
                  />
                  <input
                    className="input"
                    type="text"
                    placeholder="Exam"
                    value={newExam}
                    onChange={(e) => setNewExam(e.target.value)}
                    style={{ flex: 1 }}
                  />
                </div>
                <input
                  className="input"
                  type="text"
                  placeholder="Short goal or focus rule (optional)"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                />
                <div className="row-between">
                  <div className="row" style={{ gap: 8 }}>
                    <span className="text-xs text-muted font-semibold">Accent</span>
                    {ACCENT_OPTIONS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setNewColor(hex)}
                        aria-label={`Select accent color ${hex}`}
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: '50%',
                          background: hex,
                          border: newColor === hex ? '2px solid #FFFFFF' : '2px solid transparent',
                          boxShadow: newColor === hex ? `0 0 10px ${hex}` : 'none',
                          transform: newColor === hex ? 'scale(1.12)' : 'scale(1)',
                          transition: 'transform 0.15s ease',
                        }}
                      />
                    ))}
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm">
                    <Sparkles size={14} />
                    <span>Create Room</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="row" style={{ gap: 8 }}>
                <input
                  className="input tabular-nums"
                  type="text"
                  placeholder="Enter code (e.g. FOCUS27)"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  style={{ flex: 1, letterSpacing: '0.08em', textTransform: 'uppercase' }}
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  Join Room
                </button>
              </div>
            )}
          </form>
        </section>
      )}

      {/* Segmented Pill Tabs */}
      <div className="pill-tabs" role="tablist" aria-label="Groups sections">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'rooms'}
          className={`pill-tab ${subTab === 'rooms' ? 'active-primary' : ''}`}
          onClick={() => setSubTab('rooms')}
        >
          <Users size={14} />
          <span>Focus Rooms</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'squad'}
          className={`pill-tab ${subTab === 'squad' ? 'active-primary' : ''}`}
          onClick={() => setSubTab('squad')}
        >
          <Flame size={14} />
          <span>My Squad</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'leaderboard'}
          className={`pill-tab ${subTab === 'leaderboard' ? 'active-primary' : ''}`}
          onClick={() => setSubTab('leaderboard')}
        >
          <Trophy size={14} />
          <span>Leaderboard</span>
        </button>
      </div>

      {/* TAB 1: FOCUS ROOMS */}
      {subTab === 'rooms' && (
        <div className="col" style={{ gap: 12 }}>
          {/* Search filter */}
          <div style={{ position: 'relative' }}>
            <Search
              size={16}
              style={{
                position: 'absolute',
                left: 13,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-subtle)',
                pointerEvents: 'none',
              }}
            />
            <input
              type="text"
              className="input"
              placeholder="Search JEE, NEET, UPSC, Coders..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ paddingLeft: 38, borderRadius: 'var(--radius-full)' }}
            />
          </div>

          {filteredGroups.length === 0 ? (
            <div className="empty-state">
              <Users size={28} color="var(--text-subtle)" />
              <div className="empty-state-title">No study rooms match</div>
              <div className="empty-state-desc">Try searching a different exam or create your own room above.</div>
            </div>
          ) : (
            filteredGroups.map((group) => {
              const isActiveRoom = state.timer.activeGroupId === group.id;
              const avgHours = getAvgFocusHours(group);

              return (
                <article
                  key={group.id}
                  className="card col"
                  style={{
                    gap: 12,
                    position: 'relative',
                    overflow: 'hidden',
                    borderColor: isActiveRoom ? `${group.color}66` : undefined,
                  }}
                >
                  {/* Subtle top-left accent glow */}
                  <div
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      top: -36,
                      right: -36,
                      width: 110,
                      height: 110,
                      borderRadius: '50%',
                      background: `radial-gradient(circle, ${group.color}22, transparent 70%)`,
                      pointerEvents: 'none',
                    }}
                  />

                  <div className="row-between" style={{ alignItems: 'flex-start' }}>
                    <div className="col" style={{ gap: 5, flex: 1, minWidth: 0 }}>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <span
                          className="badge"
                          style={{
                            background: `${group.color}20`,
                            color: group.color,
                            border: `1px solid ${group.color}38`,
                          }}
                        >
                          {group.exam}
                        </span>
                        <span className="badge badge-muted">{group.badge}</span>
                        {isActiveRoom && (
                          <span className="badge badge-primary">Active Room</span>
                        )}
                      </div>
                      <h3 style={{ fontSize: '1.05rem', color: 'var(--text)' }}>{group.name}</h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleJoin(group)}
                      className={`btn btn-sm ${group.joined ? 'btn-secondary' : ''}`}
                      style={
                        group.joined
                          ? {
                              borderColor: 'rgba(34, 197, 94, 0.35)',
                              color: 'var(--primary)',
                              background: 'var(--primary-soft)',
                              borderRadius: 'var(--radius-full)',
                              flexShrink: 0,
                            }
                          : {
                              background: 'var(--surface-elevated)',
                              border: '1px solid var(--border-strong)',
                              color: 'var(--text)',
                              borderRadius: 'var(--radius-full)',
                              flexShrink: 0,
                            }
                      }
                    >
                      {group.joined && <Check size={13} />}
                      <span>{group.joined ? 'Joined' : 'Join'}</span>
                    </button>
                  </div>

                  <p className="text-sm text-muted" style={{ lineHeight: 1.45 }}>
                    {group.description}
                  </p>

                  {/* Metrics Row */}
                  <div
                    className="row-between"
                    style={{
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-md)',
                      background: 'var(--surface-elevated)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div className="row" style={{ gap: 6 }}>
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: '50%',
                          background: 'var(--primary)',
                          boxShadow: '0 0 6px var(--primary-glow)',
                        }}
                      />
                      <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--text)' }}>
                        {group.liveFocusingCount.toLocaleString()} live
                      </span>
                    </div>

                    <div className="row" style={{ gap: 4 }}>
                      <Clock size={12} color="var(--text-muted)" />
                      <span className="text-xs text-muted tabular-nums font-semibold">
                        {avgHours}h avg
                      </span>
                    </div>

                    <div className="row" style={{ gap: 4 }}>
                      <Users size={12} color="var(--text-muted)" />
                      <span className="text-xs text-muted tabular-nums font-semibold">
                        {group.membersCount.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  {/* Footer: Overlapping avatars + Study Together CTA */}
                  <div className="row-between">
                    <div className="row" style={{ gap: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center' }}>
                        {(group.buddies.length > 0 ? group.buddies.slice(0, 4) : []).map((b, idx) => (
                          <div
                            key={b.id}
                            title={b.name}
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: '50%',
                              background: 'var(--surface-elevated)',
                              border: `2px solid var(--surface)`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '0.88rem',
                              marginLeft: idx === 0 ? 0 : -8,
                              zIndex: 5 - idx,
                            }}
                          >
                            {b.avatarEmoji}
                          </div>
                        ))}
                        {group.buddies.length === 0 && (
                          <div
                            style={{
                              width: 28,
                              height: 28,
                              borderRadius: '50%',
                              background: 'var(--primary-soft)',
                              border: '2px solid var(--surface)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '0.8rem',
                            }}
                          >
                            🦉
                          </div>
                        )}
                      </div>
                      <span className="text-xs text-muted" style={{ marginLeft: 8 }}>
                        {group.totalHoursToday.toLocaleString()}h today
                      </span>
                    </div>

                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleStudyTogether(group)}
                      style={{ borderRadius: 'var(--radius-full)', padding: '7px 14px' }}
                    >
                      <Zap size={13} />
                      <span>Study Together</span>
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: MY SQUAD */}
      {subTab === 'squad' && (
        <div className="col" style={{ gap: 12 }}>
          {/* Squad encouragement hero card */}
          <div
            className="card row-between"
            style={{
              background:
                'linear-gradient(135deg, rgba(34, 197, 94, 0.14) 0%, rgba(20, 184, 166, 0.08) 100%)',
              borderColor: 'rgba(34, 197, 94, 0.25)',
            }}
          >
            <div className="row" style={{ gap: 12, flex: 1 }}>
              <RegaAvatar mood="happy" size={46} />
              <div className="col" style={{ gap: 2 }}>
                <span className="font-bold text-sm" style={{ color: 'var(--text)' }}>
                  {focusingCountInSquad} buddies in deep focus
                </span>
                <span className="text-xs text-muted">
                  Nudge idle friends or drop a cheer to keep the streak alive.
                </span>
              </div>
            </div>
          </div>

          {/* Filter pills */}
          <div className="row" style={{ gap: 8 }}>
            <button
              type="button"
              className={`badge ${squadFilter === 'joined' ? 'badge-primary' : 'badge-muted'}`}
              onClick={() => setSquadFilter('joined')}
              style={{ padding: '6px 12px', cursor: 'pointer', border: squadFilter === 'joined' ? '1px solid rgba(34,197,94,0.35)' : undefined }}
            >
              Joined Rooms
            </button>
            <button
              type="button"
              className={`badge ${squadFilter === 'all' ? 'badge-primary' : 'badge-muted'}`}
              onClick={() => setSquadFilter('all')}
              style={{ padding: '6px 12px', cursor: 'pointer', border: squadFilter === 'all' ? '1px solid rgba(34,197,94,0.35)' : undefined }}
            >
              All Buddies
            </button>
          </div>

          {buddies.length === 0 ? (
            <div className="empty-state">
              <Flame size={28} color="var(--text-subtle)" />
              <div className="empty-state-title">Your squad is quiet</div>
              <div className="empty-state-desc">Join a Focus Room to see live buddies and cheer them on.</div>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setSubTab('rooms')}
              >
                Explore Focus Rooms
              </button>
            </div>
          ) : (
            buddies.map((buddy) => {
              const isNudged = Boolean(localNudged[buddy.id] || buddy.lastNudgedAt);
              const statusColor =
                buddy.status === 'focusing'
                  ? 'var(--primary)'
                  : buddy.status === 'break'
                    ? 'var(--teal)'
                    : 'var(--amber)';
              const statusText =
                buddy.status === 'focusing'
                  ? `Focusing · ${buddy.currentSubject || 'Deep Work'}`
                  : buddy.status === 'break'
                    ? `On break · ${buddy.currentSubject || 'Rest'}`
                    : `Idle · ${buddy.idleMinutes}m ago`;

              return (
                <article key={`${buddy.groupId}-${buddy.id}`} className="card col" style={{ gap: 10 }}>
                  <div className="row-between">
                    <div className="row" style={{ gap: 11, minWidth: 0, flex: 1 }}>
                      {/* Avatar with live status ring */}
                      <div style={{ position: 'relative', flexShrink: 0 }}>
                        <div
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: '50%',
                            background: 'var(--surface-elevated)',
                            border: `2px solid ${statusColor}`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '1.35rem',
                            boxShadow: buddy.status === 'focusing' ? '0 0 12px var(--primary-glow)' : undefined,
                          }}
                        >
                          {buddy.avatarEmoji}
                        </div>
                        <span
                          style={{
                            position: 'absolute',
                            right: 1,
                            bottom: 1,
                            width: 11,
                            height: 11,
                            borderRadius: '50%',
                            background: statusColor,
                            border: '2px solid var(--surface)',
                          }}
                        />
                      </div>

                      <div className="col" style={{ gap: 2, minWidth: 0 }}>
                        <div className="row" style={{ gap: 6 }}>
                          <span
                            className="font-bold text-sm"
                            style={{
                              color: 'var(--text)',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {buddy.name}
                          </span>
                          <span className="badge badge-muted" style={{ padding: '2px 7px', fontSize: '0.66rem' }}>
                            {buddy.exam}
                          </span>
                        </div>

                        <span
                          className="text-xs font-semibold"
                          style={{
                            color: buddy.status === 'focusing' ? 'var(--primary)' : buddy.status === 'idle' ? 'var(--amber)' : 'var(--teal)',
                          }}
                        >
                          {statusText}
                        </span>
                      </div>
                    </div>

                    {/* Focus stats on right */}
                    <div className="col" style={{ alignItems: 'flex-end', gap: 2, flexShrink: 0 }}>
                      <span className="font-bold text-sm tabular-nums" style={{ color: 'var(--text)' }}>
                        {formatMinutes(buddy.focusMinutesToday)}
                      </span>
                      <span className="text-xs tabular-nums" style={{ color: 'var(--amber)', fontWeight: 600 }}>
                        🔥 {buddy.streakDays}d
                      </span>
                    </div>
                  </div>

                  {/* Action row: Quick emoji reactions + Nudge button */}
                  <div
                    className="row-between"
                    style={{
                      paddingTop: 8,
                      borderTop: '1px solid var(--border)',
                    }}
                  >
                    <div className="row" style={{ gap: 6 }}>
                      {REACTION_EMOJIS.map((emoji) => {
                        const bursting = activeBurst[buddy.id] === emoji;
                        return (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => handleReact(buddy, emoji)}
                            aria-label={`Send ${emoji} to ${buddy.name}`}
                            style={{
                              padding: '5px 9px',
                              borderRadius: 'var(--radius-full)',
                              background: bursting ? 'var(--primary-soft)' : 'var(--surface-elevated)',
                              border: `1px solid ${bursting ? 'rgba(34, 197, 94, 0.45)' : 'var(--border)'}`,
                              fontSize: '0.84rem',
                              transform: bursting ? 'scale(1.18)' : 'scale(1)',
                              transition: 'transform 0.16s var(--ease-out), background 0.15s ease',
                            }}
                          >
                            {emoji}
                          </button>
                        );
                      })}
                      <span className="text-xs text-muted tabular-nums" style={{ marginLeft: 2 }}>
                        {buddy.reactions}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleNudge(buddy)}
                      className="btn btn-sm"
                      style={{
                        borderRadius: 'var(--radius-full)',
                        padding: '6px 12px',
                        fontSize: '0.76rem',
                        background: isNudged ? 'var(--amber-soft)' : 'var(--surface-elevated)',
                        color: isNudged ? 'var(--amber)' : 'var(--text)',
                        border: `1px solid ${isNudged ? 'rgba(245, 158, 11, 0.4)' : 'var(--border-strong)'}`,
                      }}
                    >
                      {isNudged ? <Check size={13} /> : <Bell size={13} />}
                      <span>{isNudged ? 'Nudged' : 'Nudge'}</span>
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: LEADERBOARD */}
      {subTab === 'leaderboard' && (
        <div className="col" style={{ gap: 14 }}>
          {/* Scope toggle + Your standing summary */}
          <div className="row-between">
            <div className="row" style={{ gap: 6 }}>
              <Trophy size={16} color="var(--amber)" />
              <span className="font-bold text-sm">Top Focusers</span>
            </div>
            <div className="pill-tabs" style={{ width: 'auto', padding: 3, gap: 2 }}>
              <button
                type="button"
                className={`pill-tab ${leaderboardPeriod === 'today' ? 'active' : ''}`}
                onClick={() => setLeaderboardPeriod('today')}
                style={{ padding: '5px 12px', fontSize: '0.74rem' }}
              >
                Today
              </button>
              <button
                type="button"
                className={`pill-tab ${leaderboardPeriod === 'week' ? 'active' : ''}`}
                onClick={() => setLeaderboardPeriod('week')}
                style={{ padding: '5px 12px', fontSize: '0.74rem' }}
              >
                This Week
              </button>
            </div>
          </div>

          {/* Your live standing banner */}
          {youEntry && (
            <div
              className="card row-between"
              style={{
                background: 'linear-gradient(135deg, rgba(34, 197, 94, 0.14), rgba(19, 26, 34, 0.9))',
                borderColor: 'rgba(34, 197, 94, 0.35)',
                padding: '12px 14px',
              }}
            >
              <div className="row" style={{ gap: 10 }}>
                <div
                  className="tabular-nums font-bold"
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--primary-soft)',
                    color: 'var(--primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.9rem',
                  }}
                >
                  #{youRankIndex + 1}
                </div>
                <div className="col" style={{ gap: 1 }}>
                  <span className="font-bold text-sm">Your Standing ({youEntry.name})</span>
                  <span className="text-xs text-muted">
                    🔥 {youEntry.streakDays}d streak · {youEntry.exam}
                  </span>
                </div>
              </div>
              <span className="font-bold tabular-nums" style={{ color: 'var(--primary)', fontSize: '1.05rem' }}>
                {formatMinutes(youEntry.focusMinutes)}
              </span>
            </div>
          )}

          {/* Top 3 Podium Cards */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1.12fr 1fr',
              gap: 8,
              alignItems: 'end',
              paddingTop: 10,
            }}
          >
            {podiumOrder.map((entry, idx) => {
              const rank = podiumRanks[idx];
              const isFirst = rank === 1;
              const isSecond = rank === 2;
              const palette = isFirst
                ? {
                    border: 'rgba(245, 158, 11, 0.55)',
                    bg: 'linear-gradient(180deg, rgba(245, 158, 11, 0.18) 0%, var(--surface) 100%)',
                    accent: '#FBBF24',
                    glow: '0 6px 24px rgba(245, 158, 11, 0.22)',
                    height: 158,
                  }
                : isSecond
                  ? {
                      border: 'rgba(148, 163, 184, 0.42)',
                      bg: 'linear-gradient(180deg, rgba(148, 163, 184, 0.15) 0%, var(--surface) 100%)',
                      accent: '#CBD5E1',
                      glow: 'none',
                      height: 138,
                    }
                  : {
                      border: 'rgba(217, 119, 6, 0.42)',
                      bg: 'linear-gradient(180deg, rgba(180, 83, 9, 0.16) 0%, var(--surface) 100%)',
                      accent: '#FDBA74',
                      glow: 'none',
                      height: 130,
                    };

              return (
                <div
                  key={entry.id}
                  style={{
                    minHeight: palette.height,
                    background: palette.bg,
                    border: `1px solid ${entry.isYou ? 'var(--primary)' : palette.border}`,
                    borderRadius: 'var(--radius-lg)',
                    padding: '12px 8px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    textAlign: 'center',
                    boxShadow: palette.glow,
                    position: 'relative',
                  }}
                >
                  {isFirst && (
                    <div
                      style={{
                        position: 'absolute',
                        top: -13,
                        background: 'var(--surface)',
                        borderRadius: '50%',
                        padding: 4,
                        border: '1px solid rgba(245, 158, 11, 0.5)',
                        display: 'flex',
                      }}
                    >
                      <Crown size={16} color="#FBBF24" fill="#FBBF24" />
                    </div>
                  )}

                  <span
                    className="tabular-nums font-bold"
                    style={{
                      fontSize: '0.7rem',
                      color: palette.accent,
                      letterSpacing: '0.04em',
                      marginTop: isFirst ? 6 : 0,
                    }}
                  >
                    #{rank}
                  </span>

                  <div
                    style={{
                      width: isFirst ? 46 : 38,
                      height: isFirst ? 46 : 38,
                      borderRadius: '50%',
                      background: 'var(--surface-elevated)',
                      border: `2px solid ${palette.accent}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: isFirst ? '1.4rem' : '1.15rem',
                    }}
                  >
                    {entry.avatarEmoji}
                  </div>

                  <div className="col" style={{ gap: 2, width: '100%' }}>
                    <span
                      className="font-bold text-xs"
                      style={{
                        color: 'var(--text)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {entry.isYou ? 'You' : entry.name.split(' ')[0]}
                    </span>
                    <span className="font-bold tabular-nums text-xs" style={{ color: palette.accent }}>
                      {formatMinutes(entry.focusMinutes)}
                    </span>
                    <span className="text-xs text-muted tabular-nums" style={{ fontSize: '0.68rem' }}>
                      🔥 {entry.streakDays}d
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Ranked list rows */}
          <div className="card col" style={{ padding: 6, gap: 4 }}>
            {leaderboardEntries.map((entry, idx) => {
              const rank = idx + 1;
              return (
                <div
                  key={entry.id}
                  className="row-between"
                  style={{
                    padding: '10px 10px',
                    borderRadius: 'var(--radius-md)',
                    background: entry.isYou ? 'var(--primary-soft)' : 'transparent',
                    border: entry.isYou ? '1px solid rgba(34, 197, 94, 0.38)' : '1px solid transparent',
                  }}
                >
                  <div className="row" style={{ gap: 10, minWidth: 0, flex: 1 }}>
                    <span
                      className="tabular-nums font-bold text-xs"
                      style={{
                        width: 22,
                        textAlign: 'center',
                        color:
                          rank === 1
                            ? '#FBBF24'
                            : rank === 2
                              ? '#CBD5E1'
                              : rank === 3
                                ? '#FDBA74'
                                : 'var(--text-muted)',
                      }}
                    >
                      {rank}
                    </span>

                    <div
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: '50%',
                        background: entry.isYou ? 'rgba(34, 197, 94, 0.2)' : 'var(--surface-elevated)',
                        border: entry.isYou ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '1.05rem',
                        flexShrink: 0,
                      }}
                    >
                      {entry.avatarEmoji}
                    </div>

                    <div className="col" style={{ gap: 1, minWidth: 0 }}>
                      <div className="row" style={{ gap: 6 }}>
                        <span
                          className="font-bold text-sm"
                          style={{
                            color: entry.isYou ? 'var(--primary)' : 'var(--text)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {entry.name}
                        </span>
                        {entry.isYou && (
                          <span
                            className="badge badge-primary"
                            style={{ padding: '1px 6px', fontSize: '0.62rem' }}
                          >
                            YOU
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-muted">{entry.exam}</span>
                    </div>
                  </div>

                  <div className="row" style={{ gap: 12, flexShrink: 0 }}>
                    <span className="text-xs tabular-nums font-semibold" style={{ color: 'var(--amber)' }}>
                      🔥 {entry.streakDays}d
                    </span>
                    <span
                      className="font-bold text-sm tabular-nums"
                      style={{
                        minWidth: 52,
                        textAlign: 'right',
                        color: entry.isYou ? 'var(--primary)' : 'var(--text)',
                      }}
                    >
                      {formatMinutes(entry.focusMinutes)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
