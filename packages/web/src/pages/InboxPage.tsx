import type { Email, EmailListResponse } from '@mail2telegram/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/client';
import { useApp } from '../AppContext';
import { ConfirmDialog } from '../components/ios/ConfirmDialog';
import { CheckAllIcon, CloseIcon, ComposeIcon, GearIcon, InboxIcon, SearchIcon } from '../components/ios/Icons';
import { MessageList, MessageListSkeleton } from '../components/ios/MessageList';
import { NavBar } from '../components/ios/NavBar';
import { PullToRefresh } from '../components/ios/PullToRefresh';
import { useAsync } from '../hooks/useAsync';
import { haptic } from '../lib/haptics';

const PAGE_SIZE = 30;
const TOAST_MS = 2600;

const FILTERS = [
    { key: 'all', label: 'All' },
    { key: 'unread', label: 'Unread' },
    { key: 'starred', label: 'Starred' },
] as const;

export interface InboxPageProps {
    selectedId: string | null;
    onSelect: (id: string | null) => void;
    /** Split layout: the list is the master column and gets a Settings footer. */
    hasSidebar: boolean;
    /** Split only: the settings pages currently occupy the detail column. */
    isSettings?: boolean;
    /** Split only: bumped when the detail column edits mail, forcing a reload. */
    refreshToken?: number;
    /** Split only: toggles between the inbox and the settings hub. */
    onOpenSettings?: () => void;
    /** Opens the compose screen; only offered when Resend sending is enabled. */
    onCompose?: () => void;
    onUnreadChange: (unread: number) => void;
}

/** iOS Mail message list with search and filters. */
export function InboxPage({
    selectedId,
    onSelect,
    hasSidebar,
    isSettings = false,
    refreshToken = 0,
    onOpenSettings,
    onCompose,
    onUnreadChange,
}: InboxPageProps) {
    const { me } = useApp();
    const [query, setQuery] = useState('');
    const [appliedQuery, setAppliedQuery] = useState('');
    const [limit, setLimit] = useState(PAGE_SIZE);
    const [filter, setFilter] = useState<(typeof FILTERS)[number]['key']>('all');
    const [searching, setSearching] = useState(false);
    const [confirmReadAll, setConfirmReadAll] = useState(false);
    const [markingAll, setMarkingAll] = useState(false);
    // A fresh object per message, so repeating the same text restarts the timer.
    const [toast, setToast] = useState<{ text: string } | null>(null);
    const scrollRef = useRef<HTMLDivElement | null>(null);
    const searchRef = useRef<HTMLInputElement | null>(null);

    const { data, loading, error, reload, setData } = useAsync<EmailListResponse>(
        () =>
            api.listEmails({
                q: appliedQuery || undefined,
                limit,
                unread: filter === 'unread' ? true : undefined,
                starred: filter === 'starred' ? true : undefined,
            }),
        [appliedQuery, limit, filter, refreshToken],
    );

    const emails = data?.emails ?? [];
    const hasMore = data ? emails.length < data.total : false;
    const unread = data?.unread ?? 0;

    useEffect(() => {
        if (!toast) {
            return;
        }
        const timer = setTimeout(() => setToast(null), TOAST_MS);
        return () => clearTimeout(timer);
    }, [toast]);

    const markAllRead = async () => {
        setMarkingAll(true);
        try {
            const { updated } = await api.markAllRead();
            haptic.notification('success');
            // Clear the dots and the badge right away; the reload then settles
            // filtered lists and picks up mail that arrived meanwhile.
            setData(prev =>
                prev ? { ...prev, unread: 0, emails: prev.emails.map(email => ({ ...email, is_read: 1 })) } : prev,
            );
            reload();
            setToast({ text: updated === 1 ? '1 message marked as read' : `${updated} messages marked as read` });
        } catch (e) {
            haptic.notification('error');
            setToast({ text: `Could not mark all as read: ${(e as Error).message}` });
        } finally {
            setMarkingAll(false);
            setConfirmReadAll(false);
        }
    };

    useEffect(() => {
        if (data?.unread !== undefined) {
            onUnreadChange(data.unread);
        }
    }, [data?.unread, onUnreadChange]);

    // Telegram parks the WebView in the background; picking the chat back up
    // should show the mail that arrived meanwhile.
    useEffect(() => {
        const onVisible = () => {
            if (document.visibilityState === 'visible') {
                reload();
            }
        };
        document.addEventListener('visibilitychange', onVisible);
        return () => document.removeEventListener('visibilitychange', onVisible);
    }, [reload]);

    // Swipe-to-delete permanently erases the message together with its stored
    // bodies and attachments, and drops the selection if it was the open one.
    const removeEmail = async (email: Email) => {
        try {
            await api.deleteEmail(email.id);
        } catch (e) {
            haptic.notification('error');
            setToast({ text: `Could not delete the message: ${(e as Error).message}` });
            return;
        }
        if (email.id === selectedId) {
            onSelect(null);
        }
        reload();
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            setAppliedQuery(query);
            setLimit(PAGE_SIZE);
        }, 350);
        return () => clearTimeout(timer);
    }, [query]);

    // Open search with the field focused, like iOS Mail; cancelling clears the
    // active query so the list never keeps filtering invisibly.
    useEffect(() => {
        if (!searching) {
            return;
        }
        searchRef.current?.focus();
    }, [searching]);

    const closeSearch = () => {
        setSearching(false);
        setQuery('');
        setAppliedQuery('');
    };

    // Reset the scroll position when the query or filter changes.
    useEffect(() => {
        scrollRef.current?.scrollTo({ top: 0 });
    }, [appliedQuery, filter]);

    const empty = useMemo(() => {
        if (appliedQuery) {
            return { title: 'No Results', subtitle: `No messages matching \u201C${appliedQuery}\u201D.` };
        }
        if (filter === 'unread') {
            return { title: 'All Caught Up', subtitle: 'You have no unread messages.' };
        }
        if (filter === 'starred') {
            return { title: 'No Starred Mail', subtitle: 'Star a message to find it here.' };
        }
        return { title: 'No Mail', subtitle: 'Messages you receive will appear here.' };
    }, [appliedQuery, filter]);

    const header = (
        <header className="list-header">
            {/* No bar of its own: this only drives the native Telegram button.
                On the phone the root list offers Close; while a message is open
                the reader owns the button instead, so the two never subscribe at
                the same time. */}
            <NavBar showBar={false} close={!hasSidebar && !selectedId} />
            {searching ? (
                <div className="list-header__bar">
                    <label className="search-field">
                        <SearchIcon size={18} />
                        <input
                            ref={searchRef}
                            type="text"
                            inputMode="search"
                            enterKeyHint="search"
                            aria-label="Search mail"
                            placeholder="Search mail"
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            onKeyDown={e => {
                                if (e.key === 'Escape') {
                                    closeSearch();
                                }
                            }}
                        />
                        {query ? (
                            <button
                                type="button"
                                className="search-field__clear"
                                aria-label="Clear search"
                                onClick={() => {
                                    setQuery('');
                                    setAppliedQuery('');
                                    searchRef.current?.focus();
                                }}
                            >
                                <CloseIcon size={14} />
                            </button>
                        ) : null}
                    </label>
                    <button type="button" className="text-button" onClick={closeSearch}>
                        Cancel
                    </button>
                </div>
            ) : (
                <div className="list-header__bar">
                    <h1 className="list-header__title">Inbox</h1>
                    <button
                        type="button"
                        className="icon-button bar-button"
                        aria-label="Mark all as read"
                        title="Mark all as read"
                        disabled={unread === 0}
                        onClick={() => {
                            haptic.selection();
                            setConfirmReadAll(true);
                        }}
                    >
                        <CheckAllIcon size={22} />
                    </button>
                    <button
                        type="button"
                        className="icon-button bar-button"
                        aria-label="Search"
                        title="Search"
                        onClick={() => setSearching(true)}
                    >
                        <SearchIcon size={21} />
                    </button>
                </div>
            )}
            <div className="filter-chips" role="group" aria-label="Filter messages">
                {FILTERS.map(({ key, label }) => (
                    <button
                        key={key}
                        type="button"
                        aria-pressed={filter === key}
                        className="filter-chip"
                        onClick={() => {
                            haptic.selection();
                            setFilter(key);
                        }}
                    >
                        {label}
                        {key === 'unread' && unread > 0 ? <span className="filter-chip__count">{unread}</span> : null}
                    </button>
                ))}
            </div>
        </header>
    );

    const list = (
        <PullToRefresh className="page-scroll" scrollRef={scrollRef} onRefresh={reload}>
            {loading && emails.length === 0 ? (
                <MessageListSkeleton />
            ) : error ? (
                <div className="reader-empty">
                    <div>
                        <p className="mb-3">{error.message}</p>
                        <button type="button" className="text-button" onClick={reload}>
                            Try Again
                        </button>
                    </div>
                </div>
            ) : emails.length === 0 ? (
                <div className="empty-state">
                    <span className="empty-state__icon">
                        <InboxIcon size={30} />
                    </span>
                    <div className="empty-state__title">{empty.title}</div>
                    {empty.subtitle ? <div className="empty-state__subtitle">{empty.subtitle}</div> : null}
                </div>
            ) : (
                <MessageList
                    emails={emails}
                    selectedId={selectedId}
                    onSelect={(email: Email) => onSelect(email.id)}
                    onDelete={removeEmail}
                    onEndReached={hasMore ? () => setLimit(value => value + PAGE_SIZE) : undefined}
                />
            )}
        </PullToRefresh>
    );

    const canCompose = me.resendEnabled && onCompose;

    const overlays = (
        <>
            {confirmReadAll ? (
                <ConfirmDialog
                    title="Mark all as read?"
                    body={
                        unread === 1
                            ? 'The unread message in your inbox will be marked as read.'
                            : `All ${unread} unread messages in your inbox will be marked as read.`
                    }
                    confirmLabel="Mark as Read"
                    busy={markingAll}
                    onConfirm={markAllRead}
                    onCancel={() => setConfirmReadAll(false)}
                />
            ) : null}
            {toast ? (
                <div className="toast" role="status">
                    {toast.text}
                </div>
            ) : null}
        </>
    );

    // Split layout: the list is the master column and carries Settings and
    // compose in its footer; the detail column lives outside this component.
    if (hasSidebar) {
        return (
            <div className="compose-anchor">
                {header}
                {list}
                <div className="master-pane__footer">
                    <button
                        type="button"
                        className={`master-pane__settings ${isSettings ? 'is-active' : ''}`}
                        onClick={onOpenSettings}
                    >
                        <GearIcon size={20} />
                        <span>{isSettings ? 'Done' : 'Settings'}</span>
                    </button>
                    {canCompose ? (
                        <button type="button" className="master-pane__compose" onClick={onCompose}>
                            <ComposeIcon size={18} />
                            <span>Compose</span>
                        </button>
                    ) : null}
                </div>
                {overlays}
            </div>
        );
    }

    return (
        <div className="split-column compose-anchor">
            {header}
            {list}
            {/* Floating "new message" button, level with the floating tab bar. */}
            {canCompose ? (
                <button type="button" className="compose-fab" aria-label="New message" onClick={onCompose}>
                    <ComposeIcon size={22} />
                </button>
            ) : null}
            {overlays}
        </div>
    );
}
