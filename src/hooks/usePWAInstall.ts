import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type DevicePlatform = 'android' | 'ios' | 'desktop_mac' | 'desktop_windows' | 'desktop_linux';
export type BrowserEngine = 'chrome_edge' | 'safari' | 'firefox' | 'samsung' | 'other';

export interface InstallEnvironment {
  platform: DevicePlatform;
  browser: BrowserEngine;
  supportsNativePrompt: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  recommendedActionLabel: string;
  guidedSteps: string[];
}

export function detectInstallEnvironment(): InstallEnvironment {
  if (typeof window === 'undefined') {
    return {
      platform: 'desktop_linux',
      browser: 'chrome_edge',
      supportsNativePrompt: false,
      isIOS: false,
      isAndroid: false,
      recommendedActionLabel: 'Install App',
      guidedSteps: ['Use Chrome or Edge and choose Install App from your browser menu.'],
    };
  }

  const ua = window.navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(ua) || (/macintosh/.test(ua) && 'ontouchend' in document);
  const isAndroid = /android/.test(ua);
  const platform: DevicePlatform = isAndroid
    ? 'android'
    : isIOS
      ? 'ios'
      : /mac/.test(ua)
        ? 'desktop_mac'
        : /win/.test(ua)
          ? 'desktop_windows'
          : 'desktop_linux';

  const browser: BrowserEngine = /samsungbrowser/.test(ua)
    ? 'samsung'
    : /firefox|fxios/.test(ua)
      ? 'firefox'
      : /safari/.test(ua) && !/chrome|crios|edg|opr/.test(ua)
        ? 'safari'
        : /chrome|crios|edg|edgios|edga/.test(ua)
          ? 'chrome_edge'
          : 'other';

  if (isIOS) {
    if (browser === 'safari') {
      return {
        platform,
        browser,
        supportsNativePrompt: false,
        isIOS: true,
        isAndroid: false,
        recommendedActionLabel: 'Add to iPhone / iPad Home Screen',
        guidedSteps: [
          'Tap the Share icon in Safari’s bottom or top toolbar.',
          'Scroll down and tap "Add to Home Screen".',
          'Tap "Add" to launch Prob8 full-screen with saved pipeline caching.',
        ],
      };
    }
    return {
      platform,
      browser,
      supportsNativePrompt: false,
      isIOS: true,
      isAndroid: false,
      recommendedActionLabel: 'Add to iPhone / iPad Home Screen',
      guidedSteps: [
        'On iOS, Apple restricts Home Screen web app installation to Safari.',
        'Copy this URL and open it once in Safari, then tap Share → Add to Home Screen.',
      ],
    };
  }

  if (isAndroid) {
    return {
      platform,
      browser,
      supportsNativePrompt: browser === 'chrome_edge' || browser === 'samsung',
      isIOS: false,
      isAndroid: true,
      recommendedActionLabel: 'Install Prob8 on Android',
      guidedSteps: [
        'Tap the browser menu (⋮) in the top corner.',
        'Tap "Install App" or "Add to Home screen" to install Prob8 directly on your device.',
      ],
    };
  }

  if (platform === 'desktop_mac' && browser === 'safari') {
    return {
      platform,
      browser,
      supportsNativePrompt: false,
      isIOS: false,
      isAndroid: false,
      recommendedActionLabel: 'Add Prob8 to Mac Dock',
      guidedSteps: [
        'In Safari’s menu bar, click File → Add to Dock…',
        'Confirm "Add" to run Prob8 as a standalone macOS desktop app.',
      ],
    };
  }

  return {
    platform,
    browser,
    supportsNativePrompt: browser === 'chrome_edge',
    isIOS: false,
    isAndroid: false,
    recommendedActionLabel: 'Download / Add to Home Screen',
    guidedSteps: [
      'Click the Install icon inside your browser’s address bar (top right) or open Menu → Save and Share → Install Prob8.',
    ],
  };
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [environment, setEnvironment] = useState<InstallEnvironment>(() => detectInstallEnvironment());

  useEffect(() => {
    setEnvironment(detectInstallEnvironment());
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async (): Promise<'installed' | 'dismissed' | 'guided'> => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        return 'installed';
      }
      return 'dismissed';
    }
    return 'guided';
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS: environment.isIOS,
    environment,
    install,
  };
}
