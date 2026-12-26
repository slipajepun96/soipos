import { useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import {
    ArrowRight, Barcode, Boxes, Building2, CalendarDays, Check, ChevronDown, ClipboardList, FileText,
    Globe, Menu, QrCode, Scale, ShoppingBasket, ShoppingCart, Smartphone, Store, Tablet, Users, X,
} from 'lucide-react';
import AddOns from '@/Components/billing/AddOns';
import StoreBadges, { StoreBadge } from '@/Components/StoreBadges';
import LanguageSwitch from '@/Components/LanguageSwitch';
import { Button } from '@/Components/ui/button';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/format';
import { planList } from '@/lib/plans';
import { locale, t } from '@/lib/i18n';

const FEATURE_GROUPS = [
    {
        icon: ShoppingCart,
        title: t('Sell at the counter'),
        span: 'lg:col-span-4',
        picture: { src: '/img/features/pos.webp', width: 1600, height: 1004, alt: t("The SoiPOS counter: product pictures on the left, the customer's items and total on the right") },
        text: t('A fast POS that works on a phone, tablet or laptop.'),
        points: [
            t('Cash, card, e-wallet (DuitNow QR) and bank transfer'),
            t('Scan barcodes with the device camera'),
            t('Sell by unit or by weight (kg)'),
            t('Bundles ("Bakul") built from your own products'),
            t('Printable receipts, and photo proof of transfers'),
        ],
    },
    {
        icon: QrCode,
        title: t('Tables & QR ordering'),
        span: 'lg:col-span-2',
        picture: { src: '/img/features/table.webp', width: 780, height: 1520, alt: t('The menu a customer sees after scanning the QR code on table 3') },
        text: t('For restaurants. An add-on to the Business plan.'),
        points: [
            t('Customers scan the code on their table and order'),
            t('Waiters add orders from the POS'),
            t('One open bill per table, paid at the end'),
        ],
    },
    {
        icon: FileText,
        title: t('Invoices & payments'),
        span: 'lg:col-span-3',
        picture: { src: '/img/features/invoices.webp', width: 1200, height: 791, alt: t('The invoice list with the amount still owed') },
        text: t('Bill wholesale and corporate buyers, and track who still owes you.'),
        points: [
            t('Invoices with due dates, as PDF'),
            t('Record part payments until fully paid'),
            t('Your bank details and QR printed for the customer'),
            t('Void a sale safely: stock goes back automatically'),
        ],
    },
    {
        icon: Boxes,
        title: t('Stock you can trust'),
        span: 'lg:col-span-3',
        picture: { src: '/img/features/stock.webp', width: 1200, height: 743, alt: t('The stock balance list, with a low-stock warning') },
        text: t('Every movement has a document, so the numbers always add up.'),
        points: [
            t('Goods received (GRN), opening stock and stock out'),
            t('Stock counts, adjustments and disposals'),
            t('Stock card per product, as PDF'),
            t('Low-stock alerts on the home screen'),
            t('Suppliers and product categories'),
        ],
    },
    {
        icon: ClipboardList,
        title: t('Pre-orders online'),
        span: 'lg:col-span-2',
        picture: { src: '/img/features/preorder.webp', width: 780, height: 1280, alt: t('A pre-order form for strawberries and cake on a phone') },
        text: t('Share a link, collect orders, hand them over at the counter.'),
        points: [
            t('Your own order form link, no app for customers'),
            t('Order slips and a packing summary as PDF'),
            t('Find and collect a pre-order right from the POS'),
        ],
    },
    {
        icon: CalendarDays,
        title: t('Events & bazaars'),
        span: 'lg:col-span-2',
        picture: { src: '/img/features/events.webp', width: 780, height: 1264, alt: t('Sales of a weekend market shown on a phone') },
        text: t('Sell at fairs and pop-ups, alone or together with partner stores.'),
        points: [
            t('Event prices and sales reports per event'),
            t('Joint events: one checkout for several stores'),
            t('Automatic share-out and settlement between stores'),
        ],
    },
    {
        icon: Building2,
        title: t('Many stores, one business'),
        span: 'lg:col-span-2',
        picture: { src: '/img/features/stores.webp', width: 780, height: 1120, alt: t('Choosing between three stores on a phone') },
        text: t('Open branches as you grow, without retyping your products.'),
        points: [
            t('One product list shared by all your stores'),
            t('Stock, sales and settings kept per store'),
            t('Owners and staff, each with their own login'),
            t('Choose which stores each staff member can use'),
        ],
    },
];

const faq = (payOnline) => [
    {
        q: t('Do I need to install anything?'),
        a: t('No. SoiPOS runs in the browser on a phone, tablet or computer. If you prefer an app, the store buttons on this page show when it is available for iPhone, iPad and Android. Your login, products and sales are the same everywhere.'),
    },
    {
        q: t('What happens after the free trial?'),
        a: [
            t('The trial is for the Business plan. Before it ends you receive your first monthly bill, or you can move to Essential, which is free.'),
            payOnline ? t('Pay online, or by bank transfer with the slip uploaded, on your Subscription page.') : t('Pay by bank transfer and upload the slip on your Subscription page.'),
            t('If a bill stays unpaid after the grace period, your stores are locked until it is paid. Your data is kept.'),
        ].join(' '),
    },
    {
        q: t('How is the price worked out?'),
        a: t('Essential is free for one store, with no bills. Business is one monthly price for several stores and every feature except add-ons, which are priced per store. You can change plan on your Subscription page.'),
    },
    {
        q: t('Who can see my sales and customers?'),
        a: t('Only the people you add to your company. Each company’s data is kept separate from every other company. See our privacy notice for how personal data is handled under the PDPA.'),
    },
    {
        q: t('Can I stop using SoiPOS and keep my records?'),
        a: t('Yes. Contact us and we will help you get a copy of your data before your account is closed.'),
    },
];

/** Public homepage: what SoiPOS does, what it costs, and how data is protected. */
export default function Landing({ pricing, payOnline, apps, operator }) {
    const [menuOpen, setMenuOpen] = useState(false);
    const hasPrice = pricing.base_price > 0;
    const trial = pricing.trial_days > 0 ? t('{{days}}-day free trial', { days: pricing.trial_days }) : t('Free to start');

    return (
        <div className="min-h-screen bg-background text-foreground">
            <Head title={t('Point of sale for growing stores')} />

            {/* Header */}
            <header className="pt-safe sticky top-0 z-40 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
                <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
                    <Link href={route('landing')} className="text-xl font-extrabold tracking-tight">SoiPOS</Link>
                    <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
                        <a href="#features" className="hover:text-foreground">{t('Features')}</a>
                        <a href="#apps" className="hover:text-foreground">{t('Apps')}</a>
                        <a href="#pricing" className="hover:text-foreground">{t('Pricing')}</a>
                        <a href="#faq" className="hover:text-foreground">{t('FAQ')}</a>
                    </nav>
                    <div className="hidden items-center gap-2 md:flex">
                        <LanguageSwitch short className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground" />
                        <Button variant="ghost" asChild><Link href={route('login')}>{t('Log in')}</Link></Button>
                        <Button asChild><Link href={route('register')}>{t('Start free trial')}</Link></Button>
                    </div>
                    <button type="button" className="rounded-md p-2 hover:bg-accent md:hidden" onClick={() => setMenuOpen((o) => !o)} aria-label={t('Menu')}>
                        {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                    </button>
                </div>
                {menuOpen && (
                    <div className="space-y-1 border-t px-4 py-3 md:hidden">
                        {[['#features', t('Features')], ['#apps', t('Apps')], ['#pricing', t('Pricing')], ['#faq', t('FAQ')]].map(([href, label]) => (
                            <a key={href} href={href} onClick={() => setMenuOpen(false)} className="block rounded-md px-3 py-2 text-sm hover:bg-accent">{label}</a>
                        ))}
                        <LanguageSwitch className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-accent" />
                        <div className="grid grid-cols-2 gap-2 pt-2">
                            <Button variant="outline" asChild><Link href={route('login')}>{t('Log in')}</Link></Button>
                            <Button asChild><Link href={route('register')}>{t('Free trial')}</Link></Button>
                        </div>
                    </div>
                )}
            </header>

            {/* Hero */}
            <section className="border-b bg-gradient-to-b from-muted/60 to-background">
                <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.1fr_1fr]">
                    <div className="space-y-6">
                        <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
                            {t('Sell, stock and take pre-orders, from one simple app.')}
                        </h1>
                        <p className="max-w-xl text-lg text-muted-foreground">
                            {t('SoiPOS is the point-of-sale for shops, farms and small chains: the counter, the store room, online pre-orders and weekend bazaars. Use it in your browser, or as an app on iPhone, iPad and Android.')}
                        </p>
                        <div className="flex flex-wrap gap-3">
                            <Button size="lg" asChild><Link href={route('register')}>{t('Start your {{trial}}', { trial: trial.toLowerCase() })}<ArrowRight /></Link></Button>
                            <Button size="lg" variant="outline" asChild><a href="#features">{t('See what it does')}</a></Button>
                        </div>
                        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                            {[t('No card needed'), t('Nothing to install on the web'), t('Works on any device')].map((point) => (
                                <li key={point} className="flex items-center gap-1.5"><Check className="h-4 w-4 text-emerald-600" />{point}</li>
                            ))}
                        </ul>
                        <StoreBadges apps={apps} className="pt-2" />
                    </div>
                    <img
                        src="/img/homepage1.jpeg"
                        alt={t('A cashier using SoiPOS on a tablet at a bakery counter')}
                        width={1248}
                        height={831}
                        className="h-auto w-full rounded-2xl border shadow-2xl"
                    />
                </div>
            </section>

            {/* Quick strip */}
            <section className="border-b">
                <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-8 text-sm sm:px-6 md:grid-cols-4">
                    {[
                        [Smartphone, t('Web, iOS and Android')],
                        [Barcode, t('Camera barcode scanning')],
                        [Scale, t('Sell by unit or weight')],
                        [Store, t('One or many stores')],
                    ].map(([Icon, label]) => (
                        <div key={label} className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted"><Icon className="h-4 w-4" /></span>
                            <span className="font-medium">{label}</span>
                        </div>
                    ))}
                </div>
            </section>

            {/* Features */}
            <section id="features" className="scroll-mt-16 bg-primary text-primary-foreground">
                <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
                    <SectionTitle onPrimary eyebrow={t('What it can do')} title={t("Everything a growing store needs, nothing it doesn't")} />
                    <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-6">
                        {FEATURE_GROUPS.map((group) => <FeatureCard key={group.title} {...group} />)}
                    </div>
                </div>
            </section>

            {/* How it works */}
            <section className="border-y bg-muted/40">
                <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
                    <SectionTitle eyebrow={t('Get started')} title={t('Selling in three steps')} />
                    <ol className="mt-12 grid gap-6 md:grid-cols-3">
                        {[
                            [Building2, t('Create your company'), t('Sign up with your business name and first store. Your free trial starts right away.')],
                            [ShoppingBasket, t('Add your products'), t('Enter prices, sizes and opening stock. Every store you open later shares the same list.')],
                            [Users, t('Invite your team'), t('Give each staff member their own login and pick the stores they work in.')],
                        ].map(([Icon, title, text], i) => (
                            <li key={title} className="rounded-xl border bg-background p-6">
                                <div className="flex items-center gap-3">
                                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">{i + 1}</span>
                                    <Icon className="h-5 w-5 text-muted-foreground" />
                                </div>
                                <h3 className="mt-4 font-semibold">{title}</h3>
                                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
                            </li>
                        ))}
                    </ol>
                </div>
            </section>

            {/* Web and apps */}
            <section id="apps" className="scroll-mt-16 border-b">
                <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
                    <SectionTitle eyebrow={t('Web and apps')} title={t('Use it on any device')} text={t('One login for all of them. Your products, stock and sales stay the same wherever you open SoiPOS.')} />
                    <div className="mt-12 grid gap-6 md:grid-cols-3">
                        {[
                            [Globe, 'Web', t('Opens in the browser on a computer, tablet or phone. Nothing to install.'),
                                <Button key="web" className="h-11" asChild><Link href={route('register')}>{t('Open in browser')}<ArrowRight /></Link></Button>],
                            [Tablet, t('iPhone and iPad'), t('Keep selling when the internet drops, print to a Bluetooth printer and open the POS with Face ID or Touch ID.'),
                                <StoreBadge key="apple" store="apple" url={apps.apple} />],
                            [Smartphone, 'Android', t('Keep selling when the internet drops and print receipts to a Bluetooth printer, on a phone or tablet.'),
                                <StoreBadge key="google" store="google" url={apps.google} />],
                        ].map(([Icon, title, text, action]) => (
                            <div key={title} className="flex flex-col rounded-xl border bg-card p-6">
                                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Icon className="h-5 w-5" /></span>
                                <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                                <p className="mb-6 mt-1 text-sm text-muted-foreground">{text}</p>
                                <div className="mt-auto">{action}</div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* Pricing */}
            <section id="pricing" className="scroll-mt-16">
                <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
                    <SectionTitle eyebrow={t('Pricing')} title={t('Start free, upgrade when you grow')} text={t('Essential is free for one store. Business has everything else at one monthly price, with optional add-ons.')} />
                    <div className="mx-auto mt-12 max-w-4xl">
                        {hasPrice ? <PlanCards pricing={pricing} /> : (
                            <div className="rounded-2xl border p-8 text-center">
                                <p className="text-lg font-semibold">{t('Pricing is being finalised.')}</p>
                                <p className="mt-1 text-muted-foreground">{t('Start free today. We will tell you the price before your first bill.')}</p>
                                <Button className="mt-6" asChild><Link href={route('register')}>{t('Start free')}</Link></Button>
                            </div>
                        )}
                        <h3 className="mb-3 mt-10 font-semibold">{t('Add-ons')}</h3>
                        <AddOns pricing={pricing} />
                    </div>
                </div>
            </section>

            {/* FAQ */}
            <section id="faq" className="scroll-mt-16 border-t">
                <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
                    <SectionTitle eyebrow={t('FAQ')} title={t('Questions, answered')} />
                    <div className="mt-10 divide-y rounded-xl border">
                        {faq(payOnline).map((item) => <FaqItem key={item.q} {...item} />)}
                    </div>
                </div>
            </section>

            {/* Final CTA */}
            <section className="border-t bg-muted/40">
                <div className="mx-auto flex max-w-6xl flex-col items-center gap-5 px-4 py-16 text-center sm:px-6">
                    <h2 className="text-3xl font-bold tracking-tight">{t('Ready to open your counter?')}</h2>
                    <p className="max-w-xl text-muted-foreground">{t('Set up your company in a minute. {{trial}}, no card needed.', { trial })}</p>
                    <div className="flex flex-wrap justify-center gap-3">
                        <Button size="lg" asChild><Link href={route('register')}>{t('Start free trial')}<ArrowRight /></Link></Button>
                        <Button size="lg" variant="outline" asChild><Link href={route('login')}>{t('Log in')}</Link></Button>
                    </div>
                </div>
            </section>

            <Footer operator={operator} />
        </div>
    );
}

function SectionTitle({ eyebrow, title, text, onPrimary = false }) {
    return (
        <div className="mx-auto max-w-2xl text-center">
            <p className={`text-sm font-semibold uppercase tracking-wider ${onPrimary ? 'text-primary-foreground/60' : 'text-muted-foreground'}`}>{eyebrow}</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
            {text && <p className="mt-3 text-muted-foreground">{text}</p>}
        </div>
    );
}

/** One feature with a picture of its screen, cut off by the bottom of the card. */
function FeatureCard({ icon: Icon, title, text, points, span, picture }) {
    const phone = picture.height > picture.width;
    const wide = span === 'lg:col-span-4';

    return (
        <article className={cn('flex flex-col overflow-hidden rounded-2xl bg-card text-card-foreground', span, wide && 'md:col-span-2')}>
            <div className="p-6">
                <h3 className="flex items-center gap-3 text-lg font-semibold">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Icon className="h-5 w-5" /></span>
                    {title}
                </h3>
                <p className="mt-3 text-muted-foreground">{text}</p>
                <ul className={cn('mt-4 grid gap-x-6 gap-y-2 text-sm', !phone && (wide ? 'sm:grid-cols-2' : 'sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2'))}>
                    {points.map((p) => (
                        <li key={p} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>{p}</span></li>
                    ))}
                </ul>
            </div>
            <div className={cn('relative flex-1 overflow-hidden bg-primary/10', phone ? 'min-h-80' : wide ? 'min-h-56 sm:min-h-[26rem]' : 'min-h-52 sm:min-h-72')}>
                <img
                    {...picture}
                    loading="lazy"
                    className={cn('absolute top-6 h-auto border bg-background shadow-xl',
                        phone ? 'left-1/2 w-60 -translate-x-1/2 rounded-t-3xl' : 'left-6 w-[max(calc(100%-3rem),30rem)] max-w-none rounded-t-xl')}
                />
            </div>
        </article>
    );
}

function PlanCards({ pricing }) {
    const trial = pricing.trial_days > 0 ? t('{{days}}-day free trial', { days: pricing.trial_days }).toLowerCase() : t('now');

    return (
        <div className="grid gap-6 md:grid-cols-2">
            {planList(pricing).map((plan) => {
                const business = plan.key === 'business';
                return (
                    <div key={plan.key} className={cn('flex flex-col rounded-2xl border p-8', business && 'border-primary shadow-lg')}>
                        <h3 className="text-lg font-semibold">{plan.name}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">{plan.text}</p>
                        <p className="mt-5 flex items-baseline gap-1">
                            <span className="text-4xl font-extrabold tracking-tight tabular-nums">{plan.price > 0 ? `${pricing.currency} ${formatMoney(plan.price)}` : t('Free')}</span>
                            {plan.price > 0 && <span className="text-muted-foreground">{t('/ month')}</span>}
                        </p>
                        {business && pricing.extra_store_price > 0 && (
                            <p className="mt-1 text-sm text-muted-foreground">{t('+ {{currency}} {{extra_store_price}} / month for each additional store', { currency: pricing.currency, extra_store_price: formatMoney(pricing.extra_store_price) })}</p>
                        )}
                        <ul className="mb-8 mt-6 space-y-2 text-sm">
                            {plan.points.map((point) => (
                                <li key={point} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{point}</li>
                            ))}
                        </ul>
                        <Button className="mt-auto w-full" size="lg" variant={business ? 'default' : 'outline'} asChild>
                            <Link href={route('register', { plan: plan.key })}>{business ? t('Start {{trial}}', { trial }) : t('Start free')}</Link>
                        </Button>
                    </div>
                );
            })}
        </div>
    );
}

function FaqItem({ q, a }) {
    const [open, setOpen] = useState(false);
    return (
        <div>
            <button type="button" onClick={() => setOpen((o) => !o)} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-medium" aria-expanded={open}>
                {q}
                <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform', open && 'rotate-180')} />
            </button>
            {open && <p className="px-5 pb-5 text-sm text-muted-foreground">{a}</p>}
        </div>
    );
}

export function Footer({ operator }) {
    return (
        <footer className="pb-safe border-t">
            <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm sm:px-6 md:grid-cols-3">
                <div className="space-y-2">
                    <p className="text-lg font-extrabold tracking-tight">SoiPOS</p>
                    <p className="text-muted-foreground">{t('Point of sale, stock and pre-orders for Malaysian stores.')}</p>
                </div>
                <div className="space-y-1 text-muted-foreground">
                    <p className="font-medium text-foreground">{operator.name}</p>
                    {operator.reg_no && <p>{t('Reg. no. {{reg_no}}', { reg_no: operator.reg_no })}</p>}
                    {operator.address && <p className="whitespace-pre-line">{operator.address}</p>}
                    {operator.email && <p><a href={`mailto:${operator.email}`} className="hover:text-foreground">{operator.email}</a></p>}
                    {operator.phone && <p>{operator.phone}</p>}
                </div>
                <nav className="flex flex-col gap-1 md:items-end">
                    <Link href={route(locale === 'ms' ? 'privacy.ms' : 'privacy')} className="hover:underline">{t('Privacy notice (PDPA)')}</Link>
                    <Link href={route('register')} className="hover:underline">{t('Start free trial')}</Link>
                    <Link href={route('login')} className="hover:underline">{t('Log in')}</Link>
                    <LanguageSwitch className="flex items-center gap-1.5 hover:underline" />
                </nav>
            </div>
            <p className="border-t py-4 text-center text-xs text-muted-foreground">{t('© {{year}} {{name}}. All rights reserved.', { year: new Date().getFullYear(), name: operator.name })}</p>
        </footer>
    );
}
