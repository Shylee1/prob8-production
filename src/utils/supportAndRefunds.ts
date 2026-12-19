import type {
  LedgerTransaction,
  SupportTicket,
  SupportTicketCategory,
  SupportTicketStatus,
} from '../types.ts';

export const SUPPORT_CATEGORY_LABELS: Record<SupportTicketCategory, string> = {
  feature_suggestion: 'Feature Suggestion',
  refund_request: 'Refund Request',
  billing_support: 'Billing Support',
  bug_report: 'Bug / Data Issue',
  general: 'General Contact',
};

export const SUPPORT_STATUS_LABELS: Record<SupportTicketStatus, string> = {
  open: 'Open',
  in_review: 'In Review',
  resolved: 'Resolved',
  refunded: 'Refunded',
};

const VALID_CATEGORIES = new Set<SupportTicketCategory>([
  'feature_suggestion',
  'refund_request',
  'billing_support',
  'bug_report',
  'general',
]);

export interface ValidateTicketInput {
  category: string;
  subject: string;
  message: string;
  relatedTransactionId?: string;
  relatedOrderId?: string;
  requestedRefundUsd?: number;
}

export function validateSupportTicketInput(input: ValidateTicketInput): {
  ok: boolean;
  error?: string;
  normalized?: {
    category: SupportTicketCategory;
    subject: string;
    message: string;
    relatedTransactionId?: string;
    relatedOrderId?: string;
    requestedRefundUsd?: number;
  };
} {
  const rawCat = String(input.category || 'general').trim() as SupportTicketCategory;
  const category: SupportTicketCategory = VALID_CATEGORIES.has(rawCat) ? rawCat : 'general';
  const subject = String(input.subject || '').trim();
  const message = String(input.message || '').trim();

  if (subject.length < 3) {
    return { ok: false, error: 'Please enter a brief subject (at least 3 characters).' };
  }
  if (subject.length > 160) {
    return { ok: false, error: 'Subject must be 160 characters or fewer.' };
  }
  if (message.length < 8) {
    return { ok: false, error: 'Please include enough detail in your message (at least 8 characters).' };
  }
  if (message.length > 4000) {
    return { ok: false, error: 'Message exceeds the 4,000-character limit.' };
  }

  const relatedTransactionId = input.relatedTransactionId?.trim() || undefined;
  const relatedOrderId = input.relatedOrderId?.trim() || undefined;
  const parsedRefund =
    input.requestedRefundUsd !== undefined && Number.isFinite(Number(input.requestedRefundUsd))
      ? Math.max(0, Number(Number(input.requestedRefundUsd).toFixed(2)))
      : undefined;

  return {
    ok: true,
    normalized: {
      category,
      subject,
      message,
      relatedTransactionId,
      relatedOrderId,
      requestedRefundUsd: category === 'refund_request' ? parsedRefund : undefined,
    },
  };
}

export function filterAndSortSupportTickets(
  tickets: SupportTicket[],
  filters?: {
    category?: 'all' | SupportTicketCategory;
    status?: 'all' | SupportTicketStatus;
    search?: string;
  }
): SupportTicket[] {
  const cat = filters?.category ?? 'all';
  const stat = filters?.status ?? 'all';
  const q = (filters?.search ?? '').trim().toLowerCase();

  const statusWeight: Record<SupportTicketStatus, number> = {
    open: 0,
    in_review: 1,
    resolved: 2,
    refunded: 3,
  };

  return tickets
    .filter((t) => {
      if (cat !== 'all' && t.category !== cat) return false;
      if (stat !== 'all' && t.status !== stat) return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.message.toLowerCase().includes(q) ||
        t.userEmail.toLowerCase().includes(q) ||
        t.userName.toLowerCase().includes(q) ||
        (t.relatedOrderId || '').toLowerCase().includes(q)
      );
    })
    .slice()
    .sort((a, b) => {
      const sw = (statusWeight[a.status] ?? 9) - (statusWeight[b.status] ?? 9);
      if (sw !== 0) return sw;
      // Within open tickets, prioritize refund requests
      if (a.status === 'open' && b.status === 'open') {
        if (a.category === 'refund_request' && b.category !== 'refund_request') return -1;
        if (b.category === 'refund_request' && a.category !== 'refund_request') return 1;
      }
      return Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt);
    });
}

export function findRefundableTransactionForTicket(
  ticket: Pick<SupportTicket, 'relatedTransactionId' | 'relatedOrderId' | 'userEmail'>,
  transactions: LedgerTransaction[]
): LedgerTransaction | null {
  const paid = transactions.filter((t) => t.status === 'paid' && t.grossUsd > 0);
  if (ticket.relatedTransactionId) {
    const byId = paid.find((t) => t.id === ticket.relatedTransactionId);
    if (byId) return byId;
  }
  if (ticket.relatedOrderId) {
    const byOrder = paid.find((t) => t.externalOrderId === ticket.relatedOrderId);
    if (byOrder) return byOrder;
  }
  const email = ticket.userEmail.trim().toLowerCase();
  return paid.find((t) => t.userEmail.trim().toLowerCase() === email) ?? null;
}

export function applyLocalTransactionRefund(
  transactions: LedgerTransaction[],
  input: {
    transactionId?: string;
    externalOrderId?: string;
    amountUsd?: number;
    reason?: string;
    nowIso?: string;
  }
): {
  transactions: LedgerTransaction[];
  refundedTransaction: LedgerTransaction | null;
} {
  const nowIso = input.nowIso ?? new Date().toISOString();
  let matched: LedgerTransaction | null = null;

  const updated = transactions.map((txn) => {
    const isMatch =
      (input.transactionId && txn.id === input.transactionId) ||
      (input.externalOrderId && txn.externalOrderId === input.externalOrderId);

    if (!isMatch || txn.status === 'refunded') {
      return txn;
    }

    const refundedAmountUsd =
      input.amountUsd !== undefined && Number.isFinite(input.amountUsd) && input.amountUsd > 0
        ? Math.min(txn.grossUsd, Number(input.amountUsd.toFixed(2)))
        : txn.grossUsd;

    const updatedTxn: LedgerTransaction = {
      ...txn,
      status: 'refunded',
      netUsd: Math.max(0, Number((txn.netUsd - refundedAmountUsd).toFixed(2))),
      refundedAmountUsd,
      refundedAt: nowIso,
      refundReason: input.reason?.trim() || 'Refund issued from Admin Command Center',
    };
    matched = updatedTxn;
    return updatedTxn;
  });

  return { transactions: updated, refundedTransaction: matched };
}
