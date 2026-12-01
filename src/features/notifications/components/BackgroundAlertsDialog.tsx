import { ExternalLink } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { detectClientOs, OS_NOTIFICATION_SETTINGS } from '@/lib/clientOs';

/**
 * 2026-12-01 (user decision): steps to get order alerts (with sound) when the dashboard tab or the browser is
 * closed - a site can't change these settings itself. Only this device's steps (lib/clientOs.ts; general
 * steps when the OS isn't recognised). On Windows / macOS a button opens the OS notification settings
 * directly. Opened from the bell (NotificationBell), and automatically once per session while
 * notifications are allowed (a site can't read the OS settings, so "not set up yet" = not dismissed in this
 * session).
 */
export const BackgroundAlertsDialog = ({ open, onOpenChange }: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) => {
    const { t } = useTranslation();
    const os = detectClientOs() ?? 'other';
    const settingsLink = os === 'other' ? undefined : OS_NOTIFICATION_SETTINGS[os];
    const steps = t(`dashboard.notifications.background.steps.${os}`, { returnObjects: true }) as string[];

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700">
                <DialogHeader>
                    <DialogTitle className="text-slate-900 dark:text-white">
                        {t('dashboard.notifications.background.title')}
                    </DialogTitle>
                    <DialogDescription className="text-slate-600 dark:text-slate-400">
                        {t('dashboard.notifications.background.intro', { device: t(`dashboard.notifications.background.device.${os}`) })}
                    </DialogDescription>
                </DialogHeader>

                <ol className="list-decimal pl-5 space-y-2 text-sm text-slate-700 dark:text-slate-300">
                    {Array.isArray(steps) && steps.map(step => <li key={step}>{step}</li>)}
                </ol>

                <DialogFooter className="gap-2 sm:gap-2">
                    {settingsLink && (
                        <Button
                            variant="outline"
                            className="gap-2 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                            // A user click, so the OS lets the page hand the link to Settings.
                            onClick={() => { window.location.href = settingsLink; }}
                        >
                            <ExternalLink className="w-4 h-4" />
                            {t('dashboard.notifications.background.openSettings')}
                        </Button>
                    )}
                    <Button
                        onClick={() => onOpenChange(false)}
                        className="bg-secondary-orange hover:bg-secondary-orange/90 dark:bg-brown dark:hover:bg-brown/90 text-white font-bold"
                    >
                        {t('dashboard.notifications.background.done')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
