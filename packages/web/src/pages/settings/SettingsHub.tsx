import type { SettingsResponse } from '@mail2telegram/shared';
import type { ComponentType } from 'react';
import { List, ListItem, Preloader } from 'konsta/react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../api/client';
import {
    ArchiveIcon,
    CheckIcon,
    FastForwardIcon,
    GearIcon,
    SpamIcon,
    SparkleIcon,
    TrashIcon,
} from '../../components/ios/Icons';
import { NavBar } from '../../components/ios/NavBar';
import { useAsync } from '../../hooks/useAsync';

interface Section {
    path: string;
    title: string;
    value: string;
    Icon: ComponentType<{ size?: number }>;
    color: string;
}

/** Settings index: a short grouped list linking to each settings section. */
export function SettingsHub() {
    const navigate = useNavigate();
    const onExit = () => navigate('/inbox');
    const { data, loading, error, reload } = useAsync<SettingsResponse>(() => api.getSettings(), []);
    const { data: addresses } = useAsync(() => api.listAddresses(), []);

    if (loading && !data) {
        return (
            <div className="split-column">
                <NavBar title="Settings" onBack={onExit} />
                <div className="spin-center">
                    <Preloader />
                </div>
            </div>
        );
    }
    if (error || !data) {
        return (
            <div className="split-column">
                <NavBar title="Settings" onBack={onExit} />
                <div className="reader-empty">
                    <div>
                        <p className="mb-3">{error?.message || 'Settings could not be loaded.'}</p>
                        <button type="button" className="text-button" onClick={reload}>
                            Try Again
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    const settings = data.settings;
    const counts = (type: 'white' | 'block') => addresses?.addresses.filter(a => a.type === type).length ?? 0;

    const groups: { title: string; sections: Section[] }[] = [
        {
            title: 'Senders',
            sections: [
                {
                    path: 'block',
                    title: 'Blocked Senders',
                    value: `${counts('block')}`,
                    Icon: SpamIcon,
                    color: '#e5484d',
                },
                {
                    path: 'white',
                    title: 'Always Deliver',
                    value: `${counts('white')}`,
                    Icon: CheckIcon,
                    color: '#1f9d55',
                },
            ],
        },
        {
            title: 'Incoming Mail',
            sections: [
                {
                    path: 'forwarding',
                    title: 'Forwarding',
                    value: settings.forwardEnabled ? 'On' : 'Off',
                    Icon: FastForwardIcon,
                    color: '#0a66ff',
                },
                {
                    path: 'summaries',
                    title: 'Summaries',
                    value: settings.summaryEnabled ? settings.summaryTargetLang : 'Off',
                    Icon: SparkleIcon,
                    color: '#9333ea',
                },
                {
                    path: 'handling',
                    title: 'Mail Handling',
                    value: settings.autoCleanupDays > 0 ? `${settings.autoCleanupDays}d cleanup` : 'no auto cleanup',
                    Icon: ArchiveIcon,
                    color: '#d97706',
                },
            ],
        },
        {
            title: 'Maintenance',
            sections: [
                { path: 'cleanup', title: 'Clear Mail', value: '', Icon: TrashIcon, color: '#6b7280' },
                { path: 'bot', title: 'Bot & Webhook', value: '', Icon: GearIcon, color: '#0891b2' },
            ],
        },
    ];

    return (
        <div className="split-column">
            <NavBar title="Settings" onBack={onExit} />
            <div className="page-scroll">
                {groups.map(group => (
                    <section key={group.title}>
                        <h2 className="settings-section-title">{group.title}</h2>
                        <List strongIos insetIos className="!my-0">
                            {group.sections.map(({ path, title, value, Icon, color }) => (
                                <ListItem
                                    key={path}
                                    link
                                    media={
                                        <span className="settings-icon" style={{ background: color }}>
                                            <Icon size={18} />
                                        </span>
                                    }
                                    title={title}
                                    /* Konsta's `link` already draws the trailing chevron,
                                       so the value alone goes in `after`. */
                                    after={<span className="text-[15px] text-[var(--ios-gray)]">{value}</span>}
                                    onClick={() => navigate(`/settings/${path}`)}
                                />
                            ))}
                        </List>
                    </section>
                ))}
                <div style={{ height: 24 }} />
            </div>
        </div>
    );
}
