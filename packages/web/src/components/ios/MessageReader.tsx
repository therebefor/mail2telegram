import type { EmailDetailResponse, SenderRuleAction } from '@mail2telegram/shared';
import { List, ListItem, Preloader, Segmented, SegmentedButton } from 'konsta/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api, fetchAttachmentBlob } from '../../api/client';
import { useAsync } from '../../hooks/useAsync';
import { useDarkMode } from '../../hooks/useTheme';
import { getPlatform } from '../../init';
import { formatBytes, formatFullDate, senderLabel } from '../../lib/format';
import { haptic } from '../../lib/haptics';
import { buildEmailDocument } from '../../lib/sanitize';
import { Avatar } from './Avatar';
import { ConfirmDialog } from './ConfirmDialog';
import {
    AttachmentIcon,
    CheckIcon,
    EllipsisIcon,
    MailIcon,
    ReplyIcon,
    SpamIcon,
    SparkleIcon,
    StarIcon,
    TrashIcon,
} from './Icons';
import { NavBar } from './NavBar';
import { ReplySheet } from './ReplySheet';

export interface MessageReaderProps {
    emailId: string;
    onChanged?: () => void;
    onDeleted?: () => void;
    /**
     * When provided, a navbar with the native Telegram back button is rendered
     * for the compact (single column) layout. In the split layout the reader has
     * no navigation bar, matching iPadOS Mail.
     */
    onBack?: () => void;
}

/** iOS Mail message view: header, body, attachments and a bottom action bar. */
export function MessageReader({ emailId, onChanged, onDeleted, onBack }: MessageReaderProps) {
    const dark = useDarkMode();
    const { data, loading, error, reload, setData } = useAsync<EmailDetailResponse>(
        () => api.getEmail(emailId),
        [emailId],
    );
    const [showHtml, setShowHtml] = useState(false);
    const [summary, setSummary] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);
    const [replyOpen, setReplyOpen] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);
    // Blocking/trusting a sender writes a persistent rule and files the mail, so
    // the menu asks once before doing it.
    const [pendingRule, setPendingRule] = useState<SenderRuleAction | null>(null);

    const email = data?.email;

    useEffect(() => {
        setShowHtml(false);
        setSummary(null);
        setActionError(null);
        setBusy(null);
        setMenuOpen(false);
        setPendingRule(null);
    }, [emailId]);

    // Escape dismisses the secondary action menu.
    useEffect(() => {
        if (!menuOpen) {
            return;
        }
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setMenuOpen(false);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [menuOpen]);

    // Opening a mail reads it once. Without the guard, "Mark as Unread" would
    // re-run this effect and immediately mark the mail as read again.
    const autoReadId = useRef<string | null>(null);
    useEffect(() => {
        if (!email || autoReadId.current === email.id) {
            return;
        }
        autoReadId.current = email.id;
        if (email.is_read === 0) {
            api.updateEmail(email.id, { isRead: true })
                .then(() => {
                    setData(prev => (prev ? { ...prev, email: { ...prev.email, is_read: 1 } } : prev));
                    onChanged?.();
                })
                .catch(() => {});
        }
    }, [email?.id, email?.is_read]);

    const bodyDocument = useMemo(
        () => (email?.body_html ? buildEmailDocument(email.body_html, dark) : null),
        [email?.body_html, dark],
    );

    if (loading && !data) {
        return (
            <div className="spin-center">
                <Preloader />
            </div>
        );
    }
    if (error || !email || !data) {
        return (
            <div className="reader-empty">
                <div>
                    <p className="mb-3">{error?.message || 'This message could not be loaded.'}</p>
                    <button type="button" className="text-button" onClick={reload}>
                        Try Again
                    </button>
                </div>
            </div>
        );
    }

    const run = async (key: string, task: () => Promise<void>) => {
        setBusy(key);
        setActionError(null);
        try {
            await task();
        } catch (e) {
            setActionError((e as Error).message);
        } finally {
            setBusy(null);
        }
    };

    const toggleStar = () =>
        run('star', async () => {
            const next = email.is_starred === 0;
            haptic.selection();
            await api.updateEmail(email.id, { isStarred: next });
            setData(prev => (prev ? { ...prev, email: { ...prev.email, is_starred: next ? 1 : 0 } } : prev));
            onChanged?.();
        });

    const toggleRead = () =>
        run('read', async () => {
            const markUnread = email.is_read === 1;
            await api.updateEmail(email.id, { isRead: !markUnread });
            setData(prev => (prev ? { ...prev, email: { ...prev.email, is_read: markUnread ? 0 : 1 } } : prev));
            onChanged?.();
        });

    const remove = () =>
        run('delete', async () => {
            haptic.impact();
            await api.deleteEmail(email.id);
            onDeleted?.();
        });

    const summarize = () =>
        run('summary', async () => {
            const result = await api.summarize(email.id);
            setSummary(result.summary);
        });

    const applySenderRule = (action: SenderRuleAction) => {
        setPendingRule(null);
        return run('sender-rule', async () => {
            const result = await api.setSenderRule(email.id, action);
            haptic.notification('success');
            if (result.folder) {
                // The rule re-filed this mail, so the reader shows the new folder.
                setData(prev => (prev ? { ...prev, email: { ...prev.email, folder: result.folder! } } : prev));
            }
            onChanged?.();
        });
    };

    const download = (attachmentId: string, filename: string) =>
        run(attachmentId, async () => {
            const blob = await fetchAttachmentBlob(email.id, attachmentId);
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
        });

    const hasHtml = Boolean(email.body_html);
    // Plain text is the default view; emails without a text part fall back to HTML.
    const preferHtml = showHtml || !email.body_text;
    const platform = getPlatform();
    const showNavBar = platform !== 'macos' && platform !== 'tdesktop';

    return (
        <div className={`reader ${onBack ? '' : 'reader--bare'}`}>
            {/* Desktop Telegram already has a header; keep its back button active
                without adding an empty navigation bar inside the page. */}
            {onBack ? <NavBar onBack={onBack} showBar={showNavBar} /> : null}
            <div className="reader__scroll">
                <div className="reader__head">
                    <h1 className="reader__subject">{email.subject || '(no subject)'}</h1>
                    <div className="reader__from">
                        <Avatar email={email} />
                        <span className="reader__from-main">
                            <span className="reader__from-name">{senderLabel(email)}</span>
                            <span className="reader__from-addr">{email.sender}</span>
                        </span>
                        <span className="reader__date">
                            {formatFullDate(email.date)}
                            <br />
                            {email.is_starred ? '★ ' : ''}
                            {formatBytes(email.size)}
                        </span>
                    </div>
                    <div className="reader__to">
                        {`To: ${email.recipient}`}
                        {email.cc ? ` · Cc: ${email.cc}` : ''}
                    </div>
                </div>

                {summary || busy === 'summary' ? (
                    <section className="reader__summary" aria-label="Summary" aria-busy={busy === 'summary'}>
                        <div className="reader__summary-title">
                            <SparkleIcon size={16} />
                            <span>{busy === 'summary' ? 'Summarizing…' : 'Summary'}</span>
                        </div>
                        {busy === 'summary' ? (
                            <>
                                <div className="skeleton skeleton-line" />
                                <div className="skeleton skeleton-line" style={{ width: '70%' }} />
                            </>
                        ) : (
                            <div className="reader__summary-text">{summary}</div>
                        )}
                    </section>
                ) : null}

                {/* Actions run from the bar at the bottom, so a failure must show
                    above the body: below it, a long mail would hide it. */}
                {actionError ? (
                    <div className="reader__error" role="alert">
                        {actionError}
                    </div>
                ) : null}

                {hasHtml && email.body_text ? (
                    <div className="reader__mode">
                        <Segmented strong className="ios-segmented">
                            <SegmentedButton active={!preferHtml} onClick={() => setShowHtml(false)}>
                                Plain Text
                            </SegmentedButton>
                            <SegmentedButton active={preferHtml} onClick={() => setShowHtml(true)}>
                                HTML
                            </SegmentedButton>
                        </Segmented>
                    </div>
                ) : null}

                {preferHtml && bodyDocument ? (
                    <iframe
                        title="Message content"
                        className="reader__frame"
                        sandbox="allow-popups allow-popups-to-escape-sandbox"
                        srcDoc={bodyDocument}
                    />
                ) : (
                    <div className="reader__text">{email.body_text || 'No content.'}</div>
                )}

                {data.attachments.length > 0 ? (
                    <>
                        <div className="reader__section-title">
                            {data.attachments.length === 1 ? '1 Attachment' : `${data.attachments.length} Attachments`}
                        </div>
                        <List strongIos insetIos className="reader__attachments !my-0">
                            {data.attachments.map(attachment => (
                                <ListItem
                                    key={attachment.id}
                                    link
                                    media={<AttachmentIcon size={22} />}
                                    onClick={() => download(attachment.id, attachment.filename)}
                                    title={attachment.filename}
                                    after={busy === attachment.id ? 'Saving…' : formatBytes(attachment.size)}
                                />
                            ))}
                        </List>
                    </>
                ) : null}
            </div>

            {/* iOS Mail style action bar: the primary actions sit in a pill,
                the rest is folded into the ellipsis menu. */}
            <div className="ios-toolbar">
                {menuOpen ? <div className="ios-toolbar__scrim" onClick={() => setMenuOpen(false)} /> : null}
                {menuOpen ? (
                    <div className="ios-menu" role="menu" aria-label="More actions">
                        <button
                            type="button"
                            role="menuitem"
                            className="ios-menu__item bar-button"
                            disabled={busy === 'read'}
                            onClick={() => {
                                setMenuOpen(false);
                                toggleRead();
                            }}
                        >
                            <MailIcon size={20} />
                            <span>
                                {busy === 'read' ? 'Working…' : email.is_read === 0 ? 'Mark as Read' : 'Mark as Unread'}
                            </span>
                        </button>
                        {data.summaryEnabled ? (
                            <button
                                type="button"
                                role="menuitem"
                                className="ios-menu__item bar-button"
                                disabled={busy === 'summary'}
                                onClick={() => {
                                    setMenuOpen(false);
                                    summarize();
                                }}
                            >
                                <SparkleIcon size={20} />
                                <span>{busy === 'summary' ? 'Working…' : 'Summarize'}</span>
                            </button>
                        ) : null}
                        <button
                            type="button"
                            role="menuitem"
                            className="ios-menu__item bar-button"
                            disabled={busy === 'sender-rule'}
                            onClick={() => {
                                haptic.selection();
                                setMenuOpen(false);
                                setPendingRule('block');
                            }}
                        >
                            <SpamIcon size={20} />
                            <span>Block Sender</span>
                        </button>
                        <button
                            type="button"
                            role="menuitem"
                            className="ios-menu__item bar-button"
                            disabled={busy === 'sender-rule'}
                            onClick={() => {
                                haptic.selection();
                                setMenuOpen(false);
                                setPendingRule('trust');
                            }}
                        >
                            <CheckIcon size={20} />
                            <span>Trust Sender</span>
                        </button>
                    </div>
                ) : null}
                <div className="ios-toolbar__inner">
                    <div className="ios-toolbar__pill">
                        {data.resendEnabled ? (
                            <button
                                type="button"
                                className="ios-toolbar__button bar-button"
                                aria-label="Reply"
                                onClick={() => setReplyOpen(true)}
                            >
                                <ReplyIcon size={24} />
                            </button>
                        ) : null}
                        <button
                            type="button"
                            className="ios-toolbar__button bar-button"
                            aria-label={email.is_starred ? 'Unstar' : 'Star'}
                            aria-pressed={email.is_starred === 1}
                            disabled={busy === 'star'}
                            onClick={toggleStar}
                        >
                            <StarIcon size={24} filled={email.is_starred === 1} />
                        </button>
                        <button
                            type="button"
                            className="ios-toolbar__button ios-toolbar__button--danger bar-button"
                            aria-label="Delete"
                            disabled={busy === 'delete'}
                            onClick={remove}
                        >
                            <TrashIcon size={24} />
                        </button>
                    </div>
                    <button
                        type="button"
                        className="ios-toolbar__more bar-button"
                        aria-label="More actions"
                        aria-haspopup="menu"
                        aria-expanded={menuOpen}
                        onClick={() => {
                            haptic.selection();
                            setMenuOpen(open => !open);
                        }}
                    >
                        <EllipsisIcon size={24} />
                    </button>
                </div>
            </div>

            {pendingRule ? (
                <ConfirmDialog
                    title={pendingRule === 'block' ? 'Block this sender?' : 'Trust this sender?'}
                    body={
                        pendingRule === 'block'
                            ? `Mail from ${email.sender} will be moved to Spam and blocked from the inbox from now on.`
                            : `Mail from ${email.sender} will be moved to the inbox and never blocked. Trust wins over the block list.`
                    }
                    confirmLabel={pendingRule === 'block' ? 'Block' : 'Trust'}
                    destructive={pendingRule === 'block'}
                    busy={busy === 'sender-rule'}
                    onConfirm={() => applySenderRule(pendingRule)}
                    onCancel={() => setPendingRule(null)}
                />
            ) : null}
            <ReplySheet opened={replyOpen} emailId={email.id} onClose={() => setReplyOpen(false)} />
        </div>
    );
}
