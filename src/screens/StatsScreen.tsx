import { useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  Flame,
  Lock,
  Play,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { RegaAvatar } from '../components/ui/RegaAvatar';
import { useRegain } from '../context/RegainContext';
import { getLocalDateKey } from '../utils/dateKey';
import type { StudyStamp } from '../types/regain';

type RangeKey = 'today' | 'week' | 'month';

interface ChartBarDatum {
  day: string;
  date: string;
  productive: number;
  distracted: number;
  focus: number;
  other: number;
}

interface SubjectSlice {
  id: string;
  name: string;
  color: string;
  minutes: number;
  percent: number;
}

function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function formatShortDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function StatsScreen() {
  const { state, setActiveTab } = useRegain();
  const [range, setRange] = useState<RangeKey>('week');
  const [activeBarIdx, setActiveBarIdx] = useState<number>(Math.max(0, state.dailyUsage.length - 1));
  const [activeHeatmapIdx, setActiveHeatmapIdx] = useState<number | null>(null);
  const [selectedStamp, setSelectedStamp] = useState<StudyStamp | null>(null);

  const hasSessions = state.sessions.length > 0;

  // Live distracted & other minutes from Android UsageEvents via blockedApps
  const liveAppUsage = useMemo(() => {
    const distracted = state.blockedApps
      .filter((a) => a.category === 'distracted')
      .reduce((sum, a) => sum + a.usedMinutesToday, 0);
    const other = state.blockedApps
      .filter((a) => a.category === 'other')
      .reduce((sum, a) => sum + a.usedMinutesToday, 0);
    return { distracted, other };
  }, [state.blockedApps]);

  // Derived real metrics based on range — zero hardcoded demo fallbacks
  const heroStats = useMemo(() => {
    const emptyDay = { distractedMinutes: 0, productiveMinutes: 0, otherMinutes: 0, focusMinutes: 0 };
    const usage = state.dailyUsage.map((d, idx) =>
      idx === state.dailyUsage.length - 1
        ? {
            ...d,
            distractedMinutes: Math.max(d.distractedMinutes, liveAppUsage.distracted),
            otherMinutes: Math.max(d.otherMinutes, liveAppUsage.other),
            focusMinutes: Math.max(d.focusMinutes, state.todayFocusMinutes),
            productiveMinutes: Math.max(d.productiveMinutes, state.todayFocusMinutes),
          }
        : d,
    );

    const first = usage[0] ?? emptyDay;
    const last = usage[usage.length - 1] ?? emptyDay;
    const prev = usage[usage.length - 2] ?? emptyDay;

    if (range === 'today') {
      const fromMin = prev.distractedMinutes;
      const toMin = last.distractedMinutes;
      const hasComparison = fromMin > 0;
      const changePct = hasComparison ? Math.round(((toMin - fromMin) / fromMin) * 100) : 0;
      return {
        label: 'vs yesterday',
        fromMinutes: fromMin,
        toMinutes: toMin,
        hasComparison,
        changePct,
        productive: last.productiveMinutes,
        distracted: last.distractedMinutes,
        other: last.otherMinutes,
        focusTotal: last.focusMinutes,
      };
    }

    if (range === 'month') {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 30);
      const cutoffIso = cutoff.toISOString();
      const monthFocus = state.sessions
        .filter((s) => s.completedAt >= cutoffIso)
        .reduce((sum, s) => sum + s.durationMinutes, 0);
      const sumDist = usage.reduce((s, d) => s + d.distractedMinutes, 0);
      const sumOther = usage.reduce((s, d) => s + d.otherMinutes, 0);
      const sumProd = Math.max(
        monthFocus,
        usage.reduce((s, d) => s + d.productiveMinutes, 0),
      );
      const hasComparison = first.distractedMinutes > 0 && usage.length > 1;
      const changePct = hasComparison
        ? Math.round(((last.distractedMinutes - first.distractedMinutes) / first.distractedMinutes) * 100)
        : 0;
      return {
        label: 'last 30 days',
        fromMinutes: first.distractedMinutes,
        toMinutes: last.distractedMinutes,
        hasComparison,
        changePct,
        productive: sumProd,
        distracted: sumDist,
        other: sumOther,
        focusTotal: monthFocus,
      };
    }

    // Default: week (last 7 days from real dailyUsage)
    const sumProd = usage.reduce((s, d) => s + d.productiveMinutes, 0);
    const sumDist = usage.reduce((s, d) => s + d.distractedMinutes, 0);
    const sumOther = usage.reduce((s, d) => s + d.otherMinutes, 0);
    const sumFocus = usage.reduce((s, d) => s + d.focusMinutes, 0);
    const hasComparison = first.distractedMinutes > 0 && usage.length > 1;
    const changePct = hasComparison
      ? Math.round(((last.distractedMinutes - first.distractedMinutes) / first.distractedMinutes) * 100)
      : 0;

    return {
      label: 'this week',
      fromMinutes: first.distractedMinutes,
      toMinutes: last.distractedMinutes,
      hasComparison,
      changePct,
      productive: sumProd,
      distracted: sumDist,
      other: sumOther,
      focusTotal: sumFocus,
    };
  }, [range, state.dailyUsage, state.sessions, state.todayFocusMinutes, liveAppUsage]);

  const totalScreen = heroStats.productive + heroStats.distracted + heroStats.other;
  const prodPct = totalScreen > 0 ? Math.round((heroStats.productive / totalScreen) * 100) : 0;
  const distPct = totalScreen > 0 ? Math.round((heroStats.distracted / totalScreen) * 100) : 0;
  const otherPct = totalScreen > 0 ? Math.max(0, 100 - prodPct - distPct) : 0;

  // Bar chart data (real 7 days, merging live today UsageEvents)
  const chartData = useMemo<ChartBarDatum[]>(() => {
    return state.dailyUsage.map((d, idx) => {
      const isToday = idx === state.dailyUsage.length - 1;
      const focus = isToday ? Math.max(d.focusMinutes, state.todayFocusMinutes) : d.focusMinutes;
      const productive = isToday ? Math.max(d.productiveMinutes, state.todayFocusMinutes) : d.productiveMinutes;
      const distracted = isToday ? Math.max(d.distractedMinutes, liveAppUsage.distracted) : d.distractedMinutes;
      const other = isToday ? Math.max(d.otherMinutes, liveAppUsage.other) : d.otherMinutes;
      return {
        day: d.day,
        date: d.date,
        productive,
        distracted,
        focus,
        other,
      };
    });
  }, [state.dailyUsage, state.todayFocusMinutes, liveAppUsage]);

  const maxBarValue = useMemo(() => {
    const m = Math.max(...chartData.map((d) => Math.max(d.productive, d.distracted)), 60);
    return Math.ceil(m / 60) * 60;
  }, [chartData]);

  const safeActiveIdx = Math.min(activeBarIdx, Math.max(0, chartData.length - 1));
  const selectedDay = chartData[safeActiveIdx];

  // Subject distribution derived strictly from real recorded sessions
  const subjectSlices = useMemo<SubjectSlice[]>(() => {
    const totals: Record<string, number> = {};
    const todayKey = getLocalDateKey();
    const weekCutoff = new Date();
    weekCutoff.setDate(weekCutoff.getDate() - 7);
    const monthCutoff = new Date();
    monthCutoff.setDate(monthCutoff.getDate() - 30);

    state.sessions.forEach((s) => {
      if (range === 'today' && getLocalDateKey(new Date(s.completedAt)) !== todayKey) return;
      if (range === 'week' && s.completedAt < weekCutoff.toISOString()) return;
      if (range === 'month' && s.completedAt < monthCutoff.toISOString()) return;
      totals[s.subjectId] = (totals[s.subjectId] ?? 0) + s.durationMinutes;
    });

    const raw = Object.entries(totals)
      .map(([id, minutes]) => {
        const subject = state.subjects.find((sub) => sub.id === id);
        return {
          id,
          name: subject?.name ?? id,
          color: subject?.color ?? '#6366F1',
          minutes,
        };
      })
      .sort((a, b) => b.minutes - a.minutes);

    const sum = Math.max(1, raw.reduce((acc, item) => acc + item.minutes, 0));
    return raw.map((item) => ({
      ...item,
      percent: Math.round((item.minutes / sum) * 100),
    }));
  }, [range, state.sessions, state.subjects]);

  const subjectTotalMinutes = useMemo(
    () => subjectSlices.reduce((sum, s) => sum + s.minutes, 0),
    [subjectSlices],
  );

  // Donut SVG geometry
  const donutSize = 138;
  const donutStroke = 18;
  const donutRadius = (donutSize - donutStroke) / 2;
  const donutCircumference = 2 * Math.PI * donutRadius;

  const donutSegments = useMemo(() => {
    let cumulative = 0;
    const total = Math.max(1, subjectTotalMinutes);
    return subjectSlices.map((slice) => {
      const fraction = slice.minutes / total;
      const dashLength = fraction * donutCircumference;
      const dashOffset = -cumulative * donutCircumference;
      cumulative += fraction;
      return {
        ...slice,
        dashLength,
        dashOffset,
      };
    });
  }, [subjectSlices, subjectTotalMinutes, donutCircumference]);

  // 28-day streak calendar heatmap (strictly from real sessions & dailyUsage — zero fabricated history)
  const heatmapDays = useMemo(() => {
    const today = new Date();
    const days: Array<{ dateLabel: string; focusMinutes: number; level: number; isToday: boolean }> = [];
    const usageByDate = new Map(state.dailyUsage.map((d) => [d.date, d.focusMinutes]));
    const sessionsByDate = new Map<string, number>();
    state.sessions.forEach((s) => {
      const key = getLocalDateKey(new Date(s.completedAt));
      sessionsByDate.set(key, (sessionsByDate.get(key) ?? 0) + s.durationMinutes);
    });

    for (let i = 27; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const key = getLocalDateKey(d);
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const fromUsage = usageByDate.get(key) ?? 0;
      const fromSessions = sessionsByDate.get(key) ?? 0;
      const mins = Math.max(fromUsage, fromSessions, i === 0 ? state.todayFocusMinutes : 0);

      const level =
        mins === 0 ? 0 : mins < 60 ? 1 : mins < 120 ? 2 : mins < 180 ? 3 : 4;

      days.push({
        dateLabel: label,
        focusMinutes: mins,
        level,
        isToday: i === 0,
      });
    }
    return days;
  }, [state.dailyUsage, state.sessions, state.todayFocusMinutes]);

  const activeDaysCount = heatmapDays.filter((d) => d.focusMinutes > 0).length;
  const unlockedStampsCount = state.stamps.filter((s) => s.unlocked).length;

  const HEAT_COLORS = [
    'var(--surface-elevated)',
    'rgba(34, 197, 94, 0.24)',
    'rgba(34, 197, 94, 0.48)',
    'rgba(34, 197, 94, 0.72)',
    'var(--primary)',
  ];

  // SVG Bar Chart Dimensions
  const chartW = 360;
  const chartH = 176;
  const padL = 30;
  const padR = 8;
  const padT = 14;
  const padB = 26;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;
  const slotW = innerW / Math.max(1, chartData.length);
  const barW = Math.min(13, slotW * 0.3);

  const isImproved = heroStats.changePct <= 0;

  return (
    <div className="screen">
      {/* Header + Range Pill Toggle */}
      <header className="screen-header">
        <div>
          <h1 className="screen-title">Insights</h1>
          <p className="screen-subtitle">
            {state.sessions.length} {state.sessions.length === 1 ? 'session' : 'sessions'} · {formatDuration(heroStats.focusTotal)} deep focus
          </p>
        </div>

        <div
          className="pill-tabs"
          style={{ width: 'auto', padding: 3, gap: 2 }}
          role="tablist"
          aria-label="Time range"
        >
          {(['today', 'week', 'month'] as RangeKey[]).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={range === key}
              className={`pill-tab ${range === key ? 'active-primary' : ''}`}
              onClick={() => setRange(key)}
              style={{ padding: '6px 11px', fontSize: '0.74rem', textTransform: 'capitalize' }}
            >
              {key}
            </button>
          ))}
        </div>
      </header>

      {/* Clean Encouraging Empty State when user has 0 sessions */}
      {!hasSessions && (
        <section
          className="card-glass col"
          style={{
            gap: 12,
            background:
              'linear-gradient(145deg, rgba(34, 197, 94, 0.14) 0%, var(--surface) 60%, rgba(20, 184, 166, 0.08) 100%)',
            borderColor: 'rgba(34, 197, 94, 0.28)',
          }}
        >
          <div className="row" style={{ gap: 12, alignItems: 'center' }}>
            <RegaAvatar mood="happy" size={50} />
            <div className="col" style={{ gap: 3, flex: 1 }}>
              <h2 className="card-title" style={{ fontSize: '1rem' }}>
                No focus sessions yet
              </h2>
              <p className="text-xs text-muted" style={{ lineHeight: 1.4 }}>
                Every stat, streak square, and Study Stamp below is earned from your real focus sessions. Start your first timer to begin!
              </p>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setActiveTab('focus')}
            style={{ width: '100%', justifyContent: 'center', gap: 8 }}
          >
            <Play size={15} fill="currentColor" />
            <span>Start First Session</span>
          </button>
        </section>
      )}

      {/* Hero Screen Time Card (100% real data) */}
      <section
        className="card-glass col"
        style={{
          gap: 14,
          background:
            'linear-gradient(145deg, rgba(16, 185, 129, 0.10) 0%, var(--surface) 58%, rgba(20, 184, 166, 0.06) 100%)',
          borderColor: 'rgba(34, 197, 94, 0.22)',
        }}
      >
        <div className="row-between" style={{ alignItems: 'flex-start' }}>
          <div className="col" style={{ gap: 4 }}>
            <span className="text-xs text-muted font-semibold" style={{ textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Distracted Screen Time
            </span>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'baseline' }}>
              {heroStats.hasComparison ? (
                <>
                  <span
                    className="tabular-nums font-bold"
                    style={{ fontSize: '1.15rem', color: 'var(--text-muted)', textDecoration: 'line-through', opacity: 0.8 }}
                  >
                    {formatDuration(heroStats.fromMinutes)}
                  </span>
                  <span style={{ color: 'var(--text-subtle)', fontSize: '0.95rem' }}>→</span>
                </>
              ) : null}
              <span
                className="tabular-nums font-bold"
                style={{ fontSize: '1.75rem', color: 'var(--text)', letterSpacing: '-0.03em', lineHeight: 1.05 }}
              >
                {formatDuration(heroStats.toMinutes)}
              </span>
            </div>
            <div className="row" style={{ gap: 6, marginTop: 2 }}>
              {heroStats.hasComparison ? (
                <span className={`badge ${isImproved ? 'badge-primary' : 'badge-coral'}`}>
                  {isImproved ? <TrendingDown size={12} /> : <TrendingUp size={12} />}
                  <span className="tabular-nums">
                    {heroStats.changePct > 0 ? `+${heroStats.changePct}%` : `${heroStats.changePct}%`} {heroStats.label}
                  </span>
                </span>
              ) : (
                <span className="badge badge-muted">
                  <span className="tabular-nums">
                    {totalScreen > 0 ? `Live usage · ${heroStats.label}` : 'Waiting for real usage data'}
                  </span>
                </span>
              )}
            </div>
          </div>

          <RegaAvatar mood={hasSessions && isImproved ? 'celebrate' : 'happy'} size={52} />
        </div>

        {/* Stacked Ratio Bar: Productive vs Distracted vs Other */}
        <div className="col" style={{ gap: 8 }}>
          <div
            style={{
              width: '100%',
              height: 11,
              borderRadius: 'var(--radius-full)',
              overflow: 'hidden',
              display: 'flex',
              background: 'var(--surface-elevated)',
              gap: 2,
            }}
            aria-label="Screen time breakdown bar"
          >
            <div
              style={{
                width: `${prodPct}%`,
                background: 'linear-gradient(90deg, var(--primary) 0%, var(--teal) 100%)',
                transition: 'width 0.45s var(--ease-out)',
              }}
            />
            <div
              style={{
                width: `${distPct}%`,
                background: 'var(--coral)',
                transition: 'width 0.45s var(--ease-out)',
              }}
            />
            <div
              style={{
                width: `${otherPct}%`,
                background: 'var(--amber)',
                transition: 'width 0.45s var(--ease-out)',
              }}
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: 8,
            }}
          >
            <div className="col" style={{ gap: 1 }}>
              <div className="row" style={{ gap: 5 }}>
                <span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--primary)' }} />
                <span className="text-xs text-muted">Productive</span>
              </div>
              <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--text)' }}>
                {formatDuration(heroStats.productive)} ({prodPct}%)
              </span>
            </div>

            <div className="col" style={{ gap: 1 }}>
              <div className="row" style={{ gap: 5 }}>
                <span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--coral)' }} />
                <span className="text-xs text-muted">Distracted</span>
              </div>
              <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--text)' }}>
                {formatDuration(heroStats.distracted)} ({distPct}%)
              </span>
            </div>

            <div className="col" style={{ gap: 1 }}>
              <div className="row" style={{ gap: 5 }}>
                <span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--amber)' }} />
                <span className="text-xs text-muted">Other</span>
              </div>
              <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--text)' }}>
                {formatDuration(heroStats.other)} ({otherPct}%)
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Pure SVG 7-Day Bar Chart with Interactive Tooltip */}
      <section className="card col" style={{ gap: 12 }}>
        <div className="row-between">
          <div>
            <h2 className="card-title">Focus vs Distracted</h2>
            <p className="card-caption">Tap or hover a day to inspect breakdown</p>
          </div>
          <div className="row" style={{ gap: 10 }}>
            <div className="row" style={{ gap: 4 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--primary)' }} />
              <span className="text-xs text-muted">Focus</span>
            </div>
            <div className="row" style={{ gap: 4 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: 'var(--coral)' }} />
              <span className="text-xs text-muted">Distracted</span>
            </div>
          </div>
        </div>

        {/* Selected Day Tooltip Callout */}
        {selectedDay && (
          <div
            className="row-between"
            style={{
              padding: '8px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--surface-elevated)',
              border: '1px solid var(--border)',
              fontSize: '0.76rem',
            }}
          >
            <div className="col" style={{ gap: 1 }}>
              <span className="font-bold" style={{ color: 'var(--text)' }}>
                {selectedDay.day} · {selectedDay.date.slice(5)}
              </span>
              <span className="text-muted tabular-nums">
                Focus: {formatDuration(selectedDay.focus)}
              </span>
            </div>
            <div className="row" style={{ gap: 10 }}>
              <span className="tabular-nums font-bold" style={{ color: 'var(--primary)' }}>
                {formatDuration(selectedDay.productive)}
              </span>
              <span className="tabular-nums font-bold" style={{ color: 'var(--coral)' }}>
                {formatDuration(selectedDay.distracted)}
              </span>
              <span className="tabular-nums text-muted">
                {formatDuration(selectedDay.other)}
              </span>
            </div>
          </div>
        )}

        {/* Responsive Pure SVG Grouped Bar Chart */}
        <svg
          viewBox={`0 0 ${chartW} ${chartH}`}
          width="100%"
          style={{ display: 'block', overflow: 'visible' }}
          role="img"
          aria-label="7-day screen time bar chart"
        >
          <defs>
            <linearGradient id="bar-prod-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#22C55E" />
              <stop offset="100%" stopColor="#0D9488" />
            </linearGradient>
            <linearGradient id="bar-dist-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F87171" />
              <stop offset="100%" stopColor="#DC2626" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines + Y-Axis Hour Labels */}
          {[0, 0.33, 0.66, 1].map((frac) => {
            const y = padT + innerH - frac * innerH;
            const labelHours = Math.round((maxBarValue * frac) / 60);
            return (
              <g key={frac}>
                <line
                  x1={padL}
                  y1={y}
                  x2={chartW - padR}
                  y2={y}
                  stroke="rgba(148, 163, 184, 0.14)"
                  strokeDasharray={frac === 0 ? undefined : '3 4'}
                />
                <text
                  x={padL - 6}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="var(--text-subtle)"
                  fontSize="9.5"
                  fontFamily="var(--font-body)"
                >
                  {labelHours}h
                </text>
              </g>
            );
          })}

          {/* Grouped Day Bars */}
          {chartData.map((d, idx) => {
            const cx = padL + slotW * idx + slotW / 2;
            const isActive = idx === safeActiveIdx;
            const prodH = d.productive > 0 ? Math.max(4, (d.productive / maxBarValue) * innerH) : 2;
            const distH = d.distracted > 0 ? Math.max(4, (d.distracted / maxBarValue) * innerH) : 2;
            const prodY = padT + innerH - prodH;
            const distY = padT + innerH - distH;

            return (
              <g
                key={d.date}
                onClick={() => setActiveBarIdx(idx)}
                onMouseEnter={() => setActiveBarIdx(idx)}
                style={{ cursor: 'pointer' }}
              >
                {/* Hit area + active highlight column */}
                <rect
                  x={cx - slotW * 0.44}
                  y={padT - 4}
                  width={slotW * 0.88}
                  height={innerH + 8}
                  rx={8}
                  fill={isActive ? 'rgba(34, 197, 94, 0.08)' : 'transparent'}
                  stroke={isActive ? 'rgba(34, 197, 94, 0.25)' : 'transparent'}
                />

                {/* Productive bar */}
                <rect
                  x={cx - barW - 1.5}
                  y={prodY}
                  width={barW}
                  height={prodH}
                  rx={4}
                  fill={d.productive > 0 ? 'url(#bar-prod-grad)' : 'rgba(148, 163, 184, 0.22)'}
                  opacity={isActive ? 1 : 0.78}
                />

                {/* Distracted bar */}
                <rect
                  x={cx + 1.5}
                  y={distY}
                  width={barW}
                  height={distH}
                  rx={4}
                  fill={d.distracted > 0 ? 'url(#bar-dist-grad)' : 'rgba(148, 163, 184, 0.16)'}
                  opacity={isActive ? 1 : 0.72}
                />

                {/* X-axis Day Label */}
                <text
                  x={cx}
                  y={chartH - 7}
                  textAnchor="middle"
                  fill={isActive ? 'var(--text)' : 'var(--text-muted)'}
                  fontWeight={isActive ? 700 : 500}
                  fontSize="10"
                  fontFamily="var(--font-body)"
                >
                  {d.day}
                </text>
              </g>
            );
          })}
        </svg>
      </section>

      {/* Subject / Tag Distribution Card (SVG Donut + Legend) */}
      <section className="card col" style={{ gap: 14 }}>
        <div className="row-between">
          <div>
            <h2 className="card-title">Subject Distribution</h2>
            <p className="card-caption">Time logged by focus tag</p>
          </div>
          <span className="badge badge-muted tabular-nums">
            {subjectSlices.length} {subjectSlices.length === 1 ? 'tag' : 'tags'}
          </span>
        </div>

        {subjectSlices.length === 0 ? (
          <div
            style={{
              padding: '18px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--surface-elevated)',
              border: '1px dashed var(--border-strong)',
              textAlign: 'center',
            }}
          >
            <p className="text-xs text-muted">
              Complete a focus session to see your subject breakdown here.
            </p>
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 16,
              flexWrap: 'wrap',
            }}
          >
            {/* SVG Donut Chart */}
            <div
              style={{
                position: 'relative',
                width: donutSize,
                height: donutSize,
                flexShrink: 0,
                margin: '0 auto',
              }}
            >
              <svg width={donutSize} height={donutSize} viewBox={`0 0 ${donutSize} ${donutSize}`}>
                <circle
                  cx={donutSize / 2}
                  cy={donutSize / 2}
                  r={donutRadius}
                  fill="none"
                  stroke="var(--surface-elevated)"
                  strokeWidth={donutStroke}
                />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.id}
                    cx={donutSize / 2}
                    cy={donutSize / 2}
                    r={donutRadius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={donutStroke}
                    strokeDasharray={`${Math.max(2, seg.dashLength - 2)} ${donutCircumference}`}
                    strokeDashoffset={seg.dashOffset}
                    strokeLinecap="butt"
                    transform={`rotate(-90 ${donutSize / 2} ${donutSize / 2})`}
                    style={{ transition: 'stroke-dasharray 0.45s var(--ease-out)' }}
                  />
                ))}
              </svg>
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  pointerEvents: 'none',
                }}
              >
                <span className="font-bold tabular-nums" style={{ fontSize: '1.1rem', color: 'var(--text)' }}>
                  {formatDuration(subjectTotalMinutes)}
                </span>
                <span className="text-xs text-muted" style={{ fontSize: '0.68rem' }}>
                  Total Focus
                </span>
              </div>
            </div>

            {/* Colored Legend Rows */}
            <div className="col" style={{ flex: 1, minWidth: 165, gap: 9 }}>
              {subjectSlices.map((slice) => (
                <div key={slice.id} className="col" style={{ gap: 4 }}>
                  <div className="row-between">
                    <div className="row" style={{ gap: 7, minWidth: 0 }}>
                      <span
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: '50%',
                          background: slice.color,
                          flexShrink: 0,
                        }}
                      />
                      <span
                        className="text-xs font-semibold"
                        style={{
                          color: 'var(--text)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {slice.name}
                      </span>
                    </div>
                    <span className="text-xs tabular-nums text-muted" style={{ flexShrink: 0 }}>
                      <strong style={{ color: 'var(--text)' }}>{formatDuration(slice.minutes)}</strong> · {slice.percent}%
                    </span>
                  </div>
                  <div className="progress-bar" style={{ height: 5 }}>
                    <div
                      style={{
                        height: '100%',
                        width: `${slice.percent}%`,
                        background: slice.color,
                        borderRadius: 'var(--radius-full)',
                        transition: 'width 0.45s var(--ease-out)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Study Streak Calendar (28-day Heatmap) */}
      <section className="card col" style={{ gap: 12 }}>
        <div className="row-between">
          <div className="row" style={{ gap: 7 }}>
            <Calendar size={16} color="var(--primary)" />
            <div>
              <h2 className="card-title">Study Streak Calendar</h2>
              <p className="card-caption">Last 28 days of focus intensity</p>
            </div>
          </div>

          <div className="row" style={{ gap: 6 }}>
            <span className="badge badge-primary tabular-nums">
              <Flame size={11} />
              {state.streakDays}d
            </span>
          </div>
        </div>

        {/* Streak callout mini-stats */}
        <div className="stat-grid-3">
          <div className="stat-card" style={{ padding: '10px 10px' }}>
            <span className="stat-value" style={{ fontSize: '1.1rem', color: 'var(--primary)' }}>
              {state.streakDays}d
            </span>
            <span className="stat-label" style={{ fontSize: '0.68rem' }}>Current Streak</span>
          </div>
          <div className="stat-card" style={{ padding: '10px 10px' }}>
            <span className="stat-value" style={{ fontSize: '1.1rem', color: 'var(--amber)' }}>
              {state.longestStreak}d
            </span>
            <span className="stat-label" style={{ fontSize: '0.68rem' }}>Best Streak</span>
          </div>
          <div className="stat-card" style={{ padding: '10px 10px' }}>
            <span className="stat-value" style={{ fontSize: '1.1rem', color: 'var(--teal)' }}>
              {activeDaysCount}/28
            </span>
            <span className="stat-label" style={{ fontSize: '0.68rem' }}>Active Days</span>
          </div>
        </div>

        {/* 7 x 4 Heatmap Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
            gap: 6,
          }}
          role="grid"
          aria-label="28 day focus heatmap"
        >
          {heatmapDays.map((day, idx) => (
            <button
              key={day.dateLabel}
              type="button"
              onClick={() => setActiveHeatmapIdx(idx === activeHeatmapIdx ? null : idx)}
              title={`${day.dateLabel}: ${formatDuration(day.focusMinutes)}`}
              aria-label={`${day.dateLabel}: ${formatDuration(day.focusMinutes)} focus`}
              style={{
                aspectRatio: '1 / 1',
                width: '100%',
                borderRadius: 8,
                background: HEAT_COLORS[day.level],
                border: day.isToday
                  ? '2px solid var(--text)'
                  : activeHeatmapIdx === idx
                    ? '1.5px solid var(--primary)'
                    : '1px solid rgba(255, 255, 255, 0.05)',
                transition: 'transform 0.14s ease',
                transform: activeHeatmapIdx === idx ? 'scale(1.08)' : 'scale(1)',
              }}
            />
          ))}
        </div>

        {/* Heatmap footer legend + tapped day readout */}
        <div className="row-between">
          <span className="text-xs text-muted tabular-nums">
            {activeHeatmapIdx !== null && heatmapDays[activeHeatmapIdx]
              ? `${heatmapDays[activeHeatmapIdx].dateLabel}: ${formatDuration(heatmapDays[activeHeatmapIdx].focusMinutes)} focused`
              : 'Tap any square to view daily focus'}
          </span>
          <div className="row" style={{ gap: 4 }}>
            <span className="text-xs text-muted" style={{ fontSize: '0.68rem' }}>Less</span>
            {HEAT_COLORS.map((c, i) => (
              <span
                key={i}
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: 3,
                  background: c,
                  border: '1px solid rgba(255,255,255,0.06)',
                }}
              />
            ))}
            <span className="text-xs text-muted" style={{ fontSize: '0.68rem' }}>More</span>
          </div>
        </div>
      </section>

      {/* Study Stamps Collectible Showcase Grid */}
      <section className="card col" style={{ gap: 12 }}>
        <div className="row-between">
          <div className="row" style={{ gap: 7 }}>
            <Award size={17} color="var(--amber)" />
            <div>
              <h2 className="card-title">Study Stamps</h2>
              <p className="card-caption">Collectible focus milestones</p>
            </div>
          </div>
          <span className="badge badge-amber tabular-nums">
            {unlockedStampsCount} / {state.stamps.length} earned
          </span>
        </div>

        <div className="progress-bar" style={{ height: 6 }}>
          <div
            className="progress-bar-fill amber"
            style={{ width: `${(unlockedStampsCount / Math.max(1, state.stamps.length)) * 100}%` }}
          />
        </div>

        {/* 2-column showcase grid of all 8 stamps */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 10,
          }}
        >
          {state.stamps.map((stamp) => {
            const isSelected = selectedStamp?.id === stamp.id;
            return (
              <button
                key={stamp.id}
                type="button"
                onClick={() => setSelectedStamp(isSelected ? null : stamp)}
                style={{
                  textAlign: 'left',
                  padding: '12px 11px',
                  borderRadius: 'var(--radius-md)',
                  background: stamp.unlocked
                    ? `linear-gradient(145deg, ${stamp.color}20 0%, var(--surface-elevated) 100%)`
                    : 'var(--surface-elevated)',
                  border: `1px solid ${
                    isSelected
                      ? stamp.unlocked
                        ? stamp.color
                        : 'var(--border-strong)'
                      : stamp.unlocked
                        ? `${stamp.color}4A`
                        : 'var(--border)'
                  }`,
                  boxShadow: stamp.unlocked ? `0 4px 16px ${stamp.color}1F` : 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  opacity: stamp.unlocked ? 1 : 0.72,
                  transition: 'transform 0.14s var(--ease-out), border-color 0.15s ease',
                  position: 'relative',
                }}
              >
                <div className="row-between" style={{ width: '100%' }}>
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: '50%',
                      background: stamp.unlocked ? `${stamp.color}26` : 'var(--bg)',
                      border: `1px solid ${stamp.unlocked ? `${stamp.color}66` : 'var(--border)'}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.15rem',
                      filter: stamp.unlocked ? 'none' : 'grayscale(1)',
                      opacity: stamp.unlocked ? 1 : 0.55,
                    }}
                  >
                    {stamp.icon}
                  </div>
                  {stamp.unlocked ? (
                    <span
                      className="text-xs font-bold tabular-nums"
                      style={{ color: stamp.color, fontSize: '0.66rem' }}
                    >
                      {formatShortDate(stamp.unlockedAt) || 'Earned'}
                    </span>
                  ) : (
                    <Lock size={13} color="var(--text-subtle)" />
                  )}
                </div>

                <div className="col" style={{ gap: 2 }}>
                  <span
                    className="font-bold text-xs"
                    style={{ color: stamp.unlocked ? 'var(--text)' : 'var(--text-muted)' }}
                  >
                    {stamp.title}
                  </span>
                  <span
                    className="text-xs"
                    style={{
                      color: stamp.unlocked ? 'var(--text-muted)' : 'var(--text-subtle)',
                      fontSize: '0.69rem',
                      lineHeight: 1.32,
                    }}
                  >
                    {stamp.unlocked ? stamp.description : stamp.requirement}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected stamp detail callout */}
        {selectedStamp && (
          <div
            className="row-between"
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--surface-elevated)',
              border: `1px solid ${selectedStamp.unlocked ? `${selectedStamp.color}55` : 'var(--border-strong)'}`,
              animation: 'fadeIn 0.18s ease-out',
            }}
          >
            <div className="row" style={{ gap: 10 }}>
              <span style={{ fontSize: '1.4rem' }}>{selectedStamp.icon}</span>
              <div className="col" style={{ gap: 2 }}>
                <span className="font-bold text-xs" style={{ color: 'var(--text)' }}>
                  {selectedStamp.title}
                </span>
                <span className="text-xs text-muted">
                  {selectedStamp.unlocked
                    ? `Unlocked on ${formatShortDate(selectedStamp.unlockedAt) || 'today'} · ${selectedStamp.requirement}`
                    : `Requirement: ${selectedStamp.requirement}`}
                </span>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
