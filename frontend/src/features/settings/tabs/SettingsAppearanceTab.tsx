import { useTheme } from '../../../lib/theme';

export function SettingsAppearanceTab() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="settings-panel">
      <div className="panel-title">
        <h2>Appearance & Density</h2>
        <p>Karakter desain visual, tipografi, dan mode densitas antarmuka.</p>
      </div>

      <div className="settings-card">
        <h3>Gaya Visual Antarmuka</h3>
        <div className="theme-options">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`theme-card text-left transition-all cursor-pointer ${
              theme === 'light' ? 'active' : 'opacity-80 hover:opacity-100'
            }`}
          >
            <div className="theme-swatch natural" />
            <strong>Editorial Natural (Terang)</strong>
            <small>High contrast neutrals (#fafafa, #ffffff) dengan aksen sage/olive terukur.</small>
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`theme-card text-left transition-all cursor-pointer ${
              theme === 'dark' ? 'active' : 'opacity-80 hover:opacity-100'
            }`}
          >
            <div className="theme-swatch dark" />
            <strong>HorizonX Obsidian (Gelap)</strong>
            <small>Mode gelap presisi OLED (#09090b) dengan hairline highlights dan grain texture.</small>
          </button>
          <button
            type="button"
            onClick={() => setTheme('system')}
            className={`theme-card text-left transition-all cursor-pointer ${
              theme === 'system' ? 'active' : 'opacity-80 hover:opacity-100'
            }`}
          >
            <div
              className="theme-swatch"
              style={{ background: 'linear-gradient(135deg, #f4f4f5 50%, #111114 50%)' }}
            />
            <strong>Sistem Operasi (Otomatis)</strong>
            <small>Menyesuaikan preferensi mode tampilan sistem operasi Anda secara otomatis.</small>
          </button>
        </div>
      </div>

      <div className="settings-card">
        <h3>Spesifikasi Tipografi & Grid</h3>
        <div className="specs-list">
          <div className="spec-item">
            <span>Primary Font</span>
            <strong>DM Sans (Interface, Body, Controls)</strong>
          </div>
          <div className="spec-item">
            <span>Editorial Font</span>
            <strong>Playfair Display (Headlines, Brand, Quotes)</strong>
          </div>
          <div className="spec-item">
            <span>Metrics & Code</span>
            <strong>DM Mono (Dates, Badges, Currency, Timelines)</strong>
          </div>
          <div className="spec-item">
            <span>Design Grid</span>
            <strong>4px Strict Linear Grid (Zero generic UI slop)</strong>
          </div>
        </div>
      </div>
    </div>
  );
}
