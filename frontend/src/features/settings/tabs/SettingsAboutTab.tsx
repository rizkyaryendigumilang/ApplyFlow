import { Smartphone } from 'lucide-react';
import { usePWAInstall } from '../../../hooks/usePWAInstall';

export function SettingsAboutTab() {
  const { canInstall, isInstalled, promptInstall } = usePWAInstall();

  return (
    <div className="settings-panel">
      <div className="panel-title">
        <h2>About &amp; System Specifications</h2>
        <p>Informasi rilis aplikasi, arsitektur teknis, dan tautan dokumentasi domain.</p>
      </div>

      <div className="settings-card">
        <div className="about-hero">
          <div className="brand-mark">J</div>
          <div>
            <h3>Junction Career CRM</h3>
            <p>Version 1.4.0 · Enterprise Career Pipeline &amp; Funnel Engine</p>
          </div>
        </div>

        <div className="specs-list">
          <div className="spec-item">
            <span>Backend Engine</span>
            <strong>PocketBase (Go + SQLite in WAL mode)</strong>
          </div>
          <div className="spec-item">
            <span>Frontend Architecture</span>
            <strong>React 18 + Vite + TypeScript + Tailwind CSS</strong>
          </div>
          <div className="spec-item">
            <span>AI Engine Model</span>
            <strong>Two-Tier Triage Evaluator (Dealbreaker + Skill Fit Scoring)</strong>
          </div>
          <div className="spec-item">
            <span>Server State Machine</span>
            <strong>Monotonic Safe State Progression (Late notifications never downgrade)</strong>
          </div>
        </div>
      </div>

      <div className="settings-card">
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '14px',
            flexWrap: 'wrap',
            gap: '8px',
          }}
        >
          <div>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0, fontSize: '15px' }}>
              <Smartphone size={18} style={{ color: '#556d33' }} />
              Progressive Web App (PWA) &amp; Kesiapan Mobile
            </h3>
            <p className="setting-desc" style={{ margin: '4px 0 0' }}>
              Aplikasi ini dirancang sebagai PWA mandiri dengan kapabilitas offline dan akselerasi hardware penuh.
            </p>
          </div>
          <span
            style={{
              fontSize: '11px',
              fontWeight: 600,
              padding: '3px 8px',
              borderRadius: '6px',
              background: isInstalled ? '#eef2e6' : '#f0eee8',
              color: isInstalled ? '#556d33' : '#687063',
              letterSpacing: '0.5px',
            }}
          >
            {isInstalled ? 'STANDALONE PWA ACTIVE' : 'BROWSER APP MODE'}
          </span>
        </div>

        <div className="specs-list" style={{ marginBottom: '16px' }}>
          <div className="spec-item">
            <span>Hardware Acceleration</span>
            <strong>GPU Compositing + Content-Visibility Auto (Zero-Jank 60/120fps)</strong>
          </div>
          <div className="spec-item">
            <span>Offline Engine</span>
            <strong>Service Worker v2 (Stale-While-Revalidate Caching)</strong>
          </div>
          <div className="spec-item">
            <span>Touch Physics</span>
            <strong>Non-blocking Manipulation + No Tap Delay (Tap highlight removed)</strong>
          </div>
        </div>

        {canInstall && (
          <button
            type="button"
            onClick={promptInstall}
            className="primary"
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              minHeight: '44px',
            }}
          >
            <Smartphone size={16} /> Pasang Junction ke Layar Utama Ponsel / Desktop
          </button>
        )}

        <p
          style={{
            fontSize: '11px',
            color: '#7a8174',
            margin: canInstall ? '12px 0 0' : '0',
            lineHeight: 1.5,
          }}
        >
          Petunjuk iOS Safari: Ketuk tombol <strong>Bagikan (Share)</strong> di bilah bawah Safari, lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.
        </p>
      </div>

      <div className="settings-card">
        <h3>Dokumentasi &amp; Standar Arsitektur</h3>
        <div className="doc-links-grid">
          <div className="doc-card">
            <strong>AGENTS.md</strong>
            <p>Aturan kerja multi-agent AI software engineering team repository ini.</p>
          </div>
          <div className="doc-card">
            <strong>GLOSSARY.md</strong>
            <p>Definisi domain model: Dealbreaker, Fit Score, Monotonic Transition, Ghosting.</p>
          </div>
          <div className="doc-card">
            <strong>ADR-0001</strong>
            <p>Architectural Decision Record: Two-Tier AI Job Hunter Triage.</p>
          </div>
          <div className="doc-card">
            <strong>ADR-0002</strong>
            <p>Architectural Decision Record: Monotonic Safe State Progression Hierarchy.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
