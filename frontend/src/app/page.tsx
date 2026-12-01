'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Sidebar, NavTab } from '@/components/Sidebar';
import { RecordsView } from '@/components/RecordsView';
import { VaultView } from '@/components/VaultView';
import {
  ApproveModal,
  DispatchedModal,
  RejectModal,
  RejectedResultModal,
  ErrorModal,
  InspectRecordModal
} from '@/components/Modals';
import {
  EmailFormData,
  ReviewDraft,
  WorkflowStatus,
  EmailRecord,
  EmailAttachmentMeta,
  MAX_TOTAL_ATTACHMENT_BYTES,
  formatFileSize
} from '@/lib/types';
import {
  generateEmail,
  approveEmail,
  rejectEmail,
  getEmailRecords,
  setAuthToken,
  getAuthToken
} from '@/lib/api';
import {
  SESSION_STORAGE_KEYS,
  clearWebSession,
  isSessionExpired,
  markSessionActive,
  markSessionClosed,
  restoreWebSession,
  saveWebSession
} from '@/lib/session';
import { AuthScreen, AuthUserInfo } from '@/components/AuthScreen';
import {
  Sparkles,
  Mail,
  Send,
  Copy,
  Check,
  RotateCw,
  FileText,
  Paperclip,
  X,
  ShieldCheck,
  Clock,
  AlertCircle,
  LogOut
} from 'lucide-react';

const GENERATING_STEPS = [
  'Analyzing recipient, tone & primary objective...',
  'Synthesizing document context and reference notes...',
  'Structuring subject line and email body...',
  'Applying selected tone and formatting sign-off...',
  'Finalizing Human-in-the-Loop review draft...',
];

export default function Home() {
  // Navigation & View
  const [activeTab, setActiveTab] = useState<NavTab>('composer');
  const [composerSubTab, setComposerSubTab] = useState<'form' | 'draft'>('form');

  // Workflow & Draft State
  const [status, setStatus] = useState<WorkflowStatus>('idle');
  const [workflowId, setWorkflowId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ReviewDraft | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Form Inputs
  const [recipient, setRecipient] = useState('');
  const [senderName, setSenderName] = useState('');
  const [subject, setSubject] = useState('');
  const [tone, setTone] = useState<EmailFormData['tone']>('professional');
  const [context, setContext] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [attachments, setAttachments] = useState<File[]>([]);
  const attachmentInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragOverAttachments, setIsDragOverAttachments] = useState(false);
  const lastGeneratedSubjectRef = React.useRef<string>('');

  // Records & History
  const [records, setRecords] = useState<EmailRecord[]>([]);

  // Modals
  const [isApproveModalOpen, setIsApproveModalOpen] = useState(false);
  const [isDispatchedModalOpen, setIsDispatchedModalOpen] = useState(false);
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [isRejectedResultModalOpen, setIsRejectedResultModalOpen] = useState(false);
  const [isErrorModalOpen, setIsErrorModalOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [inspectingRecord, setInspectingRecord] = useState<EmailRecord | null>(null);
  const [lastDispatchedInfo, setLastDispatchedInfo] = useState<{
    recipient: string;
    subject: string;
    gmailMessageId?: string;
    attachments?: EmailAttachmentMeta[];
  }>({ recipient: '', subject: '' });

  // Clipboard
  const [copiedCanvas, setCopiedCanvas] = useState(false);

  // User Profile & Popover State
  const [userProfile, setUserProfile] = useState<{
    email: string;
    name: string;
    picture?: string;
  } | null>(null);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isIframe, setIsIframe] = useState(false);
  const [isSessionChecked, setIsSessionChecked] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const profileContainerRef = useRef<HTMLDivElement>(null);

  // Live Generating Status Messages
  const [generatingStepIndex, setGeneratingStepIndex] = useState(0);

  useEffect(() => {
    if (!isLoading) {
      setGeneratingStepIndex(0);
      return;
    }
    const interval = setInterval(() => {
      setGeneratingStepIndex((prev) => (prev + 1) % GENERATING_STEPS.length);
    }, 1400);
    return () => clearInterval(interval);
  }, [isLoading]);

  // Load records on mount & detect iframe
  useEffect(() => {
    const insideIframe = typeof window !== 'undefined' && window.self !== window.top;
    setIsIframe(insideIframe);

    const fetchRecords = async () => {
      try {
        const backendRecords = await getEmailRecords();
        const savedLocal = localStorage.getItem('email_records_cache');
        const localRecords: EmailRecord[] = savedLocal ? JSON.parse(savedLocal) : [];

        // Merge records with uniqueness on workflow_id
        const map = new Map<string, EmailRecord>();
        [...backendRecords, ...localRecords].forEach(r => {
          if (r.workflow_id && !map.has(r.workflow_id)) {
            map.set(r.workflow_id, r);
          }
        });
        const combined = Array.from(map.values()).sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        setRecords(combined);
      } catch (e) {
        console.warn('Records load fallback error:', e);
      }
    };

    fetchRecords();

    try {
      const savedSender = localStorage.getItem('sender_name_cache');
      if (savedSender !== null) setSenderName(savedSender);
    } catch { }
  }, []);

  // Listen for extension auth profile, restore/validate web session & handle outside click / Escape
  useEffect(() => {
    const insideIframe = typeof window !== 'undefined' && window.self !== window.top;
    setIsIframe(insideIframe);

    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'EXTENSION_AUTH_TOKEN' && event.data.userInfo) {
        setUserProfile(event.data.userInfo);
        if (event.data.token) {
          setAuthToken(event.data.token);
        }
        try {
          localStorage.setItem(SESSION_STORAGE_KEYS.PROFILE, JSON.stringify(event.data.userInfo));
        } catch {}
      }
    };
    window.addEventListener('message', handleMessage);

    if (insideIframe) {
      try {
        const cached = localStorage.getItem(SESSION_STORAGE_KEYS.PROFILE);
        const cachedToken = localStorage.getItem(SESSION_STORAGE_KEYS.TOKEN);
        if (cached) setUserProfile(JSON.parse(cached));
        if (cachedToken) setAuthToken(cachedToken);
      } catch {}
    } else {
      const restored = restoreWebSession();
      if (restored.status === 'valid') {
        setUserProfile(restored.userInfo);
        setAuthNotice(null);
      } else if (restored.status === 'expired') {
        setUserProfile(null);
        setAuthNotice(restored.reason);
      } else {
        setUserProfile(null);
      }
    }

    setIsSessionChecked(true);

    if (typeof window !== 'undefined' && window.parent) {
      window.parent.postMessage({ type: 'FRONTEND_READY' }, '*');
    }

    const handleClickOutside = (e: MouseEvent) => {
      if (profileContainerRef.current && !profileContainerRef.current.contains(e.target as Node)) {
        setIsProfileOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsProfileOpen(false);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('message', handleMessage);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Track standalone website close/removal & enforce 24-hour post-close session expiry
  useEffect(() => {
    if (isIframe || !userProfile) return;

    const expireSessionIfNeeded = (): boolean => {
      if (isSessionExpired()) {
        clearWebSession();
        setIsProfileOpen(false);
        setUserProfile(null);
        setAuthNotice('Your session expired 24 hours after closing the website. Please sign in again with Google.');
        return true;
      }
      return false;
    };

    if (expireSessionIfNeeded()) return;
    markSessionActive();

    const handlePageUnload = () => {
      markSessionClosed();
    };

    const handleVisibilityOrResume = () => {
      if (expireSessionIfNeeded()) return;
      if (document.visibilityState === 'visible') {
        markSessionActive();
      }
    };

    const handleStorageSync = (event: StorageEvent) => {
      if (
        (event.key === SESSION_STORAGE_KEYS.PROFILE || event.key === SESSION_STORAGE_KEYS.TOKEN) &&
        !event.newValue
      ) {
        setAuthToken(null);
        setIsProfileOpen(false);
        setUserProfile(null);
      }
    };

    window.addEventListener('pagehide', handlePageUnload);
    window.addEventListener('beforeunload', handlePageUnload);
    window.addEventListener('pageshow', handleVisibilityOrResume);
    window.addEventListener('storage', handleStorageSync);
    document.addEventListener('visibilitychange', handleVisibilityOrResume);

    // Heartbeat keeps active open tabs alive and detects >24h sleep/hibernation immediately
    const heartbeatTimer = window.setInterval(() => {
      if (!expireSessionIfNeeded() && document.visibilityState === 'visible') {
        markSessionActive();
      }
    }, 30_000);

    return () => {
      window.removeEventListener('pagehide', handlePageUnload);
      window.removeEventListener('beforeunload', handlePageUnload);
      window.removeEventListener('pageshow', handleVisibilityOrResume);
      window.removeEventListener('storage', handleStorageSync);
      document.removeEventListener('visibilitychange', handleVisibilityOrResume);
      window.clearInterval(heartbeatTimer);
    };
  }, [isIframe, userProfile]);

  const handleWebSignInSuccess = ({ token, userInfo }: { token: string; userInfo: AuthUserInfo }) => {
    setAuthNotice(null);
    saveWebSession(token, userInfo);
    setUserProfile(userInfo);
  };

  const handleSignOut = () => {
    setIsProfileOpen(false);
    setAuthNotice(null);
    clearWebSession();
    setUserProfile(null);
    if (typeof window !== 'undefined' && window.parent) {
      window.parent.postMessage({ type: 'SIGN_OUT' }, '*');
    }
  };

  const getUserInitials = () => {
    if (userProfile?.name && userProfile.name.trim()) {
      const parts = userProfile.name.trim().split(' ');
      if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
      return userProfile.name.slice(0, 2).toUpperCase();
    }
    if (userProfile?.email) {
      return userProfile.email[0].toUpperCase();
    }
    return 'VN';
  };

  // Save records to cache
  const saveRecordsToCache = (updated: EmailRecord[]) => {
    setRecords(updated);
    try {
      localStorage.setItem('email_records_cache', JSON.stringify(updated));
    } catch (e) {
      console.warn('Storage error:', e);
    }
  };

  // ------------------------------------------------------------------
  // Email Attachment Helpers (Device files sent after approval)
  // ------------------------------------------------------------------
  const isSameFile = (a: File, b: File) =>
    a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

  const addAttachmentFiles = (incoming: FileList | File[]) => {
    const newFiles = Array.from(incoming || []);
    if (newFiles.length === 0) return;

    const merged = [...attachments];
    for (const candidate of newFiles) {
      if (!merged.some((existing) => isSameFile(existing, candidate))) {
        merged.push(candidate);
      }
    }

    const combinedBytes = merged.reduce((sum, item) => sum + item.size, 0);
    if (combinedBytes > MAX_TOTAL_ATTACHMENT_BYTES) {
      setErrorMessage(
        `Total attachment size (${formatFileSize(combinedBytes)}) exceeds the 18 MB limit required by Gmail.`
      );
      setIsErrorModalOpen(true);
      return;
    }

    setAttachments(merged);
  };

  const removeAttachmentAt = (index: number) => {
    setAttachments((prev) => prev.filter((_, idx) => idx !== index));
  };

  const totalAttachmentBytes = attachments.reduce((sum, item) => sum + item.size, 0);
  const isRefDocAttached = Boolean(file && attachments.some((item) => isSameFile(item, file)));

  const toggleRefDocAsAttachment = () => {
    if (!file) return;
    if (isRefDocAttached) {
      setAttachments((prev) => prev.filter((item) => !isSameFile(item, file)));
    } else {
      addAttachmentFiles([file]);
    }
  };

  // ------------------------------------------------------------------
  // Reset Composer & Draft State (Returns system to initial empty state)
  // ------------------------------------------------------------------
  const resetComposerState = () => {
    setRecipient('');
    setSenderName('');
    try {
      localStorage.removeItem('sender_name_cache');
    } catch { }
    setSubject('');
    setTone('professional');
    setContext('');
    setFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setAttachments([]);
    if (attachmentInputRef.current) {
      attachmentInputRef.current.value = '';
    }
    setDraft(null);
    setWorkflowId(null);
    setStatus('idle');
    setComposerSubTab('form');
    lastGeneratedSubjectRef.current = '';
  };

  // ------------------------------------------------------------------
  // Generation Handler
  // ------------------------------------------------------------------
  const handleGenerate = async (e?: React.FormEvent, overrideSubject?: string) => {
    if (e) e.preventDefault();
    const activeSubject = (overrideSubject ?? subject).trim();
    if (!recipient || !activeSubject || !context) {
      setErrorMessage('Please fill in Recipient, Subject, and Context to generate.');
      setIsErrorModalOpen(true);
      return;
    }

    setIsLoading(true);
    setStatus('processing');
    setComposerSubTab('draft');

    try {
      const data = new FormData();
      data.append('recipient', recipient);
      data.append('sender_name', senderName.trim());
      data.append('subject', activeSubject);
      data.append('tone', tone);
      data.append('context', context);
      if (file) {
        data.append('file', file);
      }

      const res = await generateEmail(data);
      setWorkflowId(res.workflow_id);

      // /emails/generate always returns draft_subject, draft_body, recipient, version
      // directly — no extra GET /review round-trip needed (saves ~100-200ms per generation).
      const reviewData: ReviewDraft = res;
      lastGeneratedSubjectRef.current = reviewData.draft_subject;
      setDraft(reviewData);
      setStatus('pending_review');
      setComposerSubTab('draft');

      // Add to records list
      const newRec: EmailRecord = {
        workflow_id: res.workflow_id,
        recipient: reviewData.recipient,
        subject: reviewData.draft_subject,
        tone: tone,
        context: context,
        draft_subject: reviewData.draft_subject,
        draft_body: reviewData.draft_body,
        status: 'pending_review',
        version: reviewData.version,
        created_at: new Date().toISOString(),
      };
      saveRecordsToCache([newRec, ...records.filter(r => r.workflow_id !== res.workflow_id)]);
    } catch (err: any) {
      setStatus('failed');
      setErrorMessage(err.message || 'Failed to generate email via Groq model.');
      setIsErrorModalOpen(true);
    } finally {
      setIsLoading(false);
    }
  };

  // ------------------------------------------------------------------
  // Approval & Sending Modal Trigger
  // ------------------------------------------------------------------
  const handleOpenApproveModal = () => {
    if (!draft || !workflowId) return;
    setIsApproveModalOpen(true);
  };

  const handleConfirmApprove = async () => {
    if (!workflowId || !draft) return;
    setIsLoading(true);

    try {
      const res = await approveEmail(
        workflowId,
        draft.draft_subject,
        draft.draft_body,
        draft.recipient,
        attachments
      );
      const dispatchedRecipient = draft.recipient;
      const dispatchedSubject = draft.draft_subject;
      const dispatchedBody = draft.draft_body;
      const currentWorkflowId = workflowId;
      const dispatchedAttachments: EmailAttachmentMeta[] =
        res.attachments && res.attachments.length > 0
          ? res.attachments
          : attachments.map((item) => ({
              name: item.name,
              size: item.size,
              type: item.type,
            }));

      setIsApproveModalOpen(false);

      // Update records
      const exists = records.some(r => r.workflow_id === currentWorkflowId);
      const updated = exists
        ? records.map(r =>
          r.workflow_id === currentWorkflowId ? {
            ...r,
            status: 'sent' as WorkflowStatus,
            draft_subject: dispatchedSubject,
            draft_body: dispatchedBody,
            gmail_message_id: res.gmail_message_id || 'sent-ok',
            attachments: dispatchedAttachments.length > 0 ? dispatchedAttachments : r.attachments,
          } : r
        )
        : [
          {
            workflow_id: currentWorkflowId,
            recipient: dispatchedRecipient,
            subject: dispatchedSubject,
            tone: tone,
            context: context,
            draft_subject: dispatchedSubject,
            draft_body: dispatchedBody,
            status: 'sent' as WorkflowStatus,
            gmail_message_id: res.gmail_message_id || 'sent-ok',
            attachments: dispatchedAttachments,
            version: draft.version || 1,
            created_at: new Date().toISOString()
          },
          ...records
        ];
      saveRecordsToCache(updated);

      setLastDispatchedInfo({
        recipient: dispatchedRecipient,
        subject: dispatchedSubject,
        gmailMessageId: res.gmail_message_id,
        attachments: dispatchedAttachments,
      });

      // Clear both the form details and draft generated mail back to initial empty state
      resetComposerState();

      setIsDispatchedModalOpen(true);
    } catch (err: any) {
      setIsApproveModalOpen(false);
      setErrorMessage(err.message || 'Error transmitting email via Gmail.');
      setIsErrorModalOpen(true);
    } finally {
      setIsLoading(false);
    }
  };

  // ------------------------------------------------------------------
  // Rejection Modal Trigger
  // ------------------------------------------------------------------
  const handleOpenRejectModal = () => {
    if (!draft || !workflowId) return;
    setIsRejectModalOpen(true);
  };

  const handleConfirmReject = async () => {
    if (!workflowId) return;
    setIsLoading(true);

    try {
      await rejectEmail(workflowId);
      const currentWorkflowId = workflowId;
      setIsRejectModalOpen(false);

      // Update records
      const exists = records.some(r => r.workflow_id === currentWorkflowId);
      const updated = exists
        ? records.map(r =>
          r.workflow_id === currentWorkflowId ? { ...r, status: 'rejected' as WorkflowStatus } : r
        )
        : [
          {
            workflow_id: currentWorkflowId,
            recipient: draft?.recipient || recipient,
            subject: draft?.draft_subject || subject,
            tone: tone,
            context: context,
            draft_subject: draft?.draft_subject || subject,
            draft_body: draft?.draft_body || '',
            status: 'rejected' as WorkflowStatus,
            version: draft?.version || 1,
            created_at: new Date().toISOString()
          },
          ...records
        ];
      saveRecordsToCache(updated);

      // Clear both the form details and draft generated mail back to initial empty state
      resetComposerState();

      setIsRejectedResultModalOpen(true);
    } catch (err: any) {
      setIsRejectModalOpen(false);
      setErrorMessage(err.message || 'Error rejecting draft.');
      setIsErrorModalOpen(true);
    } finally {
      setIsLoading(false);
    }
  };

  // ------------------------------------------------------------------
  // Regenerate Variation
  // ------------------------------------------------------------------
  const handleRegenerate = async () => {
    const editedRightSubject =
      draft?.draft_subject && draft.draft_subject.trim() !== lastGeneratedSubjectRef.current
        ? draft.draft_subject.trim()
        : undefined;
    await handleGenerate(undefined, editedRightSubject);
  };

  // ------------------------------------------------------------------
  // Copy to clipboard from canvas
  // ------------------------------------------------------------------
  const handleCopyCanvasBody = () => {
    if (draft?.draft_body) {
      navigator.clipboard.writeText(draft.draft_body);
      setCopiedCanvas(true);
      setTimeout(() => setCopiedCanvas(false), 2000);
    }
  };

  // ------------------------------------------------------------------
  // Load record into composer
  // ------------------------------------------------------------------
  const handleLoadRecordInComposer = (rec: EmailRecord) => {
    if (workflowId !== rec.workflow_id) {
      setAttachments([]);
    }
    setRecipient(rec.recipient);
    setSubject(rec.draft_subject || rec.subject || '');
    setTone((rec.tone as EmailFormData['tone']) || 'professional');
    if (rec.context) setContext(rec.context);

    setDraft({
      workflow_id: rec.workflow_id,
      recipient: rec.recipient,
      draft_subject: rec.draft_subject || rec.subject || '',
      draft_body: rec.draft_body || '',
      version: rec.version || 1,
      status: rec.status,
    });
    setWorkflowId(rec.workflow_id);
    setStatus(rec.status);
    setActiveTab('composer');
    setComposerSubTab('draft');
  };

  // ------------------------------------------------------------------
  // Direct Actions from Inspect Modal
  // ------------------------------------------------------------------
  const handleApproveRecordFromInspect = (rec: EmailRecord) => {
    if (workflowId !== rec.workflow_id) {
      setAttachments([]);
    }
    setDraft({
      workflow_id: rec.workflow_id,
      recipient: rec.recipient,
      draft_subject: rec.draft_subject || rec.subject || '',
      draft_body: rec.draft_body || '',
      version: rec.version || 1,
      status: rec.status,
    });
    setWorkflowId(rec.workflow_id);
    setRecipient(rec.recipient);
    setSubject(rec.draft_subject || rec.subject || '');
    setIsApproveModalOpen(true);
  };

  const handleRejectRecordFromInspect = (rec: EmailRecord) => {
    setDraft({
      workflow_id: rec.workflow_id,
      recipient: rec.recipient,
      draft_subject: rec.draft_subject || rec.subject || '',
      draft_body: rec.draft_body || '',
      version: rec.version || 1,
      status: rec.status,
    });
    setWorkflowId(rec.workflow_id);
    setRecipient(rec.recipient);
    setSubject(rec.draft_subject || rec.subject || '');
    setIsRejectModalOpen(true);
  };

  // Pending count for sidebar badge
  const pendingCount = records.filter(r => r.status === 'pending_review').length;

  // ── Web Authentication Screen Gate ──────────────────────────────
  // If standalone website (not in Chrome Extension iframe) and not signed in:
  if (!isIframe && isSessionChecked && !userProfile) {
    return <AuthScreen onSignInSuccess={handleWebSignInSuccess} sessionNotice={authNotice} />;
  }

  // Brief loader while checking cached session for standalone website
  if (!isIframe && !isSessionChecked) {
    return (
      <div className="w-screen h-screen bg-[#04060c] flex items-center justify-center">
        <div className="w-7 h-7 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="app-shell">
      {/* 1. VS Code-Style Left Navigation Sidebar */}
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        pendingCount={pendingCount}
        totalRecordsCount={records.length}
        userProfile={userProfile}
        onProfileClick={() => setIsProfileOpen((prev) => !prev)}
        userInitials={getUserInitials()}
      />

      {/* 2. Main Viewport */}
      <main className="main-viewport">
        {/* Top Header Bar */}
        <header className="top-header-bar">
          <div className="top-header-left">
            <div
              className="mobile-header-logo"
              onClick={() => setActiveTab('composer')}
              title="Mail Studio"
            >
              <img
                src="/icons8-bot-48.png"
                alt="Mail Studio"
                width={22}
                height={22}
                className="w-[22px] h-[22px] object-contain drop-shadow-[0_0_6px_rgba(255,255,255,0.4)]"
              />
            </div>
            <span className="view-title">
              {activeTab === 'composer' && 'Mail Studio'}
              {activeTab === 'records' && 'Mail Records & Results'}
              {activeTab === 'vault' && 'Document Context Vault'}
            </span>

          </div>

          <div className="top-header-right relative" ref={profileContainerRef}>
            <button
              type="button"
              onClick={() => setIsProfileOpen(prev => !prev)}
              className="mobile-header-avatar cursor-pointer hover:ring-2 hover:ring-blue-500/50 transition-all overflow-hidden focus:outline-none"
              title={userProfile?.name || 'Account & Profile'}
              aria-label="Account details"
            >
              {userProfile?.picture ? (
                <img
                  src={userProfile.picture}
                  alt={userProfile.name || 'User'}
                  className="w-full h-full object-cover rounded-full"
                />
              ) : (
                <span>{getUserInitials()}</span>
              )}
            </button>

            {/* Profile Dropdown Popover */}
            {isProfileOpen && (
              <div className="absolute right-0 top-9 w-60 bg-[#0d1117] border border-white/10 rounded-xl shadow-2xl p-3 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                <div className="flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-xs font-semibold text-white shrink-0 overflow-hidden border border-white/10">
                    {userProfile?.picture ? (
                      <img src={userProfile.picture} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span>{getUserInitials()}</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-semibold text-slate-100 truncate">
                      {userProfile?.name || 'Vaibhav Negi'}
                    </div>
                    <div
                      className="text-[11px] text-slate-400 truncate mt-0.5"
                      title={userProfile?.email || 'Authenticated account'}
                    >
                      {userProfile?.email || 'Authenticated via Google'}
                    </div>
                    <div className="inline-flex items-center gap-1.5 mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                      Authenticated
                    </div>
                  </div>
                </div>

                <div className="h-px bg-white/10 my-2.5"></div>

                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 text-xs font-medium border border-red-500/20 transition-all cursor-pointer"
                >
                  <LogOut size={13} />
                  <span>Log out</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {activeTab === 'composer' && (
          <div className="composer-container-wrapper">
            {/* Responsive Sub-Tab Switcher for Chrome Sidepanel / Narrow Screens */}
            <div className="composer-view-toggle">
              <button
                type="button"
                className={`toggle-tab-btn ${composerSubTab === 'form' ? 'active' : ''}`}
                onClick={() => setComposerSubTab('form')}
              >
                <FileText size={14} />
                <span>Prompt & Setup</span>
              </button>
              <button
                type="button"
                className={`toggle-tab-btn ${composerSubTab === 'draft' ? 'active' : ''}`}
                onClick={() => setComposerSubTab('draft')}
              >
                <Mail size={14} />
                <span>Review Draft</span>
                {draft && <span className="toggle-tab-dot" title="Draft Ready" />}
              </button>
            </div>

            <div className={`composer-split-container show-${composerSubTab}`}>
              {/* Left Half: Form Studio */}
              <div className={`composer-left-pane ${composerSubTab === 'form' ? 'tab-active' : 'tab-hidden'}`}>
                {draft && (
                  <div
                    className="mobile-draft-ready-pill"
                    onClick={() => setComposerSubTab('draft')}
                    title="Switch to draft preview"
                  >
                    <span> Active draft ready for review</span>
                    <span className="pill-action">Review Draft </span>
                  </div>
                )}
                <div className="pane-section-header">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <div>
                      <h1 className="pane-title">
                        <Mail size={18} color="#38bdf8" /> Compose & Configure
                      </h1>
                      <p className="pane-subtitle">
                        Define your objective and key points.
                      </p>
                    </div>
                    {(recipient || subject || context || file || attachments.length > 0 || draft) && (
                      <button
                        type="button"
                        onClick={resetComposerState}
                        className="icon-btn-ghost"
                        style={{ fontSize: '0.78rem', color: '#94a3b8', gap: 4 }}
                        title="Clear all fields and draft"
                      >
                        <RotateCw size={12} /> Clear All
                      </button>
                    )}
                  </div>
                </div>

                <form onSubmit={handleGenerate}>
                  {/* Recipient & Sender */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="form-group">
                      <label className="form-label">
                        <span>Recipient Email</span>
                        <span style={{ color: '#f43f5e' }}>*</span>
                      </label>
                      <input
                        type="email"
                        placeholder="e.g. partner@company.com"
                        value={recipient}
                        onChange={(e) => setRecipient(e.target.value)}
                        required
                        disabled={isLoading}
                        className="form-input"
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label">
                        <span>Sender Name</span>
                      </label>
                      <input
                        type="text"
                        placeholder="Enter sender name "
                        value={senderName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSenderName(val);
                          try {
                            localStorage.setItem('sender_name_cache', val);
                          } catch { }
                        }}
                        disabled={isLoading}
                        className="form-input"
                      />
                    </div>
                  </div>

                  {/* Subject / Goal */}
                  <div className="form-group">
                    <label className="form-label">
                      <span>Primary Goal / Topic</span>
                      <span style={{ color: '#f43f5e' }}>*</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Follow-up on project roadmap proposal"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      required
                      disabled={isLoading}
                      className="form-input"
                    />
                  </div>

                  {/* Tone Selector Pills */}
                  <div className="form-group">
                    <label className="form-label">Tone of Voice</label>
                    <div className="tone-selector-grid">
                      {[
                        { id: 'professional', label: 'Professional' },
                        { id: 'casual', label: 'Casual & Friendly' },
                        { id: 'persuasive', label: 'Persuasive' },
                        { id: 'urgent', label: 'Urgent' },
                        { id: 'concise', label: 'Concise' },
                      ].map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          className={`tone-pill-btn ${tone === t.id ? 'active' : ''}`}
                          onClick={() => setTone(t.id as EmailFormData['tone'])}
                          disabled={isLoading}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Context & Key Points */}
                  <div className="form-group">
                    <div className="form-label">
                      <span>Context & Key Points</span>
                      <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                        {context.length} chars
                      </span>
                    </div>
                    <textarea
                      rows={5}
                      placeholder="Summarize key facts, meeting takeaways, deadlines, or requested next steps..."
                      value={context}
                      onChange={(e) => setContext(e.target.value)}
                      required
                      disabled={isLoading}
                      className="form-input"
                      style={{ resize: 'vertical' }}
                    />
                  </div>

                  {/* Document Reference Dropzone */}
                  <div className="form-group">
                    <label className="form-label">Reference Document (Optional)</label>
                    <label className={`dropzone-box ${file ? 'has-file' : ''}`}>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,.docx,.txt"
                        style={{ display: 'none' }}
                        onChange={(e) => {
                          const nextFile = e.target.files?.[0] || null;
                          if (file && (!nextFile || !isSameFile(file, nextFile))) {
                            setAttachments((prev) => prev.filter((item) => !isSameFile(item, file)));
                          }
                          setFile(nextFile);
                        }}
                        disabled={isLoading}
                      />
                      <Paperclip size={18} color={file ? '#34d399' : '#64748b'} />
                      <div style={{ flex: 1, fontSize: '0.84rem', color: file ? '#f8fafc' : '#64748b' }}>
                        {file ? (
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span style={{ fontWeight: 600 }}>{file.name}</span>
                            <button
                              type="button"
                              onClick={(ev) => {
                                ev.preventDefault();
                                setAttachments((prev) => prev.filter((item) => !isSameFile(item, file)));
                                setFile(null);
                                if (fileInputRef.current) fileInputRef.current.value = '';
                              }}
                              className="icon-btn-ghost"
                              style={{ color: '#f87171', padding: '2px 6px' }}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          'Attach PDF, DOCX, or text notes for grounding'
                        )}
                      </div>
                    </label>
                    {file && (
                      <label className="mt-2 inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={isRefDocAttached}
                          onChange={toggleRefDocAsAttachment}
                          disabled={isLoading}
                          className="accent-emerald-500 rounded cursor-pointer"
                        />
                        <span>Also attach this file to the outgoing email</span>
                      </label>
                    )}
                  </div>

                  {/* Generate Button with Shimmer */}
                  <button
                    type="submit"
                    disabled={isLoading || !recipient || !subject || !context}
                    className="btn-generate-shimmer"
                  >
                    {isLoading ? (
                      <>
                        <RotateCw size={18} className="animate-spin" /> Generating Draft...
                      </>
                    ) : (
                      <>
                        Generate Draft
                      </>
                    )}
                  </button>
                </form>
              </div>

              {/* Right Half: Expansive Email Reading & Review Canvas */}
              <div
                className={`composer-right-pane ${composerSubTab === 'draft' ? 'tab-active' : 'tab-hidden'
                  } ${isLoading ? 'is-generating' : ''}`}
              >
                {isLoading ? (
                  /* Antigravity Agent Generating Stage with Clockwise Colored Moving Border */
                  <div className="antigravity-generating-card">
                    <img
                      src="/icons8-bot-48.png"
                      alt="AI Generating"
                      width={38}
                      height={38}
                      className="w-[38px] h-[38px] object-contain mb-3 animate-pulse"
                    />
                    <h3 className="generating-title">
                      <span className="generating-title-gradient">Generating Mail Draft...</span>
                    </h3>
                    <p className="generating-subtitle">
                      {GENERATING_STEPS[generatingStepIndex]}
                    </p>
                  </div>
                ) : !draft ? (
                  /* Empty State Guide */
                  <div className="canvas-empty-state">
                    <div className="empty-icon-wrap">
                      <img
                        src="/icons8-bot-48.png"
                        alt="Bot Assistant"
                        width={34}
                        height={34}
                        className="w-[34px] h-[34px] object-contain"
                      />
                    </div>
                    <h3 className="empty-title">Ready for Your First Draft</h3>
                    <p className="empty-desc">
                      Fill in the recipient and context, then click <strong>"Generate Draft"</strong>.
                      Your complete email will populate right here.
                    </p>
                  </div>
                ) : (
                  /* Active Email Canvas */
                  <div className="canvas-active-wrapper">
                    {/* Meta Bar */}
                    <div className="canvas-meta-bar">
                      <div className="canvas-meta-left">
                        <button
                          type="button"
                          className="mobile-back-form-btn"
                          onClick={() => setComposerSubTab('form')}
                          title="Edit Prompt Inputs"
                        >
                          Edit Prompt
                        </button>
                        <span className="meta-pill">To: {draft.recipient}</span>
                        {senderName.trim() && (
                          <span className="meta-pill">From: {senderName.trim()}</span>
                        )}
                      </div>

                      <div className="canvas-meta-right">
                        <button
                          type="button"
                          className="icon-btn-ghost"
                          onClick={handleCopyCanvasBody}
                          title="Copy Email Text"
                        >
                          {copiedCanvas ? <Check size={14} color="#10b981" /> : <Copy size={14} />}
                          {copiedCanvas ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    </div>

                    {/* Body Container (Spacious, full-height readability) */}
                    <div className="canvas-body-container">
                      {/* Editable Subject */}
                      <input
                        type="text"
                        value={draft.draft_subject}
                        onChange={(e) => setDraft({ ...draft, draft_subject: e.target.value })}
                        placeholder="Email Subject Line..."
                        className="canvas-subject-field"
                      />

                      {/* Full Body Textarea with High Readability */}
                      <textarea
                        value={draft.draft_body}
                        onChange={(e) => setDraft({ ...draft, draft_body: e.target.value })}
                        placeholder="Email body text..."
                        className="canvas-textarea-full"
                      />
                    </div>

                    {/* Optional Email File Attachments Strip */}
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (!isLoading) setIsDragOverAttachments(true);
                      }}
                      onDragLeave={() => setIsDragOverAttachments(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDragOverAttachments(false);
                        if (!isLoading && e.dataTransfer.files?.length) {
                          addAttachmentFiles(e.dataTransfer.files);
                        }
                      }}
                      className={`px-3.5 sm:px-6 py-2.5 border-t border-white/[0.08] transition-colors ${
                        isDragOverAttachments ? 'bg-sky-500/10 border-sky-400/40' : 'bg-[#09090b]/80'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 text-xs text-zinc-400">
                          <Paperclip size={13} className={attachments.length > 0 ? 'text-emerald-400' : 'text-zinc-500'} />
                          <span className="font-medium text-zinc-300">
                            Attachments {attachments.length > 0 ? `(${attachments.length})` : '(Optional)'}
                          </span>
                          <span className="text-[11px] text-zinc-500">
                            {attachments.length > 0
                              ? `${formatFileSize(totalAttachmentBytes)} / 18 MB`
                              : 'Drop files here or attach from device'}
                          </span>
                        </div>

                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 text-xs font-medium cursor-pointer transition-colors">
                          <input
                            ref={attachmentInputRef}
                            type="file"
                            multiple
                            style={{ display: 'none' }}
                            disabled={isLoading}
                            onChange={(e) => {
                              if (e.target.files?.length) {
                                addAttachmentFiles(e.target.files);
                              }
                              if (attachmentInputRef.current) attachmentInputRef.current.value = '';
                            }}
                          />
                          <Paperclip size={12} className="text-sky-400" />
                          <span>Attach File</span>
                        </label>
                      </div>

                      {attachments.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {attachments.map((att, idx) => (
                            <span
                              key={`${att.name}-${att.size}-${att.lastModified}`}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-100"
                              title={`${att.name} (${formatFileSize(att.size)})`}
                            >
                              <FileText size={12} className="text-emerald-400 shrink-0" />
                              <span className="truncate max-w-[180px] font-medium">{att.name}</span>
                              <span className="text-[11px] text-emerald-300/75 shrink-0">
                                · {formatFileSize(att.size)}
                              </span>
                              <button
                                type="button"
                                onClick={() => removeAttachmentAt(idx)}
                                disabled={isLoading}
                                className="ml-0.5 text-zinc-400 hover:text-rose-400 transition-colors cursor-pointer"
                                title="Remove attachment"
                                aria-label={`Remove ${att.name}`}
                              >
                                <X size={13} />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Floating Action Bottom Bar */}
                    <div className="canvas-actions-bar">
                      <div className="actions-left-note">
                        <ShieldCheck size={14} color="#34d399" />
                        <span>Review required before dispatching</span>
                      </div>

                      <div className="actions-btn-group">
                        <button
                          type="button"
                          className="btn-canvas-approve"
                          onClick={handleOpenApproveModal}
                          disabled={isLoading}
                        >
                          <Send size={15} /> Approve & Send via Gmail
                        </button>

                        <div className="actions-secondary-row">
                          <button
                            type="button"
                            className="btn-canvas-secondary"
                            onClick={handleRegenerate}
                            disabled={isLoading}
                          >
                            <RotateCw size={14} /> Regenerate
                          </button>

                          <button
                            type="button"
                            className="btn-canvas-reject"
                            onClick={handleOpenRejectModal}
                            disabled={isLoading}
                          >
                            Reject Draft
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------
            VIEW: Mail Records & Results History
            ----------------------------------------------------------- */}
        {activeTab === 'records' && (
          <RecordsView
            records={records}
            onInspect={setInspectingRecord}
            onLoadInComposer={handleLoadRecordInComposer}
            onRefresh={async () => {
              const fresh = await getEmailRecords();
              if (fresh.length > 0) saveRecordsToCache(fresh);
            }}
          />
        )}

        {/* -----------------------------------------------------------
            VIEW: Document Context Vault
            ----------------------------------------------------------- */}
        {activeTab === 'vault' && (
          <VaultView
            onUseInComposer={(text) => {
              setContext((prev) => prev ? `${prev}\n\n[Reference Notes]:\n${text}` : text);
              setActiveTab('composer');
            }}
          />
        )}
      </main>

      {/* -------------------------------------------------------------
          SHADCN / ACETERNITY MODAL SYSTEM (Replaces bad popups/toasts)
          ------------------------------------------------------------- */}

      {/* 1. Approve & Send Confirmation Modal */}
      <ApproveModal
        isOpen={isApproveModalOpen}
        draft={draft}
        attachments={attachments}
        onAddAttachments={addAttachmentFiles}
        onRemoveAttachment={removeAttachmentAt}
        isLoading={isLoading}
        onClose={() => setIsApproveModalOpen(false)}
        onConfirm={handleConfirmApprove}
      />

      {/* 2. Email Dispatched Success Modal */}
      <DispatchedModal
        isOpen={isDispatchedModalOpen}
        recipient={lastDispatchedInfo.recipient}
        subject={lastDispatchedInfo.subject}
        gmailMessageId={lastDispatchedInfo.gmailMessageId}
        attachments={lastDispatchedInfo.attachments}
        onClose={() => {
          setIsDispatchedModalOpen(false);
          resetComposerState();
        }}
        onViewRecords={() => {
          setIsDispatchedModalOpen(false);
          resetComposerState();
          setActiveTab('records');
        }}
      />

      {/* 3. Reject Confirmation Modal */}
      <RejectModal
        isOpen={isRejectModalOpen}
        recipient={draft?.recipient || ''}
        subject={draft?.draft_subject || ''}
        isLoading={isLoading}
        onClose={() => setIsRejectModalOpen(false)}
        onConfirm={handleConfirmReject}
      />

      {/* 4. Rejection Result Modal */}
      <RejectedResultModal
        isOpen={isRejectedResultModalOpen}
        onClose={() => {
          setIsRejectedResultModalOpen(false);
          resetComposerState();
        }}
        onViewRecords={() => {
          setIsRejectedResultModalOpen(false);
          resetComposerState();
          setActiveTab('records');
        }}
      />

      {/* 5. Error Modal */}
      <ErrorModal
        isOpen={isErrorModalOpen}
        message={errorMessage}
        onClose={() => setIsErrorModalOpen(false)}
      />

      {/* 6. Inspect Record Detail Modal */}
      <InspectRecordModal
        isOpen={!!inspectingRecord}
        record={inspectingRecord}
        onClose={() => setInspectingRecord(null)}
        onLoadInComposer={handleLoadRecordInComposer}
        onApproveRecord={handleApproveRecordFromInspect}
        onRejectRecord={handleRejectRecordFromInspect}
        onDeleteRecord={(workflowId) => {
          const updated = records.filter(r => r.workflow_id !== workflowId);
          saveRecordsToCache(updated);
          setInspectingRecord(null);
        }}
      />
    </div>
  );
}
