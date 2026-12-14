import { useState, useMemo } from 'react';
import {
  TrendingUp,
  ShieldCheck,
  ShieldAlert,
  Car,
  Home,
  Briefcase,
  Layers,
  Sparkles,
  Plus,
  Trash2,
  HelpCircle,
  FileText,
  Check,
  ArrowRight,
  Scale,
  MessageSquare,
  Copy,
  X,
} from 'lucide-react';
import type { Application } from '../../lib/pb-types';
import {
  calculateTHP,
  type OfferPackage,
  type PTKPCategory,
} from '../../lib/thp-calculator';
import { useOffers, type StoredOfferPackage } from '../../hooks/useOffers';
import { idr } from '../../lib/utils';
import { VendorRiskModal } from '../application-detail/VendorRiskModal';
import { ContractInspectorModal } from './ContractInspectorModal';

interface OfferComparatorViewProps {
  applications: Application[];
  onUpdateApplication?: (id: string, patch: Partial<Application>) => Promise<Application | unknown>;
}

export function OfferComparatorView({ applications, onUpdateApplication }: OfferComparatorViewProps) {
  const { offers, loading: offersLoading, addOffer, updateOffer, removeOffer } = useOffers();
  const [selectedAuditOffer, setSelectedAuditOffer] = useState<OfferPackage | null>(null);
  const [isContractModalOpen, setIsContractModalOpen] = useState(false);
  const [negotiateOffer, setNegotiateOffer] = useState<OfferPackage | null>(null);
  const [targetCounterSalary, setTargetCounterSalary] = useState<number>(0);
  const [negotiationTone, setNegotiationTone] = useState<'collaborative' | 'market_firm' | 'competing_offer'>('collaborative');
  const [negotiationLang, setNegotiationLang] = useState<'id' | 'en'>('id');
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);

  // Offers derived calculations
  const evaluatedOffers = useMemo(() => {
    return offers.map(o => ({
      pkg: o,
      breakdown: calculateTHP(o),
    }));
  }, [offers]);

  const negotiationDraft = useMemo(() => {
    if (!negotiateOffer) return '';
    const diff = targetCounterSalary - negotiateOffer.baseSalary;
    const diffPct = Math.round((diff / Math.max(1, negotiateOffer.baseSalary)) * 100);
    const compName = negotiateOffer.company || 'Perusahaan';
    const pos = negotiateOffer.position || 'Software Engineer';

    if (negotiationLang === 'id') {
      if (negotiationTone === 'collaborative') {
        return `Kepada Yth. Tim Talent Acquisition ${compName},

Terima kasih sebesar-besarnya atas kepercayaan dan penawaran kerja untuk posisi ${pos}. Saya sangat antusias dengan visi dan tantangan teknis tim ke depan.

Setelah mempelajari penawaran secara menyeluruh, saya ingin mendiskusikan kemungkinan penyesuaian gaji pokok (base salary). Mengingat kompleksitas lingkup arsitektur dan pengalaman saya dalam scaling sistem high-availability, apakah memungkinkan jika base salary disesuaikan ke angka Rp ${targetCounterSalary.toLocaleString('id-ID')} (${diffPct >= 0 ? '+' : ''}${diffPct}% dari penawaran awal)?

Saya sangat yakin dapat memberikan dampak bisnis dan teknis yang sepadan sejak bulan-bulan awal bergabung. Saya sangat terbuka untuk berdiskusi singkat guna mencapai kesepakatan terbaik bagi kedua pihak.

Terima kasih atas pengertian dan dukungannya.`;
      }

      if (negotiationTone === 'market_firm') {
        return `Kepada Yth. Tim Rekrutmen ${compName},

Terima kasih atas surat penawaran resmi untuk peran ${pos}. Saya mengapresiasi transparansi benefit yang diberikan.

Berdasarkan benchmark kompensasi industri teknologi saat ini untuk tingkat senioritas dan keahlian spesifik platform yang dibutuhkan, rata-rata kompensasi berada pada rentang Rp ${targetCounterSalary.toLocaleString('id-ID')}. Oleh karena itu, saya ingin mengajukan counter-proposal di angka tersebut.

Dengan penyesuaian ini, saya siap berkomitmen penuh dan segera menandatangani perjanjian kerja. Terima kasih banyak.`;
      }

      return `Kepada Yth. Tim HR ${compName},

Terima kasih banyak atas penawaran kerja untuk posisi ${pos}.

Sebagai bentuk transparansi profesional, saat ini saya juga sedang berada di tahap akhir evaluasi penawaran paralel dengan kompensasi yang sedikit lebih tinggi. Namun demikian, ${compName} tetap merupakan prioritas utama saya karena keselarasan budaya kerja dan visi produk.

Jika tim dapat menyesuaikan base salary ke angka Rp ${targetCounterSalary.toLocaleString('id-ID')}, saya akan sangat senang untuk langsung menerima penawaran ini dan menutup proses di tempat lain. Terima kasih atas pengertiannya.`;
    } else {
      return `Dear ${compName} Hiring Team,

Thank you very much for offering me the ${pos} position. I am thrilled about the opportunity to contribute to your engineering initiatives.

After reviewing the package, I would like to explore whether there is flexibility regarding the base salary. Based on my technical background in distributed systems and the scope of responsibilities, I was targeting a base salary of IDR ${targetCounterSalary.toLocaleString('id-ID')} (${diffPct >= 0 ? '+' : ''}${diffPct}%).

I am confident in my ability to deliver immediate, measurable impact. If we can align on this figure, I would be delighted to sign and move forward immediately.

Thank you for your consideration, and I look forward to your thoughts.`;
    }
  }, [negotiateOffer, targetCounterSalary, negotiationTone, negotiationLang]);

  const handleAddOffer = () => {
    if (offers.length >= 3) return;
    const newOffer: Omit<StoredOfferPackage, 'id'> = {
      name: `Penawaran ${String.fromCharCode(65 + offers.length)}`,
      company: '',
      position: '',
      placementType: 'In-house',
      workMode: 'Remote',
      baseSalary: 0,
      fixedAllowance: 0,
      onCallAllowance: 0,
      shiftAllowance: 0,
      wfhAllowance: 0,
      thrMultiplier: 1.0,
      bonusMonths: 0,
      hasBpjs: true,
      ptkpCategory: 'TK/0',
      monthlyCommuteCost: 0,
      status: 'Draft',
    };
    void addOffer(newOffer);
  };

  const handleRemoveOffer = (id: string) => {
    void removeOffer(id);
  };

  return (
    <div className="offer-comparator-page">
      {/* Header */}
      <div className="settings-header">
        <div>
          <span className="eyebrow">COMPENSATION SIMULATOR & AUDITOR</span>
          <h1>Offer Comparison & Take Home Pay (THP)</h1>
          <p className="lede">
            Kalkulator kompensasi riil engineering Indonesia: Gross vs. Nett PPh 21 TER 2024, BPJS Ketenagakerjaan & Kesehatan, serta kompensasi tunjangan on-call vs. biaya komuter.
          </p>
        </div>

        <div className="header-actions-inline" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="secondary compact-btn"
            onClick={() => setIsContractModalOpen(true)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            title="Scan draf kontrak kerja dari jebakan penalti atau probation PKWT"
          >
            <Scale size={13} /> Audit Draf Kontrak PKWT
          </button>
          {offers.length > 0 && (
            <button
              type="button"
              className="secondary compact-btn"
              onClick={() => {
                setNegotiateOffer(offers[0]);
                setTargetCounterSalary(Math.round(offers[0].baseSalary * 1.15));
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              title="Buat draf counter-offer dan negosiasi gaji terstruktur"
            >
              <MessageSquare size={13} /> Script Negosiasi Gaji
            </button>
          )}
          {offers.length < 3 && (
            <button className="primary compact-btn" onClick={handleAddOffer}>
              <Plus size={14} /> Tambah Penawaran ({offers.length}/3)
            </button>
          )}
        </div>
      </div>

      {/* Main Comparison Grid or Empty State */}
      {offersLoading && offers.length === 0 ? (
        <div className="my-4 rounded-2xl border border-zinc-200/80 dark:border-white/[0.08] bg-white dark:bg-[#131317] p-8 space-y-4">
          <div className="skeleton h-4 w-40 mx-auto" />
          <div className="skeleton h-20 w-full rounded-xl" />
        </div>
      ) : offers.length === 0 ? (
        <div className="my-4 rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#131317] px-6 py-12 text-center shadow-2xs">
          <div className="w-11 h-11 rounded-xl bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200/70 dark:border-white/[0.08] text-zinc-700 dark:text-zinc-200 flex items-center justify-center mx-auto mb-3.5">
            <Scale size={20} />
          </div>
          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100 mb-1.5 tracking-tight">
            Belum Ada Penawaran Kerja Tercatat
          </h3>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-md mx-auto mb-5 leading-relaxed">
            Tambahkan rincian paket penawaran kerja untuk menghitung Take Home Pay (THP) bersih setelah pajak PPh 21 TER 2024 dan potongan BPJS.
          </p>
          <button className="primary compact-btn" onClick={handleAddOffer}>
            <Plus size={14} /> Tambah Penawaran Pertama
          </button>
        </div>
      ) : (
        <div className={`offers-grid cols-${evaluatedOffers.length}`}>
        {evaluatedOffers.map(({ pkg, breakdown }, index) => {
          return (
            <div className="offer-card" key={pkg.id}>
              {/* Card Title & Header */}
              <div className="offer-card-head">
                <div>
                  <span className="badge-offer-index">PENAWARAN {String.fromCharCode(65 + index)}</span>
                  <h3>{pkg.company || 'Perusahaan Baru'}</h3>
                  <p className="offer-role">{pkg.position || 'Posisi Belum Diisi'}</p>
                </div>
                <button
                  className="delete-offer-btn"
                  onClick={() => handleRemoveOffer(pkg.id)}
                  title="Hapus penawaran"
                >
                  <Trash2 size={15} />
                </button>
              </div>

              {/* Badges for Placement & Mode */}
              <div className="offer-badges">
                <span className={`badge-pill ${pkg.placementType.includes('Vendor') ? 'vendor' : 'inhouse'}`}>
                  {pkg.placementType}
                </span>
                <span className="badge-pill mode">{pkg.workMode}</span>
                <button
                  className="audit-link-btn"
                  onClick={() => setSelectedAuditOffer(pkg)}
                  title="Audit klausul kontrak PKWT/Vendor"
                >
                  <FileText size={12} /> Audit Risiko
                </button>
              </div>

              {/* Highlight Box: Net Monthly THP */}
              <div className="net-thp-hero">
                <span className="thp-label">ESTIMASI TAKE HOME PAY (BULANAN)</span>
                <b className="thp-amount">{idr(breakdown.netMonthlyTHP)}</b>
                <small className="thp-sub">
                  Gross: {idr(breakdown.grossMonthly)} · Potongan Pajak & BPJS: {idr(breakdown.totalDeductions)}
                </small>
              </div>

              {/* Real THP after Commute Penalty */}
              {pkg.monthlyCommuteCost > 0 && (
                <div className="real-thp-note">
                  <div className="commute-cost-row">
                    <span className="commute-tag">
                      <Car size={12} /> Biaya Komuter WFO: -{idr(pkg.monthlyCommuteCost)}
                    </span>
                    <strong className="real-net">
                      Real THP: {idr(breakdown.realNetTakeHome)}
                    </strong>
                  </div>
                </div>
              )}

              {/* Annualized Earnings */}
              <div className="annual-summary-box">
                <div className="annual-row">
                  <span>Total Netto Tahunan (12x THP + THR + Bonus)</span>
                  <b>{idr(breakdown.annualNetTotal)}</b>
                </div>
                <div className="annual-row subtle">
                  <span>Gross Tahunan</span>
                  <span>{idr(breakdown.annualGross)}</span>
                </div>
              </div>

              {/* Deductions Breakdown Accordion / Detail */}
              <div className="deductions-box">
                <span className="box-title">Rincian Potongan Bulanan</span>
                <div className="deduction-item">
                  <span>PPh 21 TER 2024 ({breakdown.pph21TERRate}%)</span>
                  <strong>{idr(breakdown.pph21TERMonthly)}</strong>
                </div>
                <div className="deduction-item">
                  <span>BPJS Ketenagakerjaan (JHT 2% + JP 1%)</span>
                  <strong>{idr(breakdown.bpjsKetenagakerjaan.total)}</strong>
                </div>
                <div className="deduction-item">
                  <span>BPJS Kesehatan (1% capped)</span>
                  <strong>{idr(breakdown.bpjsKesehatan)}</strong>
                </div>
              </div>

              {/* Interactive Editing Form */}
              <div className="offer-edit-form">
                <span className="box-title">Parameter Kompensasi</span>

                {applications.length > 0 && (
                  <label style={{ display: 'block', marginBottom: '10px' }}>
                    Tautkan Lamaran (Opsional)
                    <select
                      value={pkg.application || ''}
                      onChange={e => {
                        const appId = e.target.value;
                        const matched = applications.find(a => a.id === appId);
                        updateOffer(
                          pkg.id,
                          matched
                            ? { application: matched.id, company: matched.company, position: matched.position }
                            : { application: '' }
                        );
                      }}
                    >
                      <option value="">-- Tidak ditautkan (Simulasi mandiri) --</option>
                      {applications.map(a => (
                        <option key={a.id} value={a.id}>
                          {a.company} - {a.position} ({a.status})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="form-row-compact">
                  <label>
                    Perusahaan
                    <input
                      type="text"
                      value={pkg.company}
                      onChange={e => updateOffer(pkg.id, { company: e.target.value })}
                      placeholder="Nama perusahaan"
                    />
                  </label>
                  <label>
                    Posisi / Role
                    <input
                      type="text"
                      value={pkg.position}
                      onChange={e => updateOffer(pkg.id, { position: e.target.value })}
                      placeholder="Software Engineer"
                    />
                  </label>
                </div>

                <div className="form-row-compact">
                  <label>
                    Gaji Pokok (Base Salary)
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-zinc-400 font-mono pointer-events-none">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9.]*"
                        value={pkg.baseSalary > 0 ? pkg.baseSalary.toLocaleString('id-ID') : ''}
                        onChange={e => {
                          const digits = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
                          updateOffer(pkg.id, { baseSalary: digits === '' ? 0 : parseInt(digits, 10) });
                        }}
                        placeholder="25.000.000"
                        className="!pl-8 font-mono"
                      />
                    </div>
                  </label>
                  <label>
                    Tunjangan Tetap
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-zinc-400 font-mono pointer-events-none">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9.]*"
                        value={pkg.fixedAllowance > 0 ? pkg.fixedAllowance.toLocaleString('id-ID') : ''}
                        onChange={e => {
                          const digits = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
                          updateOffer(pkg.id, { fixedAllowance: digits === '' ? 0 : parseInt(digits, 10) });
                        }}
                        placeholder="1.000.000"
                        className="!pl-8 font-mono"
                      />
                    </div>
                  </label>
                </div>

                <div className="form-row-compact">
                  <label>
                    On-Call Standby Piket
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-zinc-400 font-mono pointer-events-none">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9.]*"
                        value={pkg.onCallAllowance > 0 ? pkg.onCallAllowance.toLocaleString('id-ID') : ''}
                        onChange={e => {
                          const digits = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
                          updateOffer(pkg.id, { onCallAllowance: digits === '' ? 0 : parseInt(digits, 10) });
                        }}
                        placeholder="2.000.000"
                        className="!pl-8 font-mono"
                      />
                    </div>
                  </label>
                  <label>
                    Tunjangan WFH / Internet
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-zinc-400 font-mono pointer-events-none">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9.]*"
                        value={pkg.wfhAllowance > 0 ? pkg.wfhAllowance.toLocaleString('id-ID') : ''}
                        onChange={e => {
                          const digits = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
                          updateOffer(pkg.id, { wfhAllowance: digits === '' ? 0 : parseInt(digits, 10) });
                        }}
                        placeholder="1.500.000"
                        className="!pl-8 font-mono"
                      />
                    </div>
                  </label>
                </div>

                <div className="form-row-compact">
                  <label>
                    Estimasi Biaya WFO / Komuter (Bln)
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-zinc-400 font-mono pointer-events-none">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9.]*"
                        value={pkg.monthlyCommuteCost > 0 ? pkg.monthlyCommuteCost.toLocaleString('id-ID') : ''}
                        onChange={e => {
                          const digits = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
                          updateOffer(pkg.id, { monthlyCommuteCost: digits === '' ? 0 : parseInt(digits, 10) });
                        }}
                        placeholder="500.000"
                        className="!pl-8 font-mono"
                      />
                    </div>
                  </label>
                  <label>
                    Kategori PTKP Pajak
                    <select
                      value={pkg.ptkpCategory}
                      onChange={e => updateOffer(pkg.id, { ptkpCategory: e.target.value as PTKPCategory })}
                    >
                      <option value="TK/0">TK/0 (Lajang tanpa tanggungan)</option>
                      <option value="TK/1">TK/1 (Lajang 1 tanggungan)</option>
                      <option value="K/0">K/0 (Menikah tanpa tanggungan)</option>
                      <option value="K/1">K/1 (Menikah 1 tanggungan)</option>
                      <option value="K/2">K/2 (Menikah 2 tanggungan)</option>
                      <option value="K/3">K/3 (Menikah 3 tanggungan)</option>
                    </select>
                  </label>
                </div>

                <div className="form-row-compact">
                  <label>
                    Target Bonus (Bulan Gaji)
                    <input
                      type="number"
                      inputMode="decimal"
                      step={0.5}
                      min={0}
                      max={12}
                      value={pkg.bonusMonths}
                      onChange={e => updateOffer(pkg.id, { bonusMonths: parseFloat(e.target.value) || 0 })}
                    />
                  </label>
                  <label>
                    Skema Penempatan
                    <select
                      value={pkg.placementType}
                      onChange={e => updateOffer(pkg.id, { placementType: e.target.value as OfferPackage['placementType'] })}
                    >
                      <option value="In-house">In-house (Direct Hire)</option>
                      <option value="Vendor / Outsource">Vendor / Outsource (PKWT)</option>
                      <option value="Contract">Independent Contractor</option>
                    </select>
                  </label>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Side-by-Side Winner & Trade-Off Summary */}
      {evaluatedOffers.length > 1 && (
        <div className="comparison-summary-card">
          <h3>Analisis Komparasi & Trade-off Antar Penawaran</h3>
          <div className="summary-table-wrap">
            <table className="summary-table">
              <thead>
                <tr>
                  <th>Aspek Evaluasi</th>
                  {evaluatedOffers.map(o => (
                    <th key={o.pkg.id}>{o.pkg.company || o.pkg.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><b>Take Home Pay (THP) Bersih Bulanan</b></td>
                  {evaluatedOffers.map(o => (
                    <td key={o.pkg.id}>
                      <b className="highlight-green">{idr(o.breakdown.netMonthlyTHP)}</b>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td><b>Real THP (Setelah Pengeluaran Komuter/WFO)</b></td>
                  {evaluatedOffers.map(o => (
                    <td key={o.pkg.id}>
                      <strong>{idr(o.breakdown.realNetTakeHome)}</strong>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td><b>Total Netto Tahunan (Termasuk THR & Bonus)</b></td>
                  {evaluatedOffers.map(o => (
                    <td key={o.pkg.id}>
                      <b>{idr(o.breakdown.annualNetTotal)}</b>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td><b>Kompensasi On-Call Piket Engineering</b></td>
                  {evaluatedOffers.map(o => (
                    <td key={o.pkg.id}>
                      {o.pkg.onCallAllowance > 0 ? (
                        <span className="text-green-accent">{idr(o.pkg.onCallAllowance)} / bln</span>
                      ) : (
                        <span className="text-muted">Tidak ada tunjangan</span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td><b>Fleksibilitas Kerja & Skema</b></td>
                  {evaluatedOffers.map(o => (
                    <td key={o.pkg.id}>
                      {o.pkg.workMode} ({o.pkg.placementType})
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Audit Risiko */}
      {selectedAuditOffer && (() => {
        const linkedApp =
          applications.find(
            (a) =>
              a.id === (selectedAuditOffer as StoredOfferPackage).application ||
              (selectedAuditOffer.company &&
                a.company.toLowerCase() === selectedAuditOffer.company.toLowerCase() &&
                a.position.toLowerCase() === selectedAuditOffer.position.toLowerCase())
          ) || undefined;
        return (
          <VendorRiskModal
            companyName={selectedAuditOffer.company}
            positionTitle={selectedAuditOffer.position}
            onSaveRisk={
              linkedApp && onUpdateApplication
                ? async (inspectionData) => {
                    await onUpdateApplication(linkedApp.id, { contractInspection: inspectionData });
                  }
                : undefined
            }
            onClose={() => setSelectedAuditOffer(null)}
          />
        );
      })()}

      {/* Modal Audit Kontrak PKWT */}
      {isContractModalOpen && (() => {
        const targetOffer = evaluatedOffers[0]?.pkg;
        const linkedApp =
          (targetOffer &&
            applications.find(
              (a) =>
                a.id === targetOffer.application ||
                (targetOffer.company &&
                  a.company.toLowerCase() === targetOffer.company.toLowerCase())
            )) ||
          applications.find((a) => a.status === 'Offer');
        return (
          <ContractInspectorModal
            isOpen={isContractModalOpen}
            application={linkedApp}
            onSaveInspection={
              linkedApp && onUpdateApplication
                ? async (inspectionData) => {
                    await onUpdateApplication(linkedApp.id, { contractInspection: inspectionData });
                  }
                : undefined
            }
            onClose={() => setIsContractModalOpen(false)}
          />
        );
      })()}

      {/* Modal Script Negosiasi Gaji */}
      {negotiateOffer && (
        <div className="overlay" role="dialog" aria-modal="true" style={{ zIndex: 1050 }}>
          <div className="modal" style={{ maxWidth: '640px', width: '95vw' }}>
            <div className="drawer-head">
              <span className="eyebrow" style={{ margin: 0 }}>
                TACTICAL SALARY COUNTER-OFFER GENERATOR
              </span>
              <button onClick={() => setNegotiateOffer(null)}>
                <X size={18} />
              </button>
            </div>

            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 mt-2 mb-1 tracking-tight">
              Draf Negosiasi Gaji · {negotiateOffer.company || 'Perusahaan'}
            </h2>
            <p className="mb-3.5 text-xs text-zinc-500 dark:text-zinc-400">
              Base awal: <b className="text-zinc-900 dark:text-zinc-100 font-mono">{idr(negotiateOffer.baseSalary)}</b>. Atur angka target dan pendekatan komunikasi:
            </p>

            {/* Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <div>
                <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block mb-1">
                  Target Base Salary (IDR)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-zinc-400 font-mono pointer-events-none">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={targetCounterSalary ? targetCounterSalary.toLocaleString('id-ID') : ''}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
                      setTargetCounterSalary(digits === '' ? 0 : parseInt(digits, 10));
                    }}
                    className="!pl-9 font-mono font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400 block mb-1">
                  Pendekatan Strategis (Tone)
                </label>
                <select
                  value={negotiationTone}
                  onChange={(e) => setNegotiationTone(e.target.value as typeof negotiationTone)}
                >
                  <option value="collaborative">Kolaboratif & Value-Add</option>
                  <option value="market_firm">Benchmark Pasar & Scope</option>
                  <option value="competing_offer">Leverage Penawaran Paralel</option>
                </select>
              </div>
            </div>

            <div className="arc-pill-group mb-3">
              <button
                type="button"
                className={`arc-pill-button ${negotiationLang === 'id' ? 'active' : ''}`}
                onClick={() => setNegotiationLang('id')}
              >
                Bahasa Indonesia
              </button>
              <button
                type="button"
                className={`arc-pill-button ${negotiationLang === 'en' ? 'active' : ''}`}
                onClick={() => setNegotiationLang('en')}
              >
                English Formal
              </button>
            </div>

            <textarea
              readOnly
              rows={9}
              value={negotiationDraft}
              className="w-full p-3 border border-zinc-200 dark:border-zinc-700/80 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 text-zinc-800 dark:text-zinc-200 text-xs leading-relaxed"
            />

            {copyFeedback && (
              <div className="mt-2 text-emerald-600 dark:text-emerald-400 text-xs font-medium flex items-center gap-1.5">
                <Check size={13} /> {copyFeedback}
              </div>
            )}

            <div className="flex justify-end gap-2 mt-3 pt-3 border-t border-zinc-200/80 dark:border-zinc-800">
              <button type="button" className="secondary compact-btn" onClick={() => setNegotiateOffer(null)}>
                Tutup
              </button>
              <button
                type="button"
                className="primary compact-btn"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(negotiationDraft);
                    setCopyFeedback('Draf email counter-offer berhasil disalin ke clipboard!');
                    setTimeout(() => setCopyFeedback(null), 3000);
                  } catch {
                    setCopyFeedback('Gagal menyalin.');
                  }
                }}
              >
                <Copy size={13} /> Salin Draf Negosiasi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
