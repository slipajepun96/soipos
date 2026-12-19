import { useState } from 'react';
import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, Printer } from 'lucide-react';
import { Button } from '@/Components/ui/button';
import { cn } from '@/lib/utils';
import { Footer } from './Landing';

// Update this date whenever the notice changes.
const EFFECTIVE = { en: '17 November 2026', ms: '17 November 2026' };

/**
 * Privacy notice under the Personal Data Protection Act 2010 (Act 709), as amended in 2024.
 * Section 7(3) requires the notice in both the national language and English.
 * Each section: [title, ...paragraphs]; a paragraph that is an array is a bullet list.
 */
const sections = (op) => ({
    en: [
        ['1. Who we are',
            `SoiPOS is operated by ${op.name}${op.reg_no ? ` (registration no. ${op.reg_no})` : ''} ("we", "us"). For personal data about our own customers (the businesses that subscribe to SoiPOS and their users), we are the data user under the Personal Data Protection Act 2010 ("PDPA").`,
            'When a business uses SoiPOS to record data about its own customers (for example buyers, pre-order customers and partners), that business is the data user for that data, and we process it only on its behalf and on its instructions, as its data processor. Questions about that data should first go to the business you dealt with.'],
        ['2. Personal data we collect',
            [
                'Account details: name, email address and password (stored only as a one-way hash, never in readable form).',
                'Business details: company and store names, addresses, phone numbers, email addresses, registration numbers, bank account details and payment QR images that a business chooses to print on its receipts and invoices.',
                'Subscription records: bills, payment references and the transfer slips you upload as proof of payment.',
                'Data a business enters about its customers: names, phone numbers, delivery addresses, order details, sale records and photos of payment proof.',
                'Technical data: IP address, browser type, and the date and time of logins and requests, kept in security logs; and the cookies described in section 9.',
            ]],
        ['3. Where the data comes from',
            'Directly from you when you sign up, use SoiPOS or contact us; from your company owner when they create a staff account for you; and from a business’s customers when they fill in its online pre-order form.'],
        ['4. Why we use it',
            [
                'To create and secure your account, and let you log in.',
                'To provide SoiPOS: point of sale, invoices, stock, pre-orders, events and multi-store features.',
                'To bill your subscription, record payments and manage free trials.',
                'To send service messages, such as password reset links and important notices about your account.',
                'To provide support, keep the service secure, prevent fraud and misuse, and fix problems.',
                'To comply with the law and with lawful requests from authorities.',
            ],
            'We do not sell or rent personal data, and we do not use it for advertising.'],
        ['5. Is giving the data compulsory?',
            'Your name, email address and password are needed to create an account; without them we cannot provide SoiPOS. Other business details are optional unless a feature needs them (for example, bank details to show on an invoice). On a pre-order form, the details marked as required are needed for the business to fulfil the order.'],
        ['6. Who we share it with',
            [
                'People in your own company: owners and the staff they authorise. Each company’s data is kept separate from every other company.',
                'Service providers who help us run SoiPOS, such as our server hosting, network and security (Cloudflare) and email delivery providers, only as needed to provide the service and under duties of confidentiality and security.',
                'Authorities, courts or regulators where the law requires it, or to protect the rights, safety and property of our users or of us.',
                'A buyer or successor of our business, if the business is transferred, under the same protections.',
            ]],
        ['7. Transfers outside Malaysia',
            'Some service providers (for example Cloudflare’s network) may process data in data centres outside Malaysia. Where this happens, we make sure the transfer is permitted under section 129 of the PDPA and that the data is protected to a standard comparable to the PDPA.'],
        ['8. How we keep it safe',
            [
                'All traffic is encrypted in transit (HTTPS).',
                'Passwords are hashed; transfer slips and payment proofs are stored privately and shown only to authorised users.',
                'Access within a company is controlled by its owner; staff only reach the stores they are assigned to.',
                'Login attempts are rate-limited to slow down password guessing.',
                'If a personal data breach occurs, we will notify the Personal Data Protection Commissioner and, where required, the affected individuals and businesses, as required by the PDPA.',
            ]],
        ['9. Cookies',
            'SoiPOS uses only cookies that are needed for it to work: a session cookie that keeps you logged in, a security token that protects forms, and, if you choose "Keep me logged in", a remember-me cookie. We do not use advertising or tracking cookies.'],
        ['10. How long we keep it',
            'We keep your data while your account is active. After an account is closed, business data is deleted or anonymised within 90 days, unless you ask us for a copy first. Subscription bills and payment records are kept for 7 years, as Malaysian law requires for accounting records. Security logs are kept for a limited period and then deleted.'],
        ['11. Your rights',
            [
                'Access: ask for a copy of the personal data we hold about you.',
                'Correction: ask us to correct data that is inaccurate, incomplete, misleading or out of date. Most details can also be changed directly in SoiPOS.',
                'Portability: ask for your data to be transmitted to you or to another data user, where technically feasible.',
                'Withdraw consent, or ask us to stop processing that is likely to cause substantial damage or distress.',
                'Object to direct marketing at any time.',
            ],
            'Send your request to the contact below. We will reply within 21 days, as required by the PDPA. We may need to verify your identity first, and for data entered by a business about its customers, we will pass your request to that business.'],
        ['12. Children',
            'SoiPOS is a tool for businesses and is not meant for persons under 18. Businesses must not knowingly enter data about children without the consent of a parent or guardian.'],
        ['13. Changes to this notice',
            'We may update this notice from time to time. The latest version is always on this page, with its effective date. If a change is significant, we will tell account owners by email or in SoiPOS before it takes effect.'],
        ['14. Contact us',
            '__CONTACT__',
            'If you are not satisfied with our reply, you may complain to the Personal Data Protection Commissioner (Jabatan Perlindungan Data Peribadi), Malaysia.'],
    ],
    ms: [
        ['1. Siapa kami',
            `SoiPOS dikendalikan oleh ${op.name}${op.reg_no ? ` (no. pendaftaran ${op.reg_no})` : ''} ("kami"). Bagi data peribadi pelanggan kami sendiri (perniagaan yang melanggan SoiPOS dan pengguna mereka), kami ialah pengguna data di bawah Akta Perlindungan Data Peribadi 2010 ("APDP").`,
            'Apabila sesebuah perniagaan menggunakan SoiPOS untuk merekod data pelanggannya sendiri (contohnya pembeli, pelanggan pra-tempahan dan rakan niaga), perniagaan itu ialah pengguna data bagi data tersebut, dan kami hanya memprosesnya bagi pihak dan atas arahan perniagaan itu, sebagai pemproses data. Sebarang pertanyaan tentang data itu hendaklah dirujuk dahulu kepada perniagaan yang anda berurusan.'],
        ['2. Data peribadi yang kami kumpul',
            [
                'Maklumat akaun: nama, alamat e-mel dan kata laluan (disimpan hanya dalam bentuk cincang sehala, tidak sekali-kali dalam bentuk yang boleh dibaca).',
                'Maklumat perniagaan: nama syarikat dan kedai, alamat, nombor telefon, alamat e-mel, nombor pendaftaran, maklumat akaun bank dan imej kod QR pembayaran yang dipilih oleh perniagaan untuk dicetak pada resit dan invois.',
                'Rekod langganan: bil, rujukan pembayaran dan slip pindahan yang anda muat naik sebagai bukti pembayaran.',
                'Data yang dimasukkan oleh perniagaan tentang pelanggannya: nama, nombor telefon, alamat penghantaran, butiran tempahan, rekod jualan dan foto bukti pembayaran.',
                'Data teknikal: alamat IP, jenis pelayar, serta tarikh dan masa log masuk dan permintaan, yang disimpan dalam log keselamatan; dan kuki seperti yang diterangkan dalam seksyen 9.',
            ]],
        ['3. Sumber data',
            'Terus daripada anda semasa anda mendaftar, menggunakan SoiPOS atau menghubungi kami; daripada pemilik syarikat anda apabila mereka membuka akaun kakitangan untuk anda; dan daripada pelanggan sesebuah perniagaan apabila mereka mengisi borang pra-tempahan dalam talian perniagaan itu.'],
        ['4. Tujuan kami menggunakannya',
            [
                'Untuk membuka dan melindungi akaun anda, serta membolehkan anda log masuk.',
                'Untuk menyediakan SoiPOS: tempat jualan (POS), invois, stok, pra-tempahan, acara dan ciri berbilang kedai.',
                'Untuk mengebil langganan anda, merekod pembayaran dan mengurus percubaan percuma.',
                'Untuk menghantar mesej perkhidmatan, seperti pautan set semula kata laluan dan notis penting tentang akaun anda.',
                'Untuk memberi sokongan, menjaga keselamatan perkhidmatan, mencegah penipuan dan salah guna, serta membaiki masalah.',
                'Untuk mematuhi undang-undang dan permintaan sah daripada pihak berkuasa.',
            ],
            'Kami tidak menjual atau menyewakan data peribadi, dan tidak menggunakannya untuk pengiklanan.'],
        ['5. Adakah pemberian data diwajibkan?',
            'Nama, alamat e-mel dan kata laluan anda diperlukan untuk membuka akaun; tanpanya kami tidak dapat menyediakan SoiPOS. Maklumat perniagaan lain adalah pilihan kecuali jika sesuatu ciri memerlukannya (contohnya maklumat bank untuk dipaparkan pada invois). Dalam borang pra-tempahan, maklumat yang ditanda wajib diperlukan supaya perniagaan dapat memenuhi tempahan.'],
        ['6. Pihak yang menerima data',
            [
                'Orang dalam syarikat anda sendiri: pemilik dan kakitangan yang dibenarkan oleh mereka. Data setiap syarikat diasingkan daripada syarikat lain.',
                'Pembekal perkhidmatan yang membantu kami mengendalikan SoiPOS, seperti pengehosan pelayan, rangkaian dan keselamatan (Cloudflare) serta penghantaran e-mel, setakat yang perlu untuk menyediakan perkhidmatan dan tertakluk kepada kewajipan kerahsiaan dan keselamatan.',
                'Pihak berkuasa, mahkamah atau pengawal selia jika dikehendaki oleh undang-undang, atau untuk melindungi hak, keselamatan dan harta pengguna kami atau kami.',
                'Pembeli atau pengganti perniagaan kami, jika perniagaan dipindahkan, dengan perlindungan yang sama.',
            ]],
        ['7. Pemindahan ke luar Malaysia',
            'Sesetengah pembekal perkhidmatan (contohnya rangkaian Cloudflare) mungkin memproses data di pusat data di luar Malaysia. Jika ini berlaku, kami memastikan pemindahan itu dibenarkan di bawah seksyen 129 APDP dan data dilindungi pada tahap yang setara dengan APDP.'],
        ['8. Cara kami melindunginya',
            [
                'Semua trafik disulitkan semasa penghantaran (HTTPS).',
                'Kata laluan dicincang; slip pindahan dan bukti pembayaran disimpan secara tertutup dan hanya dipaparkan kepada pengguna yang dibenarkan.',
                'Akses dalam syarikat dikawal oleh pemiliknya; kakitangan hanya boleh menggunakan kedai yang ditetapkan kepada mereka.',
                'Cubaan log masuk dihadkan untuk melambatkan percubaan meneka kata laluan.',
                'Jika berlaku pelanggaran data peribadi, kami akan memaklumkan Pesuruhjaya Perlindungan Data Peribadi dan, jika dikehendaki, individu serta perniagaan yang terjejas, seperti yang dikehendaki oleh APDP.',
            ]],
        ['9. Kuki',
            'SoiPOS hanya menggunakan kuki yang diperlukan untuk berfungsi: kuki sesi yang mengekalkan log masuk anda, token keselamatan yang melindungi borang, dan, jika anda memilih "Kekal log masuk", kuki ingat-saya. Kami tidak menggunakan kuki pengiklanan atau penjejakan.'],
        ['10. Tempoh penyimpanan',
            'Kami menyimpan data anda selagi akaun anda aktif. Selepas akaun ditutup, data perniagaan dipadam atau dijadikan tanpa nama dalam tempoh 90 hari, kecuali anda meminta salinannya terlebih dahulu. Bil langganan dan rekod pembayaran disimpan selama 7 tahun seperti yang dikehendaki oleh undang-undang Malaysia bagi rekod perakaunan. Log keselamatan disimpan untuk tempoh terhad dan kemudian dipadam.'],
        ['11. Hak anda',
            [
                'Akses: meminta salinan data peribadi anda yang kami simpan.',
                'Pembetulan: meminta kami membetulkan data yang tidak tepat, tidak lengkap, mengelirukan atau tidak terkini. Kebanyakan maklumat juga boleh diubah terus dalam SoiPOS.',
                'Kemudahalihan: meminta data anda dihantar kepada anda atau kepada pengguna data lain, jika boleh dilaksanakan dari segi teknikal.',
                'Menarik balik persetujuan, atau meminta kami menghentikan pemprosesan yang mungkin menyebabkan kerosakan atau kesusahan yang besar.',
                'Membantah pemasaran langsung pada bila-bila masa.',
            ],
            'Hantar permintaan anda kepada butiran hubungan di bawah. Kami akan membalas dalam tempoh 21 hari seperti yang dikehendaki oleh APDP. Kami mungkin perlu mengesahkan identiti anda dahulu, dan bagi data yang dimasukkan oleh perniagaan tentang pelanggannya, kami akan memanjangkan permintaan anda kepada perniagaan tersebut.'],
        ['12. Kanak-kanak',
            'SoiPOS ialah alat untuk perniagaan dan tidak ditujukan kepada individu bawah umur 18 tahun. Perniagaan tidak boleh dengan sengaja memasukkan data kanak-kanak tanpa persetujuan ibu bapa atau penjaga.'],
        ['13. Perubahan notis ini',
            'Kami mungkin mengemas kini notis ini dari semasa ke semasa. Versi terkini sentiasa terdapat di halaman ini bersama tarikh berkuat kuasanya. Jika perubahan itu ketara, kami akan memaklumkan pemilik akaun melalui e-mel atau dalam SoiPOS sebelum ia berkuat kuasa.'],
        ['14. Hubungi kami',
            '__CONTACT__',
            'Jika anda tidak berpuas hati dengan jawapan kami, anda boleh membuat aduan kepada Pesuruhjaya Perlindungan Data Peribadi (Jabatan Perlindungan Data Peribadi), Malaysia.'],
    ],
});

const LABELS = {
    en: { title: 'Privacy Notice', sub: 'Personal Data Protection Act 2010', effective: 'Effective', contactIntro: 'For questions, requests or complaints about personal data:', back: 'Back to home', print: 'Print', note: 'This notice is given in Bahasa Malaysia and English. If the two versions differ, the English version prevails.' },
    ms: { title: 'Notis Privasi', sub: 'Akta Perlindungan Data Peribadi 2010', effective: 'Berkuat kuasa', contactIntro: 'Untuk pertanyaan, permintaan atau aduan berkaitan data peribadi:', back: 'Kembali ke laman utama', print: 'Cetak', note: 'Notis ini diberikan dalam Bahasa Malaysia dan Bahasa Inggeris. Jika terdapat perbezaan antara kedua-dua versi, versi Bahasa Inggeris akan diguna pakai.' },
};

/** Public privacy notice (PDPA), in Bahasa Malaysia and English. */
export default function Privacy({ operator }) {
    const [lang, setLang] = useState(() => {
        try { return window.localStorage.getItem('soipos.privacy.lang') || 'en'; } catch { return 'en'; }
    });
    const choose = (l) => {
        setLang(l);
        try { window.localStorage.setItem('soipos.privacy.lang', l); } catch { /* ignore */ }
    };
    const t = LABELS[lang];
    const content = sections(operator)[lang];

    const contact = (
        <div className="rounded-lg border bg-muted/40 p-4 text-sm">
            <p className="text-muted-foreground">{t.contactIntro}</p>
            <p className="mt-2 font-semibold">{operator.name}</p>
            {operator.address && <p className="whitespace-pre-line">{operator.address}</p>}
            {operator.email && <p>E-mail: <a href={`mailto:${operator.email}`} className="underline underline-offset-4">{operator.email}</a></p>}
            {operator.phone && <p>{lang === 'ms' ? 'Telefon' : 'Phone'}: {operator.phone}</p>}
        </div>
    );

    return (
        <div className="min-h-screen bg-background text-foreground">
            <Head title={t.title} />
            <header className="pt-safe border-b print:hidden">
                <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
                    <Link href={route('landing')} className="flex items-center gap-2 text-sm font-medium hover:underline"><ArrowLeft className="h-4 w-4" />{t.back}</Link>
                    <div className="flex items-center gap-2">
                        <div className="flex rounded-md border p-0.5 text-sm" role="group" aria-label="Language">
                            {[['ms', 'BM'], ['en', 'EN']].map(([code, label]) => (
                                <button
                                    key={code}
                                    type="button"
                                    onClick={() => choose(code)}
                                    aria-pressed={lang === code}
                                    className={cn('rounded px-3 py-1 font-medium', lang === code ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground')}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                        <Button variant="ghost" size="icon" onClick={() => window.print()} aria-label={t.print}><Printer /></Button>
                    </div>
                </div>
            </header>

            <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6" lang={lang}>
                <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{t.sub}</p>
                <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{t.title} · SoiPOS</h1>
                <p className="mt-2 text-sm text-muted-foreground">{t.effective}: {EFFECTIVE[lang]}</p>

                <nav className="mt-8 rounded-lg border p-4 text-sm print:hidden">
                    <ol className="grid gap-1 sm:grid-cols-2">
                        {content.map(([title], i) => (
                            <li key={title}><a href={`#s${i + 1}`} className="text-muted-foreground hover:text-foreground hover:underline">{title}</a></li>
                        ))}
                    </ol>
                </nav>

                <div className="mt-10 space-y-10">
                    {content.map(([title, ...paras], i) => (
                        <section key={title} id={`s${i + 1}`} className="scroll-mt-6 space-y-3">
                            <h2 className="text-xl font-semibold">{title}</h2>
                            {paras.map((p, j) => (
                                p === '__CONTACT__' ? <div key={j}>{contact}</div>
                                    : Array.isArray(p) ? (
                                        <ul key={j} className="list-disc space-y-1.5 pl-5 leading-relaxed text-muted-foreground marker:text-foreground">
                                            {p.map((item) => <li key={item}>{item}</li>)}
                                        </ul>
                                    ) : <p key={j} className="leading-relaxed text-muted-foreground">{p}</p>
                            ))}
                        </section>
                    ))}
                </div>

                <p className="mt-12 border-t pt-6 text-xs text-muted-foreground">{t.note}</p>
            </main>

            <div className="print:hidden"><Footer operator={operator} /></div>
        </div>
    );
}
