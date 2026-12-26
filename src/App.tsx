import { useCallback, useEffect, useState } from 'react';
import { BottomNav } from './components/ui/BottomNav';
import { LaunchSplash } from './components/ui/LaunchSplash';
import { PermissionPopup } from './components/ui/PermissionPopup';
import { PermissionsModal } from './components/ui/PermissionsModal';
import { ToastContainer } from './components/ui/Toast';
import { TutorialOverlay } from './components/ui/TutorialOverlay';
import { RegainProvider, useRegain } from './context/RegainContext';
import { AiModeScreen } from './screens/AiModeScreen';
import { BlockScreen } from './screens/BlockScreen';
import { BlockShieldOverlay } from './screens/BlockShieldOverlay';
import { FocusScreen } from './screens/FocusScreen';
import { HomeScreen } from './screens/HomeScreen';
import { OnboardingModal } from './screens/OnboardingModal';
import { ScheduleModal } from './screens/ScheduleModal';
import { SettingsModal } from './screens/SettingsModal';
import { StatsScreen } from './screens/StatsScreen';
import { checkAllPermissions } from './utils/nativePermissions';

const TUTORIAL_SEEN_KEY = 'regain_tutorial_seen_v1';

function AppContent() {
  const { activeTab, setActiveTab, state } = useRegain();
  const themeClass = activeTab === 'focus' ? `theme-${state.settings.timerTheme}` : '';
  const [showSplash, setShowSplash] = useState(true);
  const [splashKey, setSplashKey] = useState(0);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [permissionPopupOpen, setPermissionPopupOpen] = useState(false);
  const [permissionsOpen, setPermissionsOpen] = useState(false);

  const markTutorialSeen = useCallback(() => {
    try {
      window.localStorage.setItem(TUTORIAL_SEEN_KEY, 'true');
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, []);

  const handleSplashFinish = useCallback(() => {
    setShowSplash(false);
    try {
      const seen = window.localStorage.getItem(TUTORIAL_SEEN_KEY);
      if (seen !== 'true') {
        setTutorialOpen(true);
      }
    } catch {
      setTutorialOpen(true);
    }
  }, []);

  const handleCloseTutorial = useCallback(() => {
    markTutorialSeen();
    setTutorialOpen(false);
  }, [markTutorialSeen]);

  const handleFinishTutorialOpenPermissions = useCallback(async () => {
    markTutorialSeen();
    setTutorialOpen(false);
    const perms = await checkAllPermissions();
    const coreMissing = !perms.accessibility || !perms.overlay || !perms.usage;
    if (coreMissing) {
      setPermissionPopupOpen(true);
    }
  }, [markTutorialSeen]);

  const handleGrantFromPopup = useCallback(() => {
    setPermissionPopupOpen(false);
    setPermissionsOpen(true);
  }, []);

  useEffect(() => {
    const handleStartTutorial = () => {
      setPermissionPopupOpen(false);
      setTutorialOpen(true);
    };
    const handleShowPermissionPopup = () => setPermissionPopupOpen(true);
    const handleOpenPermissions = () => {
      setPermissionPopupOpen(false);
      setPermissionsOpen(true);
    };
    const handleReplaySplash = () => {
      setSplashKey((k) => k + 1);
      setShowSplash(true);
    };
    const handleOpenAiTab = () => {
      setActiveTab('ai');
    };

    window.addEventListener('regain:start-tutorial', handleStartTutorial);
    window.addEventListener('regain:show-permission-popup', handleShowPermissionPopup);
    window.addEventListener('regain:open-permissions', handleOpenPermissions);
    window.addEventListener('regain:replay-splash', handleReplaySplash);
    window.addEventListener('regain:open-ai-tab', handleOpenAiTab);

    return () => {
      window.removeEventListener('regain:start-tutorial', handleStartTutorial);
      window.removeEventListener('regain:show-permission-popup', handleShowPermissionPopup);
      window.removeEventListener('regain:open-permissions', handleOpenPermissions);
      window.removeEventListener('regain:replay-splash', handleReplaySplash);
      window.removeEventListener('regain:open-ai-tab', handleOpenAiTab);
    };
  }, [setActiveTab]);

  return (
    <div className={`app-shell ${themeClass}`}>
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div key={activeTab} className="screen-enter">
          {activeTab === 'home' && <HomeScreen />}
          {activeTab === 'focus' && <FocusScreen />}
          {activeTab === 'block' && <BlockScreen />}
          {activeTab === 'ai' && <AiModeScreen />}
          {activeTab === 'stats' && <StatsScreen />}
        </div>
      </main>

      <BottomNav />
      <ToastContainer />
      <ScheduleModal />
      <SettingsModal />
      <OnboardingModal />
      <BlockShieldOverlay />
      <TutorialOverlay
        isOpen={tutorialOpen}
        onClose={handleCloseTutorial}
        onFinishOpenPermissions={() => {
          void handleFinishTutorialOpenPermissions();
        }}
      />
      <PermissionPopup
        isOpen={permissionPopupOpen}
        onClose={() => setPermissionPopupOpen(false)}
        onGrantClick={handleGrantFromPopup}
      />
      <PermissionsModal
        isOpen={permissionsOpen}
        onClose={() => setPermissionsOpen(false)}
      />
      {showSplash && <LaunchSplash key={splashKey} onFinish={handleSplashFinish} />}
    </div>
  );
}

export default function App() {
  return (
    <RegainProvider>
      <AppContent />
    </RegainProvider>
  );
}
