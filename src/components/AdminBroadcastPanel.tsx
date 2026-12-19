import React, { useEffect, useMemo, useState } from 'react';
import { Bell, CheckCircle2, Megaphone, RefreshCw, Send, ShieldAlert, Users } from 'lucide-react';
import { apiFetch } from '../services/dataService';
import type { RegisteredUserRecord, SubscriptionTier, UserNotificationRecord } from '../types';
import { US_STATES } from '../utils/usStates';

interface BroadcastHistoryItem {
  id: string;
  title: string;
  message: string;
  category: UserNotificationRecord['category'];
  audience: 'all' | 'tier' | 'state';
  targetTier?: SubscriptionTier;
  targetState?: string;
  recipientsCount: number;
  pushAttempted: number;
  pushDelivered: number;
  pushFailed: number;
  sentBy: string;
  createdAt: string;
}

interface AdminBroadcastPanelProps {
  users: RegisteredUserRecord[];
  onNotify?: (msg: string) => void;
}

const TIER_LABELS: Record<SubscriptionTier, string> = {
  free: 'Free Tier',
  pro: 'Prob8 Pro',
  vip_lifetime: 'Admin Comp Lifetime',
};

const CATEGORY_OPTIONS: Array<{
  value: 'admin_broadcast' | 'security' | 'billing';
  label: string;
}> = [
  { value: 'admin_broadcast', label: 'System / Maintenance Alert' },
  { value: 'security', label: 'Compliance / Security Notice' },
  { value: 'billing', label: 'Billing / Account Update' },
];

export const AdminBroadcastPanel: React.FC<AdminBroadcastPanelProps> = ({ users, onNotify }) => {
  const [audience, setAudience] = useState<'all' | 'tier' | 'state'>('all');
  const [targetTier, setTargetTier] = useState<SubscriptionTier>('pro');
  const [targetState, setTargetState] = useState<string>('OH');
  const [category, setCategory] = useState<'admin_broadcast' | 'security' | 'billing'>('admin_broadcast');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sendWebPush, setSendWebPush] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [history, setHistory] = useState<BroadcastHistoryItem[]>([]);
  const [pushEndpointsCount, setPushEndpointsCount] = useState<number>(0);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadHistory = async () => {
    setLoadingHistory(true);
    try {
      const resp = await apiFetch('/api/admin/broadcasts');
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        broadcasts?: BroadcastHistoryItem[];
        subscribedEndpoints?: number;
      };
      if (Array.isArray(data.broadcasts)) setHistory(data.broadcasts);
      setPushEndpointsCount(Number(data.subscribedEndpoints || 0));
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    void loadHistory();
  }, []);

  const matchedRecipients = useMemo(() => {
    return users.filter((u) => {
      if (u.status === 'suspended') return false;
      if (audience === 'tier') return u.subscriptionTier === targetTier;
      if (audience === 'state') return (u.homeState || '').toUpperCase() === targetState.toUpperCase();
      return true;
    });
  }, [users, audience, targetTier, targetState]);

  const canSubmit = title.trim().length >= 3 && message.trim().length >= 5 && !sending;

  const handleDispatch = async () => {
    if (!canSubmit) return;
    setSending(true);
    setStatusBanner(null);
    try {
      const resp = await apiFetch('/api/admin/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          message: message.trim(),
          category,
          audience,
          targetTier: audience === 'tier' ? targetTier : undefined,
          targetState: audience === 'state' ? targetState : undefined,
          sendWebPush,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        broadcast?: BroadcastHistoryItem;
      };
      if (!resp.ok || !data.ok || !data.broadcast) {
        const msg = data.error || `Broadcast failed (HTTP ${resp.status}).`;
        setStatusBanner({ ok: false, text: msg });
        onNotify?.(msg);
        return;
      }
      const b = data.broadcast;
      const summary = `Delivered to ${b.recipientsCount} user(s) in TopBar Bell · Web Push: ${b.pushDelivered}/${b.pushAttempted} sent.`;
      setStatusBanner({ ok: true, text: summary });
      onNotify?.(summary);
      setTitle('');
      setMessage('');
      setConfirming(false);
      await loadHistory();
    } catch {
      const msg = 'Network error while dispatching broadcast.';
      setStatusBanner({ ok: false, text: msg });
      onNotify?.(msg);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="admin-broadcast-console">
      <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Mass Push &amp; In-App Broadcast Console
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Send targeted maintenance, system, and compliance alerts straight to users&apos; TopBar Notification Bell and Web Push (zero SMS/text).
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-2.5 py-1.5">
              <Users className="h-3.5 w-3.5 text-[#0B6B56] dark:text-[#8DF4D6]" />
              {matchedRecipients.length} target user{matchedRecipients.length === 1 ? '' : 's'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-2.5 py-1.5">
              <Bell className="h-3.5 w-3.5 text-[#0B6B56] dark:text-[#8DF4D6]" />
              {pushEndpointsCount} push device{pushEndpointsCount === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        {statusBanner && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
              statusBanner.ok
                ? 'border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                : 'border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
            }`}
          >
            {statusBanner.ok ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <ShieldAlert className="h-4 w-4 shrink-0" />}
            {statusBanner.text}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="broadcast-audience" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Audience Target
            </label>
            <select
              id="broadcast-audience"
              value={audience}
              onChange={(e) => {
                setAudience(e.target.value as 'all' | 'tier' | 'state');
                setConfirming(false);
              }}
              data-testid="broadcast-audience-select"
              data-agent-action="admin.broadcast_audience"
              className="mt-1 h-10 w-full rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs font-semibold text-slate-900 dark:text-white"
            >
              <option value="all">All Active Users</option>
              <option value="tier">By Subscription Tier</option>
              <option value="state">By Home State (51 Jurisdictions)</option>
            </select>
          </div>

          {audience === 'tier' && (
            <div>
              <label htmlFor="broadcast-tier" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Subscription Tier
              </label>
              <select
                id="broadcast-tier"
                value={targetTier}
                onChange={(e) => {
                  setTargetTier(e.target.value as SubscriptionTier);
                  setConfirming(false);
                }}
                data-testid="broadcast-tier-select"
                className="mt-1 h-10 w-full rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <option value="free">Free Tier</option>
                <option value="pro">Prob8 Pro</option>
                <option value="vip_lifetime">Admin Comp Lifetime</option>
              </select>
            </div>
          )}

          {audience === 'state' && (
            <div>
              <label htmlFor="broadcast-state" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Home State
              </label>
              <select
                id="broadcast-state"
                value={targetState}
                onChange={(e) => {
                  setTargetState(e.target.value);
                  setConfirming(false);
                }}
                data-testid="broadcast-state-select"
                className="mt-1 h-10 w-full rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs font-semibold text-slate-900 dark:text-white"
              >
                {US_STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="broadcast-category" className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Alert Category
            </label>
            <select
              id="broadcast-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as 'admin_broadcast' | 'security' | 'billing')}
              data-testid="broadcast-category-select"
              className="mt-1 h-10 w-full rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs font-semibold text-slate-900 dark:text-white"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="broadcast-title" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Headline
              </label>
              <span className="font-mono text-[10px] text-slate-400">{title.length}/120</span>
            </div>
            <input
              id="broadcast-title"
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setConfirming(false);
              }}
              placeholder="e.g., Scheduled Courthouse Sync Maintenance (Sunday 2:00 AM ET)"
              data-testid="broadcast-title-input"
              className="mt-1 h-10 w-full rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="broadcast-message" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Broadcast Message
              </label>
              <span className="font-mono text-[10px] text-slate-400">{message.length}/500</span>
            </div>
            <textarea
              id="broadcast-message"
              rows={4}
              maxLength={500}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                setConfirming(false);
              }}
              placeholder="Write a clear, concise notice for targeted users..."
              data-testid="broadcast-message-input"
              className="mt-1 w-full rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] p-3 text-xs text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={sendWebPush}
              onChange={(e) => setSendWebPush(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-[#0B6B56]"
            />
            Also send Web Push notification to subscribed devices (in addition to TopBar Bell)
          </label>

          {!confirming ? (
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => setConfirming(true)}
              data-testid="broadcast-review-button"
              data-agent-action="admin.broadcast_review"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0B6B56] px-5 text-xs font-semibold text-white hover:bg-[#085443] disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              Review &amp; Send Broadcast
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="inline-flex h-10 items-center rounded-xl border border-[#E2EBEB] dark:border-[#172A46] px-4 text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sending}
                onClick={() => void handleDispatch()}
                data-testid="broadcast-confirm-send-button"
                data-agent-action="admin.broadcast_confirm_send"
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0B6B56] px-5 text-xs font-semibold text-white hover:bg-[#085443] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {sending ? 'Sending...' : `Confirm Send (${matchedRecipients.length})`}
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Recent Broadcast History
          </h3>
          <button
            type="button"
            disabled={loadingHistory}
            onClick={() => void loadHistory()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-3 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingHistory ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {history.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No broadcasts sent in this session yet. Dispatched alerts appear here with delivery counts.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2EBEB] dark:border-[#172A46] text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-4">Headline</th>
                  <th className="py-2 pr-4">Audience</th>
                  <th className="py-2 pr-4">Category</th>
                  <th className="py-2 pr-4">In-App</th>
                  <th className="py-2 pr-4">Web Push</th>
                  <th className="py-2">Sent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2EBEB] dark:divide-[#172A46]">
                {history.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-4">
                      <p className="font-semibold text-slate-900 dark:text-white">{item.title}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">{item.message}</p>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                      {item.audience === 'all'
                        ? 'All Users'
                        : item.audience === 'tier'
                          ? `Tier: ${item.targetTier ? TIER_LABELS[item.targetTier] : '—'}`
                          : `State: ${item.targetState || '—'}`}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                      {item.category}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                      {item.recipientsCount}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {item.pushDelivered}/{item.pushAttempted}
                    </td>
                    <td className="py-2.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
