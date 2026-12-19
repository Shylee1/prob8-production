import React, { useState } from 'react';
import { Bot, Minimize2, Send, X } from 'lucide-react';
import { apiFetch } from '../services/dataService';

interface ChatMsg {
  role: 'user' | 'assistant';
  content: string;
}

export const AdminFloatingAiChat: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: 'assistant',
      content: 'Admin AI Assistant ready. Configure your endpoint in Ops, Alerts & Audit → AI Endpoint Config.',
    },
  ]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || sending) return;
    setError(null);
    const nextHistory: ChatMsg[] = [...messages, { role: 'user', content: text }];
    setMessages(nextHistory);
    setInput('');
    setSending(true);
    try {
      const res = await apiFetch('/api/admin/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ messages: nextHistory }),
      });
      const data = (await res.json()) as { ok?: boolean; reply?: string; error?: string };
      if (!res.ok || !data.ok || !data.reply) {
        setError(data.error || 'AI endpoint unavailable.');
        return;
      }
      setMessages((prev) => [...prev, { role: 'assistant', content: data.reply! }]);
    } catch {
      setError('Network error contacting /api/admin/ai/chat.');
    } finally {
      setSending(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open Admin AI Assistant"
        data-testid="open-admin-ai-chat"
        className="fixed bottom-5 right-5 z-50 inline-flex h-12 items-center gap-2 rounded-full bg-[#0B6B56] px-4 text-xs font-bold text-white shadow-xl hover:bg-[#085443]"
      >
        <Bot className="h-4 w-4" />
        Admin AI
      </button>
    );
  }

  return (
    <div
      className="fixed bottom-5 right-5 z-50 flex w-[340px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] shadow-2xl"
      data-testid="admin-ai-chatbox"
    >
      <div className="flex items-center justify-between bg-[#0B6B56] px-4 py-2.5 text-white">
        <div className="flex items-center gap-2 text-xs font-bold">
          <Bot className="h-4 w-4" />
          Prob8 Founder AI Assistant
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Collapse Admin AI Assistant"
            className="rounded p-1 hover:bg-white/15"
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close Admin AI Assistant"
            className="rounded p-1 hover:bg-white/15"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="max-h-72 space-y-2 overflow-y-auto p-3 text-xs">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`rounded-xl px-3 py-2 whitespace-pre-wrap ${
              m.role === 'user'
                ? 'ml-8 bg-[#0B6B56] text-white'
                : 'mr-6 bg-slate-100 dark:bg-[#0F1B2E] text-slate-800 dark:text-slate-100'
            }`}
          >
            {m.content}
          </div>
        ))}
        {error && (
          <div className="rounded-xl border border-amber-400/60 bg-amber-50 dark:bg-amber-950/30 p-2 text-[11px] text-amber-800 dark:text-amber-200">
            {error}
          </div>
        )}
      </div>

      <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-[#E2EBEB] dark:border-[#172A46] p-2.5">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about errors, payouts, DSAR..."
          className="h-8 flex-1 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-2.5 text-xs"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          aria-label="Send message"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B6B56] text-white hover:bg-[#085443] disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
};
