'use client';

import React from 'react';
import {
  Send,
  CheckCircle2,
  AlertTriangle,
  X,
  ExternalLink,
  Copy,
  Check,
  ShieldCheck,
  AlertCircle,
  Trash2,
  Paperclip
} from 'lucide-react';
import { EmailRecord, ReviewDraft, EmailAttachmentMeta, formatFileSize } from '@/lib/types';

/* --------------------------------------------------------------------
   1. Approve & Send Confirmation Modal
   -------------------------------------------------------------------- */
interface ApproveModalProps {
  isOpen: boolean;
  draft: ReviewDraft | null;
  attachments?: File[];
  onAddAttachments?: (files: FileList) => void;
  onRemoveAttachment?: (index: number) => void;
  onClose: () => void;
  onConfirm: () => void;
  isLoading: boolean;
}

const AttachmentMetaPills: React.FC<{ items: Array<{ name: string; size: number }> }> = ({ items }) => (
  <div className="flex flex-wrap gap-1.5 mt-1">
    {items.map((att, idx) => (
      <span
        key={`${att.name}-${att.size}-${idx}`}
        className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white/[0.06] border border-white/10 text-[11px] text-slate-200 max-w-full"
        title={`${att.name} (${formatFileSize(att.size)})`}
      >
        <Paperclip size={11} className="text-sky-400 shrink-0" />
        <span className="truncate max-w-[170px]">{att.name}</span>
        <span className="text-slate-400 shrink-0">· {formatFileSize(att.size)}</span>
      </span>
    ))}
  </div>
);

export const ApproveModal: React.FC<ApproveModalProps> = ({
  isOpen,
  draft,
  attachments = [],
  onAddAttachments,
  onRemoveAttachment,
  onClose,
  onConfirm,
  isLoading,
}) => {
  const modalFileInputRef = React.useRef<HTMLInputElement | null>(null);

  if (!isOpen || !draft) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-icon-badge blue">
            <Send size={22} />
          </div>
          <div className="modal-title-group">
            <h3>Approve & Send via Gmail</h3>
            <p>Ready to dispatch this email through your connected Google Workspace.</p>
          </div>
        </div>

        <div className="modal-body">
          <div className="modal-info-row">
            <span className="modal-info-label">Recipient</span>
            <span className="modal-info-val">{draft.recipient}</span>
          </div>
          <div className="modal-info-row">
            <span className="modal-info-label">Subject</span>
            <span className="modal-info-val">{draft.draft_subject}</span>
          </div>
          <div className="modal-info-row">
            <span className="modal-info-label">Draft Version</span>
            <span className="modal-info-val">v{draft.version} (Human Approved)</span>
          </div>
          <div className="modal-info-row">
            <span className="modal-info-label">Safety Status</span>
            <span className="modal-info-val" style={{ color: '#34d399', display: 'flex', alignItems: 'center', gap: 4 }}>
              <ShieldCheck size={14} /> Verified for Dispatch
            </span>
          </div>

          <div className="modal-info-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              <span className="modal-info-label">
                Attachments ({attachments.length})
              </span>
              {onAddAttachments && (
                <label className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/25 text-sky-300 text-[11px] font-medium cursor-pointer transition-colors">
                  <input
                    ref={modalFileInputRef}
                    type="file"
                    multiple
                    style={{ display: 'none' }}
                    disabled={isLoading}
                    onChange={(e) => {
                      if (e.target.files?.length) {
                        onAddAttachments(e.target.files);
                      }
                      if (modalFileInputRef.current) modalFileInputRef.current.value = '';
                    }}
                  />
                  <Paperclip size={11} />
                  <span>Attach File</span>
                </label>
              )}
            </div>
            {attachments.length === 0 ? (
              <span className="text-xs text-slate-500">No files attached (optional)</span>
            ) : (
              <div className="flex flex-wrap gap-1.5 w-full">
                {attachments.map((file, idx) => (
                  <span
                    key={`${file.name}-${file.size}-${idx}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-100"
                    title={`${file.name} (${formatFileSize(file.size)})`}
                  >
                    <Paperclip size={11} className="text-emerald-400 shrink-0" />
                    <span className="truncate max-w-[160px] font-medium">{file.name}</span>
                    <span className="text-emerald-300/70 shrink-0">· {formatFileSize(file.size)}</span>
                    {onRemoveAttachment && !isLoading && (
                      <button
                        type="button"
                        onClick={() => onRemoveAttachment(idx)}
                        className="ml-0.5 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                        title="Remove attachment"
                      >
                        <X size={12} />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="btn-canvas-secondary"
            onClick={onClose}
            disabled={isLoading}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-canvas-approve"
            onClick={onConfirm}
            disabled={isLoading}
          >
            {isLoading ? (
              <>Sending via Gmail...</>
            ) : (
              <>
                <Send size={15} /> Confirm & Send Now
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};


/* --------------------------------------------------------------------
   2. Email Dispatched Success Modal (with 2s bottom-to-top gift sparkles)
   -------------------------------------------------------------------- */
interface SparkleParticle {
  id: number;
  left: string;
  tx: string;
  ty: string;
  rot: string;
  sc: number;
  delay: string;
  dur: string;
  color: string;
  shape: 'star' | 'dot' | 'ribbon';
}

const SPARKLE_COLORS = ['#34d399', '#38bdf8', '#fbbf24', '#a78bfa', '#f472b6', '#fde047'];

const GIFT_SPARKLES: SparkleParticle[] = Array.from({ length: 34 }, (_, idx) => {
  const spread = (idx / 33) * 2 - 1; // -1 to +1 across the spread fan
  const wave = ((idx * 7) % 11) / 10; // deterministic variation 0.0..1.0
  const startLeft = 50 + spread * 24 + (wave - 0.5) * 10;
  const tx = (spread * 36 + (wave - 0.5) * 18).toFixed(1) + 'vw';
  const ty = (-(62 + wave * 34)).toFixed(1) + 'vh';
  const rot = Math.round((spread * 260) + (wave * 180)) + 'deg';
  const sc = Number((0.75 + wave * 0.65).toFixed(2));
  const delay = (wave * 0.35).toFixed(2) + 's';
  const dur = (1.45 + (1 - wave) * 0.5).toFixed(2) + 's';
  const shapes: Array<'star' | 'dot' | 'ribbon'> = ['star', 'star', 'dot', 'ribbon'];
  return {
    id: idx,
    left: `${startLeft.toFixed(1)}%`,
    tx,
    ty,
    rot,
    sc,
    delay,
    dur,
    color: SPARKLE_COLORS[idx % SPARKLE_COLORS.length],
    shape: shapes[idx % shapes.length],
  };
});

interface DispatchedModalProps {
  isOpen: boolean;
  recipient: string;
  subject: string;
  gmailMessageId?: string;
  attachments?: EmailAttachmentMeta[];
  onClose: () => void;
  onViewRecords: () => void;
}

export const DispatchedModal: React.FC<DispatchedModalProps> = ({
  isOpen,
  recipient,
  subject,
  gmailMessageId,
  attachments = [],
  onClose,
  onViewRecords,
}) => {
  const [copied, setCopied] = React.useState(false);
  const [showSparkles, setShowSparkles] = React.useState(false);

  React.useEffect(() => {
    if (!isOpen) {
      setShowSparkles(false);
      return;
    }
    setShowSparkles(true);
    const timer = window.setTimeout(() => {
      setShowSparkles(false);
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopyId = () => {
    if (gmailMessageId) {
      navigator.clipboard.writeText(gmailMessageId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      {showSparkles && (
        <div className="sparkles-stage" aria-hidden="true">
          {GIFT_SPARKLES.map((sp) => (
            <span
              key={sp.id}
              className="gift-sparkle"
              style={
                {
                  left: sp.left,
                  color: sp.color,
                  '--tx': sp.tx,
                  '--ty': sp.ty,
                  '--rot': sp.rot,
                  '--sc': sp.sc,
                  '--delay': sp.delay,
                  '--dur': sp.dur,
                  filter: `drop-shadow(0 0 6px ${sp.color})`,
                } as React.CSSProperties
              }
            >
              {sp.shape === 'star' && (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 1L14.6 9.4L23 12L14.6 14.6L12 23L9.4 14.6L1 12L9.4 9.4L12 1Z" />
                </svg>
              )}
              {sp.shape === 'dot' && (
                <span
                  style={{
                    display: 'block',
                    width: 8,
                    height: 8,
                    borderRadius: '9999px',
                    background: sp.color,
                  }}
                />
              )}
              {sp.shape === 'ribbon' && (
                <span
                  style={{
                    display: 'block',
                    width: 6,
                    height: 14,
                    borderRadius: 3,
                    background: sp.color,
                  }}
                />
              )}
            </span>
          ))}
        </div>
      )}

      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className={`modal-icon-badge green ${showSparkles ? 'gift-badge-pop' : ''}`}>
            <CheckCircle2 size={24} />
          </div>
          <div className="modal-title-group">
            <h3>Email Dispatched Successfully!</h3>
            <p>Your approved draft has been transmitted through the Gmail API.</p>
          </div>
        </div>

        <div className="modal-body">
          <div className="modal-info-row">
            <span className="modal-info-label">Recipient</span>
            <span className="modal-info-val">{recipient}</span>
          </div>
          <div className="modal-info-row">
            <span className="modal-info-label">Subject</span>
            <span className="modal-info-val">{subject}</span>
          </div>
          {gmailMessageId && (
            <div className="modal-info-row">
              <span className="modal-info-label">Gmail Message ID</span>
              <span
                className="modal-info-val"
                style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, color: '#38bdf8' }}
                onClick={handleCopyId}
                title="Click to copy message ID"
              >
                {gmailMessageId}
                {copied ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
              </span>
            </div>
          )}
          <div className="modal-info-row">
            <span className="modal-info-label">Status</span>
            <span className="modal-info-val" style={{ color: '#10b981', fontWeight: 600 }}>
              ● Dispatched / Sent
            </span>
          </div>
          {attachments.length > 0 && (
            <div className="modal-info-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
              <span className="modal-info-label">Attachments ({attachments.length})</span>
              <AttachmentMetaPills items={attachments} />
            </div>
          )}
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="btn-canvas-secondary"
            onClick={onClose}
          >
            Compose Another
          </button>
          <button
            type="button"
            className="btn-canvas-approve"
            onClick={onViewRecords}
          >
            <ExternalLink size={15} /> View in Mail Records
          </button>
        </div>
      </div>
    </div>
  );
};


/* --------------------------------------------------------------------
   3. Reject Confirmation Modal
   -------------------------------------------------------------------- */
interface RejectModalProps {
  isOpen: boolean;
  recipient: string;
  subject: string;
  onClose: () => void;
  onConfirm: () => void;
  isLoading: boolean;
}

export const RejectModal: React.FC<RejectModalProps> = ({
  isOpen,
  recipient,
  subject,
  onClose,
  onConfirm,
  isLoading,
}) => {
  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-icon-badge red">
            <AlertTriangle size={22} />
          </div>
          <div className="modal-title-group">
            <h3>Reject Email Draft?</h3>
            <p>This draft will NOT be sent. It will be marked as rejected and archived in records.</p>
          </div>
        </div>

        <div className="modal-body">
          <div className="modal-info-row">
            <span className="modal-info-label">Target Recipient</span>
            <span className="modal-info-val">{recipient}</span>
          </div>
          <div className="modal-info-row">
            <span className="modal-info-label">Subject Line</span>
            <span className="modal-info-val">{subject}</span>
          </div>
          <div className="modal-info-row">
            <span className="modal-info-label">Resulting Action</span>
            <span className="modal-info-val" style={{ color: '#f87171' }}>
              Workflow Terminated (No Email Sent)
            </span>
          </div>
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="btn-canvas-secondary"
            onClick={onClose}
            disabled={isLoading}
          >
            Keep Draft
          </button>
          <button
            type="button"
            className="btn-canvas-reject"
            onClick={onConfirm}
            disabled={isLoading}
          >
            {isLoading ? 'Rejecting...' : 'Confirm Rejection'}
          </button>
        </div>
      </div>
    </div>
  );
};


/* --------------------------------------------------------------------
   4. Rejection Result Notification Modal
   -------------------------------------------------------------------- */
interface RejectedResultModalProps {
  isOpen: boolean;
  onClose: () => void;
  onViewRecords: () => void;
}

export const RejectedResultModal: React.FC<RejectedResultModalProps> = ({
  isOpen,
  onClose,
  onViewRecords,
}) => {
  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-icon-badge red">
            <AlertCircle size={22} />
          </div>
          <div className="modal-title-group">
            <h3>Draft Rejected</h3>
            <p>The draft was safely discarded without sending and has been recorded in your audit logs.</p>
          </div>
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="btn-canvas-secondary"
            onClick={onClose}
          >
            Back to Composer
          </button>
          <button
            type="button"
            className="btn-canvas-secondary"
            style={{ color: '#38bdf8' }}
            onClick={onViewRecords}
          >
            <ExternalLink size={15} /> Check Records
          </button>
        </div>
      </div>
    </div>
  );
};


/* --------------------------------------------------------------------
   5. Error Modal
   -------------------------------------------------------------------- */
interface ErrorModalProps {
  isOpen: boolean;
  message: string;
  onClose: () => void;
}

export const ErrorModal: React.FC<ErrorModalProps> = ({
  isOpen,
  message,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-icon-badge red">
            <AlertTriangle size={22} />
          </div>
          <div className="modal-title-group">
            <h3>Operation Failed</h3>
            <p>An issue occurred while processing your request.</p>
          </div>
        </div>

        <div className="modal-body" style={{ color: '#f87171', fontSize: '0.86rem' }}>
          {message}
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="btn-canvas-secondary"
            onClick={onClose}
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
};


/* --------------------------------------------------------------------
   6. Inspect Historical Record Modal
   -------------------------------------------------------------------- */
interface InspectRecordModalProps {
  isOpen: boolean;
  record: EmailRecord | null;
  onClose: () => void;
  onLoadInComposer?: (record: EmailRecord) => void;
  onDeleteRecord?: (workflowId: string) => void;
  onApproveRecord?: (record: EmailRecord) => void;
  onRejectRecord?: (record: EmailRecord) => void;
}

export const InspectRecordModal: React.FC<InspectRecordModalProps> = ({
  isOpen,
  record,
  onClose,
  onLoadInComposer,
  onDeleteRecord,
  onApproveRecord,
  onRejectRecord,
}) => {
  const [copied, setCopied] = React.useState(false);
  const [confirmingDelete, setConfirmingDelete] = React.useState(false);

  if (!isOpen || !record) return null;

  const handleCopyBody = () => {
    navigator.clipboard.writeText(record.draft_body || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'sent':
      case 'approved':
        return '#34d399';
      case 'rejected':
        return '#f87171';
      case 'pending_review':
        return '#fbbf24';
      default:
        return '#60a5fa';
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: '680px', width: '90%' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header" style={{ justifyContent: 'space-between', width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="modal-icon-badge blue">
              <Send size={20} />
            </div>
            <div>
              <h3>Email Record Details</h3>

            </div>
          </div>
          <button
            type="button"
            className="icon-btn-ghost"
            onClick={onClose}
            style={{ padding: 4 }}
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="modal-info-row">
            <span className="modal-info-label">Recipient</span>
            <span className="modal-info-val" style={{ fontWeight: 600 }}>{record.recipient}</span>
          </div>
          <div className="modal-info-row">
            <span className="modal-info-label">Status</span>
            <span
              className="modal-info-val"
              style={{ color: getStatusColor(record.status), fontWeight: 600 }}
            >
              ● {record.status.toUpperCase()}
            </span>
          </div>
          <div className="modal-info-row">
            <span className="modal-info-label">Tone & Version</span>
            <span className="modal-info-val">{record.tone} (v{record.version})</span>
          </div>
          {record.attachments && record.attachments.length > 0 && (
            <div className="modal-info-row" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 4 }}>
              <span className="modal-info-label">Attachments ({record.attachments.length})</span>
              <AttachmentMetaPills items={record.attachments} />
            </div>
          )}
        </div>

        {/* Subject — full, no truncation, above body */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}>
          <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Subject
          </span>
          <div style={{
            background: 'rgba(56, 189, 248, 0.05)',
            border: '1px solid rgba(56, 189, 248, 0.18)',
            borderRadius: '10px',
            padding: '10px 14px',
            fontSize: '0.95rem',
            fontWeight: 600,
            color: '#f1f5f9',
            lineHeight: 1.5,
            wordBreak: 'break-word',
            overflowWrap: 'anywhere',
          }}>
            {record.subject || record.draft_subject}
          </div>
        </div>

        {/* Full Email Body Preview */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: '#94a3b8' }}>Email Body</span>
            <button
              type="button"
              className="icon-btn-ghost"
              onClick={handleCopyBody}
            >
              {copied ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
              {copied ? 'Copied' : 'Copy Body'}
            </button>
          </div>
          <div
            style={{
              background: '#09090b',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: '8px',
              padding: '16px',
              maxHeight: '260px',
              overflowY: 'auto',
              fontSize: '0.9rem',
              lineHeight: 1.65,
              whiteSpace: 'pre-wrap',
              color: '#e2e8f0'
            }}
          >
            {record.draft_body}
          </div>
        </div>

        <div className="modal-actions" style={{ justifyContent: 'space-between' }}>
          {/* Left: Delete */}
          <div>
            {onDeleteRecord && !confirmingDelete && (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 5,
                  padding: '7px 14px', borderRadius: 8,
                  fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer',
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  color: '#f87171',
                  transition: 'all 0.15s ease',
                }}
              >
                <Trash2 size={14} />
                Delete Record
              </button>
            )}
            {onDeleteRecord && confirmingDelete && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: '0.78rem', color: '#fca5a5' }}>Are you sure?</span>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteRecord(record.workflow_id);
                    setConfirmingDelete(false);
                    onClose();
                  }}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 4,
                    padding: '6px 14px', borderRadius: 7,
                    fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer',
                    background: 'rgba(239, 68, 68, 0.2)',
                    border: '1px solid rgba(239, 68, 68, 0.4)',
                    color: '#f87171',
                    transition: 'all 0.15s ease',
                  }}
                >
                  <Trash2 size={13} />
                  Yes, Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  style={{
                    padding: '6px 12px', borderRadius: 7,
                    fontSize: '0.8rem', fontWeight: 500, cursor: 'pointer',
                    background: 'rgba(255,255,255,0.05)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    color: '#94a3b8',
                    transition: 'all 0.15s ease',
                  }}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          {/* Right: Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {onRejectRecord && record.status === 'pending_review' && (
              <button
                type="button"
                className="btn-canvas-secondary"
                style={{ color: '#f87171', borderColor: 'rgba(239, 68, 68, 0.3)' }}
                onClick={() => {
                  onRejectRecord(record);
                  onClose();
                }}
              >
                Reject Draft
              </button>
            )}
            {onApproveRecord && record.status === 'pending_review' && (
              <button
                type="button"
                className="btn-canvas-primary"
                style={{
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  color: '#ffffff',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '7px 16px',
                  borderRadius: '8px'
                }}
                onClick={() => {
                  onApproveRecord(record);
                  onClose();
                }}
              >
                <Send size={14} />
                Approve & Send
              </button>
            )}
            {onLoadInComposer && (
              <button
                type="button"
                className="btn-canvas-secondary"
                style={{ color: '#38bdf8' }}
                onClick={() => {
                  onLoadInComposer(record);
                  onClose();
                }}
              >
                Load into Composer
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
