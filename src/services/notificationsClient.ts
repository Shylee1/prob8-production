import { apiFetch } from './dataService';
import type { UserNotificationRecord } from '../types';

export interface NotificationFeedResponse {
  ok: boolean;
  cursor: string;
  unreadCount: number;
  notifications: UserNotificationRecord[];
}

export async function fetchNotificationsSince(since?: string): Promise<NotificationFeedResponse | null> {
  const qs = since ? `?since=${encodeURIComponent(since)}` : '';
  const resp = await apiFetch(`/api/notifications${qs}`);
  if (!resp.ok) return null;
  return (await resp.json()) as NotificationFeedResponse;
}

export async function markNotificationsRead(notificationId?: string): Promise<boolean> {
  const resp = await apiFetch('/api/notifications/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(notificationId ? { notificationId } : { markAll: true }),
  });
  return resp.ok;
}

export async function subscribeWebPush(subscription: PushSubscription): Promise<boolean> {
  const json = subscription.toJSON();
  const resp = await apiFetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      endpoint: json.endpoint,
      keys: json.keys,
    }),
  });
  return resp.ok;
}
