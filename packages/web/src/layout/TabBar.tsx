import type { ComponentType } from 'react';
import { GearIcon, MailIcon } from '../components/ios/Icons';
import { haptic } from '../lib/haptics';

export interface MessageTabBarProps {
    active: 'inbox' | 'settings';
    unread: number;
    onChange: (tab: 'inbox' | 'settings') => void;
}

interface Tab {
    key: 'inbox' | 'settings';
    label: string;
    Icon: ComponentType<{ size?: number }>;
}

const TABS: Tab[] = [
    { key: 'inbox', label: 'Mail', Icon: MailIcon },
    { key: 'settings', label: 'Settings', Icon: GearIcon },
];

/** Floating bottom tab bar with the unread badge on Mail. */
export function MessageTabBar({ active, unread, onChange }: MessageTabBarProps) {
    return (
        <nav className="ios-tabbar">
            {TABS.map(({ key, label, Icon }) => {
                const selected = active === key;
                return (
                    <button
                        key={key}
                        type="button"
                        aria-current={selected || undefined}
                        className={`ios-tabbar__item ${selected ? 'is-active' : ''}`}
                        onClick={() => {
                            if (!selected) {
                                haptic.selection();
                            }
                            onChange(key);
                        }}
                    >
                        <span className="relative">
                            <Icon size={22} />
                            {key === 'inbox' && unread > 0 ? (
                                <span className="ios-tabbar__badge">{unread > 99 ? '99+' : unread}</span>
                            ) : null}
                        </span>
                        <span>{label}</span>
                    </button>
                );
            })}
        </nav>
    );
}
