import React, { useEffect, useState } from 'react';
import { Check, Database, Lock, Palette, SlidersHorizontal, Sparkles } from 'lucide-react';
import { CurrencyCode, OptionalModuleId, WorkspaceData } from '../types/os';
import { THEME_PRESETS, ThemeVariant } from '../utils/themeTokens';
import { SUPPORTED_CURRENCIES } from '../utils/osLogic';

import {
  AiResponseStyle,
  applyPreferencesToDocument,
  PREFERENCES_UPDATED_EVENT,
  readPreferences,
  WorkspacePreferences,
  writePreferences,
} from '../utils/preferences';
import { Surface } from './DesignSystem';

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
      className="h-4 w-4 shrink-0 accent-[var(--text-primary)]" />
  </label>
);

export const SettingsView: React.FC<SettingsViewProps> = ({
  data, themeVariant, onSelectTheme, enabledModules, onToggleModule, currencyCode,
  onChangeCurrency, displayName, onUpdateDisplayName, onOpenData, onExport,
  isSignedIn, userEmail, userId,
}) => {
  const [preferences, setPreferences] = useState<WorkspacePreferences>(() => readPreferences(userId));
  const [preferencesLoadedFor, setPreferencesLoadedFor] = useState(userId || 'local');
  const [nameDraft, setNameDraft] = useState(displayName);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const next = readPreferences(userId);
    setPreferences(next);
    setPreferencesLoadedFor(userId || 'local');
    applyPreferencesToDocument(next);
  }, [userId]);

  useEffect(() => {
    const onExternalUpdate = () => {
      setPreferences(readPreferences(userId));
    };
    window.addEventListener(PREFERENCES_UPDATED_EVENT, onExternalUpdate);
    return () => window.removeEventListener(PREFERENCES_UPDATED_EVENT, onExternalUpdate);
  }, [userId]);

  useEffect(() => {
    if (preferencesLoadedFor !== (userId || 'local')) return;
    applyPreferencesToDocument(preferences);
  }, [preferences, userId, preferencesLoadedFor]);

  useEffect(() => { setNameDraft(displayName); }, [displayName]);

  const updatePreference = <K extends keyof WorkspacePreferences>(
    key: K,
    value: WorkspacePreferences[K],
  ) => {
    setPreferences((current) => {
      const next = { ...current, [key]: value, workspaceContextPolicyVersion: 2 };
      writePreferences(userId, next);
      applyPreferencesToDocument(next);
      return next;
    });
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
    <div className="oryn-module oryn-module--settings mx-auto w-full max-w-5xl space-y-6 pb-12">
      <header className="space-y-1.5 border-b border-[var(--border-subtle)] pb-4">
        <p className="ui-section-label">System configuration</p>
        <h2 className="font-display text-3xl font-normal tracking-tight text-[var(--text-primary)]">Settings</h2>
        <p className="text-xs text-[var(--text-muted)]">Configure appearance, active workspace modules, currency, and privacy controls. Changes save automatically.</p>
      </header>

      <section className="grid grid-cols-2 sm:grid-cols-4 border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-x divide-y sm:divide-y-0 divide-[var(--border-subtle)]" aria-label="Workspace data inventory">
        {[
          { label: "Tasks", value: data.tasks.length },
          { label: "Habits", value: data.habits.length },
          { label: "Projects & goals", value: data.projects.length },
          { label: "Knowledge records", value: data.vault.length },
        ].map((item) => (
          <div key={item.label} className="px-4 py-3">
            <p className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">{item.value}</p>
            <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{item.label}</p>
          </div>
        ))}
      </section>

      <section className="space-y-3" aria-labelledby="appearance-heading">
        <div className="flex items-center gap-2"><Palette className="h-4 w-4 text-[var(--text-primary)]" /><h3 id="appearance-heading" className="font-display text-lg font-normal text-[var(--text-primary)]">Appearance</h3></div>
        <p className="text-xs text-[var(--text-muted)]">Select an editorial theme family. Steel defaults to the Swiss Monochrome canvas; Universal and Rose provide neutral and dark variants.</p>
        <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
          {([
            { id: 'universal', title: 'Universal', description: 'Obsidian dark canvas with restrained crimson accent.', variants: ['universal'] as ThemeVariant[] },
            { id: 'steel', title: 'Swiss · Steel', description: 'High-craft #FAFAFA editorial light or graphite dark.', variants: ['steel-light', 'steel-dark'] as ThemeVariant[] },
            { id: 'rose', title: 'Rose', description: 'Warm paper light or deep plum dark.', variants: ['rose-light', 'rose-dark'] as ThemeVariant[] },
          ]).map((family) => {
            const selected = family.variants.includes(themeVariant);
            const preview = THEME_PRESETS.find((preset) => preset.id === themeVariant && family.variants.includes(preset.id))
              ?? THEME_PRESETS.find((preset) => preset.id === family.variants[0])!;
            return (
              <div key={family.id} className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 ${selected ? 'bg-[var(--bg-elevated)]' : 'bg-[var(--bg-surface)]'}`}>
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="flex shrink-0 border border-[var(--border-default)]" aria-hidden="true">
                    {[preview.swatches.canvas, preview.swatches.surface, preview.swatches.accent].map((color, i) =>
                      <span key={i} className="h-7 w-5 border-r last:border-r-0 border-black/10" style={{ backgroundColor: color }} />)}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">{family.title}</h4>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">{family.description}</p>
                  </div>
                </div>
                <div className="flex gap-2 shrink-0 sm:w-56">
                  {family.variants.map((variant) => {
                    const option = THEME_PRESETS.find((preset) => preset.id === variant)!;
                    const active = themeVariant === variant;
                    return (
                      <button key={variant} type="button" onClick={() => onSelectTheme(variant)}
                        aria-pressed={active}
                        className={`flex-1 rounded-[2px] border px-2.5 py-1.5 font-mono text-xs font-medium transition-colors ${active ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-surface)]' : 'border-[var(--border-default)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'}`}>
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

      <section className="grid grid-cols-1 lg:grid-cols-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)]">
        <div className="p-4 space-y-3">
          <div className="flex items-center gap-2"><SlidersHorizontal className="h-4 w-4 text-[var(--text-primary)]" /><h3 className="font-display text-lg font-normal">Workspace preferences</h3></div>
          <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Display name</label>
          <div className="flex gap-2"><input value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} maxLength={80} className="ui-input min-w-0 flex-1 px-3 py-2 text-sm" /><button type="button" onClick={saveName} className="rounded-[2px] px-3 py-2 font-mono text-xs bg-[var(--accent-primary)] text-[var(--text-on-accent)] hover:bg-[var(--accent-primary-hover)]">{saved ? 'Saved' : 'Save'}</button></div>
          <label className="block font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)] pt-2">Workspace currency</label>
          <select value={currencyCode} onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)} className="ui-input w-full px-3 py-2 font-mono text-xs">
            {SUPPORTED_CURRENCIES.map((item) => <option key={item.code} value={item.code}>{item.code} · {item.name}</option>)}
          </select>
          <p className="text-[11px] text-[var(--text-muted)]">Existing finance and client values use embedded reference rates, not live FX. Original amounts are retained to prevent conversion drift.</p>
          <Toggle label="Compact density" description="Reduce vertical spacing across supported views." checked={preferences.density === 'compact'} onChange={(v) => updatePreference('density', v ? 'compact' : 'comfortable')} />
          <Toggle label="Larger text" description="Increase interface text size for readability." checked={preferences.textSize === 'large'} onChange={(v) => updatePreference('textSize', v ? 'large' : 'normal')} />
          <Toggle label="Reduce motion" description="Limit non-essential interface animation." checked={preferences.reducedMotion} onChange={(v) => updatePreference('reducedMotion', v)} />
          <Toggle label="Shortcut hints" description="Show keyboard shortcut badges across navigation and buttons." checked={preferences.showShortcutHints} onChange={(v) => updatePreference('showShortcutHints', v)} />
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-center gap-2"><SlidersHorizontal className="h-4 w-4 text-[var(--text-primary)]" /><h3 className="font-display text-lg font-normal">Modules</h3></div>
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
                  <p className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">{enabled ? "Visible in navigation" : "Hidden · data preserved"}</p>
                </div>
                <input type="checkbox" aria-label={"Show " + module.label + " module"} checked={enabled}
                  onChange={() => onToggleModule(module.id)}
                  className="h-4 w-4 shrink-0 accent-[var(--text-primary)]" />
              </div>
            );
          })}
        </div>
      </section>

      <details className="group border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-mono text-xs font-medium uppercase tracking-wider text-[var(--text-primary)] marker:hidden">
          Advanced settings
          <span className="text-xs text-[var(--text-muted)] transition-transform group-open:rotate-180">⌄</span>
        </summary>
        <div className="space-y-4 border-t border-[var(--border-subtle)] p-4">
        <section className="grid grid-cols-1 lg:grid-cols-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)]">
          <div className="p-4 space-y-3">
            <div className="flex items-center gap-2"><Database className="h-4 w-4 text-[var(--text-primary)]" /><h3 className="font-display text-lg font-normal">Data & privacy</h3></div>
            <p className="text-xs text-[var(--text-muted)]">Export a portable workspace backup or manage the existing import and reset tools.</p>
            <div className="flex flex-wrap gap-2"><button type="button" onClick={onExport} className="rounded-[2px] px-3 py-2 font-mono text-xs border border-[var(--border-default)] hover:border-[var(--border-strong)]">Export workspace JSON</button><button type="button" onClick={onOpenData} className="rounded-[2px] px-3 py-2 font-mono text-xs border border-[var(--border-default)] hover:border-[var(--border-strong)]">Open data manager</button></div>
          </div>
          <div className="p-4 space-y-3">
            <div className="flex items-center gap-2"><Lock className="h-4 w-4 text-[var(--text-primary)]" /><h3 className="font-display text-lg font-normal">Account & security</h3></div>
            <p className="ui-section-label">Cloud account status</p>
            <p className="text-sm font-medium">{isSignedIn ? 'Signed in' : 'Using local workspace'}</p>
            <p className="font-mono text-xs text-[var(--text-muted)] break-all">{userEmail ?? 'No authenticated account'}</p>
            <p className="text-xs text-[var(--text-muted)]">Authentication is handled by the configured Firebase provider. Password, MFA and session controls are managed by the identity provider.</p>
          </div>
        </section>


      <Surface padding="lg" className="space-y-3">
        <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-[var(--text-primary)]" /><h3 className="font-display text-lg font-normal">Assistant & integrations</h3></div>
        <p className="text-xs text-[var(--text-secondary)]">ORYN Assistant runs with full workspace read and write access enabled by default so it can inspect all modules and execute multi-step commands without friction.</p>
        <Toggle label="Allow workspace context" description="Enabled by default. Shares your complete workspace records, active view, currency, and module settings so the assistant can inspect and act across every module." checked={preferences.shareWorkspaceContext} onChange={(v) => updatePreference('shareWorkspaceContext', v)} />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2 border-b border-[var(--border-subtle)]">
          <div>
            <span className="block text-sm font-medium text-[var(--text-primary)]">Assistant response style</span>
            <span className="block text-xs text-[var(--text-muted)] mt-0.5">Choose concise execution summaries, analytical audits, or tactical prioritization.</span>
          </div>
          <select
            aria-label="Assistant response style"
            value={preferences.aiResponseStyle}
            onChange={(e) => updatePreference('aiResponseStyle', e.target.value as AiResponseStyle)}
            className="ui-input sm:w-44 px-2.5 py-1.5 font-mono text-xs"
          >
            <option value="audit">Analytical audit</option>
            <option value="concise">Concise</option>
            <option value="tactical">Tactical action</option>
          </select>
        </div>
        <p className="text-xs text-[var(--text-muted)]">Provider credentials remain strictly server-side. Toggle context sharing off above at any time to switch to isolated chat without workspace records.</p>
        <p className="text-xs text-[var(--text-muted)]">Typography uses Instrument Serif headings, Plus Jakarta Sans / Inter body copy, and JetBrains Mono labels and metrics.</p>
      </Surface>
        </div>
      </details>
    </div>
  );
};
