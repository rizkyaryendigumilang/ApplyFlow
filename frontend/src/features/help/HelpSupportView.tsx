import { useState } from 'react';
import {
  HelpCircle,
  Search,
  BookOpen,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  CheckCircle2,
  Send,
  AlertCircle,
  Mail,
} from 'lucide-react';
import { pb } from '../../lib/pocketbase';

interface FaqItem {
  id: string;
  category: 'tax' | 'sync' | 'architecture' | 'ai';
  question: string;
  answer: string;
}

const FAQS: FaqItem[] = [
  {
    id: 'faq-1',
    category: 'tax',
    question: 'Bagaimana Take Home Pay (THP) dan PPh 21 dihitung?',
    answer:
      'Perhitungan menggunakan tarif efektif rata-rata (TER) PP 58/2023 & PMK 168/2023. Kategori PTKP (TK/0, K/1, dsb.) menentukan tabel TER (A, B, atau C). Iuran BPJS Ketenagakerjaan (JHT 2%, JP 1%) dan BPJS Kesehatan (1%) dipotong sesuai batas upah maksimum resmi 2024.',
  },
  {
    id: 'faq-2',
    category: 'sync',
    question: 'Bagaimana sistem keamanan membaca email JobStreet?',
    answer:
      'Sinkronisasi menggunakan OAuth 2.0 Gmail dengan izin read-only terbatas. Token akses dienkripsi menggunakan AES-256 pada database server dan dihapus dari respons HTTP ke browser demi privasi penuh.',
  },
  {
    id: 'faq-3',
    category: 'architecture',
    question: 'Apakah status lamaran bisa turun atau mundur?',
    answer:
      'Tidak. State machine mengikuti hierarki monotonik (Wishlist < Applied < Viewed < Screening < Interview < Offer). Notifikasi atau email susulan tidak akan menurunkan progress lamaran yang sudah dicapai.',
  },
  {
    id: 'faq-4',
    category: 'ai',
    question: 'Bagaimana AI Job Hunter menyaring dan menilai kecocokan lowongan?',
    answer:
      'AI Job Hunter melakukan eliminasi bertingkat: menyaring kriteria dealbreaker (misal: industri perjudian, tanpa BPJS, atau batas gaji di bawah minimum), kemudian menghitung fit score berbasis kata kunci keahlian dari CV master Anda.',
  },
];

export function HelpSupportView() {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [openFaq, setOpenFaq] = useState<string | null>('faq-1');

  // Support ticket form state
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketSubmitting, setTicketSubmitting] = useState(false);
  const [ticketError, setTicketError] = useState('');
  const [ticketReceipt, setTicketReceipt] = useState<{
    ticketId: string;
    deliveredVia: 'smtp' | 'logged' | 'offline';
    supportEmail?: string;
  } | null>(null);

  const filteredFaqs = FAQS.filter((faq) => {
    const matchesCat = activeCategory === 'all' || faq.category === activeCategory;
    const matchesQuery =
      searchQuery.trim() === '' ||
      faq.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
      faq.answer.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesQuery;
  });

  const handleSendTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    const subject = ticketSubject.trim();
    const message = ticketMessage.trim();
    if (subject.length < 3 || message.length < 10) {
      setTicketError('Subjek minimal 3 karakter dan rincian pertanyaan minimal 10 karakter.');
      return;
    }

    setTicketError('');
    if (!pb.authStore.isValid) {
      setTicketReceipt({
        ticketId: 'OFFLINE',
        deliveredVia: 'offline',
      });
      return;
    }

    setTicketSubmitting(true);
    try {
      const res = (await pb.send('/api/junction/support', {
        method: 'POST',
        body: { subject, message },
      })) as { ticketId?: string; deliveredVia?: 'smtp' | 'logged'; supportEmail?: string };
      setTicketReceipt({
        ticketId: res?.ticketId || 'TERKIRIM',
        deliveredVia: res?.deliveredVia || 'logged',
        supportEmail: res?.supportEmail,
      });
      setTicketSubject('');
      setTicketMessage('');
    } catch (cause) {
      setTicketError(
        cause instanceof Error ? cause.message : 'Gagal mengirim tiket dukungan ke server.'
      );
    } finally {
      setTicketSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-6 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181b] shadow-2xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 flex items-center justify-center">
              <HelpCircle size={17} />
            </div>
            <h1 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
              Pusat Bantuan & Panduan Sistem
            </h1>
            <span className="text-[10px] font-mono uppercase font-semibold px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
              Dokumentasi
            </span>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
            Panduan kalkulasi pajak PPh 21, integrasi email rekrutmen, playbook negosiasi, dan dukungan teknis.
          </p>
        </div>

        <div className="flex items-center gap-2 border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40 rounded-lg px-3 py-1.5 w-full sm:w-64">
          <Search size={14} className="text-zinc-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari pertanyaan atau topik..."
            className="w-full text-xs bg-transparent border-0 outline-none text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400"
          />
        </div>
      </div>

      {/* Main Content Grid: FAQ & Playbooks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Searchable FAQ */}
        <div className="p-6 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181b] shadow-2xs">
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-3.5 tracking-tight">
            Pertanyaan yang Sering Diajukan (FAQ)
          </h2>

          <div className="flex gap-1.5 mb-4 flex-wrap">
            {[
              { id: 'all', label: 'Semua' },
              { id: 'tax', label: 'PPh 21 & THP' },
              { id: 'sync', label: 'Sinkronisasi' },
              { id: 'architecture', label: 'Keamanan Data' },
              { id: 'ai', label: 'AI Hunter' },
            ].map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                  activeCategory === cat.id
                    ? 'border-zinc-900 bg-zinc-900 text-white dark:border-white dark:bg-white dark:text-zinc-950 font-semibold'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-850'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2">
            {filteredFaqs.map((faq) => {
              const isOpen = openFaq === faq.id;
              return (
                <div
                  key={faq.id}
                  className="rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-white dark:bg-zinc-900/50 overflow-hidden"
                >
                  <button
                    onClick={() => setOpenFaq(isOpen ? null : faq.id)}
                    className="w-full p-3.5 flex justify-between items-center text-left text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50/70 dark:hover:bg-zinc-850/50 transition-colors cursor-pointer"
                  >
                    <span>{faq.question}</span>
                    {isOpen ? <ChevronUp size={15} className="text-zinc-400 shrink-0 ml-2" /> : <ChevronDown size={15} className="text-zinc-400 shrink-0 ml-2" />}
                  </button>
                  {isOpen && (
                    <div className="px-3.5 pb-3.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400 border-t border-zinc-100 dark:border-zinc-800/60 pt-2.5">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Career Playbooks & Support Form */}
        <div className="flex flex-col gap-6">
          {/* Career Playbooks */}
          <div className="p-6 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181b] shadow-2xs">
            <div className="flex items-center justify-between mb-3.5">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
                Playbook & Strategi Negosiasi
              </h3>
              <BookOpen size={16} className="text-zinc-400" />
            </div>

            <div className="flex flex-col gap-3 text-xs">
              <div className="p-3.5 rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/50 dark:bg-zinc-900/30">
                <strong className="text-zinc-900 dark:text-zinc-100 font-semibold block">
                  Protokol Follow-up 3 Tahap (Anti-Ghosting)
                </strong>
                <p className="text-zinc-500 dark:text-zinc-400 text-[11px] mt-1 leading-relaxed">
                  Jadwal pengingat bertahap: Hari +4 evaluasi singkat, Hari +9 pembaruan portofolio, Hari +16 penegasan kesiapan posisi.
                </p>
              </div>

              <div className="p-3.5 rounded-lg border border-zinc-200/70 dark:border-zinc-800/70 bg-zinc-50/50 dark:bg-zinc-900/30">
                <strong className="text-zinc-900 dark:text-zinc-100 font-semibold block">
                  Gross vs Nett: Perlindungan Hak JHT BPJS
                </strong>
                <p className="text-zinc-500 dark:text-zinc-400 text-[11px] mt-1 leading-relaxed">
                  Memahami alasan kontrak berstatus nett sering kali memotong basis pelaporan upah BPJS Ketenagakerjaan ke ambang minimum.
                </p>
              </div>
            </div>
          </div>

          {/* Contact Support Ticket */}
          <div className="p-6 rounded-xl border border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-[#18181b] shadow-2xs">
            <div className="flex items-center justify-between mb-3.5">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
                Hubungi Dukungan Rekayasa Sistem
              </h3>
              <MessageSquare size={16} className="text-zinc-400" />
            </div>

            {ticketReceipt ? (
              ticketReceipt.deliveredVia === 'offline' ? (
                <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs space-y-2">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertCircle size={15} className="shrink-0" />
                    <span>Mode Lokal (Offline): Server Tidak Terhubung</span>
                  </div>
                  <p className="text-[11px] leading-relaxed">
                    Untuk mengirim tiket otomatis ke server PocketBase, silakan masuk ke akun cloud terlebih dahulu, atau kirim pertanyaan langsung lewat klien email Anda.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <a
                      href={`mailto:support@applyflow.app?subject=${encodeURIComponent(ticketSubject)}&body=${encodeURIComponent(ticketMessage)}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-900 text-white text-[11px] font-medium hover:bg-amber-800"
                    >
                      <Mail size={12} /> Buka Klien Email
                    </a>
                    <button
                      type="button"
                      onClick={() => setTicketReceipt(null)}
                      className="px-3 py-1.5 rounded-md border border-amber-300 dark:border-amber-700 text-[11px] font-medium hover:bg-amber-100/60 dark:hover:bg-amber-900/30 cursor-pointer"
                    >
                      Kembali ke Formulir
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs text-center space-y-1.5">
                  <CheckCircle2 size={22} className="mx-auto mb-1 text-emerald-600 dark:text-emerald-400" />
                  <b className="block">
                    Tiket {ticketReceipt.ticketId} Diterima Server
                  </b>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300/80">
                    {ticketReceipt.deliveredVia === 'smtp'
                      ? `Diteruskan melalui relay SMTP server${ticketReceipt.supportEmail ? ` ke ${ticketReceipt.supportEmail}` : ''}.`
                      : 'Tercatat pada log dukungan server PocketBase untuk ditinjau administrator.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setTicketReceipt(null)}
                    className="mt-1 inline-flex px-3 py-1 rounded border border-emerald-300 dark:border-emerald-700 text-[11px] font-medium hover:bg-emerald-100/70 dark:hover:bg-emerald-900/30 cursor-pointer"
                  >
                    Buat Tiket Baru
                  </button>
                </div>
              )
            ) : (
              <form onSubmit={(e) => void handleSendTicket(e)} className="flex flex-col gap-3 text-xs">
                {ticketError && (
                  <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] flex items-start gap-1.5">
                    <AlertCircle size={13} className="mt-0.5 shrink-0" />
                    <span>{ticketError}</span>
                  </div>
                )}
                <div>
                  <label className="block text-[10px] font-mono uppercase font-semibold text-zinc-400 mb-1">
                    Topik / Subjek
                  </label>
                  <input
                    type="text"
                    value={ticketSubject}
                    onChange={(e) => setTicketSubject(e.target.value)}
                    placeholder="Contoh: Pertanyaan seputar perhitungan BPJS atau PPh 21"
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100"
                    required
                    minLength={3}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase font-semibold text-zinc-400 mb-1">
                    Rincian Pertanyaan
                  </label>
                  <textarea
                    rows={3}
                    value={ticketMessage}
                    onChange={(e) => setTicketMessage(e.target.value)}
                    placeholder="Tuliskan kendala atau pertanyaan yang ingin Anda konsultasikan (minimal 10 karakter)..."
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-zinc-900 dark:focus:border-zinc-100 resize-none"
                    required
                    minLength={10}
                  />
                </div>

                <button
                  type="submit"
                  disabled={ticketSubmitting}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-100 disabled:opacity-50 active:scale-[0.98] transition-all cursor-pointer mt-1"
                >
                  <Send size={13} /> {ticketSubmitting ? 'Mengirim ke Server...' : 'Kirim Tiket Dukungan'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
