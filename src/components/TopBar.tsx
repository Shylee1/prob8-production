import React, { useState } from 'react';
import {
  Bell,
  BookOpen,
  Briefcase,
  Building,
  Compass,
  Download,
  FolderKanban,
  Menu,
  MessageSquare,
  Moon,
  Navigation,
  Plug,
  Scale,
  Search,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { SubscriptionTier, UserNotificationRecord } from '../types';

export type AppView =
  | 'discover'
  | 'buyboxes'
  | 'pipeline'
  | 'partner_portfolios'
  | 'people'
  | 'portfolio'
  | 'route'
  | 'market_research'
  | 'integrations'
  | 'docs'
  | 'affiliate'
  | 'support'
  | 'settings'
  | 'admin'
  | 'legal';

interface TopBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  pipelineCount: number;
  partnerPortfolioCount: number;
  peopleCount: number;
  portfolioCount: number;
  buyBoxCount: number;
  openSupportCount?: number;
  totalNationwideCount: number;
  availableToUserCount: number;
  subscriptionTier: SubscriptionTier;
  isAdmin: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenBillingOrAccount: () => void;
  userEmail: string;
  notifications?: UserNotificationRecord[];
  onNotificationClick?: (notification: UserNotificationRecord) => void;
  onMarkAllNotificationsRead?: () => void;
  onOpenQuickJump?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onNavigate,
  pipelineCount,
  partnerPortfolioCount,
  peopleCount,
  portfolioCount,
  buyBoxCount,
  openSupportCount = 0,
  totalNationwideCount,
  availableToUserCount,
  subscriptionTier,
  isAdmin,
  isDark,
  onToggleTheme,
  onOpenBillingOrAccount,
  userEmail,
  notifications = [],
  onNotificationClick,
  onMarkAllNotificationsRead,
  onOpenQuickJump,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const { isInstalled, environment, install } = usePWAInstall();
  const unreadNotifCount = notifications.filter((n) => !n.isRead).length;

  const navItems: Array<{
    id: AppView;
    label: string;
    count?: number;
    icon: React.ReactNode;
    adminOnly?: boolean;
  }> = [
    { id: 'discover', label: 'Discover', icon: <Compass className="h-4 w-4" /> },
    { id: 'buyboxes', label: 'Buy-Boxes & Push Alerts', count: buyBoxCount, icon: <SlidersHorizontal className="h-4 w-4" /> },
    { id: 'pipeline', label: 'Property Pipeline', count: pipelineCount, icon: <Briefcase className="h-4 w-4" /> },
    { id: 'partner_portfolios', label: 'Partner Portfolios', count: partnerPortfolioCount, icon: <FolderKanban className="h-4 w-4" /> },
    { id: 'people', label: 'People CRM', count: peopleCount, icon: <Users className="h-4 w-4" /> },
    { id: 'portfolio', label: 'Owned Portfolio', count: portfolioCount, icon: <Building className="h-4 w-4" /> },
    { id: 'route', label: 'Field Route & Maps', icon: <Navigation className="h-4 w-4" /> },
    { id: 'integrations', label: 'Integrations & Requests', icon: <Plug className="h-4 w-4" /> },
    { id: 'docs', label: 'Documentation & Help', icon: <BookOpen className="h-4 w-4" /> },
    { id: 'support', label: 'Contact, Suggestions & Refunds', icon: <MessageSquare className="h-4 w-4" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="h-4 w-4" /> },
    {
      id: 'admin',
      label: 'Admin Dashboard',
      count: isAdmin && openSupportCount > 0 ? openSupportCount : undefined,
      icon: <ShieldAlert className="h-4 w-4" />,
      adminOnly: true,
    },
  ];

  const handleNav = (view: AppView) => {
    onNavigate(view);
    setDrawerOpen(false);
  };

  const handleAutonomousInstall = async () => {
    const result = await install();
    if (result === 'guided') {
      setShowInstallGuide(true);
    }
  };

  const tierLabel =
    subscriptionTier === 'vip_lifetime'
      ? 'VIP Lifetime'
      : subscriptionTier === 'pro'
        ? 'Prob8 Pro'
        : 'Free Tier';

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF]/95 dark:bg-[#050911]/95 backdrop-blur-md transition-colors">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-6">
          {/* Left: Menu + Brand + Nationwide & Available Count Bubbles */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open Navigation Menu"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] text-[#08101C] dark:text-[#FFFFFF] hover:bg-[#F6F9FA] dark:hover:bg-[#0E1B2E] transition-colors"
            >
              <Menu className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => handleNav('discover')}
              className="flex items-center gap-2 font-display text-lg sm:text-xl font-extrabold tracking-tight text-[#08101C] dark:text-[#FFFFFF] whitespace-nowrap shrink-0"
            >
              <img src="/pwa-192x192.png" alt="Prob8 Logo" className="h-7 w-7 rounded-lg shrink-0" />
              <span>Prob8</span>
            </button>

            <div className="hidden md:flex items-center gap-1.5 pl-2 overflow-x-auto">
              <span
                aria-label="Indexed Probate Records"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#08101C] px-3 py-1 font-mono text-[11px] font-semibold text-[#08101C] dark:text-slate-200 whitespace-nowrap tabular-nums"
              >
                Indexed Records: {totalNationwideCount.toLocaleString()}
              </span>
              {subscriptionTier === 'free' && availableToUserCount < totalNationwideCount && (
                <button
                  type="button"
                  onClick={onOpenBillingOrAccount}
                  aria-label="Properties Unlocked on Free Tier"
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-3 py-1 font-mono text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 whitespace-nowrap tabular-nums transition-colors"
                >
                  Unlocked: {availableToUserCount.toLocaleString()}
                </button>
              )}
            </div>
          </div>

          {/* Right: Quick Jump + Notification Bell + Install + Theme Toggle + Subscription Badge */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {onOpenQuickJump && (
              <button
                type="button"
                onClick={onOpenQuickJump}
                aria-label="Open Quick Jump search (Cmd+K)"
                className="inline-flex h-10 w-10 sm:w-auto sm:px-2.5 items-center justify-center gap-1.5 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] text-xs font-semibold text-[#08101C] dark:text-slate-200 hover:bg-[#F6F9FA] dark:hover:bg-[#0E1B2E] transition-colors"
              >
                <Search className="h-4 w-4" />
                <span className="hidden lg:inline font-mono text-[10px] text-slate-400">⌘K</span>
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Open notifications"
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] text-[#08101C] dark:text-slate-200 hover:bg-[#F6F9FA] dark:hover:bg-[#0E1B2E] transition-colors"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifCount > 0 && (
                  <span
                    aria-label={`${unreadNotifCount} unread notifications`}
                    className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 font-mono text-[10px] font-bold text-white tabular-nums"
                  >
                    {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="region"
                  aria-label="Notifications feed"
                  className="absolute right-0 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] shadow-2xl z-50"
                >
                  <div className="flex items-center justify-between border-b border-[#E2EBEB] dark:border-[#172A46] px-3.5 py-2.5">
                    <span className="text-xs font-bold text-[#08101C] dark:text-white">
                      Alerts &amp; Updates
                    </span>
                    {unreadNotifCount > 0 && onMarkAllNotificationsRead && (
                      <button
                        type="button"
                        onClick={() => onMarkAllNotificationsRead()}
                        className="text-[11px] font-semibold text-[#0B6B56] dark:text-[#8DF4D6] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#E2EBEB] dark:divide-[#172A46]">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                        No alerts yet. Courthouse updates and admin broadcasts appear here.
                      </p>
                    ) : (
                      notifications.slice(0, 20).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            onNotificationClick?.(item);
                          }}
                          className={`block w-full px-3.5 py-3 text-left transition-colors hover:bg-[#F6F9FA] dark:hover:bg-[#0E1B2E] ${
                            item.isRead ? 'opacity-75' : 'bg-[#E8FAF4]/40 dark:bg-[#4ECBA8]/10'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#08101C] dark:text-white truncate">
                              {item.title}
                            </span>
                            {!item.isRead && (
                              <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400 shrink-0">
                                New
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                            {item.message}
                          </p>
                          {item.highlightField && (
                            <p className="mt-1 font-mono text-[10px] text-[#0B6B56] dark:text-[#8DF4D6]">
                              Updated: {item.highlightField}
                            </p>
                          )}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {!isInstalled && (
              <button
                type="button"
                onClick={handleAutonomousInstall}
                aria-label="Download or Add Prob8 to Home Screen"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] px-3 h-10 text-xs font-semibold text-[#08101C] dark:text-[#FFFFFF] hover:bg-[#F6F9FA] dark:hover:bg-[#0E1B2E] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Add to Home Screen
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] text-[#08101C] dark:text-[#8DF4D6] hover:bg-[#F6F9FA] dark:hover:bg-[#0E1B2E] transition-colors"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenBillingOrAccount}
              aria-label="Current Subscription Level"
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 sm:px-3.5 h-9 sm:h-10 text-xs font-bold transition-colors whitespace-nowrap ${
                subscriptionTier === 'vip_lifetime'
                  ? 'bg-[#08101C] dark:bg-[#4ECBA8] text-[#8DF4D6] dark:text-[#050911] hover:bg-[#0E1B2E] dark:hover:bg-[#8DF4D6]'
                  : subscriptionTier === 'pro'
                    ? 'bg-[#08101C] dark:bg-[#4ECBA8] text-[#FFFFFF] dark:text-[#050911] hover:bg-[#0E1B2E] dark:hover:bg-[#8DF4D6]'
                    : 'bg-[#0B6B56] dark:bg-[#4ECBA8] text-[#FFFFFF] dark:text-[#050911] hover:bg-[#085443] dark:hover:bg-[#8DF4D6]'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{tierLabel}</span>
            </button>
          </div>
        </div>

        {/* Mobile Single Count Row */}
        <div className="flex md:hidden items-center justify-between gap-2 border-t border-[#E2EBEB] dark:border-[#172A46] px-3 py-1.5 text-[11px] font-mono tabular-nums">
          <span className="rounded-full border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#08101C] px-2.5 py-0.5 font-semibold text-[#08101C] dark:text-slate-200">
            Indexed Records: {totalNationwideCount.toLocaleString()}
          </span>
          {subscriptionTier === 'free' && availableToUserCount < totalNationwideCount && (
            <button
              type="button"
              onClick={onOpenBillingOrAccount}
              className="rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 font-semibold text-amber-800 dark:text-amber-300"
            >
              Unlocked: {availableToUserCount.toLocaleString()}
            </button>
          )}
        </div>
      </header>

      {/* Compact Slide-Out Hamburger Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <button
            type="button"
            aria-label="Close Navigation Backdrop"
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-[#050911]/60 backdrop-blur-xs"
          />
          <aside
            aria-label="Prob8 Navigation Drawer"
            className="relative z-10 flex h-full w-[272px] max-w-[82vw] flex-col border-r border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#050911] shadow-2xl"
          >
            <div className="flex h-14 items-center justify-between border-b border-[#E2EBEB] dark:border-[#172A46] px-4">
              <div className="flex items-center gap-2">
                <img src="/pwa-192x192.png" alt="Prob8 Logo" className="h-7 w-7 rounded-lg" />
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-[#08101C] dark:text-[#FFFFFF] leading-tight">
                    Prob8
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                    {userEmail}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close Navigation Menu"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
              {navItems
                .filter((item) => !item.adminOnly || isAdmin)
                .map((item) => {
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.id)}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#E8FAF4] dark:bg-[#4ECBA8]/15 text-[#0B6B56] dark:text-[#8DF4D6]'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-[#F6F9FA] dark:hover:bg-[#0E1B2E]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {item.icon}
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.count !== undefined && item.count > 0 && (
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
            </nav>

            <div className="border-t border-[#E2EBEB] dark:border-[#172A46] p-3 space-y-2">
              {!isInstalled && (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    void handleAutonomousInstall();
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#F6F9FA] dark:bg-[#08101C] px-3 py-2 text-[11px] font-semibold text-[#08101C] dark:text-[#FFFFFF] hover:border-[#0B6B56] dark:hover:border-[#4ECBA8]"
                >
                  <span className="flex items-center gap-1.5">
                    <Smartphone className="h-3.5 w-3.5 text-[#0B6B56] dark:text-[#8DF4D6]" />
                    {environment.recommendedActionLabel}
                  </span>
                  <Download className="h-3.5 w-3.5 text-slate-400" />
                </button>
              )}

              <button
                type="button"
                onClick={() => handleNav('legal')}
                className={`flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
                  activeView === 'legal'
                    ? 'bg-[#F6F9FA] dark:bg-[#0E1B2E] text-[#08101C] dark:text-white'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-[#F6F9FA] dark:hover:bg-[#08101C]'
                }`}
              >
                <Scale className="h-3.5 w-3.5" />
                <span>Legal, Privacy &amp; CCPA Disclosures</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {showInstallGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#050911]/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-[#FFFFFF] dark:bg-[#08101C] p-6 shadow-xl">
            <h3 className="font-display text-lg font-bold text-[#08101C] dark:text-white">
              {environment.recommendedActionLabel}
            </h3>
            <p className="mt-1 text-xs font-mono text-[#0B6B56] dark:text-[#8DF4D6]">
              Detected: {environment.platform.replace('_', ' ')} · {environment.browser.replace('_', ' ')}
            </p>
            <ol className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed list-decimal list-inside">
              {environment.guidedSteps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
            <button
              type="button"
              onClick={() => setShowInstallGuide(false)}
              className="mt-5 w-full rounded-xl bg-[#0B6B56] dark:bg-[#4ECBA8] py-2.5 text-sm font-bold text-[#FFFFFF] dark:text-[#050911]"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
