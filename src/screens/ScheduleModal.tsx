import { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  CalendarClock,
  Lock,
  Moon,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useRegain } from '../context/RegainContext';

const DAYS_ORDERED = [
  { label: 'M', full: 'Mon', dayIndex: 1 },
  { label: 'T', full: 'Tue', dayIndex: 2 },
  { label: 'W', full: 'Wed', dayIndex: 3 },
  { label: 'T', full: 'Thu', dayIndex: 4 },
  { label: 'F', full: 'Fri', dayIndex: 5 },
  { label: 'S', full: 'Sat', dayIndex: 6 },
  { label: 'S', full: 'Sun', dayIndex: 0 },
];

const QUICK_PRESETS = [
  { title: 'Morning Deep Work', startTime: '06:30', endTime: '08:30', subjectId: 'physics', strictMode: true, alarmEnabled: true },
  { title: 'Afternoon Revision', startTime: '15:00', endTime: '17:00', subjectId: 'revision', strictMode: false, alarmEnabled: true },
  { title: 'Night Wind-Down', startTime: '22:30', endTime: '06:30', subjectId: 'reading', strictMode: true, alarmEnabled: true },
];

function formatTime12h(time24: string): string {
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function getDurationLabel(start: string, end: string): string {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if ([sh, sm, eh, em].some(Number.isNaN)) return '';
  let diff = eh * 60 + em - (sh * 60 + sm);
  if (diff <= 0) diff += 24 * 60;
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

export function ScheduleModal() {
  const {
    scheduleOpen,
    setScheduleOpen,
    state,
    addScheduleBlock,
    updateScheduleBlock,
    deleteScheduleBlock,
    toggleScheduleBlock,
    showToast,
  } = useRegain();

  const [selectedDay, setSelectedDay] = useState<number | null>(null); // null = All
  const [showAddForm, setShowAddForm] = useState(false);

  // Add form state
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('07:00');
  const [endTime, setEndTime] = useState('09:00');
  const [subjectId, setSubjectId] = useState(state.subjects[0]?.id ?? 'physics');
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [alarmEnabled, setAlarmEnabled] = useState(true);
  const [strictMode, setStrictMode] = useState(true);
  const [blockApps, setBlockApps] = useState(true);

  const subjectMap = useMemo(() => {
    const map = new Map<string, (typeof state.subjects)[number]>();
    state.subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [state.subjects]);

  const filteredBlocks = useMemo(() => {
    if (selectedDay === null) return state.scheduleBlocks;
    return state.scheduleBlocks.filter((b) => b.days.includes(selectedDay));
  }, [state.scheduleBlocks, selectedDay]);

  const activeCount = useMemo(
    () => state.scheduleBlocks.filter((b) => b.enabled).length,
    [state.scheduleBlocks],
  );

  if (!scheduleOpen) return null;

  const toggleFormDay = (dayIndex: number) => {
    setDays((prev) =>
      prev.includes(dayIndex)
        ? prev.length > 1
          ? prev.filter((d) => d !== dayIndex)
          : prev
        : [...prev, dayIndex],
    );
  };

  const applyPreset = (preset: (typeof QUICK_PRESETS)[number]) => {
    setTitle(preset.title);
    setStartTime(preset.startTime);
    setEndTime(preset.endTime);
    setSubjectId(subjectMap.has(preset.subjectId) ? preset.subjectId : (state.subjects[0]?.id ?? 'physics'));
    setStrictMode(preset.strictMode);
    setAlarmEnabled(preset.alarmEnabled);
    setBlockApps(true);
    setShowAddForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      showToast('Please enter a name for your focus block.', 'warning');
      return;
    }
    addScheduleBlock({
      title: trimmed,
      subjectId,
      startTime,
      endTime,
      days,
      strictMode,
      alarmEnabled,
      blockApps,
      enabled: true,
    });
    setTitle('');
    setShowAddForm(false);
  };

  const handleQuickAddWindDown = () => {
    const existing = state.scheduleBlocks.some((b) =>
      b.title.toLowerCase().includes('wind-down') || b.title.toLowerCase().includes('bedtime'),
    );
    if (existing) {
      showToast('Night Wind-Down is already in your schedule!', 'info');
      return;
    }
    addScheduleBlock({
      title: 'Night Wind-Down',
      subjectId: subjectMap.has('reading') ? 'reading' : (state.subjects[0]?.id ?? 'physics'),
      startTime: '22:30',
      endTime: '06:30',
      days: [0, 1, 2, 3, 4, 5, 6],
      strictMode: true,
      alarmEnabled: true,
      blockApps: true,
      enabled: true,
    });
  };

  return (
    <div className="modal-overlay" onClick={() => setScheduleOpen(false)} role="dialog" aria-modal="true" aria-label="Schedule Planner">
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-handle" />
        <div className="modal-header">
          <div className="row" style={{ gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 12,
                background: 'var(--primary-soft)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CalendarClock size={18} />
            </div>
            <div>
              <h2 className="card-title">Schedule Planner</h2>
              <div className="text-xs text-muted">
                {activeCount} of {state.scheduleBlocks.length} focus blocks armed
              </div>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setScheduleOpen(false)}
            aria-label="Close schedule"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* Weekly Day Selector Strip */}
          <div className="col" style={{ gap: 8 }}>
            <div className="row-between">
              <span className="text-xs font-semibold text-muted" style={{ letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                Weekly Routine
              </span>
              {selectedDay !== null && (
                <button
                  type="button"
                  className="text-xs font-semibold text-primary"
                  onClick={() => setSelectedDay(null)}
                >
                  Show all days
                </button>
              )}
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(7, 1fr)',
                gap: 6,
                padding: 6,
                background: 'var(--surface-elevated)',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--border)',
              }}
            >
              {DAYS_ORDERED.map((d) => {
                const isSelected = selectedDay === d.dayIndex;
                const hasBlock = state.scheduleBlocks.some((b) => b.enabled && b.days.includes(d.dayIndex));
                const isToday = new Date().getDay() === d.dayIndex;
                return (
                  <button
                    key={d.dayIndex}
                    type="button"
                    onClick={() => setSelectedDay((prev) => (prev === d.dayIndex ? null : d.dayIndex))}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                      padding: '8px 2px',
                      borderRadius: 10,
                      background: isSelected
                        ? 'var(--primary)'
                        : isToday
                          ? 'var(--primary-soft)'
                          : 'transparent',
                      color: isSelected
                        ? '#052214'
                        : isToday
                          ? 'var(--primary)'
                          : 'var(--text)',
                      fontWeight: isSelected || isToday ? 800 : 600,
                      fontSize: '0.78rem',
                      transition: 'all 0.16s ease',
                    }}
                    title={d.full}
                  >
                    <span>{d.full.slice(0, 3)}</span>
                    <span
                      style={{
                        width: 5,
                        height: 5,
                        borderRadius: '50%',
                        background: isSelected
                          ? '#052214'
                          : hasBlock
                            ? 'var(--primary)'
                            : 'var(--border-strong)',
                        opacity: hasBlock || isSelected ? 1 : 0.4,
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Toggle Add Schedule Block Button */}
          <button
            type="button"
            className={showAddForm ? 'btn btn-secondary btn-block' : 'btn btn-primary btn-block'}
            onClick={() => setShowAddForm((prev) => !prev)}
          >
            {showAddForm ? (
              <>
                <X size={16} /> Cancel New Block
              </>
            ) : (
              <>
                <Plus size={16} /> Add Schedule Block
              </>
            )}
          </button>

          {/* Interactive Add Schedule Block Form */}
          {showAddForm && (
            <form
              onSubmit={handleSubmit}
              className="card-elevated col"
              style={{
                gap: 12,
                border: '1px solid rgba(34, 197, 94, 0.35)',
                animation: 'slideDown 0.2s var(--ease-out)',
              }}
            >
              <div className="row-between">
                <span className="font-bold text-sm">New Focus Block</span>
                <span className="badge badge-primary">Auto-repeats</span>
              </div>

              {/* Quick preset chips */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {QUICK_PRESETS.map((preset) => (
                  <button
                    key={preset.title}
                    type="button"
                    className="badge badge-muted"
                    style={{ cursor: 'pointer' }}
                    onClick={() => applyPreset(preset)}
                  >
                    <Sparkles size={11} /> {preset.title}
                  </button>
                ))}
              </div>

              <div className="col" style={{ gap: 6 }}>
                <label htmlFor="sch-title" className="text-xs font-semibold text-muted">
                  Block Title
                </label>
                <input
                  id="sch-title"
                  type="text"
                  className="input"
                  placeholder="e.g., Morning Deep Work"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={48}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div className="col" style={{ gap: 6 }}>
                  <label htmlFor="sch-start" className="text-xs font-semibold text-muted">
                    Start Time
                  </label>
                  <input
                    id="sch-start"
                    type="time"
                    className="input tabular-nums"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </div>
                <div className="col" style={{ gap: 6 }}>
                  <label htmlFor="sch-end" className="text-xs font-semibold text-muted">
                    End Time
                  </label>
                  <input
                    id="sch-end"
                    type="time"
                    className="input tabular-nums"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                </div>
              </div>

              <div className="col" style={{ gap: 6 }}>
                <label htmlFor="sch-subject" className="text-xs font-semibold text-muted">
                  Subject Tag
                </label>
                <select
                  id="sch-subject"
                  className="select"
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                >
                  {state.subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col" style={{ gap: 6 }}>
                <span className="text-xs font-semibold text-muted">Repeat Days</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 5 }}>
                  {DAYS_ORDERED.map((d) => {
                    const active = days.includes(d.dayIndex);
                    return (
                      <button
                        key={d.dayIndex}
                        type="button"
                        onClick={() => toggleFormDay(d.dayIndex)}
                        style={{
                          height: 34,
                          borderRadius: 9,
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          border: active ? '1px solid var(--primary)' : '1px solid var(--border-strong)',
                          background: active ? 'var(--primary-soft)' : 'var(--surface)',
                          color: active ? 'var(--primary)' : 'var(--text-muted)',
                          transition: 'all 0.15s ease',
                        }}
                        aria-label={d.full}
                        aria-pressed={active}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="col" style={{ gap: 10, paddingTop: 4 }}>
                <div className="row-between">
                  <div className="row" style={{ gap: 8 }}>
                    <Bell size={15} className="text-amber" />
                    <div>
                      <div className="text-sm font-semibold">Start Alarm</div>
                      <div className="text-xs text-muted">Notify when focus block begins</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`toggle-switch ${alarmEnabled ? 'on' : ''}`}
                    onClick={() => setAlarmEnabled((v) => !v)}
                    aria-label="Toggle start alarm"
                    aria-pressed={alarmEnabled}
                  />
                </div>

                <div className="row-between">
                  <div className="row" style={{ gap: 8 }}>
                    <Lock size={15} className="text-coral" />
                    <div>
                      <div className="text-sm font-semibold">Strict Lock</div>
                      <div className="text-xs text-muted">Prevent bypassing until block ends</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`toggle-switch strict ${strictMode ? 'on' : ''}`}
                    onClick={() => setStrictMode((v) => !v)}
                    aria-label="Toggle strict lock"
                    aria-pressed={strictMode}
                  />
                </div>

                <div className="row-between">
                  <div className="row" style={{ gap: 8 }}>
                    <Shield size={15} className="text-indigo" />
                    <div>
                      <div className="text-sm font-semibold">Auto-Block Apps</div>
                      <div className="text-xs text-muted">Lock distracting apps automatically</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`toggle-switch ${blockApps ? 'on' : ''}`}
                    onClick={() => setBlockApps((v) => !v)}
                    aria-label="Toggle auto-block apps"
                    aria-pressed={blockApps}
                  />
                </div>
              </div>

              <button type="submit" className="btn btn-primary btn-block" style={{ marginTop: 4 }}>
                Save Focus Block
              </button>
            </form>
          )}

          {/* Existing Schedule Blocks List */}
          <div className="col" style={{ gap: 10 }}>
            <div className="row-between">
              <span className="text-xs font-semibold text-muted" style={{ letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                {selectedDay === null
                  ? `All Blocks (${filteredBlocks.length})`
                  : `${DAYS_ORDERED.find((d) => d.dayIndex === selectedDay)?.full ?? ''} Blocks (${filteredBlocks.length})`}
              </span>
            </div>

            {filteredBlocks.length === 0 ? (
              <div className="empty-state" style={{ padding: '24px 16px' }}>
                <CalendarClock size={28} className="text-muted" />
                <div className="empty-state-title">No blocks on this day</div>
                <div className="empty-state-desc">
                  Add a recurring deep-work block to automate your focus shield.
                </div>
              </div>
            ) : (
              filteredBlocks.map((block) => {
                const subject = subjectMap.get(block.subjectId);
                const subjectColor = subject?.color ?? '#22C55E';
                const duration = getDurationLabel(block.startTime, block.endTime);
                return (
                  <div
                    key={block.id}
                    className="card col"
                    style={{
                      gap: 10,
                      opacity: block.enabled ? 1 : 0.62,
                      borderLeft: `3px solid ${block.enabled ? subjectColor : 'var(--border-strong)'}`,
                      transition: 'opacity 0.2s ease',
                    }}
                  >
                    <div className="row-between" style={{ alignItems: 'flex-start' }}>
                      <div className="col" style={{ gap: 4, minWidth: 0, flex: 1 }}>
                        <div className="row" style={{ gap: 7, flexWrap: 'wrap' }}>
                          <span className="font-bold" style={{ fontSize: '0.96rem' }}>
                            {block.title}
                          </span>
                          {block.strictMode && (
                            <span className="badge badge-coral">
                              <Lock size={10} /> Strict
                            </span>
                          )}
                        </div>
                        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                          <span className="text-xs font-semibold tabular-nums text-muted">
                            {formatTime12h(block.startTime)} – {formatTime12h(block.endTime)}
                          </span>
                          {duration && <span className="badge badge-muted">{duration}</span>}
                          <span
                            className="badge"
                            style={{
                              background: `${subjectColor}22`,
                              color: subjectColor,
                            }}
                          >
                            <span
                              style={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                background: subjectColor,
                              }}
                            />
                            {subject?.name ?? 'Focus'}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        className={`toggle-switch ${block.enabled ? 'on' : ''}`}
                        onClick={() => toggleScheduleBlock(block.id)}
                        aria-label={`Toggle ${block.title}`}
                        aria-pressed={block.enabled}
                      />
                    </div>

                    {/* Days pills & quick actions */}
                    <div className="row-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                      <div className="row" style={{ gap: 4 }}>
                        {DAYS_ORDERED.map((d) => {
                          const isActive = block.days.includes(d.dayIndex);
                          return (
                            <span
                              key={d.dayIndex}
                              style={{
                                width: 22,
                                height: 22,
                                borderRadius: 6,
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '0.66rem',
                                fontWeight: 700,
                                background: isActive ? 'var(--primary-soft)' : 'var(--surface-elevated)',
                                color: isActive ? 'var(--primary)' : 'var(--text-subtle)',
                                border: isActive ? '1px solid rgba(34, 197, 94, 0.25)' : '1px solid transparent',
                              }}
                            >
                              {d.label}
                            </span>
                          );
                        })}
                      </div>

                      <div className="row" style={{ gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-secondary"
                          style={{
                            padding: '5px 9px',
                            fontSize: '0.72rem',
                            color: block.alarmEnabled ? 'var(--amber)' : 'var(--text-muted)',
                            borderColor: block.alarmEnabled ? 'rgba(245, 158, 11, 0.35)' : undefined,
                          }}
                          onClick={() => {
                            updateScheduleBlock(block.id, { alarmEnabled: !block.alarmEnabled });
                            showToast(
                              block.alarmEnabled ? `Alarm muted for ${block.title}` : `Alarm enabled for ${block.title}`,
                              'info',
                            );
                          }}
                          aria-label={`Toggle alarm for ${block.title}`}
                        >
                          {block.alarmEnabled ? <Bell size={12} /> : <BellOff size={12} />}
                          {block.alarmEnabled ? 'Alarm' : 'Muted'}
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 30, height: 30, color: 'var(--coral)' }}
                          onClick={() => deleteScheduleBlock(block.id)}
                          aria-label={`Delete ${block.title}`}
                          title="Delete block"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Bedtime / Wind-Down Routine Info Card */}
          <div
            className="card col"
            style={{
              gap: 10,
              background:
                'linear-gradient(135deg, rgba(99, 102, 241, 0.14) 0%, rgba(15, 23, 42, 0.4) 100%)',
              borderColor: 'rgba(99, 102, 241, 0.3)',
            }}
          >
            <div className="row-between" style={{ alignItems: 'flex-start' }}>
              <div className="row" style={{ gap: 10 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 12,
                    background: 'var(--indigo-soft)',
                    color: 'var(--indigo)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Moon size={18} />
                </div>
                <div>
                  <div className="font-bold text-sm">Bedtime &amp; Wind-Down Routine</div>
                  <div className="text-xs text-muted" style={{ marginTop: 2 }}>
                    Automatically blocks Instagram, YouTube Shorts, and late-night doomscrolling from 10:30 PM to 6:30 AM so you wake up rested for study.
                  </div>
                </div>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ alignSelf: 'flex-start', borderColor: 'rgba(99, 102, 241, 0.35)', color: 'var(--text)' }}
              onClick={handleQuickAddWindDown}
            >
              <Moon size={13} /> Enable Night Wind-Down
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
