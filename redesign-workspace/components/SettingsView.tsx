import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Check,
  ChevronDown,
  GraduationCap,
  Settings,
  Wallet,
} from 'lucide-react';
import { CurrencyCode, OptionalModuleId, WorkspaceData } from '../types/os';
import { THEME_PRESETS, ThemeVariant } from '../utils/themeTokens';
import { SUPPORTED_CURRENCIES } from '../utils/osLogic';
import { EntityTone } from '../utils/workspaceUiHelpers';
import {
  AiResponseStyle,
  applyPreferencesToDocument,
  PREFERENCES_UPDATED_EVENT,
  readPreferences,
  WorkspacePreferences,
  writePreferences,
} from '../utils/preferences';
import {
  ActionButton,
  HeroMetricsRow,
  IconTile,
  PillSelect,
  Toggle,
  ViewHeader,
} from './DesignSystem';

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

const SettingRow: React.FC<{
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ label, description, checked, onChange }) => (
  <div className="flex items-center justify-between gap-4 py-3">
    <div className="min-w-0">
      <p className="text-[13px] font-medium text-[var(--text-primary)]">{label}</p>
      <p className="text-[12px] text-[var(--text-muted)] mt-0.5">{description}</p>
    </div>
    <Toggle checked={checked} onChange={onChange} ariaLabel={label} />
  </div>
);

const SettingsViewBody: React.FC<SettingsViewProps> = ({
  data,
  themeVariant,
  onSelectTheme,
  enabledModules,
  onToggleModule,
  currencyCode,
  onChangeCurrency,
  displayName,
  onUpdateDisplayName,
  onOpenData,
  onExport,
  isSignedIn,
  userEmail,
  userId,
}) => {
  const [preferences, setPreferences] = useState<WorkspacePreferences>(() =>
    readPreferences(userId),
  );
  const [nameDraftState, setNameDraftState] = useState<{ base: string; value: string }>(() => ({
    base: displayName,
    value: displayName,
  }));
  const [saved, setSaved] = useState(false);

  const nameDraft = nameDraftState.base === displayName ? nameDraftState.value : displayName;
  const setNameDraft = (next: string) =>
    setNameDraftState({ base: displayName, value: next });

  useEffect(() => {
    const onExternalUpdate = () => {
      setPreferences(readPreferences(userId));
    };
    window.addEventListener(PREFERENCES_UPDATED_EVENT, onExternalUpdate);
    return () => window.removeEventListener(PREFERENCES_UPDATED_EVENT, onExternalUpdate);
  }, [userId]);

  useEffect(() => {
    applyPreferencesToDocument(preferences);
  }, [preferences]);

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

  const moduleRows: {
    id: OptionalModuleId;
    label: string;
    description: string;
    entity: EntityTone;
    icon: React.ComponentType<{ className?: string }>;
    records: number;
  }[] = [
    {
      id: 'academics',
      label: 'Academics',
      description: 'Courses, assignments, exams and GPA tracking.',
      entity: 'student',
      icon: GraduationCap,
      records:
        data.courses.length + data.tasks.filter((task) => task.domain === 'student').length,
    },
    {
      id: 'agency',
      label: 'Agency',
      description: 'Clients, pipeline and service delivery.',
      entity: 'agency',
      icon: Briefcase,
      records:
        data.clients.length + data.tasks.filter((task) => task.domain === 'agency').length,
    },
    {
      id: 'finance',
      label: 'Finance',
      description: 'Accounts, transactions and cashflow.',
      entity: 'finance',
      icon: Wallet,
      records: data.finance.length,
    },
  ];

  return (
    <div className="oryn-module oryn-module--settings oryn-doc-wide space-y-8 pb-12">
      <ViewHeader
        entity="vault"
        icon={<Settings className="h-5 w-5" strokeWidth={1.6} />}
        title="Settings"
        subtitle="Configure appearance, active workspace modules, currency, and privacy controls. Changes save automatically."
      />

      <section aria-label="Workspace data inventory">
        <HeroMetricsRow
          items={[
            { label: 'Tasks', value: data.tasks.length },
            { label: 'Habits', value: data.habits.length },
            { label: 'Projects & goals', value: data.projects.length },
            { label: 'Knowledge records', value: data.vault.length },
          ]}
        />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6 space-y-8 min-w-0">
          <section className="space-y-3" aria-labelledby="appearance-heading">
            <div>
              <h2
                id="appearance-heading"
                className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]"
              >
                Appearance
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                Choose a flat surface palette. Universal defaults to matte dark charcoal; Steel and Rose offer light and dark variants.
              </p>
            </div>
            <div className="border-t border-b border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
              {(
                [
                  {
                    id: 'universal',
                    title: 'Universal',
                    description: 'Obsidian matte canvas with electric cobalt accent.',
                    variants: ['universal'] as ThemeVariant[],
                  },
                  {
                    id: 'steel',
                    title: 'Steel',
                    description: 'Crisp off-white editorial light or graphite dark.',
                    variants: ['steel-light', 'steel-dark'] as ThemeVariant[],
                  },
                  {
                    id: 'rose',
                    title: 'Rose',
                    description: 'Warm paper light or deep plum dark.',
                    variants: ['rose-light', 'rose-dark'] as ThemeVariant[],
                  },
                ]
              ).map((family) => {
                const preview =
                  THEME_PRESETS.find(
                    (preset) => preset.id === themeVariant && family.variants.includes(preset.id),
                  ) ?? THEME_PRESETS.find((preset) => preset.id === family.variants[0])!;
                return (
                  <div
                    key={family.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="flex shrink-0 overflow-hidden rounded-md border border-[var(--border-default)]"
                        aria-hidden="true"
                      >
                        {[preview.swatches.canvas, preview.swatches.surface, preview.swatches.accent].map(
                          (color, i) => (
                            <span
                              key={i}
                              className="h-7 w-5 border-r last:border-r-0 border-[var(--border-subtle)]"
                              style={{ backgroundColor: color }}
                            />
                          ),
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-[13px] font-medium text-[var(--text-primary)]">
                          {family.title}
                        </h3>
                        <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                          {family.description}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-1.5 shrink-0 sm:w-44">
                      {family.variants.map((variant) => {
                        const option = THEME_PRESETS.find((preset) => preset.id === variant)!;
                        const active = themeVariant === variant;
                        return (
                          <button
                            key={variant}
                            type="button"
                            onClick={() => onSelectTheme(variant)}
                            aria-pressed={active}
                            className={`flex-1 inline-flex h-7 items-center justify-center gap-1 rounded-md border px-2.5 text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                              active
                                ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]'
                                : 'border-[var(--border-default)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <span>
                              {family.id === 'universal'
                                ? 'Use palette'
                                : option.polarity === 'light'
                                  ? 'Light'
                                  : 'Dark'}
                            </span>
                            {active && <Check className="h-3 w-3 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="space-y-3" aria-labelledby="modules-heading">
            <div>
              <h2
                id="modules-heading"
                className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]"
              >
                Modules
              </h2>
              <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                Control which specialist workspaces appear in navigation. Hiding a module never deletes its records or linked tasks.
              </p>
            </div>
            <div className="border-t border-b border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
              {moduleRows.map((module) => {
                const enabled = enabledModules.includes(module.id);
                const Icon = module.icon;
                return (
                  <div
                    key={module.id}
                    className="flex items-center justify-between gap-4 py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <IconTile
                        entity={module.entity}
                        icon={<Icon className="h-3.5 w-3.5" />}
                        size="sm"
                        muted={!enabled}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[13px] font-medium text-[var(--text-primary)]">
                            {module.label}
                          </span>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            <span className="font-mono tabular-nums">{module.records}</span> records
                          </span>
                        </div>
                        <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                          {module.description}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-faint)]">
                          {enabled ? 'Visible in navigation' : 'Hidden · data preserved'}
                        </p>
                      </div>
                    </div>
                    <Toggle
                      ariaLabel={'Show ' + module.label + ' module'}
                      checked={enabled}
                      onChange={() => onToggleModule(module.id)}
                    />
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <section className="lg:col-span-6 lg:border-l lg:border-[var(--border-subtle)] lg:pl-8 space-y-3 min-w-0" aria-labelledby="preferences-heading">
          <h2
            id="preferences-heading"
            className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]"
          >
            Workspace preferences
          </h2>
          <div className="border-t border-b border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-3">
              <label
                htmlFor="settings-display-name"
                className="text-[13px] font-medium text-[var(--text-primary)]"
              >
                Display name
              </label>
              <div className="flex items-center gap-2 sm:w-64">
                <input
                  id="settings-display-name"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  maxLength={80}
                  className="ui-input h-7 min-w-0 flex-1 px-2.5 text-[13px]"
                />
                <ActionButton variant="primary" size="sm" onClick={saveName}>
                  {saved ? 'Saved' : 'Save'}
                </ActionButton>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-3">
              <div className="min-w-0">
                <label
                  htmlFor="settings-currency"
                  className="block text-[13px] font-medium text-[var(--text-primary)]"
                >
                  Workspace currency
                </label>
                <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                  Uses embedded reference rates; original amounts are retained.
                </p>
              </div>
              <PillSelect
                id="settings-currency"
                aria-label="Workspace currency"
                value={currencyCode}
                onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
                containerClassName="sm:w-52 shrink-0"
                options={SUPPORTED_CURRENCIES.map((item) => ({
                  value: item.code,
                  label: `${item.code} · ${item.name}`,
                }))}
              />
            </div>

            <SettingRow
              label="Compact density"
              description="Reduce vertical spacing across supported views."
              checked={preferences.density === 'compact'}
              onChange={(v) => updatePreference('density', v ? 'compact' : 'comfortable')}
            />
            <SettingRow
              label="Larger text"
              description="Increase interface text size for readability."
              checked={preferences.textSize === 'large'}
              onChange={(v) => updatePreference('textSize', v ? 'large' : 'normal')}
            />
            <SettingRow
              label="Reduce motion"
              description="Limit non-essential interface animation."
              checked={preferences.reducedMotion}
              onChange={(v) => updatePreference('reducedMotion', v)}
            />
            <SettingRow
              label="Shortcut hints"
              description="Show keyboard shortcut badges across navigation and buttons."
              checked={preferences.showShortcutHints}
              onChange={(v) => updatePreference('showShortcutHints', v)}
            />
          </div>
        </section>
      </div>

      <details className="group border-t border-b border-[var(--border-subtle)]">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 py-3 text-[13px] font-semibold text-[var(--text-primary)] marker:hidden">
          <span>Advanced settings</span>
          <ChevronDown
            className="h-3.5 w-3.5 text-[var(--text-muted)] transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="space-y-6 border-t border-[var(--border-subtle)] py-5">
          <div className="space-y-2">
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Data &amp; privacy
            </h3>
            <p className="text-[12px] text-[var(--text-muted)]">
              Export a portable workspace backup or manage import and reset tools.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <ActionButton variant="secondary" size="sm" onClick={onExport}>
                Export workspace JSON
              </ActionButton>
              <ActionButton variant="secondary" size="sm" onClick={onOpenData}>
                Open data manager
              </ActionButton>
            </div>
          </div>

          <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-5">
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Account &amp; security
            </h3>
            <p className="text-[13px] font-medium text-[var(--text-primary)]">
              {isSignedIn ? 'Signed in' : 'Using local workspace'}
            </p>
            <p className="text-[12px] text-[var(--text-muted)] break-all">
              {userEmail ?? 'No authenticated account'}
            </p>
            <p className="text-[12px] text-[var(--text-muted)]">
              Authentication is handled by the configured Firebase provider. Password, MFA and session controls are managed by the identity provider.
            </p>
          </div>

          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-5">
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Assistant &amp; integrations
            </h3>
            <p className="text-[12px] text-[var(--text-secondary)]">
              ORYN Assistant runs with full workspace read and write access enabled by default so it can inspect all modules and execute multi-step commands without friction.
            </p>
            <div className="divide-y divide-[var(--border-subtle)]">
              <SettingRow
                label="Allow workspace context"
                description="Enabled by default. Shares your complete workspace records, active view, currency, and module settings so the assistant can inspect and act across every module."
                checked={preferences.shareWorkspaceContext}
                onChange={(v) => updatePreference('shareWorkspaceContext', v)}
              />
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3">
                <div>
                  <span className="block text-[13px] font-medium text-[var(--text-primary)]">
                    Assistant response style
                  </span>
                  <span className="block text-[12px] text-[var(--text-muted)] mt-0.5">
                    Choose concise execution summaries, analytical audits, or tactical prioritization.
                  </span>
                </div>
                <PillSelect
                  aria-label="Assistant response style"
                  value={preferences.aiResponseStyle}
                  onChange={(e) =>
                    updatePreference('aiResponseStyle', e.target.value as AiResponseStyle)
                  }
                  containerClassName="sm:w-44 shrink-0"
                  options={[
                    { value: 'audit', label: 'Analytical audit' },
                    { value: 'concise', label: 'Concise' },
                    { value: 'tactical', label: 'Tactical action' },
                  ]}
                />
              </div>
            </div>
            <p className="text-[12px] text-[var(--text-muted)] pt-1">
              Provider credentials remain strictly server-side. Toggle context sharing off above at any time to switch to isolated chat without workspace records.
            </p>
          </div>
        </div>
      </details>
    </div>
  );
};

export const SettingsView: React.FC<SettingsViewProps> = (props) => (
  <SettingsViewBody key={props.userId ?? 'local'} {...props} />
);
