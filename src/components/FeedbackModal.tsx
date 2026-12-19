import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Copy,
  Inbox,
  Loader2,
  LogIn,
  Mail,
  MessageSquarePlus,
  Search,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  type FeedbackCategory,
  type FeedbackItem,
  type FeedbackStatus,
} from '../types/apex';
import { BRAND_CONFIG } from '../config/brand';

const OFFICIAL_FEEDBACK_EMAIL = BRAND_CONFIG.contact.email;

interface FeedbackModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  isOwnerAdmin: boolean;
  onSignIn: () => void;
  feedbackItems: FeedbackItem[];
  activeContext: string;
  onSubmitFeedback: (data: {
    category: FeedbackCategory;
    rating: number;
    subject: string;
    message: string;
    pageContext: string;
  }) => Promise<void>;
  onUpdateFeedback: (id: string, patch: { status: FeedbackStatus; adminNote: string }) => Promise<void>;
  onDeleteFeedback: (id: string) => Promise<void>;
}

const CATEGORIES: Array<{ id: FeedbackCategory; label: string }> = [
  { id: 'feature', label: 'Feature Idea' },
  { id: 'bug', label: 'Bug Report' },
  { id: 'improvement', label: 'Improvement' },
  { id: 'praise', label: 'Praise' },
  { id: 'other', label: 'Other' },
];

const FEEDBACK_AREAS = [
  'AI Chat',
  'ApexNova Tube',
  'Studio IDE',
  'Voice & Media',
  'Games & 3D',
  'Rewards & Gifts',
  'Published URLs',
  'Mobile UI',
] as const;

const QUICK_IDEAS: Array<{ label: string; category: FeedbackCategory; subject: string; message: string; area: string }> = [
  {
    label: 'Suggest an AI model',
    category: 'feature',
    area: 'AI Chat',
    subject: 'Add a new AI model option',
    message: 'I would love to see a new AI model added for faster or smarter answers.',
  },
  {
    label: 'Improve ApexNova Tube',
    category: 'improvement',
    area: 'ApexNova Tube',
    subject: 'ApexNova Tube idea',
    message: 'Here is an idea to make ApexNova Tube and Studio even better for creators:',
  },
  {
    label: 'New gift / reward idea',
    category: 'feature',
    area: 'Rewards & Gifts',
    subject: 'Creator milestone gift suggestion',
    message: 'It would be awesome to unlock this gift when hitting subscriber or view milestones:',
  },
  {
    label: 'Report a bug',
    category: 'bug',
    area: 'Studio IDE',
    subject: 'Something did not work as expected',
    message: 'Here is what happened and the steps to reproduce it:',
  },
];

const RATING_LABELS: Record<number, string> = {
  1: 'Needs Work',
  2: 'Fair',
  3: 'Good',
  4: 'Great',
  5: 'Love It!',
};

const STATUS_LABELS: Record<FeedbackStatus, string> = {
  new: 'New',
  reviewed: 'Reviewed',
  resolved: 'Resolved',
};

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  open,
  onClose,
  user,
  isOwnerAdmin,
  onSignIn,
  feedbackItems,
  activeContext,
  onSubmitFeedback,
  onUpdateFeedback,
  onDeleteFeedback,
}) => {
  const [tab, setTab] = useState<'submit' | 'inbox'>(isOwnerAdmin ? 'inbox' : 'submit');
  const [category, setCategory] = useState<FeedbackCategory>('feature');
  const [rating, setRating] = useState<number>(5);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [includeContext, setIncludeContext] = useState(true);
  const [alsoEmailOwner, setAlsoEmailOwner] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);
  const [lastMailtoHref, setLastMailtoHref] = useState<string>('');
  const [lastPlainSummary, setLastPlainSummary] = useState<string>('');
  const [copiedFeedback, setCopiedFeedback] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Owner Inbox filters & inline reply drafts
  const [statusFilter, setStatusFilter] = useState<'all' | FeedbackStatus>('all');
  const [inboxQuery, setInboxQuery] = useState('');
  const [selectedArea, setSelectedArea] = useState<string>('AI Chat');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setSubmittedOk(false);
      setSubmitError(null);
      if (!isOwnerAdmin && tab === 'inbox') {
        setTab('submit');
      }
    }
  }, [open, isOwnerAdmin, tab]);

  const unreadCount = useMemo(
    () => feedbackItems.filter((f) => f.status === 'new').length,
    [feedbackItems]
  );

  const filteredInbox = useMemo(() => {
    const base =
      statusFilter === 'all'
        ? feedbackItems
        : feedbackItems.filter((f) => f.status === statusFilter);
    const q = inboxQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (f) =>
        f.subject.toLowerCase().includes(q) ||
        f.message.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q) ||
        (f.pageContext || '').toLowerCase().includes(q)
    );
  }, [feedbackItems, statusFilter, inboxQuery]);

  if (!open) return null;

  const buildFeedbackMailto = (vals: {
    cat: FeedbackCategory;
    stars: number;
    subj: string;
    msg: string;
    ctx: string;
  }) => {
    const emailSubject = `[ApexNova AI Feedback - ${vals.cat}] ${vals.subj || 'User Feedback'}`;
    const senderLine = user
      ? `From: ${user.displayName || 'APEXNOVA User'} (${user.email || user.uid})`
      : 'From: ApexNova AI Guest User';
    const emailBody = `${vals.msg}\n\n---\n${senderLine}\nCategory: ${vals.cat}\nRating: ${vals.stars}/5${
      vals.ctx ? `\nContext: ${vals.ctx}` : ''
    }`;
    return {
      href: `mailto:${OFFICIAL_FEEDBACK_EMAIL}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(
        emailBody
      )}`,
      plain: `To: ${OFFICIAL_FEEDBACK_EMAIL}\nSubject: ${emailSubject}\n\n${emailBody}`,
    };
  };

  const triggerMailtoLaunch = (href: string) => {
    try {
      const link = document.createElement('a');
      link.href = href;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch {
      // Fallback button remains visible in confirmation card
    }
  };

  const copyFeedbackSummary = async (text: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        setCopiedFeedback(true);
        window.setTimeout(() => setCopiedFeedback(false), 2000);
        return;
      }
    } catch {
      // Fall through to execCommand fallback
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedFeedback(true);
      window.setTimeout(() => setCopiedFeedback(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim() || submitting) return;
    setSubmitError(null);
    setSubmitting(true);
    const trimmedSubject = subject.trim();
    const trimmedMessage = message.trim();
    const ctx = includeContext
      ? activeContext
        ? `${selectedArea} · ${activeContext}`
        : selectedArea
      : selectedArea;
    const built = buildFeedbackMailto({
      cat: category,
      stars: rating,
      subj: trimmedSubject,
      msg: trimmedMessage,
      ctx,
    });
    setLastMailtoHref(built.href);
    setLastPlainSummary(built.plain);

    try {
      if (user) {
        await onSubmitFeedback({
          category,
          rating,
          subject: trimmedSubject,
          message: trimmedMessage,
          pageContext: ctx,
        });
      }
      if (alsoEmailOwner || !user) {
        triggerMailtoLaunch(built.href);
      }
      setSubject('');
      setMessage('');
      setRating(5);
      setSelectedArea('AI Chat');
      setSubmittedOk(true);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? `${err.message} You can still email ${OFFICIAL_FEEDBACK_EMAIL} directly below.`
          : `Could not sync to cloud inbox right now. You can still email ${OFFICIAL_FEEDBACK_EMAIL} directly below.`
      );
      triggerMailtoLaunch(built.href);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveAdminUpdate = async (item: FeedbackItem, nextStatus: FeedbackStatus) => {
    setSavingId(item.id);
    try {
      const note = noteDrafts[item.id] !== undefined ? noteDrafts[item.id] : item.adminNote;
      await onUpdateFeedback(item.id, { status: nextStatus, adminNote: note });
    } finally {
      setSavingId(null);
    }
  };

  const mailtoHref = buildFeedbackMailto({
    cat: category,
    stars: rating,
    subj: subject.trim(),
    msg: message.trim(),
    ctx: includeContext
      ? activeContext
        ? `${selectedArea} · ${activeContext}`
        : selectedArea
      : selectedArea,
  }).href;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#0B1120] text-slate-900 dark:text-[#F4F7FC] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-[#1C2742] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <MessageSquarePlus className="w-5 h-5 text-[#2E7BFF] shrink-0" />
            <h2 className="text-base font-semibold font-display truncate">
              {isOwnerAdmin ? 'Feedback & Owner Inbox' : 'Send Feedback'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#141E36]"
            aria-label="Close feedback"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Bar (Owner gets both Owner Inbox + Send Feedback) */}
        {isOwnerAdmin && (
          <div className="flex items-center gap-1.5 px-5 py-2.5 border-b border-slate-200 dark:border-[#1C2742] shrink-0">
            <button
              type="button"
              onClick={() => setTab('inbox')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'inbox'
                  ? 'bg-[#2E7BFF] text-white'
                  : 'text-slate-600 dark:text-[#94A3C2] hover:bg-slate-100 dark:hover:bg-[#141E36]'
              }`}
            >
              <Inbox className="w-3.5 h-3.5" />
              <span>Owner Inbox ({feedbackItems.length})</span>
              {unreadCount > 0 && <span className="tabular-nums opacity-90">· {unreadCount} new</span>}
            </button>
            <button
              type="button"
              onClick={() => setTab('submit')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'submit'
                  ? 'bg-[#2E7BFF] text-white'
                  : 'text-slate-600 dark:text-[#94A3C2] hover:bg-slate-100 dark:hover:bg-[#141E36]'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>Submit Form</span>
            </button>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {tab === 'inbox' && isOwnerAdmin ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                  Direct submissions delivered to <span className="font-mono text-slate-700 dark:text-[#D9E3F5]">{OFFICIAL_FEEDBACK_EMAIL}</span>
                </p>
                <div className="flex items-center gap-1">
                  {(['all', 'new', 'reviewed', 'resolved'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1.5 min-h-[34px] rounded-lg text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                        statusFilter === st
                          ? 'bg-slate-900 dark:bg-[#1C2A4D] text-white'
                          : 'text-slate-500 dark:text-[#8E9FBE] hover:bg-slate-100 dark:hover:bg-[#131C33]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={inboxQuery}
                  onChange={(e) => setInboxQuery(e.target.value)}
                  placeholder="Search feedback by topic, area, or message..."
                  className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-xs focus:outline-none focus:border-[#2E7BFF]"
                />
              </div>

              {filteredInbox.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-8 text-center space-y-1.5">
                  <Inbox className="w-7 h-7 mx-auto text-slate-400 dark:text-[#55678A]" />
                  <div className="text-sm font-medium">No feedback in this view yet</div>
                  <p className="text-xs text-slate-500 dark:text-[#7E90B0]">
                    User feedback submitted in ApexNova AI appears here automatically in real time.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredInbox.map((item) => {
                    const draftNote = noteDrafts[item.id] ?? item.adminNote;
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/60 dark:bg-[#0E162B] p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                              {item.subject}
                            </h3>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-[#8E9FBE] mt-0.5 tabular-nums">
                              <span>{item.senderName}</span>
                              {item.senderEmail && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate">{item.senderEmail}</span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span className="capitalize">{item.category}</span>
                              <span aria-hidden="true">·</span>
                              <span>{item.rating}/5 ★</span>
                              <span aria-hidden="true">·</span>
                              <span>{new Date(item.createdAt).toLocaleString()}</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {item.senderEmail && (
                              <a
                                href={`mailto:${item.senderEmail}?subject=${encodeURIComponent(
                                  `Re: ${item.subject} (ApexNova AI)`
                                )}`}
                                className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-[#2E7BFF] hover:bg-slate-200/70 dark:hover:bg-[#192544]"
                                title={`Email ${item.senderEmail}`}
                                aria-label="Reply by email"
                              >
                                <Mail className="w-4 h-4" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => onDeleteFeedback(item.id)}
                              className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-500 hover:bg-slate-200/70 dark:hover:bg-[#192544]"
                              title="Delete feedback"
                              aria-label="Delete feedback"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <p className="text-sm text-slate-700 dark:text-[#D9E3F5] whitespace-pre-wrap leading-relaxed">
                          {item.message}
                        </p>

                        {item.pageContext && (
                          <div className="text-[11px] font-mono text-slate-400 dark:text-[#6B7D9E]">
                            Context: {item.pageContext}
                          </div>
                        )}

                        {/* Owner Response & Status Controls */}
                        <div className="pt-2.5 border-t border-slate-200/80 dark:border-[#1A2540] space-y-2.5">
                          <input
                            type="text"
                            value={draftNote}
                            onChange={(e) =>
                              setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            placeholder="Write an owner reply or internal note (visible to the sender)..."
                            maxLength={1000}
                            className="w-full h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              {(['new', 'reviewed', 'resolved'] as FeedbackStatus[]).map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  disabled={savingId === item.id}
                                  onClick={() => handleSaveAdminUpdate(item, st)}
                                  className={`px-3 py-1.5 min-h-[36px] rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                                    item.status === st
                                      ? 'bg-[#2E7BFF] text-white'
                                      : 'border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#94A3C2] hover:bg-slate-100 dark:hover:bg-[#141E36]'
                                  }`}
                                >
                                  {STATUS_LABELS[st]}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              disabled={savingId === item.id}
                              onClick={() => handleSaveAdminUpdate(item, item.status)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-[#060913] text-xs font-medium hover:opacity-90 whitespace-nowrap"
                            >
                              {savingId === item.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              <span>Save Note</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-1">
                <p className="text-sm text-slate-600 dark:text-[#A5B4CF] leading-relaxed">
                  Share bugs, feature ideas, or suggestions. Feedback is delivered to the ApexNova AI Owner Inbox and{' '}
                  <a
                    href={`mailto:${OFFICIAL_FEEDBACK_EMAIL}`}
                    className="font-semibold text-[#1D64E8] dark:text-[#68A2FF] hover:underline"
                  >
                    {OFFICIAL_FEEDBACK_EMAIL}
                  </a>
                  .
                </p>
              </div>

              {submittedOk && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 space-y-2.5 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300">
                  <div className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Thank you! Your feedback has been submitted for{' '}
                      <strong className="font-semibold">{OFFICIAL_FEEDBACK_EMAIL}</strong>.
                    </span>
                  </div>
                  {lastMailtoHref && (
                    <div className="flex flex-wrap items-center gap-2 pl-6">
                      <a
                        href={lastMailtoHref}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Open Email to {OFFICIAL_FEEDBACK_EMAIL}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => void copyFeedbackSummary(lastPlainSummary)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-white/80 dark:bg-[#0D162C] text-slate-800 dark:text-white text-xs font-medium"
                      >
                        {copiedFeedback ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedFeedback ? 'Copied!' : 'Copy Feedback Text'}</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {submitError && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 space-y-2 text-xs text-red-600 dark:text-red-300">
                  <div>{submitError}</div>
                  {lastMailtoHref && (
                    <a
                      href={lastMailtoHref}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2E7BFF] text-white font-semibold"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Email {OFFICIAL_FEEDBACK_EMAIL} Directly</span>
                    </a>
                  )}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Quick Start Templates */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                    Quick Start
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_IDEAS.map((idea) => (
                      <button
                        key={idea.label}
                        type="button"
                        onClick={() => {
                          setCategory(idea.category);
                          setSelectedArea(idea.area);
                          setSubject(idea.subject);
                          setMessage(idea.message);
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-[#2E7BFF]/35 bg-[#2E7BFF]/10 hover:bg-[#2E7BFF]/20 text-[11px] font-semibold text-[#1D64E8] dark:text-[#7EB0FF] whitespace-nowrap transition-colors"
                      >
                        {idea.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Area Picker */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                    Which Area?
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {FEEDBACK_AREAS.map((area) => (
                      <button
                        key={area}
                        type="button"
                        onClick={() => setSelectedArea(area)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                          selectedArea === area
                            ? 'bg-[#2E7BFF] text-white'
                            : 'border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#9BB0D4] hover:bg-slate-100 dark:hover:bg-[#141E36]'
                        }`}
                      >
                        {area}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Category */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">Category</span>
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORIES.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setCategory(c.id)}
                        className={`px-3 py-2 min-h-[38px] rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                          category === c.id
                            ? 'bg-[#2E7BFF] text-white'
                            : 'border border-slate-200 dark:border-[#1E2B4A] text-slate-600 dark:text-[#A5B4CF] hover:bg-slate-100 dark:hover:bg-[#141E36]'
                        }`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Rating */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                    Overall Experience ({rating}/5 · {RATING_LABELS[rating]})
                  </span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setRating(n)}
                        className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-[#141E36] transition-colors"
                        aria-label={`Rate ${n} out of 5`}
                      >
                        <Star
                          className={`w-6 h-6 transition-colors ${
                            n <= rating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300 dark:text-[#334366]'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Subject */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                    Subject
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    maxLength={140}
                    placeholder="Short summary of your feedback"
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-sm focus:outline-none focus:border-[#2E7BFF]"
                  />
                </div>

                {/* Message */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#8E9FBE]">
                    <label className="font-medium">Message</label>
                    <span className="tabular-nums text-[11px]">{message.length}/3000</span>
                  </div>
                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={4}
                    maxLength={3000}
                    placeholder="Tell us what works well, what broke, or what feature you want next..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0E162B] text-sm focus:outline-none focus:border-[#2E7BFF]"
                  />
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-2.5 text-xs text-slate-500 dark:text-[#8E9FBE] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={includeContext}
                      onChange={(e) => setIncludeContext(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#2E7BFF]"
                    />
                    <span>Include area &amp; active context ({selectedArea} · {activeContext})</span>
                  </label>
                  <label className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-[#B5C4E0] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={alsoEmailOwner}
                      onChange={(e) => setAlsoEmailOwner(e.target.checked)}
                      className="w-4 h-4 rounded accent-[#2E7BFF]"
                    />
                    <span>
                      Also send email copy to <strong className="font-semibold text-slate-900 dark:text-white">{OFFICIAL_FEEDBACK_EMAIL}</strong>
                    </span>
                  </label>
                </div>

                {user ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <a
                      href={mailtoHref}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-[#8E9FBE] hover:text-[#2E7BFF] transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Email {OFFICIAL_FEEDBACK_EMAIL}</span>
                    </a>
                    <button
                      type="submit"
                      disabled={submitting || !subject.trim() || !message.trim()}
                      className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-sm font-medium transition-colors"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Sending...</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          <span>Send Feedback &amp; Email Owner</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50 dark:bg-[#0E162B] p-4 space-y-3">
                    <p className="text-xs text-slate-600 dark:text-[#94A3C2] leading-relaxed">
                      Send your feedback directly to{' '}
                      <strong className="font-semibold text-slate-900 dark:text-white">{OFFICIAL_FEEDBACK_EMAIL}</strong>{' '}
                      right now, or sign in to also save it to the live Owner Inbox and track replies.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="submit"
                        disabled={submitting || !subject.trim() || !message.trim()}
                        className="inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] disabled:opacity-50 text-white text-xs font-semibold transition-colors"
                      >
                        <Mail className="w-4 h-4" />
                        <span>Send Feedback to {OFFICIAL_FEEDBACK_EMAIL}</span>
                      </button>
                      <button
                        type="button"
                        onClick={onSignIn}
                        className="inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-xl border border-slate-200 dark:border-[#1E2B4A] hover:bg-slate-100 dark:hover:bg-[#15203A] text-xs font-medium transition-colors"
                      >
                        <LogIn className="w-4 h-4 text-[#2E7BFF]" />
                        <span>Sign In to Track Replies</span>
                      </button>
                    </div>
                  </div>
                )}
              </form>

              {/* Sender's own past submissions & replies */}
              {user && !isOwnerAdmin && feedbackItems.length > 0 && (
                <div className="space-y-2.5 border-t border-slate-200 dark:border-[#1C2742] pt-4">
                  <div className="text-xs font-medium text-slate-500 dark:text-[#8E9FBE]">
                    Your Submitted Feedback ({feedbackItems.length})
                  </div>
                  {feedbackItems.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 dark:border-[#1C2742] bg-slate-50/70 dark:bg-[#0E162B] p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium truncate">{item.subject}</span>
                        <span className="text-xs font-medium text-[#2E7BFF] shrink-0">
                          {STATUS_LABELS[item.status]}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-[#94A3C2] whitespace-pre-wrap">
                        {item.message}
                      </p>
                      {item.adminNote && (
                        <div className="mt-2 rounded-lg bg-[#2E7BFF]/10 border border-[#2E7BFF]/25 px-3 py-2 text-xs text-slate-800 dark:text-[#E2EAF7]">
                          <span className="font-semibold text-[#1D64E8] dark:text-[#68A2FF]">Owner reply: </span>
                          {item.adminNote}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
