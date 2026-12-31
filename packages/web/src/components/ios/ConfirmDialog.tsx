import { useEffect, useRef } from 'react';

export interface ConfirmDialogProps {
    title: string;
    body: string;
    confirmLabel: string;
    destructive?: boolean;
    busy?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
}

/** Centered alert that asks once before an action that is hard to take back. */
export function ConfirmDialog({
    title,
    body,
    confirmLabel,
    destructive = false,
    busy = false,
    onConfirm,
    onCancel,
}: ConfirmDialogProps) {
    const cancelRef = useRef(onCancel);
    cancelRef.current = onCancel;

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                cancelRef.current();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    return (
        <div className="ios-menu__scrim" role="presentation" onClick={onCancel}>
            <div
                className="ios-confirm"
                role="alertdialog"
                aria-modal="true"
                aria-label={title}
                onClick={event => event.stopPropagation()}
            >
                <div className="ios-confirm__title">{title}</div>
                <div className="ios-confirm__body">{body}</div>
                <div className="ios-confirm__actions">
                    <button type="button" className="ios-confirm__button" onClick={onCancel}>
                        Cancel
                    </button>
                    <button
                        type="button"
                        className={`ios-confirm__button ${destructive ? 'ios-confirm__button--danger' : 'ios-confirm__button--primary'}`}
                        disabled={busy}
                        autoFocus
                        onClick={onConfirm}
                    >
                        {busy ? 'Working…' : confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
