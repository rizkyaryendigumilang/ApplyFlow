import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type { CandidateProfile } from '../../../lib/pb-types';
import type { CRMPreferences } from '../../../hooks/usePreferences';
import { idr } from '../../../lib/utils';

interface SettingsAiHunterTabProps {
  profile: CandidateProfile;
  saveProfile: (updated: Partial<CandidateProfile>) => Promise<CandidateProfile>;
  preferences: CRMPreferences;
  updatePreferences: (updates: Partial<CRMPreferences>) => void;
}

export function SettingsAiHunterTab({
  profile,
  saveProfile,
  preferences,
  updatePreferences,
}: SettingsAiHunterTabProps) {
  const [newRoleInput, setNewRoleInput] = useState('');
  const [newSkillInput, setNewSkillInput] = useState('');
  const [newDealbreakerInput, setNewDealbreakerInput] = useState('');
  const [minSalaryDraft, setMinSalaryDraft] = useState<number>(profile.minSalary || 0);

  useEffect(() => {
    setMinSalaryDraft(profile.minSalary || 0);
  }, [profile.minSalary]);

  const handleAddRole = async () => {
    if (!newRoleInput.trim()) return;
    await saveProfile({ targetRoles: [...(profile.targetRoles || []), newRoleInput.trim()] });
    setNewRoleInput('');
  };

  const handleAddSkill = async () => {
    if (!newSkillInput.trim()) return;
    await saveProfile({ skills: [...(profile.skills || []), newSkillInput.trim()] });
    setNewSkillInput('');
  };

  const handleAddDealbreaker = async () => {
    if (!newDealbreakerInput.trim()) return;
    await saveProfile({ dealbreakers: [...(profile.dealbreakers || []), newDealbreakerInput.trim()] });
    setNewDealbreakerInput('');
  };

  return (
    <div className="settings-panel">
      <div className="panel-title">
        <h2>AI Hunter & Triage Rules</h2>
        <p>Aturan penyaringan otomatis, batas gaji minimum, dan parameter eliminasi dealbreaker.</p>
      </div>

      <div className="settings-card">
        <h3>Target Posisi Pekerjaan</h3>
        <p className="setting-desc">
          Posisi yang Anda prioritaskan untuk pencarian dan pencocokan AI.
        </p>
        <div className="tag-cloud">
          {(profile.targetRoles || []).map((role, idx) => (
            <span className="tag-pill" key={idx}>
              {role}
              <button
                type="button"
                onClick={() =>
                  saveProfile({ targetRoles: profile.targetRoles.filter((_, i) => i !== idx) })
                }
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
        <div className="add-tag-form">
          <input
            value={newRoleInput}
            onChange={(e) => setNewRoleInput(e.target.value)}
            placeholder="Tambah posisi baru (e.g. Staff SRE, Cloud Architect)..."
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleAddRole();
              }
            }}
          />
          <button type="button" className="secondary compact-btn" onClick={handleAddRole}>
            Tambah
          </button>
        </div>
      </div>

      <div className="settings-card">
        <h3>Inventaris Keahlian (Skills Inventory)</h3>
        <p className="setting-desc">
          Daftar skill teknis yang Anda kuasai untuk kalkulasi Fit Score dan identifikasi missing skills.
        </p>
        <div className="tag-cloud">
          {(profile.skills || []).map((skill, idx) => (
            <span className="tag-pill skill" key={idx}>
              {skill}
              <button
                type="button"
                onClick={() =>
                  saveProfile({ skills: profile.skills.filter((_, i) => i !== idx) })
                }
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
        <div className="add-tag-form">
          <input
            value={newSkillInput}
            onChange={(e) => setNewSkillInput(e.target.value)}
            placeholder="Tambah skill teknis (e.g. Kubernetes, Golang, Terraform)..."
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleAddSkill();
              }
            }}
          />
          <button type="button" className="secondary compact-btn" onClick={handleAddSkill}>
            Tambah
          </button>
        </div>
      </div>

      <div className="settings-card">
        <h3>Filter Gaji Minimum & Mode Kerja</h3>
        <div className="form-grid-2">
          <label>
            Gaji Pokok Minimum Bulanan
            <div className="relative mt-1.5">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-zinc-500 dark:text-zinc-400 font-mono select-none pointer-events-none">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9.]*"
                value={minSalaryDraft > 0 ? minSalaryDraft.toLocaleString('id-ID') : ''}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
                  setMinSalaryDraft(digits === '' ? 0 : parseInt(digits, 10));
                }}
                onBlur={() => {
                  if (minSalaryDraft !== (profile.minSalary || 0)) {
                    void saveProfile({ minSalary: minSalaryDraft });
                  }
                }}
                placeholder="15.000.000"
                className="!pl-10 !mt-0 font-mono"
              />
            </div>
            <small className="field-hint">
              Format: {idr(minSalaryDraft)} / bulan
            </small>
          </label>

          <div>
            <label>Preferensi Mode Kerja</label>
            <div className="checkbox-group">
              {['Remote', 'Hybrid', 'On-site'].map((mode) => (
                <label key={mode} className="check-label">
                  <input
                    type="checkbox"
                    checked={(profile.preferredModes || []).includes(mode)}
                    onChange={(e) => {
                      const current = profile.preferredModes || [];
                      const next = e.target.checked
                        ? [...current, mode]
                        : current.filter((m) => m !== mode);
                      void saveProfile({ preferredModes: next });
                    }}
                  />
                  <span>{mode}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="settings-card">
        <h3>Dealbreaker Elimination Criteria</h3>
        <p className="setting-desc">
          Jika salah satu kriteria ini terdeteksi pada Job Description, AI Job Hunter langsung membatalkan rekomendasi.
        </p>
        <div className="tag-cloud">
          {(profile.dealbreakers || []).map((db, idx) => (
            <span className="tag-pill dealbreaker" key={idx}>
              <AlertTriangle size={12} />
              {db}
              <button
                type="button"
                onClick={() =>
                  saveProfile({ dealbreakers: profile.dealbreakers.filter((_, i) => i !== idx) })
                }
              >
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
        <div className="add-tag-form">
          <input
            value={newDealbreakerInput}
            onChange={(e) => setNewDealbreakerInput(e.target.value)}
            placeholder="Tambah dealbreaker (e.g. WFO full, Judi online, Unpaid overtime)..."
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229) return;
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleAddDealbreaker();
              }
            }}
          />
          <button
            type="button"
            className="secondary compact-btn"
            onClick={handleAddDealbreaker}
          >
            Tambah
          </button>
        </div>
      </div>

      <div className="settings-card">
        <h3>Skor Ambang Batas Promosi Otomatis (Auto-Promote)</h3>
        <div className="setting-row">
          <div>
            <strong>Minimal Skor Kecocokan ({preferences.autoPromoteThreshold}%)</strong>
            <p className="setting-desc">
              Lead lowongan yang memperoleh Fit Score di atas batas ini akan langsung direkomendasikan untuk promosi ke ApplyFlow.
            </p>
          </div>
          <input
            type="range"
            min={50}
            max={95}
            value={preferences.autoPromoteThreshold}
            onChange={(e) =>
              updatePreferences({ autoPromoteThreshold: parseInt(e.target.value, 10) })
            }
            className="range-slider"
          />
        </div>
      </div>
    </div>
  );
}
