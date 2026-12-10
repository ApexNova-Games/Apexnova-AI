import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  HardDrive,
  Loader2,
  LogOut,
  Mail,
  MessageSquare,
  Plus,
  Presentation,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  StickyNote,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  clearWorkspaceAccessToken,
  connectGoogleWorkspace,
  formatFirebaseAuthError,
  getConnectedWorkspaceServices,
  getWorkspaceAccessToken,
  WORKSPACE_ALL_14_SERVICES,
  WORKSPACE_CORE_SERVICES,
  type WorkspaceServiceId,
} from '../lib/firebase';
import {
  createCalendarEvent,
  createClassroomAnnouncement,
  createDriveTextFile,
  createGoogleContact,
  createGoogleDoc,
  createGoogleForm,
  createGoogleKeepNote,
  createGoogleMeetSpace,
  createGoogleSheet,
  createGoogleSlideDeck,
  createGoogleTask,
  listCalendarEvents,
  listClassroomCourses,
  listDriveFiles,
  listGmailMessages,
  listGoogleChatSpaces,
  listGoogleContacts,
  listGoogleDocs,
  listGoogleForms,
  listGoogleKeepNotes,
  listGoogleSheets,
  listGoogleSlides,
  listGoogleTasks,
  listPickerDriveFiles,
  postGoogleChatMessage,
  readSpreadsheetPreview,
  sendGmailMessage,
  trashDriveFile,
  type WorkspaceItemSummary,
} from '../lib/googleWorkspaceClient';

interface GoogleWorkspaceHubModalProps {
  open: boolean;
  onClose: () => void;
  initialService?: WorkspaceServiceId;
  onInjectToChat?: (promptText: string) => void;
  onNotify?: (msg: string) => void;
}

interface PendingConfirmation {
  title: string;
  description: string;
  actionLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}

const SERVICE_META: Array<{
  id: WorkspaceServiceId;
  label: string;
  shortDesc: string;
  icon: React.FC<{ className?: string }>;
  enterpriseNote?: string;
}> = [
  { id: 'drive', label: 'Google Drive', shortDesc: 'Browse, create & manage Drive files', icon: HardDrive },
  { id: 'sheets', label: 'Google Sheets', shortDesc: 'Read ranges & create spreadsheets', icon: FileSpreadsheet },
  { id: 'gmail', label: 'Gmail', shortDesc: 'Search inbox & send emails with confirmation', icon: Mail },
  { id: 'calendar', label: 'Google Calendar', shortDesc: 'View upcoming schedule & book events', icon: Calendar },
  { id: 'docs', label: 'Google Docs', shortDesc: 'Browse & create formatted Google Docs', icon: FileText },
  { id: 'slides', label: 'Google Slides', shortDesc: 'Browse & create slide presentations', icon: Presentation },
  { id: 'tasks', label: 'Google Tasks', shortDesc: 'Track to-dos & create new tasks', icon: CheckSquare },
  {
    id: 'chat',
    label: 'Google Chat',
    shortDesc: 'List spaces & post messages',
    icon: MessageSquare,
    enterpriseNote: 'Requires a Google Workspace domain account',
  },
  { id: 'forms', label: 'Google Forms', shortDesc: 'List & create surveys and quizzes', icon: ClipboardList },
  {
    id: 'keep',
    label: 'Google Keep',
    shortDesc: 'Read & save Keep notes',
    icon: StickyNote,
    enterpriseNote: 'Google Keep API requires a Google Workspace enterprise account',
  },
  { id: 'meet', label: 'Google Meet', shortDesc: 'Create instant Google Meet video rooms', icon: Video },
  { id: 'contacts', label: 'Contacts', shortDesc: 'Search & add Google Contacts', icon: Users },
  { id: 'picker', label: 'Google Picker', shortDesc: 'Pick any Drive file to send straight to AI chat', icon: FolderOpen },
  { id: 'classroom', label: 'Google Classroom', shortDesc: 'View courses & post announcements', icon: BookOpen },
];

const GoogleGIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" className="shrink-0">
    <path
      fill="#4285F4"
      d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"
    />
    <path
      fill="#34A853"
      d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"
    />
    <path
      fill="#FBBC05"
      d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z"
    />
    <path
      fill="#EA4335"
      d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z"
    />
  </svg>
);

export const GoogleWorkspaceHubModal: React.FC<GoogleWorkspaceHubModalProps> = ({
  open,
  onClose,
  initialService = 'drive',
  onInjectToChat,
  onNotify,
}) => {
  const [activeService, setActiveService] = useState<WorkspaceServiceId>(initialService);
  const [accessToken, setAccessToken] = useState<string | null>(() => getWorkspaceAccessToken());
  const [connectedServices, setConnectedServices] = useState<WorkspaceServiceId[]>(() =>
    getConnectedWorkspaceServices()
  );
  const [connecting, setConnecting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [items, setItems] = useState<WorkspaceItemSummary[]>([]);
  const [sheetPreview, setSheetPreview] = useState<{ title: string; content: string } | null>(null);

  // Quick-create form fields
  const [fieldA, setFieldA] = useState('');
  const [fieldB, setFieldB] = useState('');
  const [fieldC, setFieldC] = useState('');

  // Mandatory in-app explicit confirmation modal before any mutating/destructive action
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setActiveService(initialService);
    setAccessToken(getWorkspaceAccessToken());
    setConnectedServices(getConnectedWorkspaceServices());
    setError(null);
    setStatusMsg(null);
  }, [open, initialService]);

  const loadCurrentService = useCallback(
    async (svc: WorkspaceServiceId, token: string, q = '') => {
      setLoading(true);
      setError(null);
      setSheetPreview(null);
      try {
        let next: WorkspaceItemSummary[] = [];
        if (svc === 'drive') next = await listDriveFiles(token, q);
        else if (svc === 'sheets') next = await listGoogleSheets(token, q);
        else if (svc === 'gmail') next = await listGmailMessages(token, q);
        else if (svc === 'calendar') next = await listCalendarEvents(token, q);
        else if (svc === 'docs') next = await listGoogleDocs(token, q);
        else if (svc === 'slides') next = await listGoogleSlides(token, q);
        else if (svc === 'tasks') next = await listGoogleTasks(token);
        else if (svc === 'chat') next = await listGoogleChatSpaces(token);
        else if (svc === 'forms') next = await listGoogleForms(token, q);
        else if (svc === 'keep') next = await listGoogleKeepNotes(token);
        else if (svc === 'meet') next = [];
        else if (svc === 'contacts') next = await listGoogleContacts(token, q);
        else if (svc === 'picker') next = await listPickerDriveFiles(token, q);
        else if (svc === 'classroom') next = await listClassroomCourses(token);
        setItems(next);
      } catch (err) {
        setItems([]);
        setError(err instanceof Error ? err.message : 'Could not load Google Workspace data.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!open || !accessToken) return;
    setFieldA('');
    setFieldB('');
    setFieldC('');
    void loadCurrentService(activeService, accessToken, '');
  }, [open, activeService, accessToken, loadCurrentService]);

  if (!open) return null;

  const currentMeta = SERVICE_META.find((s) => s.id === activeService) ?? SERVICE_META[0];

  const handleConnect = async (services: WorkspaceServiceId[]) => {
    setConnecting(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await connectGoogleWorkspace(services);
      setAccessToken(res.accessToken);
      setConnectedServices(res.connectedServices);
      const msg = `Connected ${res.connectedServices.length} Google Workspace app(s) (${res.email || 'Google Account'}). Token stays strictly in memory.`;
      setStatusMsg(msg);
      onNotify?.(msg);
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      setError(formatted.message);
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    clearWorkspaceAccessToken();
    setAccessToken(null);
    setConnectedServices([]);
    setItems([]);
    setSheetPreview(null);
    setStatusMsg('Disconnected Google Workspace and cleared OAuth token from memory.');
    onNotify?.('Google Workspace disconnected.');
  };

  const runConfirmedAction = async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    setError(null);
    try {
      await pendingConfirm.onConfirm();
      setPendingConfirm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Workspace action failed.');
      setPendingConfirm(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleUseInChat = (item: WorkspaceItemSummary) => {
    if (!onInjectToChat) return;
    const contextText = [
      `Analyze and help me with this ${currentMeta.label} item:`,
      `- Title: ${item.title}`,
      item.subtitle ? `- Details: ${item.subtitle}` : '',
      item.snippet ? `- Content Preview: ${item.snippet}` : '',
      item.url ? `- Link: ${item.url}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    onInjectToChat(contextText);
    onNotify?.(`Sent "${item.title}" to ApexNova AI chat composer.`);
    onClose();
  };

  const requestCreateAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken) return;

    if (activeService === 'drive') {
      if (!fieldA.trim()) return;
      setPendingConfirm({
        title: 'Create File in Google Drive?',
        description: `ApexNova AI will create "${fieldA.trim()}" in your Google Drive.`,
        actionLabel: 'Create Drive File',
        onConfirm: async () => {
          const created = await createDriveTextFile(accessToken, fieldA.trim(), fieldB);
          setStatusMsg(`Created Drive file "${created.title}".`);
          setFieldA('');
          setFieldB('');
          await loadCurrentService('drive', accessToken, searchQuery);
        },
      });
    } else if (activeService === 'sheets') {
      if (!fieldA.trim()) return;
      setPendingConfirm({
        title: 'Create New Google Sheet?',
        description: `ApexNova AI will create a new spreadsheet titled "${fieldA.trim()}" in Google Sheets.`,
        actionLabel: 'Create Sheet',
        onConfirm: async () => {
          const created = await createGoogleSheet(accessToken, fieldA.trim());
          setStatusMsg(`Created Google Sheet "${created.title}".`);
          setFieldA('');
          await loadCurrentService('sheets', accessToken, searchQuery);
        },
      });
    } else if (activeService === 'gmail') {
      if (!fieldA.trim() || !fieldB.trim()) return;
      setPendingConfirm({
        title: 'Send Email via Gmail?',
        description: `Confirm sending an email from your Gmail account to "${fieldA.trim()}" with subject "${fieldB.trim()}".`,
        actionLabel: 'Send Gmail Now',
        onConfirm: async () => {
          await sendGmailMessage(accessToken, fieldA.trim(), fieldB.trim(), fieldC);
          setStatusMsg(`Email sent to ${fieldA.trim()}.`);
          setFieldA('');
          setFieldB('');
          setFieldC('');
          await loadCurrentService('gmail', accessToken, searchQuery);
        },
      });
    } else if (activeService === 'calendar') {
      if (!fieldA.trim()) return;
      const startIso = fieldB.trim() || new Date(Date.now() + 60 * 60 * 1000).toISOString();
      setPendingConfirm({
        title: 'Create Google Calendar Event?',
        description: `Schedule "${fieldA.trim()}" on your primary Google Calendar at ${new Date(startIso).toLocaleString()}.`,
        actionLabel: 'Create Event',
        onConfirm: async () => {
          const created = await createCalendarEvent(accessToken, fieldA.trim(), startIso, 45, fieldC);
          setStatusMsg(`Scheduled "${created.title}".`);
          setFieldA('');
          setFieldB('');
          setFieldC('');
          await loadCurrentService('calendar', accessToken, searchQuery);
        },
      });
    } else if (activeService === 'docs') {
      if (!fieldA.trim()) return;
      setPendingConfirm({
        title: 'Create New Google Doc?',
        description: `Create "${fieldA.trim()}" in Google Docs with your provided content.`,
        actionLabel: 'Create Google Doc',
        onConfirm: async () => {
          const created = await createGoogleDoc(accessToken, fieldA.trim(), fieldB);
          setStatusMsg(`Created Google Doc "${created.title}".`);
          setFieldA('');
          setFieldB('');
          await loadCurrentService('docs', accessToken, searchQuery);
        },
      });
    } else if (activeService === 'slides') {
      if (!fieldA.trim()) return;
      setPendingConfirm({
        title: 'Create New Google Slides Deck?',
        description: `Create a presentation titled "${fieldA.trim()}" in Google Slides.`,
        actionLabel: 'Create Slides Deck',
        onConfirm: async () => {
          const created = await createGoogleSlideDeck(accessToken, fieldA.trim());
          setStatusMsg(`Created Google Slides deck "${created.title}".`);
          setFieldA('');
          await loadCurrentService('slides', accessToken, searchQuery);
        },
      });
    } else if (activeService === 'tasks') {
      if (!fieldA.trim()) return;
      setPendingConfirm({
        title: 'Add Task to Google Tasks?',
        description: `Add "${fieldA.trim()}" to your default Google Tasks list.`,
        actionLabel: 'Add Task',
        onConfirm: async () => {
          await createGoogleTask(accessToken, fieldA.trim(), fieldB);
          setStatusMsg(`Added task "${fieldA.trim()}".`);
          setFieldA('');
          setFieldB('');
          await loadCurrentService('tasks', accessToken);
        },
      });
    } else if (activeService === 'chat') {
      if (!fieldA.trim() || !fieldB.trim()) return;
      setPendingConfirm({
        title: 'Post Message to Google Chat?',
        description: `Post your message to Google Chat space "${fieldA.trim()}".`,
        actionLabel: 'Post Message',
        onConfirm: async () => {
          await postGoogleChatMessage(accessToken, fieldA.trim(), fieldB.trim());
          setStatusMsg(`Posted message to ${fieldA.trim()}.`);
          setFieldB('');
        },
      });
    } else if (activeService === 'forms') {
      if (!fieldA.trim()) return;
      setPendingConfirm({
        title: 'Create New Google Form?',
        description: `Create a Google Form titled "${fieldA.trim()}".`,
        actionLabel: 'Create Form',
        onConfirm: async () => {
          const created = await createGoogleForm(accessToken, fieldA.trim());
          setStatusMsg(`Created Google Form "${created.title}".`);
          setFieldA('');
          await loadCurrentService('forms', accessToken, searchQuery);
        },
      });
    } else if (activeService === 'keep') {
      if (!fieldA.trim()) return;
      setPendingConfirm({
        title: 'Create Google Keep Note?',
        description: `Save note "${fieldA.trim()}" to Google Keep.`,
        actionLabel: 'Save Keep Note',
        onConfirm: async () => {
          await createGoogleKeepNote(accessToken, fieldA.trim(), fieldB);
          setStatusMsg(`Saved Keep note "${fieldA.trim()}".`);
          setFieldA('');
          setFieldB('');
          await loadCurrentService('keep', accessToken);
        },
      });
    } else if (activeService === 'meet') {
      setPendingConfirm({
        title: 'Create Instant Google Meet Room?',
        description: 'Generate a new live Google Meet video meeting space under your Google account.',
        actionLabel: 'Create Meet Link',
        onConfirm: async () => {
          const room = await createGoogleMeetSpace(accessToken);
          setItems((prev) => [room, ...prev]);
          setStatusMsg(`Created Google Meet link: ${room.url || room.title}`);
        },
      });
    } else if (activeService === 'contacts') {
      if (!fieldA.trim()) return;
      setPendingConfirm({
        title: 'Add New Google Contact?',
        description: `Save "${fieldA.trim()}" (${fieldB.trim() || 'no email'}) to your Google Contacts.`,
        actionLabel: 'Add Contact',
        onConfirm: async () => {
          await createGoogleContact(accessToken, fieldA.trim(), fieldB.trim());
          setStatusMsg(`Added "${fieldA.trim()}" to Google Contacts.`);
          setFieldA('');
          setFieldB('');
          await loadCurrentService('contacts', accessToken, searchQuery);
        },
      });
    } else if (activeService === 'classroom') {
      if (!fieldA.trim() || !fieldB.trim()) return;
      setPendingConfirm({
        title: 'Post Google Classroom Announcement?',
        description: `Publish this announcement to Classroom course ID "${fieldA.trim()}".`,
        actionLabel: 'Publish Announcement',
        onConfirm: async () => {
          await createClassroomAnnouncement(accessToken, fieldA.trim(), fieldB.trim());
          setStatusMsg('Published Google Classroom announcement.');
          setFieldB('');
        },
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-xs p-0 sm:p-4">
      <div className="w-full sm:max-w-5xl h-[92dvh] sm:h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#0B1120] border border-slate-200 dark:border-[#1D2A4A] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-[#192440] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2E7BFF]/15 text-[#2E7BFF] flex items-center justify-center shrink-0">
              <GoogleGIcon />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold font-display text-slate-950 dark:text-white truncate">
                Google Workspace Hub (All 14 Integrations)
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#7E90B0] truncate">
                Drive · Sheets · Gmail · Calendar · Docs · Slides · Tasks · Chat · Forms · Keep · Meet · Contacts · Picker · Classroom
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {accessToken && (
              <button
                type="button"
                onClick={handleDisconnect}
                className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-[#243358] text-xs font-medium text-slate-600 dark:text-[#9EB0CE] hover:text-rose-500 hover:border-rose-500/40 inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Google Workspace Hub"
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-[#141E36]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Split Layout */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Left 14-App Sidebar */}
          <div className="md:w-60 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 dark:border-[#192440] p-3 overflow-x-auto md:overflow-y-auto flex md:flex-col gap-1.5 no-scrollbar">
            {SERVICE_META.map((svc) => {
              const Icon = svc.icon;
              const isSelected = activeService === svc.id;
              const isGranted = Boolean(accessToken && connectedServices.includes(svc.id));
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => setActiveService(svc.id)}
                  className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-medium inline-flex items-center justify-between gap-2 whitespace-nowrap shrink-0 transition-colors text-left ${
                    isSelected
                      ? 'bg-[#2E7BFF] text-white'
                      : 'text-slate-700 dark:text-[#B9C7E0] hover:bg-slate-100 dark:hover:bg-[#131E38]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{svc.label}</span>
                  </span>
                  {isGranted && (
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${isSelected ? 'text-white' : 'text-emerald-500'}`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Workspace Content Pane */}
          <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
            {/* Security & Limited Use Notice */}
            <div className="rounded-xl border border-[#2E7BFF]/25 bg-[#2E7BFF]/8 px-3.5 py-2.5 text-[11px] text-slate-700 dark:text-[#C5D4EE] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#2E7BFF] shrink-0 mt-0.5" />
              <span>
                <strong>Privacy-First Client-Side OAuth:</strong> Your Google access token stays strictly in browser memory (never saved to disk or localStorage), is wiped immediately on Disconnect or Log Out, and every create/send/delete action requires your explicit confirmation.
              </span>
            </div>

            {statusMsg && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-2">
                <span>{statusMsg}</span>
                <button type="button" onClick={() => setStatusMsg(null)} className="opacity-75 hover:opacity-100">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => void handleConnect([activeService])}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold whitespace-nowrap shrink-0"
                >
                  Grant {currentMeta.label} Access
                </button>
              </div>
            )}

            {!accessToken ? (
              <div className="rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-slate-50/70 dark:bg-[#0D1426] p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-white dark:bg-[#131E38] border border-slate-200 dark:border-[#243358] mx-auto flex items-center justify-center shadow-xs">
                  <GoogleGIcon />
                </div>
                <div className="space-y-1 max-w-lg mx-auto">
                  <h3 className="text-base font-bold font-display text-slate-950 dark:text-white">
                    Connect Your Google Workspace to ApexNova AI
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-[#9EB0CE] leading-relaxed">
                    Sign in with Google to search files, read spreadsheets, draft &amp; send Gmail, manage Calendar events, create Docs/Slides/Forms/Tasks, spin up Meet links, browse Contacts &amp; Classroom, and inject live context directly into AI chat.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  {/* Official Google-styled Sign-in Button */}
                  <button
                    type="button"
                    disabled={connecting}
                    onClick={() => void handleConnect(WORKSPACE_CORE_SERVICES)}
                    className="min-h-[44px] px-5 rounded-xl bg-white dark:bg-[#131314] hover:bg-slate-50 dark:hover:bg-[#1E1F22] text-[#1F1F1F] dark:text-[#E3E3E3] border border-[#747775] dark:border-[#8E918F] text-sm font-medium inline-flex items-center justify-center gap-2.5 shadow-xs transition-colors disabled:opacity-60"
                  >
                    {connecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <GoogleGIcon />}
                    <span>Sign in with Google (12 Core Workspace Apps)</span>
                  </button>

                  <button
                    type="button"
                    disabled={connecting}
                    onClick={() => void handleConnect(WORKSPACE_ALL_14_SERVICES)}
                    className="min-h-[44px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Connect All 14 Apps (+ Chat &amp; Keep)</span>
                  </button>

                  <button
                    type="button"
                    disabled={connecting}
                    onClick={() => void handleConnect([activeService])}
                    className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-[#243358] text-xs font-medium text-slate-700 dark:text-[#C5D2E8] hover:border-[#2E7BFF]"
                  >
                    Connect Only {currentMeta.label}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Active Service Header + Search */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold font-display text-slate-950 dark:text-white flex items-center gap-2">
                      <currentMeta.icon className="w-4 h-4 text-[#2E7BFF]" />
                      <span>{currentMeta.label}</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-[#8E9FBE]">
                      {currentMeta.shortDesc}
                      {currentMeta.enterpriseNote ? ` · ${currentMeta.enterpriseNote}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleConnect([activeService])}
                      className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-[#243358] text-xs font-medium text-slate-700 dark:text-[#C5D2E8] hover:border-[#2E7BFF]"
                    >
                      Authorize {currentMeta.label}
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void loadCurrentService(activeService, accessToken, searchQuery)}
                      className="min-h-[36px] px-3 rounded-xl bg-slate-100 dark:bg-[#131E38] text-xs font-medium text-slate-700 dark:text-[#C5D2E8] inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>
                </div>

                {/* Search bar for searchable apps */}
                {['drive', 'sheets', 'gmail', 'calendar', 'docs', 'slides', 'forms', 'contacts', 'picker'].includes(
                  activeService
                ) && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void loadCurrentService(activeService, accessToken, searchQuery);
                    }}
                    className="flex items-center gap-2"
                  >
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={`Search ${currentMeta.label}...`}
                        className="w-full h-10 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-slate-50 dark:bg-[#0D152B] text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                      />
                    </div>
                    <button
                      type="submit"
                      className="h-10 px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold"
                    >
                      Search
                    </button>
                  </form>
                )}

                {/* Quick Action Form (Every write requires explicit Confirmation Modal!) */}
                {activeService !== 'picker' && (
                  <form
                    onSubmit={requestCreateAction}
                    className="rounded-2xl border border-slate-200 dark:border-[#1D2A4A] bg-slate-50/70 dark:bg-[#0D1426] p-4 space-y-2.5"
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Plus className="w-3.5 h-3.5 text-[#2E7BFF]" />
                      <span>
                        {activeService === 'gmail'
                          ? 'Compose & Send Gmail (Requires Confirmation)'
                          : activeService === 'meet'
                          ? 'Create Instant Google Meet Link'
                          : activeService === 'chat'
                          ? 'Post Message to Google Chat Space'
                          : activeService === 'classroom'
                          ? 'Publish Google Classroom Announcement'
                          : `Create New in ${currentMeta.label}`}
                      </span>
                    </div>

                    {activeService === 'meet' ? (
                      <button
                        type="submit"
                        className="min-h-[40px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-2"
                      >
                        <Video className="w-4 h-4" />
                        <span>Generate New Google Meet Room</span>
                      </button>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={fieldA}
                          onChange={(e) => setFieldA(e.target.value)}
                          placeholder={
                            activeService === 'gmail'
                              ? 'Recipient email (e.g., team@example.com)'
                              : activeService === 'chat'
                              ? 'Space name (e.g., spaces/AAAA...)'
                              : activeService === 'classroom'
                              ? 'Course ID (click a course below to autofill)'
                              : activeService === 'contacts'
                              ? 'Contact full name'
                              : `Title / Name for new ${currentMeta.label} item`
                          }
                          className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                        />

                        {['drive', 'gmail', 'calendar', 'docs', 'tasks', 'chat', 'keep', 'contacts', 'classroom'].includes(
                          activeService
                        ) && (
                          <input
                            type={activeService === 'calendar' ? 'datetime-local' : 'text'}
                            value={fieldB}
                            onChange={(e) => setFieldB(e.target.value)}
                            placeholder={
                              activeService === 'gmail'
                                ? 'Email subject'
                                : activeService === 'contacts'
                                ? 'Email address'
                                : activeService === 'chat' || activeService === 'classroom'
                                ? 'Message / announcement text'
                                : 'Body / notes (optional)'
                            }
                            className="h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                          />
                        )}

                        {(activeService === 'gmail' || activeService === 'calendar') && (
                          <input
                            type="text"
                            value={fieldC}
                            onChange={(e) => setFieldC(e.target.value)}
                            placeholder={activeService === 'gmail' ? 'Email message body' : 'Event description (optional)'}
                            className="sm:col-span-2 h-10 px-3 rounded-xl border border-slate-200 dark:border-[#1E2B4A] bg-white dark:bg-[#090F1E] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#2E7BFF]"
                          />
                        )}

                        <div className="sm:col-span-2 flex justify-end">
                          <button
                            type="submit"
                            className="min-h-[38px] px-4 rounded-xl bg-[#2E7BFF] hover:bg-[#1E6BFF] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Review &amp; Confirm</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </form>
                )}

                {/* Sheet Preview Box */}
                {sheetPreview && (
                  <div className="rounded-xl border border-[#2E7BFF]/35 bg-[#2E7BFF]/8 p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        Sheet Preview (A1:H20) — {sheetPreview.title}
                      </span>
                      {onInjectToChat && (
                        <button
                          type="button"
                          onClick={() => {
                            onInjectToChat(
                              `Analyze this Google Sheet "${sheetPreview.title}":\n\n${sheetPreview.content}`
                            );
                            onClose();
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#2E7BFF] text-white text-[11px] font-semibold"
                        >
                          Analyze in AI Chat
                        </button>
                      )}
                    </div>
                    <pre className="text-[11px] font-mono text-slate-700 dark:text-[#C5D2E8] overflow-x-auto whitespace-pre-wrap max-h-40">
                      {sheetPreview.content}
                    </pre>
                  </div>
                )}

                {/* Live Items List */}
                <div className="space-y-2">
                  {loading ? (
                    <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin text-[#2E7BFF]" />
                      <span>Loading live {currentMeta.label} data…</span>
                    </div>
                  ) : items.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 dark:border-[#1E2B4A] p-6 text-center text-xs text-slate-500 dark:text-[#8E9FBE]">
                      No items found in {currentMeta.label} yet. Use the quick creator above or click Refresh.
                    </div>
                  ) : (
                    items.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 dark:border-[#1D2A4A] bg-white dark:bg-[#0D1426] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs sm:text-sm font-semibold text-slate-950 dark:text-white truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-[#8E9FBE] truncate">
                            {item.subtitle}
                            {item.meta ? ` · ${item.meta}` : ''}
                          </div>
                          {item.snippet && (
                            <p className="text-[11px] text-slate-600 dark:text-[#A9B9D6] line-clamp-2 pt-0.5">
                              {item.snippet}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {activeService === 'sheets' && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const preview = await readSpreadsheetPreview(accessToken, item.id);
                                  setSheetPreview({ title: item.title, content: preview });
                                } catch (err) {
                                  setError(err instanceof Error ? err.message : 'Could not read sheet.');
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#243358] text-[11px] font-medium text-slate-700 dark:text-[#D3DEF2] hover:border-[#2E7BFF]"
                            >
                              Read Cells
                            </button>
                          )}

                          {(activeService === 'chat' || activeService === 'classroom') && (
                            <button
                              type="button"
                              onClick={() => setFieldA(item.id)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#243358] text-[11px] font-medium text-slate-700 dark:text-[#D3DEF2] hover:border-[#2E7BFF]"
                            >
                              Select ID
                            </button>
                          )}

                          {onInjectToChat && (
                            <button
                              type="button"
                              onClick={() => handleUseInChat(item)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#2E7BFF]/12 text-[#1D64E8] dark:text-[#7EB0FF] hover:bg-[#2E7BFF] hover:text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>Use in AI Chat</span>
                            </button>
                          )}

                          {item.url && (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#243358] text-[11px] font-medium text-slate-600 dark:text-[#9EB0CE] hover:border-[#2E7BFF] inline-flex items-center gap-1"
                            >
                              <span>Open</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}

                          {activeService === 'drive' && (
                            <button
                              type="button"
                              onClick={() =>
                                setPendingConfirm({
                                  title: 'Move Drive File to Trash?',
                                  description: `Move "${item.title}" to your Google Drive Trash?`,
                                  actionLabel: 'Move to Trash',
                                  destructive: true,
                                  onConfirm: async () => {
                                    await trashDriveFile(accessToken, item.id);
                                    setStatusMsg(`Moved "${item.title}" to Google Drive Trash.`);
                                    await loadCurrentService('drive', accessToken, searchQuery);
                                  },
                                })
                              }
                              aria-label={`Trash ${item.title}`}
                              className="p-1.5 rounded-lg border border-rose-500/25 text-rose-500 hover:bg-rose-500/10"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mandatory Explicit User Confirmation Modal (in-app dialog only, no native browser popups) */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0D152B] border border-slate-200 dark:border-[#243358] p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  pendingConfirm.destructive
                    ? 'bg-rose-500/15 text-rose-500'
                    : 'bg-[#2E7BFF]/15 text-[#2E7BFF]'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold font-display text-slate-950 dark:text-white">
                  {pendingConfirm.title}
                </h4>
                <p className="text-xs text-slate-600 dark:text-[#9EB0CE] mt-1 leading-relaxed">
                  {pendingConfirm.description}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setPendingConfirm(null)}
                className="min-h-[38px] px-4 rounded-xl border border-slate-200 dark:border-[#243358] text-xs font-medium text-slate-700 dark:text-[#C5D2E8]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void runConfirmedAction()}
                className={`min-h-[38px] px-4 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 ${
                  pendingConfirm.destructive
                    ? 'bg-rose-600 hover:bg-rose-500'
                    : 'bg-[#2E7BFF] hover:bg-[#1E6BFF]'
                }`}
              >
                {confirmBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{pendingConfirm.actionLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
