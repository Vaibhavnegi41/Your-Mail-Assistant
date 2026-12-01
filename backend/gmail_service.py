"""
Gmail Service — sends approved email drafts via Gmail REST API.

In development:  returns a mock message ID (no real send).
In production:   uses the user's Google OAuth access_token (from chrome.identity.getAuthToken)
                 to call the Gmail REST API directly — no service account needed.

Gmail API docs:
  https://developers.google.com/gmail/api/reference/rest/v1/users.messages/send
"""

import os
import base64
import mimetypes
import httpx
from email.message import EmailMessage
from typing import Optional, TypedDict


class EmailAttachmentPayload(TypedDict, total=False):
    filename: str
    content: bytes
    content_type: str


# Gmail API enforces a 25 MB cap on encoded MIME messages (35 MB via upload endpoint)
MAX_GMAIL_MIME_BYTES = 25 * 1024 * 1024


# ---------------------------------------------------------------------------
# Idempotency guard — prevents duplicate sends if the endpoint is retried
# Format: { idempotency_key -> gmail_message_id }
# ---------------------------------------------------------------------------
_SENT_MESSAGES: dict[str, str] = {}


def _resolve_mime_pair(filename: str, content_type: Optional[str]) -> tuple[str, str]:
    """Resolve a clean (maintype, subtype) tuple from content_type or filename."""
    clean_ct = (content_type or "").split(";", 1)[0].strip().lower()
    if "/" not in clean_ct:
        guessed, _ = mimetypes.guess_type(filename)
        clean_ct = guessed or "application/octet-stream"
    maintype, subtype = clean_ct.split("/", 1)
    if not maintype or not subtype:
        return "application", "octet-stream"
    return maintype, subtype


def _build_mime_message(
    recipient: str,
    subject: str,
    body: str,
    attachments: Optional[list[EmailAttachmentPayload]] = None,
) -> bytes:
    """Build RFC 2822 MIME message bytes, including optional file attachments."""
    message = EmailMessage()
    message.set_content(body)
    message["To"] = recipient
    message["Subject"] = subject

    for att in attachments or []:
        filename = att.get("filename") or "attachment"
        data = att.get("content") or b""
        maintype, subtype = _resolve_mime_pair(filename, att.get("content_type"))
        message.add_attachment(
            data,
            maintype=maintype,
            subtype=subtype,
            filename=filename,
        )

    return message.as_bytes()


def gmail_send_approved_email(
    user_id: str,
    recipient: str,
    subject: str,
    body: str,
    idempotency_key: str,
    access_token: Optional[str] = None,
    attachments: Optional[list[EmailAttachmentPayload]] = None,
) -> str:
    """
    Send an approved email (with optional file attachments) via Gmail API
    using the user's OAuth access_token.

    Parameters
    ----------
    user_id         : Google user ID (sub) — used for logging only
    recipient       : To: email address
    subject         : Email subject line
    body            : Plain-text email body
    idempotency_key : Unique key to prevent duplicate sends on retry
    access_token    : Google OAuth2 access_token
                      If None (dev mode), returns a mock message ID.
    attachments     : Optional list of dicts with filename, content (bytes), content_type.

    Returns
    -------
    str : Gmail message ID (e.g. "18c3f2a9b4e1d7f0")
    """
    # 1. Idempotency check — return existing message ID without re-sending
    if idempotency_key in _SENT_MESSAGES:
        print(f"[Gmail] Idempotent skip — already sent: {idempotency_key}")
        return _SENT_MESSAGES[idempotency_key]

    attachment_names = [att.get("filename", "attachment") for att in (attachments or [])]
    mime_bytes = _build_mime_message(recipient, subject, body, attachments=attachments)

    if len(mime_bytes) > MAX_GMAIL_MIME_BYTES:
        raise ValueError(
            "Total email size including attachments exceeds Gmail's 25 MB limit. "
            "Please attach fewer or smaller files."
        )

    # 2. Development / no token — mock send
    env = os.getenv("ENVIRONMENT", "development").lower()
    if env != "production" or not access_token:
        mock_id = f"mock-{idempotency_key[:20]}"
        _SENT_MESSAGES[idempotency_key] = mock_id
        print(
            f"[Gmail] Mock send to {recipient} | subject: {subject[:50]} "
            f"| attachments: {attachment_names}"
        )
        return mock_id

    # 3. Production — call Gmail REST API
    # Use Gmail's simple media upload endpoint whenever attachments or large payloads
    # are present so messages up to 25 MB succeed without JSON base64 413 limits.
    try:
        if attachments or len(mime_bytes) > 3 * 1024 * 1024:
            response = httpx.post(
                "https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send",
                params={"uploadType": "media"},
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Content-Type": "message/rfc822",
                },
                content=mime_bytes,
                timeout=60.0,
            )
        else:
            raw_message = base64.urlsafe_b64encode(mime_bytes).decode("utf-8")
            response = httpx.post(
                "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
                headers={
                    "Authorization": f"Bearer {access_token}",
                    "Content-Type": "application/json",
                },
                json={"raw": raw_message},
                timeout=15.0,
            )
        response.raise_for_status()
    except httpx.HTTPStatusError as exc:
        error_detail = exc.response.text if exc.response else str(exc)
        print(f"[Gmail] API error {exc.response.status_code}: {error_detail}")
        raise RuntimeError(f"Gmail API returned {exc.response.status_code}: {error_detail}")
    except httpx.TimeoutException:
        raise RuntimeError("Gmail API request timed out while sending email.")
    except httpx.RequestError as exc:
        raise RuntimeError(f"Could not reach Gmail API: {exc}")

    result = response.json()
    message_id: str = result.get("id", "")

    if not message_id:
        raise RuntimeError("Gmail API returned success but no message ID in response.")

    # 4. Cache for idempotency and return
    _SENT_MESSAGES[idempotency_key] = message_id
    print(f"[Gmail] Sent to {recipient} | Gmail ID: {message_id} | attachments: {attachment_names}")
    return message_id
