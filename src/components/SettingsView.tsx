import React, { useEffect, useState } from 'react';
import { Check, Database, Lock, Palette, SlidersHorizontal, Sparkles } from 'lucide-react';
import { CurrencyCode, OptionalModuleId, WorkspaceData } from '../types/os';
import { THEME_PRESETS, ThemeVariant } from '../utils/themeTokens';
import { SUPPORTED_CURRENCIES } from '../utils/osLogic';

type PreferenceState = {
  reducedMotion: boolean;
  compactDensity: boolean;
  largerText: boolean;
  shareWorkspaceContext: boolean;
};

const preferenceKey = (userId: string | null) => `oryn_preferences_v1:${userId || 'local'}`;

function readPreferences(userId: string | null): PreferenceState {
  try {
    const raw = localStorage.getItem(preferenceKey(userId));
    return raw ? { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) } : DEFAULT_PREFERENCES;
  } catch { return DEFAULT_PREFERENCES; }
}
const DEFAULT_PREFERENCES: PreferenceState = {
  reducedMotion: false,
  compactDensity: false,
  largerText: false,
  shareWorkspaceContext: false,
};

interface SettingsViewProps {
  data: WorkspaceData;
  themeVariant: ThemeVariant;
  onSelectTheme: (theme: ThemeVariant) => void;
  enabledModules: OptionalModuleId[];
  onToggleModule: (module: OptionalModuleId) => void;
  currencyCode: CurrencyCode;
  onChangeCurrency: (code: CurrencyCode) => void;
  displayName: string;
  onUpdateDisplayName: (name: string) => void;
  onOpenData: () => void;
  onExport: () => void;
  isSignedIn: boolean;
  userEmail: string | null;
  userId: string | null;
}

const Toggle = ({ label, description, checked, onChange }: {
  label: string; description: string; checked: boolean; onChange: (next: boolean) => void;
}) => (
  <label className="flex items-center justify-between gap-4 py-3 border-b border-[var(--border-subtle)] last:border-0 cursor-pointer">
    <span className="min-w-0">
      <span className="block text-sm font-medium text-[var(--text-primary)]">{label}</span>
      <span className="block text-xs text-[var(--text-muted)] mt-0.5">{description}</span>
    </span>
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)}
      className="h-4 w-4 shrink-0 accent-[var(--accent-primary)]" />
  </label>
);

export const SettingsView: React.FC<SettingsViewProps> = ({
  data, themeVariant, onSelectTheme, enabledModules, onToggleModule, currencyCode,
  onChangeCurrency, displayName, onUpdateDisplayName, onOpenData, onExport,
  isSignedIn, userEmail, userId,
}) => {
  const [preferences, setPreferences] = useState<PreferenceState>(() => readPreferences(userId));
  const [preferencesLoadedFor, setPreferencesLoadedFor] = useState(userId || 'local');
  const [nameDraft, setNameDraft] = useState(displayName);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setPreferences(readPreferences(userId));
    setPreferencesLoadedFor(userId || 'local');
  }, [userId]);

  useEffect(() => {
    if (preferencesLoadedFor !== (userId || 'local')) return;
    try { localStorage.setItem(preferenceKey(userId), JSON.stringify(preferences)); } catch { /* storage may be unavailable */ }
    document.documentElement.dataset.density = preferences.compactDensity ? 'compact' : 'comfortable';
    document.documentElement.dataset.textSize = preferences.largerText ? 'large' : 'normal';
    document.documentElement.dataset.motion = preferences.reducedMotion ? 'reduced' : 'full';
  }, [preferences, userId, preferencesLoadedFor]);

  useEffect(() => { setNameDraft(displayName); }, [displayName]);

  const updatePreference = (key: keyof PreferenceState, value: boolean) => {
    setPreferences((current) => ({ ...current, [key]: value }));
  };

  const saveName = () => {
    const clean = nameDraft.trim().slice(0, 80);
    if (!clean) return;
    onUpdateDisplayName(clean);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  const moduleRows: { id: OptionalModuleId; label: string; description: string; records: number }[] = [
    { id: 'academics', label: 'Academics', description: 'Courses, assignments, exams and GPA tracking.', records: data.courses.length + data.tasks.filter((task) => task.domain === 'student').length },
    { id: 'agency', label: 'Agency', description: 'Clients, pipeline and service delivery.', records: data.clients.length + data.tasks.filter((task) => task.domain === 'agency').length },
    { id: 'finance', label: 'Finance', description: 'Accounts, transactions and cashflow.', records: data.finance.length },
  ];

  return (
    <div className="oryn-module oryn-module--settings mx-auto w-full max-w-5xl space-y-8 pb-12">
      <header className="space-y-2">
        <p className="ui-section-label">System configuration</p>
        <h2 className="text-2xl font-semibold tracking-tight">Settings</h2>
        <p className="text-sm text-[var(--text-muted)]">Shape the workspace around the way you think and work. Changes are saved automatically where possible.</p>
      </header>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-2" aria-label="Workspace data inventory">
        {[
          { label: "Tasks", value: data.tasks.length },
          { label: "Habits", value: data.habits.length },
          { label: "Projects & goals", value: data.projects.length },
          { label: "Knowledge records", value: data.vault.length },
        ].map((item) => (
          <div key={item.label} className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-3">
            <p className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">{item.value}</p>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">{item.label}</p>
          </div>
        ))}
      </section>

      <section className="space-y-3" aria-labelledby="appearance-heading">
        <div className="flex items-center gap-2"><Palette className="h-4 w-4 text-[var(--accent-primary)]" /><h3 id="appearance-heading" className="font-semibold">Appearance</h3></div>
        <p className="text-xs text-[var(--text-muted)]">Three considered identities. Choose the look that feels right; Steel and Rose each support light and dark mode.</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {([
            { id: 'universal', title: 'Universal', description: 'Obsidian and restrained crimson.', variants: ['universal'] as ThemeVariant[] },
            { id: 'steel', title: 'Steel', description: 'Cool graphite with muted blue.', variants: ['steel-light', 'steel-dark'] as ThemeVariant[] },
            { id: 'rose', title: 'Rose', description: 'Warm neutrals with muted rose.', variants: ['rose-light', 'rose-dark'] as ThemeVariant[] },
          ]).map((family) => {
            const selected = family.variants.includes(themeVariant);
            const preview = THEME_PRESETS.find((preset) => preset.id === themeVariant && family.variants.includes(preset.id))
              ?? THEME_PRESETS.find((preset) => preset.id === family.variants[0])!;
            return (
              <div key={family.id} className={`rounded-lg border p-3 space-y-3 ${selected ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]/40' : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'}`}>
                <div className="flex gap-1.5" aria-hidden="true">
                  {[preview.swatches.canvas, preview.swatches.surface, preview.swatches.accent].map((color, i) =>
                    <span key={i} className="h-7 flex-1 rounded-sm border border-black/10" style={{ backgroundColor: color }} />)}
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-[var(--text-primary)]">{family.title}</h4>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">{family.description}</p>
                </div>
                <div className="flex gap-2">
                  {family.variants.map((variant) => {
                    const option = THEME_PRESETS.find((preset) => preset.id === variant)!;
                    const active = themeVariant === variant;
                    return (
                      <button key={variant} type="button" onClick={() => onSelectTheme(variant)}
                        aria-pressed={active}
                        className={`flex-1 rounded border px-2.5 py-2 text-xs font-medium transition-colors ${active ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white' : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'}`}>
                        {family.id === 'universal' ? 'Use palette' : option.polarity === 'light' ? 'Light' : 'Dark'}
                        {active && <Check className="ml-1 inline h-3 w-3" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex items-center gap-2"><SlidersHorizontal className="h-4 w-4 text-[var(--accent-primary)]" /><h3 className="font-semibold">Workspace preferences</h3></div>
          <label className="block text-xs text-[var(--text-muted)]">Display name</label>
          <div className="flex gap-2"><input value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} maxLength={80} className="ui-input min-w-0 flex-1 px-3 py-2 text-sm" /><button type="button" onClick={saveName} className="px-3 py-2 text-xs border border-[var(--border-default)] hover:border-[var(--accent-primary)]">{saved ? 'Saved' : 'Save'}</button></div>
          <label className="block text-xs text-[var(--text-muted)] pt-2">Workspace currency</label>
          <select value={currencyCode} onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)} className="ui-input w-full px-3 py-2 text-sm">
            {SUPPORTED_CURRENCIES.map((item) => <option key={item.code} value={item.code}>{item.code} · {item.name}</option>)}
          </select>
          <p className="text-[11px] text-[var(--text-muted)]">Existing finance and client values use embedded reference rates, not live FX. Original amounts are retained to prevent conversion drift.</p>
          <Toggle label="Compact density" description="Reduce vertical spacing across supported views." checked={preferences.compactDensity} onChange={(v) => updatePreference('compactDensity', v)} />
          <Toggle label="Larger text" description="Increase interface text size for readability." checked={preferences.largerText} onChange={(v) => updatePreference('largerText', v)} />
          <Toggle label="Reduce motion" description="Limit non-essential interface animation." checked={preferences.reducedMotion} onChange={(v) => updatePreference('reducedMotion', v)} />
        </div>

        <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex items-center gap-2"><SlidersHorizontal className="h-4 w-4 text-[var(--accent-primary)]" /><h3 className="font-semibold">Modules</h3></div>
          <p className="text-xs text-[var(--text-muted)]">Control which specialist workspaces appear in navigation. Hiding a module never deletes its records or linked tasks.</p>
          {moduleRows.map((module) => {
            const enabled = enabledModules.includes(module.id);
            return (
              <div key={module.id} className="flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] last:border-0 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-[var(--text-primary)]">{module.label}</span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">{module.records} records</span>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">{module.description}</p>
                  <p className="mt-1 text-[10px] text-[var(--text-muted)]">{enabled ? "Visible in navigation" : "Hidden · data preserved"}</p>
                </div>
                <input type="checkbox" aria-label={"Show " + module.label + " module"} checked={enabled}
                  onChange={() => onToggleModule(module.id)}
                  className="h-4 w-4 shrink-0 accent-[var(--accent-primary)]" />
              </div>
            );
          })}
        </div>
      </section>

      <details className="group rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium text-[var(--text-primary)] marker:hidden">
          Advanced settings
          <span className="text-xs text-[var(--text-muted)] transition-transform group-open:rotate-180">⌄</span>
        </summary>
        <div className="space-y-4 border-t border-[var(--border-subtle)] p-4">
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center gap-2"><Database className="h-4 w-4 text-[var(--accent-primary)]" /><h3 className="font-semibold">Data & privacy</h3></div>
            <p className="text-xs text-[var(--text-muted)]">Export a portable workspace backup or manage the existing import and reset tools.</p>
            <div className="flex flex-wrap gap-2"><button type="button" onClick={onExport} className="px-3 py-2 text-xs border border-[var(--border-default)] hover:border-[var(--accent-primary)]">Export workspace JSON</button><button type="button" onClick={onOpenData} className="px-3 py-2 text-xs border border-[var(--border-default)] hover:border-[var(--accent-primary)]">Open data manager</button></div>
          </div>
          <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center gap-2"><Lock className="h-4 w-4 text-[var(--accent-primary)]" /><h3 className="font-semibold">Account & security</h3></div>
            <p className="text-xs text-[var(--text-muted)]">Cloud account status</p>
            <p className="text-sm font-medium">{isSignedIn ? 'Signed in' : 'Using local workspace'}</p>
            <p className="text-xs text-[var(--text-muted)] break-all">{userEmail ?? 'No authenticated account'}</p>
            <p className="text-xs text-[var(--text-muted)]">Authentication is handled by the configured Firebase provider. Password, MFA and session controls are managed by the identity provider.</p>
          </div>
        </section>


      <section className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
        <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-[var(--accent-primary)]" /><h3 className="font-semibold">Intelligence & integrations</h3></div>
        <p className="text-sm">ORYN Intelligence uses the configured server endpoint and cloud provider keys. Workspace sharing is an explicit opt-in and remains off by default.</p>
        <Toggle label="Allow workspace context" description="When enabled, relevant workspace records are sent with your assistant prompts to the configured cloud AI provider. Off by default." checked={preferences.shareWorkspaceContext} onChange={(v) => updatePreference('shareWorkspaceContext', v)} />
        <p className="text-xs text-[var(--text-muted)]">When enabled, the assistant request includes the workspace data payload. When disabled, it receives your message without that payload. Provider credentials remain server-side. Voice input is dictation only; it does not execute workspace changes.</p>
        <p className="text-xs text-[var(--text-muted)]">Typography uses the workspace's Inter and JetBrains Mono font stack.</p>
      </section>
        </div>
      </details>
    </div>
  );
};
