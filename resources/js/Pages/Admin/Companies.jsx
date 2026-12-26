import { useMemo, useState } from 'react';
import { Link } from '@inertiajs/react';
import { ChevronRight, Search } from 'lucide-react';
import AdminLayout from '@/Layouts/AdminLayout';
import { STATUS, SubscriptionBadge } from '@/Components/billing/SubscriptionBadge';
import { Badge } from '@/Components/ui/badge';
import { Card, CardContent } from '@/Components/ui/card';
import { Input } from '@/Components/ui/input';
import { cn } from '@/lib/utils';
import { formatDate, formatMoney } from '@/lib/format';
import { t } from '@/lib/i18n';

const FILTERS = ['all', 'trial', 'active', 'past_due', 'expired', 'suspended', 'free'];

/** Master admin home: every customer company and its subscription. */
export default function Companies({ companies, totals, currency }) {
    const [filter, setFilter] = useState('all');
    const [q, setQ] = useState('');
    const money = (v) => `${currency} ${formatMoney(v)}`;

    const shown = useMemo(() => {
        const term = q.trim().toLowerCase();
        return companies.filter((c) => (filter === 'all' || c.subscription.status === filter)
            && (!term || [c.name, c.owner?.name, c.owner?.email].some((v) => v?.toLowerCase().includes(term))));
    }, [companies, filter, q]);

    return (
        <AdminLayout title={t('Companies')}>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label={t('Companies')} value={totals.companies} hint={t('{{trial}} on trial · {{free}} free', { trial: totals.trial, free: totals.free })} />
                <Stat label={t('Paying')} value={totals.paying} hint={t('{{expired}} expired / suspended', { expired: totals.expired })} />
                <Stat label={t('Monthly revenue')} value={money(totals.mrr)} hint={t('Paying companies, current prices')} />
                <Stat label={t('Unpaid bills')} value={money(totals.outstanding)} hint={totals.proofs_waiting ? t('{{proofs_waiting}} slip(s) to check', { proofs_waiting: totals.proofs_waiting }) : t('No slips waiting')} warn={totals.proofs_waiting > 0} />
            </div>

            <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-64">
                    <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Company, owner or email')} className="pl-8" />
                </div>
                <div className="flex flex-wrap gap-1">
                    {FILTERS.map((f) => (
                        <button
                            key={f}
                            type="button"
                            onClick={() => setFilter(f)}
                            className={cn('rounded-md px-2.5 py-1 text-sm', filter === f ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent')}
                        >
                            {f === 'all' ? t('All') : STATUS[f].label}
                        </button>
                    ))}
                </div>
            </div>

            <Card>
                <CardContent className="divide-y p-0">
                    {shown.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">{t('No companies.')}</p>}
                    {shown.map((c) => (
                        <Link key={c.id} href={route('admin.companies.show', c.id)} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4 hover:bg-accent/50">
                            <div className="min-w-0 flex-1 basis-60">
                                <p className="flex flex-wrap items-center gap-2 font-medium">
                                    {c.name}
                                    <Badge variant="outline">{c.plan === 'business' ? t('Business') : t('Essential')}</Badge>
                                    <SubscriptionBadge status={c.subscription.status} />
                                    {c.proofs_waiting > 0 && <Badge variant="outline" className="border-amber-300 text-amber-900">{t('Slip to check')}</Badge>}
                                </p>
                                <p className="truncate text-sm text-muted-foreground">{c.owner ? `${c.owner.name} · ${c.owner.email}` : t('No owner')}</p>
                            </div>
                            <Cell label={t('Stores')} value={`${t('{{number}} open', { number: c.open_stores_count })}${c.stores_count > c.open_stores_count ? ` / ${c.stores_count}` : ''}`} />
                            <Cell label={t('Monthly')} value={c.subscription.status === 'free' ? '—' : money(c.subscription.monthly_price)} />
                            <Cell label={c.subscription.status === 'trial' ? t('Trial ends') : t('Paid until')} value={formatDate(c.subscription.status === 'trial' ? c.subscription.trial_ends_at : c.subscription.paid_until)} />
                            <Cell label={t('Unpaid')} value={c.outstanding > 0 ? money(c.outstanding) : '—'} danger={c.outstanding > 0} />
                            <ChevronRight className="hidden h-4 w-4 text-muted-foreground sm:block" />
                        </Link>
                    ))}
                </CardContent>
            </Card>
        </AdminLayout>
    );
}

function Stat({ label, value, hint, warn }) {
    return (
        <Card>
            <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
                <p className={cn('mt-0.5 text-xs', warn ? 'text-amber-700' : 'text-muted-foreground')}>{hint}</p>
            </CardContent>
        </Card>
    );
}

function Cell({ label, value, danger }) {
    return (
        <div className="w-28 text-sm">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className={cn('tabular-nums', danger && 'font-medium text-destructive')}>{value}</p>
        </div>
    );
}
