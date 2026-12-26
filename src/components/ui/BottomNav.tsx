import { BarChart2, Home, Shield, Sparkles, Timer } from 'lucide-react';
import { useRegain } from '../../context/RegainContext';
import type { TabId } from '../../types/regain';

const NAV_ITEMS: { id: TabId; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'focus', label: 'Focus', icon: Timer },
  { id: 'block', label: 'Block', icon: Shield },
  { id: 'ai', label: 'AI', icon: Sparkles },
  { id: 'stats', label: 'Stats', icon: BarChart2 },
];

export function BottomNav() {
  const { activeTab, setActiveTab, state } = useRegain();
  const isTimerRunning = state.timer.status === 'running';

  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
        const isActive = activeTab === id;
        return (
          <button
            key={id}
            type="button"
            className={`nav-item ${isActive ? 'active' : ''}`}
            onClick={() => setActiveTab(id)}
            aria-current={isActive ? 'page' : undefined}
          >
            {id === 'focus' && isTimerRunning && <span className="nav-dot" aria-hidden="true" />}
            <Icon size={21} strokeWidth={isActive ? 2.4 : 1.9} />
            <span>{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
