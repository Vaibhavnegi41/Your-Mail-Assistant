export type WorkflowStatus =
  | 'idle'
  | 'processing'
  | 'pending_review'
  | 'approved'
  | 'rejected'
  | 'sending'
  | 'sent'
  | 'failed';

export interface EmailFormData {
  recipient: string;
  subject: string;
  tone: 'professional' | 'casual' | 'persuasive' | 'urgent' | 'concise';
  context: string;
  file?: File | null;
}

export interface ReviewDraft {
  workflow_id: string;
  recipient: string;
  draft_subject: string;
  draft_body: string;
  version: number;
  status: WorkflowStatus;
  message?: string;
}

export interface EmailStatusResponse {
  workflow_id: string;
  status: WorkflowStatus;
  recipient: string;
  subject: string;
  version: number;
  provider_message_id?: string;
  sent_at?: string;
  error_message?: string;
}

export interface EmailAttachmentMeta {
  name: string;
  size: number;
  type?: string;
}

export const MAX_TOTAL_ATTACHMENT_BYTES = 18 * 1024 * 1024; // 18 MB raw (~24 MB MIME, safely below Gmail's 25 MB limit)

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface EmailRecord {
  workflow_id: string;
  recipient: string;
  subject: string;
  tone: string;
  context?: string;
  draft_subject: string;
  draft_body: string;
  status: WorkflowStatus;
  version: number;
  created_at: string;
  gmail_message_id?: string | null;
  attachments?: EmailAttachmentMeta[];
}

