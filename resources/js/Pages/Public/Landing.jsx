import { useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import {
    ArrowRight, Barcode, Boxes, Building2, CalendarDays, Check, ChevronDown, ClipboardList, FileText, Lock,
    Menu, Monitor, Receipt, Scale, ShieldCheck, ShoppingBasket, ShoppingCart, Smartphone, Store, Users, X,
} from 'lucide-react';
import { Button } from '@/Components/ui/button';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/format';

const FEATURE_GROUPS = [
    {
        icon: ShoppingCart,
        title: 'Sell at the counter',
        text: 'A fast POS that works on a phone, tablet or laptop.',
        points: [
            'Cash, card, e-wallet (DuitNow QR) and bank transfer',
            'Scan barcodes with the device camera',
            'Sell by unit or by weight (kg)',
            'Bundles ("Bakul") built from your own products',
            'Printable receipts, and photo proof of transfers',
        ],
    },
    {
        icon: FileText,
        title: 'Invoices & payments',
        text: 'Bill wholesale and corporate buyers, and track who still owes you.',
        points: [
            'Invoices with due dates, as PDF',
            'Record part payments until fully paid',
            'Your bank details and QR printed for the customer',
            'Void a sale safely: stock goes back automatically',
        ],
    },
    {
        icon: Boxes,
        title: 'Stock you can trust',
        text: 'Every movement has a document, so the numbers always add up.',
        points: [
            'Goods received (GRN), opening stock and stock out',
            'Stock counts, adjustments and disposals',
            'Stock card per product, as PDF',
            'Low-stock alerts on the home screen',
            'Suppliers and product categories',
        ],
    },
    {
        icon: ClipboardList,
        title: 'Pre-orders online',
        text: 'Share a link, collect orders, hand them over at the counter.',
        points: [
            'Your own order form link, no app for customers',
            'Order slips and a packing summary as PDF',
            'Find and collect a pre-order right from the POS',
        ],
    },
    {
        icon: CalendarDays,
        title: 'Events & bazaars',
        text: 'Sell at fairs and pop-ups, alone or together with partner stores.',
        points: [
            'Event prices and sales reports per event',
            'Joint events: one checkout for several stores',
            'Automatic share-out and settlement between stores',
        ],
    },
    {
        icon: Building2,
        title: 'Many stores, one business',
        text: 'Open branches as you grow, without retyping your products.',
        points: [
            'One product list shared by all your stores',
            'Stock, sales and settings kept per store',
            'Owners and staff, each with their own login',
            'Choose which stores each staff member can use',
        ],
    },
];

const FAQ = [
    {
        q: 'Do I need to install anything?',
        a: 'No. SoiPOS runs in the browser on a phone, tablet or computer. Add it to your home screen for an app-like experience.',
    },
    {
        q: 'What happens after the free trial?',
        a: 'Before the trial ends you receive your first monthly bill. Pay by bank transfer and upload the slip on your Subscription page. If a bill stays unpaid after the grace period, your stores are locked until it is paid. Your data is kept.',
    },
    {
        q: 'How is the price worked out?',
        a: 'One monthly price includes your first store. Each additional open store adds a fixed monthly amount. Opening a store mid-month is charged only for the days left in that month; closing a store stops its charge from the next bill.',
    },
    {
        q: 'Who can see my sales and customers?',
        a: 'Only the people you add to your company. Each company’s data is kept separate from every other company. See our privacy notice for how personal data is handled under the PDPA.',
    },
    {
        q: 'Can I stop using SoiPOS and keep my records?',
        a: 'Yes. Contact us and we will help you get a copy of your data before your account is closed.',
    },
];

/** Public homepage: what SoiPOS does, what it costs, and how data is protected. */
export default function Landing({ pricing, operator }) {
    const [menuOpen, setMenuOpen] = useState(false);
    const hasPrice = pricing.base_price > 0;
    const trial = pricing.trial_days > 0 ? `${pricing.trial_days}-day free trial` : 'Free to start';

    return (
        <div className="min-h-screen bg-background text-foreground">
            <Head title="Point of sale for growing stores" />

            {/* Header */}
            <header className="pt-safe sticky top-0 z-40 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
                <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
                    <Link href={route('landing')} className="text-xl font-extrabold tracking-tight">SoiPOS</Link>
                    <nav className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
                        <a href="#features" className="hover:text-foreground">Features</a>
                        <a href="#pricing" className="hover:text-foreground">Pricing</a>
                        <a href="#privacy" className="hover:text-foreground">Privacy</a>
                        <a href="#faq" className="hover:text-foreground">FAQ</a>
                    </nav>
                    <div className="hidden items-center gap-2 md:flex">
                        <Button variant="ghost" asChild><Link href={route('login')}>Log in</Link></Button>
                        <Button asChild><Link href={route('register')}>Start free trial</Link></Button>
                    </div>
                    <button type="button" className="rounded-md p-2 hover:bg-accent md:hidden" onClick={() => setMenuOpen((o) => !o)} aria-label="Menu">
                        {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                    </button>
                </div>
                {menuOpen && (
                    <div className="space-y-1 border-t px-4 py-3 md:hidden">
                        {[['#features', 'Features'], ['#pricing', 'Pricing'], ['#privacy', 'Privacy'], ['#faq', 'FAQ']].map(([href, label]) => (
                            <a key={href} href={href} onClick={() => setMenuOpen(false)} className="block rounded-md px-3 py-2 text-sm hover:bg-accent">{label}</a>
                        ))}
                        <div className="grid grid-cols-2 gap-2 pt-2">
                            <Button variant="outline" asChild><Link href={route('login')}>Log in</Link></Button>
                            <Button asChild><Link href={route('register')}>Free trial</Link></Button>
                        </div>
                    </div>
                )}
            </header>

            {/* Hero */}
            <section className="border-b bg-gradient-to-b from-muted/60 to-background">
                <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-[1.1fr_1fr]">
                    <div className="space-y-6">
                        <h1 className="text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
                            Sell, stock and take pre-orders, from one simple app.
                        </h1>
                        <p className="max-w-xl text-lg text-muted-foreground">
                            SoiPOS is the point-of-sale for shops, farms and small chains: the counter, the store room,
                            online pre-orders and weekend bazaars, all on the phone or tablet you already have.
                        </p>
                        <div className="flex flex-wrap gap-3">
                            <Button size="lg" asChild><Link href={route('register')}>Start your {trial.toLowerCase()}<ArrowRight /></Link></Button>
                            <Button size="lg" variant="outline" asChild><a href="#features">See what it does</a></Button>
                        </div>
                        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
                            {['No card needed', 'No installation', 'Works on any device'].map((t) => (
                                <li key={t} className="flex items-center gap-1.5"><Check className="h-4 w-4 text-emerald-600" />{t}</li>
                            ))}
                        </ul>
                    </div>
                    <PosPreview />
                </div>
            </section>

            {/* Quick strip */}
            <section className="border-b">
                <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-8 text-sm sm:px-6 md:grid-cols-4">
                    {[
                        [Smartphone, 'Phone, tablet or laptop'],
                        [Barcode, 'Camera barcode scanning'],
                        [Scale, 'Sell by unit or weight'],
                        [Store, 'One or many stores'],
                    ].map(([Icon, label]) => (
                        <div key={label} className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-muted"><Icon className="h-4 w-4" /></span>
                            <span className="font-medium">{label}</span>
                        </div>
                    ))}
                </div>
            </section>

            {/* Features */}
            <section id="features" className="scroll-mt-16">
                <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
                    <SectionTitle eyebrow="What it can do" title="Everything a growing store needs, nothing it doesn't" />
                    <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                        {FEATURE_GROUPS.map(({ icon: Icon, title, text, points }) => (
                            <div key={title} className="flex flex-col rounded-xl border bg-card p-6">
                                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground"><Icon className="h-5 w-5" /></span>
                                <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
                                <ul className="mt-4 space-y-2 text-sm">
                                    {points.map((p) => (
                                        <li key={p} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><span>{p}</span></li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* How it works */}
            <section className="border-y bg-muted/40">
                <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
                    <SectionTitle eyebrow="Get started" title="Selling in three steps" />
                    <ol className="mt-12 grid gap-6 md:grid-cols-3">
                        {[
                            [Building2, 'Create your company', 'Sign up with your business name and first store. Your free trial starts right away.'],
                            [ShoppingBasket, 'Add your products', 'Enter prices, sizes and opening stock. Every store you open later shares the same list.'],
                            [Users, 'Invite your team', 'Give each staff member their own login and pick the stores they work in.'],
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

            {/* Pricing */}
            <section id="pricing" className="scroll-mt-16">
                <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
                    <SectionTitle eyebrow="Pricing" title="One simple monthly price" text="Every feature is included. You only pay more when you open more stores." />
                    <div className="mx-auto mt-12 max-w-3xl">
                        {hasPrice ? <PriceCalculator pricing={pricing} /> : (
                            <div className="rounded-2xl border p-8 text-center">
                                <p className="text-lg font-semibold">Pricing is being finalised.</p>
                                <p className="mt-1 text-muted-foreground">Start free today. We will tell you the price before your first bill.</p>
                                <Button className="mt-6" asChild><Link href={route('register')}>Start free</Link></Button>
                            </div>
                        )}
                    </div>
                </div>
            </section>

            {/* PDPA */}
            <section id="privacy" className="scroll-mt-16 border-y bg-primary text-primary-foreground">
                <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.2fr]">
                    <div className="space-y-4">
                        <p className="text-sm font-semibold uppercase tracking-wider text-primary-foreground/60">Your data, protected</p>
                        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Handled under the Personal Data Protection Act 2010</h2>
                        <p className="text-primary-foreground/70">
                            You keep your customers' trust. We handle personal data under Malaysia's PDPA and its 2024 amendments,
                            and only to run the service you signed up for.
                        </p>
                        <Button variant="secondary" asChild><Link href={route('privacy')}>Read the privacy notice<ArrowRight /></Link></Button>
                    </div>
                    <ul className="grid gap-4 sm:grid-cols-2">
                        {[
                            [Lock, 'Kept separate', 'Each company only ever sees its own stores, sales and customers.'],
                            [ShieldCheck, 'Never sold', 'We do not sell or rent personal data, or use it for advertising.'],
                            [Users, 'Access you control', 'Owners decide who logs in and which stores each person can use. Passwords are stored encrypted (hashed).'],
                            [FileText, 'Your rights', 'Ask to see, correct or get a copy of your data, or withdraw consent, in Bahasa Malaysia or English.'],
                        ].map(([Icon, title, text]) => (
                            <li key={title} className="rounded-xl border border-primary-foreground/15 p-5">
                                <Icon className="h-5 w-5" />
                                <h3 className="mt-3 font-semibold">{title}</h3>
                                <p className="mt-1 text-sm text-primary-foreground/70">{text}</p>
                            </li>
                        ))}
                    </ul>
                </div>
            </section>

            {/* FAQ */}
            <section id="faq" className="scroll-mt-16">
                <div className="mx-auto max-w-3xl px-4 py-20 sm:px-6">
                    <SectionTitle eyebrow="FAQ" title="Questions, answered" />
                    <div className="mt-10 divide-y rounded-xl border">
                        {FAQ.map((item) => <FaqItem key={item.q} {...item} />)}
                    </div>
                </div>
            </section>

            {/* Final CTA */}
            <section className="border-t bg-muted/40">
                <div className="mx-auto flex max-w-6xl flex-col items-center gap-5 px-4 py-16 text-center sm:px-6">
                    <h2 className="text-3xl font-bold tracking-tight">Ready to open your counter?</h2>
                    <p className="max-w-xl text-muted-foreground">Set up your company in a minute. {trial}, no card needed.</p>
                    <div className="flex flex-wrap justify-center gap-3">
                        <Button size="lg" asChild><Link href={route('register')}>Start free trial<ArrowRight /></Link></Button>
                        <Button size="lg" variant="outline" asChild><Link href={route('login')}>Log in</Link></Button>
                    </div>
                </div>
            </section>

            <Footer operator={operator} />
        </div>
    );
}

function SectionTitle({ eyebrow, title, text }) {
    return (
        <div className="mx-auto max-w-2xl text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{eyebrow}</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
            {text && <p className="mt-3 text-muted-foreground">{text}</p>}
        </div>
    );
}

/** Price per month for the chosen number of stores. */
function PriceCalculator({ pricing }) {
    const [stores, setStores] = useState(1);
    const money = (v) => `${pricing.currency} ${formatMoney(v)}`;
    const total = pricing.base_price + pricing.extra_store_price * Math.max(0, stores - 1);

    return (
        <div className="grid overflow-hidden rounded-2xl border md:grid-cols-2">
            <div className="space-y-6 p-8">
                <div>
                    <p className="text-sm font-medium text-muted-foreground">SoiPOS, all features</p>
                    <p className="mt-2 flex items-baseline gap-1">
                        <span className="text-5xl font-extrabold tracking-tight tabular-nums">{money(pricing.base_price)}</span>
                        <span className="text-muted-foreground">/ month</span>
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">includes your first store</p>
                </div>
                {pricing.extra_store_price > 0 && (
                    <p className="rounded-lg bg-muted p-3 text-sm">
                        <span className="font-semibold">+ {money(pricing.extra_store_price)}</span> / month for each additional store
                    </p>
                )}
                <Button className="w-full" size="lg" asChild><Link href={route('register')}>Start {pricing.trial_days > 0 ? `${pricing.trial_days}-day free trial` : 'now'}</Link></Button>
                <ul className="space-y-2 text-sm">
                    {['Unlimited products, sales and staff', 'POS, invoices, stock, pre-orders and events', 'Pay by bank transfer, monthly', 'Store added mid-month? Pay only the days left'].map((t) => (
                        <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{t}</li>
                    ))}
                </ul>
            </div>
            <div className="flex flex-col justify-center gap-6 border-t bg-muted/40 p-8 md:border-l md:border-t-0">
                <div>
                    <label htmlFor="store-count" className="text-sm font-medium">How many stores?</label>
                    <div className="mt-3 flex items-center gap-4">
                        <input
                            id="store-count"
                            type="range"
                            min="1"
                            max="20"
                            value={stores}
                            onChange={(e) => setStores(Number(e.target.value))}
                            className="h-2 flex-1 cursor-pointer accent-foreground"
                        />
                        <span className="w-10 text-right text-lg font-semibold tabular-nums">{stores}</span>
                    </div>
                </div>
                <div className="space-y-1 text-sm">
                    <p className="flex justify-between"><span className="text-muted-foreground">First store</span><span className="tabular-nums">{money(pricing.base_price)}</span></p>
                    {stores > 1 && (
                        <p className="flex justify-between">
                            <span className="text-muted-foreground">{stores - 1} additional store{stores > 2 ? 's' : ''}</span>
                            <span className="tabular-nums">{money(pricing.extra_store_price * (stores - 1))}</span>
                        </p>
                    )}
                    <p className="flex justify-between border-t pt-2 text-base font-semibold"><span>Per month</span><span className="tabular-nums">{money(total)}</span></p>
                </div>
            </div>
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

/** A drawn (not screenshotted) POS screen: cart, total and payment choices. */
function PosPreview() {
    const items = [
        ['Strawberry Jam 250g', 2, 12.0],
        ['Fresh Strawberries', '0.750 kg', 18.75],
        ['Bakul Hadiah', 1, 45.0],
    ];
    const total = 12 * 2 + 18.75 + 45;

    return (
        <div className="relative mx-auto w-full max-w-md" aria-hidden="true">
            <div className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-br from-muted to-transparent" />
            <div className="overflow-hidden rounded-2xl border bg-background shadow-2xl">
                <div className="flex items-center justify-between border-b px-5 py-3">
                    <span className="flex items-center gap-2 text-sm font-semibold"><Monitor className="h-4 w-4" />POS · Kedai Kuantan</span>
                    <span className="flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs"><Barcode className="h-3.5 w-3.5" />Scan</span>
                </div>
                <div className="divide-y">
                    {items.map(([name, qty, amount]) => (
                        <div key={name} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                            <div>
                                <p className="font-medium">{name}</p>
                                <p className="text-xs text-muted-foreground">Qty {qty}</p>
                            </div>
                            <span className="tabular-nums">RM {formatMoney(amount)}</span>
                        </div>
                    ))}
                </div>
                <div className="space-y-4 border-t bg-muted/40 px-5 py-4">
                    <p className="flex items-baseline justify-between">
                        <span className="text-sm text-muted-foreground">Total</span>
                        <span className="text-2xl font-bold tabular-nums">RM {formatMoney(total)}</span>
                    </p>
                    <div className="grid grid-cols-4 gap-2 text-center text-xs font-medium">
                        {['Cash', 'Card', 'E-Wallet', 'Transfer'].map((m, i) => (
                            <span key={m} className={cn('rounded-md border px-1 py-2', i === 2 ? 'border-foreground bg-foreground text-background' : 'bg-background')}>{m}</span>
                        ))}
                    </div>
                    <span className="flex w-full items-center justify-center gap-2 rounded-md bg-primary py-2.5 text-sm font-semibold text-primary-foreground">
                        <Receipt className="h-4 w-4" />Charge &amp; print receipt
                    </span>
                </div>
            </div>
            <div className="absolute -bottom-6 -left-6 hidden rounded-xl border bg-background px-4 py-3 shadow-lg sm:block">
                <p className="text-xs text-muted-foreground">Low stock</p>
                <p className="text-sm font-semibold">Strawberry Jam · 4 left</p>
            </div>
        </div>
    );
}

export function Footer({ operator }) {
    return (
        <footer className="pb-safe border-t">
            <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm sm:px-6 md:grid-cols-3">
                <div className="space-y-2">
                    <p className="text-lg font-extrabold tracking-tight">SoiPOS</p>
                    <p className="text-muted-foreground">Point of sale, stock and pre-orders for Malaysian stores.</p>
                </div>
                <div className="space-y-1 text-muted-foreground">
                    <p className="font-medium text-foreground">{operator.name}</p>
                    {operator.reg_no && <p>Reg. no. {operator.reg_no}</p>}
                    {operator.address && <p className="whitespace-pre-line">{operator.address}</p>}
                    {operator.email && <p><a href={`mailto:${operator.email}`} className="hover:text-foreground">{operator.email}</a></p>}
                    {operator.phone && <p>{operator.phone}</p>}
                </div>
                <nav className="flex flex-col gap-1 md:items-end">
                    <Link href={route('privacy')} className="hover:underline">Privacy notice (PDPA)</Link>
                    <Link href={route('register')} className="hover:underline">Start free trial</Link>
                    <Link href={route('login')} className="hover:underline">Log in</Link>
                </nav>
            </div>
            <p className="border-t py-4 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} {operator.name}. All rights reserved.</p>
        </footer>
    );
}
