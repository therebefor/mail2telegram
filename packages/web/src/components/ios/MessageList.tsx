import type { ReactNode, PointerEvent as ReactPointerEvent } from 'react';
import type { Email } from '@mail2telegram/shared';
import { Fragment, useCallback, useRef, useState } from 'react';
import { dateGroup, formatListDate, senderLabel } from '../../lib/format';
import { haptic } from '../../lib/haptics';
import { Avatar } from './Avatar';
import { AttachmentIcon, StarIcon, TrashIcon } from './Icons';

/** Width of the revealed delete action, in px. */
const ACTION_WIDTH = 88;
const DRAG_THRESHOLD = 8;

export interface MessageListProps {
    emails: Email[];
    selectedId?: string | null;
    onSelect: (email: Email) => void;
    /** Swiping a row left reveals Delete; called when it is tapped. */
    onDelete?: (email: Email) => void;
    onEndReached?: () => void;
}

/**
 * Swipe-to-reveal row, following the iOS Mail gesture.
 *
 * Pointer events cover mouse and touch. Vertical movement is handed back to the
 * scroller so the list keeps scrolling normally; only a mostly horizontal drag
 * starts the reveal.
 */
function SwipeRow({ onDelete, children }: { onDelete?: () => void; children: ReactNode }) {
    const [offset, setOffset] = useState(0);
    const [dragging, setDragging] = useState(false);
    const offsetRef = useRef(0);
    const openRef = useRef(false);
    const dragRef = useRef<{ x: number; y: number; base: number; active: boolean; decided: boolean } | null>(null);
    const suppressClick = useRef(false);

    const applyOffset = useCallback((value: number) => {
        offsetRef.current = value;
        setOffset(value);
    }, []);

    const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (!onDelete) {
            return;
        }
        if (e.pointerType === 'mouse' && e.button !== 0) {
            return;
        }
        // A new gesture clears the previous drag's click suppression, so the tap
        // that follows an opened row closes it instead of being swallowed.
        suppressClick.current = false;
        dragRef.current = {
            x: e.clientX,
            y: e.clientY,
            base: offsetRef.current,
            active: true,
            decided: false,
        };
    };

    const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
        const drag = dragRef.current;
        if (!drag?.active) {
            return;
        }
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        if (!drag.decided) {
            if (Math.abs(dx) < DRAG_THRESHOLD) {
                return;
            }
            // A mostly vertical gesture belongs to the list scroller.
            if (Math.abs(dy) > Math.abs(dx)) {
                drag.active = false;
                return;
            }
            drag.decided = true;
            setDragging(true);
        }
        applyOffset(Math.max(-ACTION_WIDTH, Math.min(0, drag.base + dx)));
    };

    const finishDrag = () => {
        const drag = dragRef.current;
        if (!drag?.active) {
            return;
        }
        drag.active = false;
        suppressClick.current = drag.decided;
        setDragging(false);
        const shouldOpen = offsetRef.current <= -ACTION_WIDTH / 2;
        openRef.current = shouldOpen;
        haptic.selection();
        applyOffset(shouldOpen ? -ACTION_WIDTH : 0);
    };

    const close = useCallback(() => {
        openRef.current = false;
        applyOffset(0);
    }, [applyOffset]);

    return (
        <div className={`swipe-row ${offset ? 'swipe-row--revealed' : ''}`}>
            {onDelete ? (
                <button
                    type="button"
                    className="swipe-row__action"
                    tabIndex={openRef.current ? 0 : -1}
                    aria-label="Delete message"
                    onClick={() => {
                        haptic.impact();
                        close();
                        onDelete();
                    }}
                >
                    <TrashIcon size={22} />
                    <span>Delete</span>
                </button>
            ) : null}
            <div
                className={`swipe-row__content ${dragging ? 'swipe-row__content--dragging' : ''}`}
                // A resting row carries no transform at all, so it stays in the
                // scroller's own paint pass instead of becoming a layer that can
                // drift away from the delete action during fast scrolling.
                style={offset ? { transform: `translateX(${offset}px)` } : undefined}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={finishDrag}
                onPointerCancel={finishDrag}
                onClickCapture={e => {
                    if (suppressClick.current) {
                        suppressClick.current = false;
                        e.preventDefault();
                        e.stopPropagation();
                        return;
                    }
                    // Tapping an open row closes it instead of opening the mail.
                    if (openRef.current) {
                        e.preventDefault();
                        e.stopPropagation();
                        close();
                    }
                }}
            >
                {children}
            </div>
        </div>
    );
}

/** A single iOS Mail message cell. */
function MessageRow({
    email,
    selected,
    onSelect,
}: {
    email: Email;
    selected: boolean;
    onSelect: (email: Email) => void;
}) {
    const unread = email.is_read === 0;
    return (
        <div
            role="button"
            tabIndex={0}
            aria-current={selected || undefined}
            className={`message-row ${unread ? 'message-row--unread' : ''} ${selected ? 'message-row--selected' : ''}`}
            onClick={() => onSelect(email)}
            onKeyDown={e => {
                if (e.key === 'Enter' || e.key === ' ') {
                    onSelect(email);
                }
            }}
        >
            <Avatar email={email} />
            <div className="message-row__body">
                <div className="message-row__top">
                    <span className="message-row__sender">
                        {unread ? <span className="sr-only">Unread, </span> : null}
                        {senderLabel(email)}
                    </span>
                    <span className="message-row__time">{formatListDate(email.date)}</span>
                </div>
                <div className="message-row__middle">
                    <span className="message-row__subject">{email.subject || '(no subject)'}</span>
                    {email.has_attachments ? <AttachmentIcon size={14} className="message-row__clip" /> : null}
                    {email.is_starred ? <StarIcon size={14} filled className="message-row__star" /> : null}
                </div>
                <div className="message-row__preview">{email.snippet || ''}</div>
            </div>
        </div>
    );
}

/** Placeholder rows shown while the first page loads, so the layout never jumps. */
export function MessageListSkeleton() {
    return (
        <div className="skeleton-list" role="status" aria-label="Loading messages">
            {Array.from({ length: 8 }, (_, index) => (
                <div key={index} className="message-row">
                    <span className="avatar skeleton" />
                    <div className="message-row__body">
                        <div className="skeleton skeleton-line" style={{ width: '42%' }} />
                        <div className="skeleton skeleton-line" style={{ width: '78%' }} />
                        <div className="skeleton skeleton-line" style={{ width: '64%' }} />
                    </div>
                </div>
            ))}
        </div>
    );
}

/** Messages grouped by day, with swipe-to-delete and infinite loading. */
export function MessageList({ emails, selectedId, onSelect, onDelete, onEndReached }: MessageListProps) {
    const observer = useRef<IntersectionObserver | null>(null);
    const sentinel = useCallback(
        (node: HTMLDivElement | null) => {
            observer.current?.disconnect();
            if (!node || !onEndReached) {
                return;
            }
            observer.current = new IntersectionObserver(
                entries => {
                    if (entries[0]?.isIntersecting) {
                        onEndReached();
                    }
                },
                { rootMargin: '300px' },
            );
            observer.current.observe(node);
        },
        [onEndReached],
    );

    return (
        <div>
            {emails.map((email, index) => {
                const group = dateGroup(email.date);
                const startsGroup = index === 0 || dateGroup(emails[index - 1].date) !== group;
                return (
                    <Fragment key={email.id}>
                        {startsGroup ? <div className="message-group">{group}</div> : null}
                        <SwipeRow onDelete={onDelete ? () => onDelete(email) : undefined}>
                            <MessageRow email={email} selected={email.id === selectedId} onSelect={onSelect} />
                        </SwipeRow>
                    </Fragment>
                );
            })}
            {onEndReached && emails.length > 0 ? <div ref={sentinel} style={{ height: 1 }} /> : null}
        </div>
    );
}
