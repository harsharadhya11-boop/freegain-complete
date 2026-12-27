# Freegain

An open-source Android focus timer, app blocker, YouTube Study Mode, and AI study assistant built with **React + TypeScript + Vite + Capacitor**.

## Features

- **Drift-Free Focus Timer & Pomodoro**
  - Wall-clock accurate countdown, Pomodoro (focus / short break / long break), and stopwatch modes.
  - Native Android `AlarmManager` + `ForegroundService` alarm with custom ringtone support, vibration, and a lock-screen **swipe-right to dismiss** screen (`AlarmDismissActivity`).
  - Foreground timer completion triggers the same native alarm and dismiss screen immediately.
  - **Test Alarm** button in settings to preview your custom ringtone anytime.

- **Smart App & Short-Video Blocker**
  - Blocks selected distracting apps and short-form video feeds (Reels, Shorts, Spotlight) **only while a Focus Timer is active**.
  - Automatically unblocks all apps, feeds, and notifications when the timer is OFF or during Pomodoro breaks.
  - Custom & AI-generated shield motivation quotes by app category.
  - Strict Mode support to lock out temporary unlocks during active sprints.
  - **Safe by default for UPI, banking & Android system apps**: Google Pay, Google Wallet, PhonePe, Paytm, BHIM, CRED, banking apps, Play Services, dialer, SMS, launchers, and system UI are strictly excluded from blocking, overlays, view inspection, and notification silencing.

- **Always-On Adult Content Filter**
  - Browser-level keyword filtering that stays active even when Focus Mode is OFF.

- **Focus Notification Shield (OTP Allowed)**
  - Silences distracting notifications while Focus Mode is ON while preserving OTP / verification codes, calls, alarms, payment/banking notifications, and Android system alerts.

- **YouTube Study Mode**
  - Distraction-free YouTube study player with live search (Shorts & adult keywords filtered), watch history, and automatic **resume from exact timestamp**.
  - Fullscreen landscape support with **video zoom (100%–300%) & pan/pinch**.
  - Inline & side-by-side **Study Notes** taking along with the video.
  - Background **Full-Class AI Notes** generation and async **PDF export** saved to `Downloads/RegainNotes/`.

- **Freegain AI Lab**
  - Multi-provider AI assistant (Gemini, OpenRouter, NVIDIA NIM, OpenAI, Anthropic, Groq, DeepSeek, etc.) with auto-fallback across configured API keys.
  - Persistent **AI Memory Bank**, **Solo & Team Chats**, **Full-Screen Chat Mode**, and customizable themes.
  - **App-Control Tools** (`start_focus`, `pause_focus`, `reset_focus`, `skip_phase`, `set_timer_mode`, `set_theme`, `set_sound`, `block_app`, `unblock_app`, `toggle_adult_filter`, `toggle_notification_shield`, `open_tab`, `add_schedule`, `save_memory`).

- **Home Screen Widget**
  - Android widget displaying focus progress, streak, timer status, AI keys/tokens count, and a quick **Ask AI** shortcut.

## Project Structure

```text
├── src/                  # React + TypeScript frontend
│   ├── components/       # UI components, shields, notes panel, customization cards
│   ├── context/          # RegainContext (timer loop, sync, storage, state)
│   ├── screens/          # Focus, Block, Stats, AI Lab, Settings screens
│   ├── types/            # Shared TypeScript types
│   └── utils/            # Native bridges, AI providers, AI tools, study notes, YT search
├── android/              # Native Android Capacitor project (com.harsharadhya.freegain)
│   └── app/src/main/java/ai/regainapp/focus/
│       ├── RegainAccessibilityService.java
│       ├── RegainAlarmReceiver.java
│       ├── RegainAlarmService.java
│       ├── AlarmDismissActivity.java
│       ├── BlockShieldActivity.java
│       ├── RegainBlockStore.java
│       ├── RegainNotificationBlockerService.java
│       ├── RegainPermissionsPlugin.java
│       └── RegainWidgetProvider.java
├── capacitor.config.ts
└── package.json
```

## Build From Source

### Prerequisites
- Node.js 20+
- Java 21 (OpenJDK)
- Android SDK (`ANDROID_HOME`)

### Commands

```bash
# 1. Install dependencies
npm install

# 2. Build the web app and sync to Android
npm run build
npx cap sync android

# 3. Build the debug APK
cd android
./gradlew assembleDebug
```

The built APK will be located at `android/app/build/outputs/apk/debug/app-debug.apk`.

## Privacy & Safety Notes

- All API keys, focus stats, study notes, and blocker rules are stored **locally on your device**.
- No hardcoded API keys are included in this repository.
- On some Android devices, payment apps like Google Pay run a platform-level check against *any* sideloaded app with an active Accessibility Service. Freegain excludes all payment/banking/system packages and auto-dismisses overlays when switching to them; if Google Pay still warns while sideloaded, temporarily toggle off **Freegain** in **Settings → Accessibility** during payments.

## License

Licensed under the [MIT License](LICENSE).
