import React, { useState } from 'react';
import {
  CheckCircle2,
  Mail,
  Plug,
  Send,
  Sparkles,
  ThumbsUp,
  Webhook,
} from 'lucide-react';
import type { EmailConfig, IntegrationRequest, UserProfile } from '../types';
import { formatDateShort } from '../utils/formatters';
import { sanitizeEmail, sanitizeText } from '../utils/sanitizer';

interface IntegrationsViewProps {
  profile: UserProfile;
  integrationRequests: IntegrationRequest[];
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onSubmitIntegrationRequest: (input: {
    toolName: string;
    category: string;
    useCase: string;
  }) => Promise<void>;
  onUpvoteIntegrationRequest: (id: string) => void;
}

const ECOSYSTEM_TOOLS = [
  {
    id: 'gmail-oauth',
    name: 'Gmail & Google Workspace SMTP',
    category: 'Email Sync',
    badge: 'Active',
    description: 'Connect your Gmail SMTP credentials for direct executor outreach queued via Prob8 Outbox.',
    providerKey: 'gmail' as const,
  },
  {
    id: 'outlook-365',
    name: 'Microsoft Outlook / 365 SMTP',
    category: 'Email Sync',
    badge: 'Active',
    description: 'Send localized LOIs and probate proposals through your Microsoft 365 SMTP relay.',
    providerKey: 'outlook' as const,
  },
  {
    id: 'prob8-outbox',
    name: 'Prob8 Self-Hosted Email Outbox & SMTP',
    category: 'Transactional Mail',
    badge: 'Built-In',
    description: 'Native PostgreSQL email_outbox queue & custom domain SMTP relay with zero external SaaS fees.',
    providerKey: 'smtp' as const,
  },
  {
    id: 'usps-pdf-mail',
    name: 'Built-In USPS Mail-Merge PDF Engine',
    category: 'Direct Mail',
    badge: 'Self-Hosted Live',
    description: 'Generate print-ready USPS empathy letters & cash offer PDFs via built-in pdf-lib directly from any Dossier.',
  },
  {
    id: 'sha256-esign',
    name: 'Prob8 SHA-256 Contract eSign Engine',
    category: 'Closings & LOIs',
    badge: 'Self-Hosted Live',
    description: 'Execute and tamper-stamp state-specific Probate Purchase Contracts and LOIs with verifiable SHA-256 certificates.',
  },
  {
    id: 'csv-iif-accounting',
    name: 'Built-In CSV / IIF Accounting Exporter',
    category: 'Accounting & Tax',
    badge: 'Export Live',
    description: 'Export acquisition rehab budgets, wholesale assignment fees, and affiliate 1099-NEC ledgers cleanly offline.',
  },
  {
    id: 'internal-automations',
    name: 'Prob8 Event Automation Rules Engine',
    category: 'Workflow & Rules',
    badge: 'Built-In Live',
    description: 'Stream live court clerk docket updates, executor substitutions, and pipeline stage triggers natively without external Zapier fees.',
  },
];

export const IntegrationsView: React.FC<IntegrationsViewProps> = ({
  profile,
  integrationRequests,
  onUpdateProfile,
  onSubmitIntegrationRequest,
  onUpvoteIntegrationRequest,
}) => {
  const [emailProvider, setEmailProvider] = useState<EmailConfig['provider']>(
    profile.emailConfig?.provider || 'mailto'
  );
  const [fromName, setFromName] = useState(profile.emailConfig?.fromName || profile.fullName);
  const [fromEmail, setFromEmail] = useState(profile.emailConfig?.fromEmail || profile.email);
  const [emailSecret, setEmailSecret] = useState(profile.emailConfig?.apiKeyOrPassword || '');
  const [emailSavedMsg, setEmailSavedMsg] = useState<string | null>(null);

  // Request an Integration form state
  const [toolName, setToolName] = useState('');
  const [toolCategory, setToolCategory] = useState('CRM / Dialer');
  const [useCase, setUseCase] = useState('');
  const [reqNotice, setReqNotice] = useState<string | null>(null);
  const [submittingReq, setSubmittingReq] = useState(false);

  const handleSaveEmailConnection = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = sanitizeEmail(fromEmail) || profile.email;
    onUpdateProfile({
      emailConfig: {
        provider: emailProvider,
        fromName: sanitizeText(fromName, 80) || profile.fullName,
        fromEmail: cleanEmail,
        apiKeyOrPassword: emailSecret.trim() || undefined,
        connected: true,
        lastTestedAt: new Date().toISOString(),
      },
    });
    setEmailSavedMsg(`Linked ${emailProvider.toUpperCase()} inbox (${cleanEmail}) across all Prob8 outreach tools.`);
    setTimeout(() => setEmailSavedMsg(null), 4000);
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTool = sanitizeText(toolName, 100);
    const cleanUse = sanitizeText(useCase, 600);
    if (!cleanTool || !cleanUse) return;
    setSubmittingReq(true);
    try {
      await onSubmitIntegrationRequest({
        toolName: cleanTool,
        category: sanitizeText(toolCategory, 60) || 'Other',
        useCase: cleanUse,
      });
      setToolName('');
      setUseCase('');
      setReqNotice(`Integration request for "${cleanTool}" submitted to Founder Admin & added to the live tracker.`);
    } finally {
      setSubmittingReq(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 md:px-6 py-6 space-y-6">
      <div className="border-b border-[#E2EBEB] dark:border-[#172A46] pb-4">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Plug className="h-6 w-6 text-[#0B6B56] dark:text-[#8DF4D6]" />
          Integrations Hub, Linked Email &amp; Integration Requests
        </h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Connect your email inbox and external real estate tools, or request any new native integration directly with our engineering queue.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Linked Email Connector + Request an Integration Portal */}
        <div className="lg:col-span-5 space-y-5">
          <form
            onSubmit={handleSaveEmailConnection}
            className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Mail className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
                Connect Outreach Email Account
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">
                <CheckCircle2 className="h-3 w-3" />
                {(profile.emailConfig?.provider || 'mailto').toUpperCase()}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300">Provider</label>
                <select
                  value={emailProvider}
                  onChange={(e) => setEmailProvider(e.target.value as EmailConfig['provider'])}
                  className="mt-1 w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 font-semibold text-slate-900 dark:text-white"
                >
                  <option value="mailto">Default Device Mail App</option>
                  <option value="gmail">Gmail / Google Workspace SMTP</option>
                  <option value="outlook">Microsoft Outlook / 365 SMTP</option>
                  <option value="smtp">Prob8 Outbox / Custom SMTP Server</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300">Sender Name</label>
                <input
                  type="text"
                  value={fromName}
                  onChange={(e) => setFromName(e.target.value)}
                  className="mt-1 w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-slate-900 dark:text-white"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300">Connected Email Address</label>
                <input
                  type="email"
                  required
                  value={fromEmail}
                  onChange={(e) => setFromEmail(e.target.value)}
                  className="mt-1 w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-slate-900 dark:text-white"
                />
              </div>
              {emailProvider !== 'mailto' && (
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300">
                    App Password / SMTP Credential
                  </label>
                  <input
                    type="password"
                    value={emailSecret}
                    onChange={(e) => setEmailSecret(e.target.value)}
                    placeholder="SMTP app password or credential"
                    className="mt-1 w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 font-mono text-slate-900 dark:text-white"
                  />
                </div>
              )}
            </div>

            {emailSavedMsg && (
              <p className="text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">{emailSavedMsg}</p>
            )}

            <button
              type="submit"
              className="w-full h-10 rounded-xl bg-[#0B6B56] text-xs font-semibold text-white hover:bg-[#085443]"
            >
              Save Linked Email Configuration
            </button>
          </form>

          {/* Request an Integration Form */}
          <form
            onSubmit={handleSubmitRequest}
            className="rounded-2xl border border-[#0B6B56]/30 dark:border-[#4ECBA8]/30 bg-white dark:bg-[#08101C] p-5 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
                Request an Integration
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Missing a dialer, CRM, direct-mail vendor, or county portal connector? Request it here—priority goes straight to Admin review.
              </p>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label htmlFor="req-tool-name" className="block font-semibold text-slate-700 dark:text-slate-300">
                  Tool / Platform Name
                </label>
                <input
                  id="req-tool-name"
                  type="text"
                  required
                  value={toolName}
                  onChange={(e) => setToolName(e.target.value)}
                  placeholder="e.g., Podio, Follow Up Boss, BatchDialer, Salesforce"
                  className="mt-1 w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="req-tool-cat" className="block font-semibold text-slate-700 dark:text-slate-300">
                  Category
                </label>
                <select
                  id="req-tool-cat"
                  value={toolCategory}
                  onChange={(e) => setToolCategory(e.target.value)}
                  className="mt-1 w-full h-10 rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] px-3 font-semibold text-slate-900 dark:text-white"
                >
                  <option value="CRM / Dialer">CRM / Dialer</option>
                  <option value="Direct Mail">Direct Mail</option>
                  <option value="Accounting / Bookkeeping">Accounting / Bookkeeping</option>
                  <option value="eSignature / Title">eSignature / Title</option>
                  <option value="Local AI / MCP Server">Local AI / MCP Server</option>
                </select>
              </div>
              <div>
                <label htmlFor="req-tool-use" className="block font-semibold text-slate-700 dark:text-slate-300">
                  Workflow &amp; Sync Requirements
                </label>
                <textarea
                  id="req-tool-use"
                  rows={3}
                  required
                  value={useCase}
                  onChange={(e) => setUseCase(e.target.value)}
                  placeholder="Describe what triggers or fields you want synced automatically..."
                  className="mt-1 w-full rounded-xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#050911] p-3 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {reqNotice && (
              <p className="text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">{reqNotice}</p>
            )}

            <button
              type="submit"
              disabled={submittingReq}
              className="w-full inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#08101C] dark:bg-[#4ECBA8] dark:text-[#050911] text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Send className="h-3.5 w-3.5" />
              {submittingReq ? 'Submitting...' : 'Submit Integration Request'}
            </button>
          </form>
        </div>

        {/* Right: Native Ecosystem Integrations + Live User Integration Requests */}
        <div className="lg:col-span-7 space-y-5">
          <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Webhook className="h-4 w-4 text-[#0B6B56] dark:text-[#8DF4D6]" />
              Curated Real Estate Stack Integrations
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ECOSYSTEM_TOOLS.map((tool) => {
                const isSelectedEmail =
                  'providerKey' in tool && tool.providerKey === profile.emailConfig?.provider;
                return (
                  <div
                    key={tool.id}
                    className={`rounded-xl border p-4 space-y-2 ${
                      isSelectedEmail
                        ? 'border-[#0B6B56] bg-[#0B6B56]/5 dark:bg-emerald-500/10'
                        : 'border-[#E2EBEB] dark:border-[#172A46] bg-slate-50/70 dark:bg-[#050911]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        {tool.name}
                      </span>
                      <span className="rounded-md border border-[#E2EBEB] dark:border-[#172A46] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">
                        {isSelectedEmail ? 'Connected' : tool.badge}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {tool.description}
                    </p>
                    <div className="pt-1">
                      {'providerKey' in tool && tool.providerKey ? (
                        <button
                          type="button"
                          onClick={() => setEmailProvider(tool.providerKey!)}
                          className="text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6] hover:underline"
                        >
                          Configure in Email Panel &larr;
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B6B56] dark:text-[#8DF4D6]">
                          <CheckCircle2 className="h-3 w-3" />
                          100% Built-In · Zero External APIs
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-[#E2EBEB] dark:border-[#172A46] bg-white dark:bg-[#08101C] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Requested Integrations Queue ({integrationRequests.length})
              </h2>
              <span className="font-mono text-[11px] text-slate-500">Live Community &amp; Admin Sync</span>
            </div>

            {integrationRequests.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                No custom integration requests yet. Submit one on the left and upvote priorities.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {integrationRequests.map((req) => (
                  <div key={req.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                          {req.toolName}
                        </span>
                        <span className="font-mono text-[10px] uppercase text-[#0B6B56] dark:text-[#8DF4D6]">
                          {req.category}
                        </span>
                        <span className="rounded bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-slate-600 dark:text-slate-300">
                          {req.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{req.useCase}</p>
                      <p className="mt-1 font-mono text-[10px] text-slate-400">
                        Requested {formatDateShort(req.createdAt)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUpvoteIntegrationRequest(req.id)}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-[#E2EBEB] dark:border-[#172A46] px-2.5 font-mono text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#0B6B56]"
                    >
                      <ThumbsUp className="h-3 w-3 text-[#0B6B56] dark:text-[#8DF4D6]" />
                      {req.votes}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
