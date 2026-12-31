const dateFormatter = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
});

const timeFormatter = new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
});

const fullFormatter = new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
});

/** Short date for list rows: the time under Today / Yesterday, otherwise a compact date. */
export function formatListDate(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
        return '';
    }
    const now = new Date();
    const group = dateGroup(iso);
    if (group === 'Today' || group === 'Yesterday') {
        return timeFormatter.format(date);
    }
    if (date.getFullYear() === now.getFullYear()) {
        return dateFormatter.format(date);
    }
    return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
}

export function formatFullDate(iso: string): string {
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? '' : fullFormatter.format(date);
}

export function formatBytes(bytes: number): string {
    if (!bytes) {
        return '0 B';
    }
    const units = ['B', 'KB', 'MB', 'GB'];
    const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    const value = bytes / 1024 ** index;
    return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

/** Human readable sender: display name when present, else the address. */
export function senderLabel(email: { sender: string; sender_name: string | null }): string {
    return email.sender_name || email.sender || '(unknown sender)';
}

function startOfDay(date: Date): number {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Heading a list row falls under. Future dates (skewed clocks) count as today. */
export function dateGroup(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
        return 'Earlier';
    }
    const now = new Date();
    // Rounded, because a day around a DST change is not exactly 24 hours.
    const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
    if (days <= 0) {
        return 'Today';
    }
    if (days === 1) {
        return 'Yesterday';
    }
    return days <= 7 ? 'Previous 7 Days' : 'Earlier';
}

const AVATAR_COLORS = ['#0a66ff', '#1f9d55', '#d97706', '#9333ea', '#e11d64', '#4f46e5', '#0891b2'];

/** Stable avatar color for a sender, so the list and the reader agree. */
export function avatarColor(seed: string): string {
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) {
        hash = (hash * 31 + seed.charCodeAt(i)) % 997;
    }
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

/** Short sender for narrow list rows. */
export function initialOf(value: string): string {
    const char = value.trim().charAt(0);
    return char ? char.toUpperCase() : '#';
}
