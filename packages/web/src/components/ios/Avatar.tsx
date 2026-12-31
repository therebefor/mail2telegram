import type { CSSProperties } from 'react';
import { avatarColor, initialOf, senderLabel } from '../../lib/format';

/** Tinted circle with the sender's initial. Decorative: the name is always next to it. */
export function Avatar({ email }: { email: { sender: string; sender_name: string | null } }) {
    return (
        <span className="avatar" aria-hidden style={{ '--avatar': avatarColor(email.sender) } as CSSProperties}>
            {initialOf(senderLabel(email))}
        </span>
    );
}
