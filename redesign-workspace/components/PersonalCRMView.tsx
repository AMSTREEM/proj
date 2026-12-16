import React, { useMemo, useState } from 'react';
import { CalendarPlus, Mail, Phone, Plus, Search, Users, X } from 'lucide-react';
import { TaskItem, VaultEntry } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import {
  ActionButton,
  Avatar,
  DatePill,
  EmptyState,
  HeroMetricsRow,
  ViewHeader,
} from './DesignSystem';
import { RelationshipPulseStrip } from './VisualCharts';

interface PersonalCRMViewProps {
  contacts: VaultEntry[];
  onAddContact: (entry: VaultEntry) => void;
  onUpdateContact: (id: string, patch: Partial<VaultEntry>) => void;
  onDeleteContact: (id: string) => void;
  onAddTask: (task: TaskItem) => void;
}

export const PersonalCRMView: React.FC<PersonalCRMViewProps> = ({
  contacts,
  onAddContact,
  onUpdateContact,
  onDeleteContact,
  onAddTask,
}) => {
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [organization, setOrganization] = useState('');
  const [role, setRole] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [context, setContext] = useState('');
  const [tags, setTags] = useState('');
  const [lastContacted, setLastContacted] = useState('');
  const [followUp, setFollowUp] = useState('');
  const today = toLocalIsoDate();
  const selected = contacts.find((contact) => contact.id === selectedId) ?? null;
  const visible = useMemo(
    () =>
      contacts
        .filter((contact) =>
          [
            contact.title,
            contact.contactOrganization,
            contact.contactRole,
            contact.body,
            ...(contact.contactTags ?? []),
          ]
            .join(' ')
            .toLowerCase()
            .includes(search.toLowerCase()),
        )
        .sort((a, b) =>
          (a.contactFollowUpDate || '9999').localeCompare(b.contactFollowUpDate || '9999'),
        ),
    [contacts, search],
  );
  const due = contacts.filter(
    (contact) => contact.contactFollowUpDate && contact.contactFollowUpDate <= today,
  ).length;
  const upcoming = contacts.filter(
    (contact) => contact.contactFollowUpDate && contact.contactFollowUpDate > today,
  ).length;

  const resetForm = () => {
    setName('');
    setOrganization('');
    setRole('');
    setEmail('');
    setPhone('');
    setContext('');
    setTags('');
    setLastContacted('');
    setFollowUp('');
    setShowForm(false);
  };

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    onAddContact({
      id: makeSafeId('contact'),
      kind: 'contact',
      title: cleanName,
      body: context.trim(),
      topic: 'Personal CRM',
      areaId: 'relationships',
      favorite: false,
      status: 'active',
      createdDate: today,
      contactOrganization: organization.trim(),
      contactRole: role.trim(),
      contactEmail: email.trim(),
      contactPhone: phone.trim(),
      contactLastContacted: lastContacted,
      contactFollowUpDate: followUp,
      contactTags: tags
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean),
    });
    resetForm();
  };

  const createFollowUp = (contact: VaultEntry) => {
    const dueDate = contact.contactFollowUpDate || today;
    onAddTask({
      id: makeSafeId('task'),
      title: `Follow up with ${contact.title}`,
      domain: 'life',
      status: 'todo',
      priority: 'normal',
      dueDate,
      areaId: 'relationships',
      isExam: false,
    });
    onUpdateContact(contact.id, { contactFollowUpDate: '' });
  };

  return (
    <div className="oryn-module oryn-module--contacts oryn-doc-wide space-y-8 pb-12">
      <ViewHeader
        entity="life"
        icon={<Users className="h-5 w-5" strokeWidth={1.6} />}
        title="Personal CRM"
        subtitle="Keep the context that helps you show up for people. Follow-ups are explicit; no interaction history is invented."
        rightSlot={
          <ActionButton
            variant="primary"
            aria-expanded={showForm}
            onClick={() => setShowForm((value) => !value)}
          >
            <Plus className="h-3.5 w-3.5" /> Add person
          </ActionButton>
        }
      />

      <HeroMetricsRow
        items={[
          { label: 'People tracked', value: contacts.length },
          {
            label: 'Follow-ups due',
            value: due,
            deltaTone: due > 0 ? 'negative' : 'neutral',
          },
          { label: 'Upcoming', value: upcoming },
          {
            label: 'With contact details',
            value: contacts.filter((c) => c.contactEmail || c.contactPhone).length,
          },
        ]}
      />

      <RelationshipPulseStrip
        contacts={contacts}
        selectedId={selectedId}
        onSelectContact={setSelectedId}
      />

      {showForm && (
        <section className="border-b border-[var(--border-subtle)] pb-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              New relationship record
            </h2>
            <button
              type="button"
              onClick={resetForm}
              aria-label="Close form"
              className="p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <form onSubmit={save} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-[12px] text-[var(--text-secondary)]">
              Name *
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="ui-input mt-1 w-full px-2.5 py-1.5 text-[13px]"
                placeholder="Full name"
              />
            </label>
            <label className="text-[12px] text-[var(--text-secondary)]">
              Organization
              <input
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                className="ui-input mt-1 w-full px-2.5 py-1.5 text-[13px]"
                placeholder="Company, school, community..."
              />
            </label>
            <label className="text-[12px] text-[var(--text-secondary)]">
              Role / relationship
              <input
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="ui-input mt-1 w-full px-2.5 py-1.5 text-[13px]"
                placeholder="Friend, mentor, colleague..."
              />
            </label>
            <label className="text-[12px] text-[var(--text-secondary)]">
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="ui-input mt-1 w-full px-2.5 py-1.5 text-[13px]"
              />
            </label>
            <label className="text-[12px] text-[var(--text-secondary)]">
              Phone
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="ui-input mt-1 w-full px-2.5 py-1.5 text-[13px]"
              />
            </label>
            <div className="flex flex-col gap-1 text-[12px] text-[var(--text-secondary)]">
              <span>Last interaction</span>
              <div>
                <DatePill
                  value={lastContacted}
                  onChange={setLastContacted}
                  ariaLabel="Last interaction"
                  placeholder="Not recorded"
                  allowClear
                />
              </div>
            </div>
            <div className="flex flex-col gap-1 text-[12px] text-[var(--text-secondary)]">
              <span>Follow-up date</span>
              <div>
                <DatePill
                  value={followUp}
                  onChange={setFollowUp}
                  ariaLabel="Follow-up date"
                  placeholder="Not scheduled"
                  allowClear
                />
              </div>
            </div>
            <label className="text-[12px] text-[var(--text-secondary)]">
              Tags (comma separated)
              <input
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                className="ui-input mt-1 w-full px-2.5 py-1.5 text-[13px]"
                placeholder="Mentor, university, family..."
              />
            </label>
            <label className="text-[12px] text-[var(--text-secondary)] sm:col-span-2">
              Relationship context
              <textarea
                value={context}
                onChange={(e) => setContext(e.target.value)}
                rows={3}
                className="ui-input mt-1 w-full px-2.5 py-1.5 text-[13px]"
                placeholder="How you know them, shared context, what matters to remember..."
              />
            </label>
            <div className="sm:col-span-2 flex justify-end">
              <ActionButton type="submit" variant="primary">
                Save person
              </ActionButton>
            </div>
          </form>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              People directory
            </h2>
            <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
              Sorted by the next recorded follow-up.
            </p>
          </div>
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="search"
              aria-label="Search personal contacts"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ui-input h-7 w-full pl-8 pr-2.5 text-[12px]"
              placeholder="Search people, roles, tags..."
            />
          </div>
        </div>

        {contacts.length === 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-subtle)]">
            <div className="lg:col-span-5 p-6 flex flex-col justify-between gap-4">
              <EmptyState
                artwork="contacts"
                title="Start with one meaningful connection"
                description="Add a person and preserve the shared context, contact details, and explicit follow-up reminders you would otherwise have to remember."
                className="border-t-0 py-2"
              />
              <div className="border-t border-[var(--border-subtle)] pt-3 text-[11px] text-[var(--text-muted)] space-y-1">
                <p className="font-medium uppercase tracking-[0.08em] text-[10px] text-[var(--text-faint)]">
                  Explicit records only
                </p>
                <p>Follow-up tasks and interaction dates update strictly when you trigger them.</p>
              </div>
            </div>
            <form onSubmit={save} className="lg:col-span-7 p-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
                  Quick add first contact
                </h3>
                <span className="text-[11px] font-mono text-[var(--text-faint)]">Required: Name</span>
              </div>
              <label className="text-[12px] text-[var(--text-secondary)]">
                Name *
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="ui-input mt-1 h-8 w-full px-2.5 text-[13px]"
                  placeholder="Full name"
                />
              </label>
              <label className="text-[12px] text-[var(--text-secondary)]">
                Organization
                <input
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  className="ui-input mt-1 h-8 w-full px-2.5 text-[13px]"
                  placeholder="Company, school, community..."
                />
              </label>
              <label className="text-[12px] text-[var(--text-secondary)]">
                Role / relationship
                <input
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="ui-input mt-1 h-8 w-full px-2.5 text-[13px]"
                  placeholder="Friend, mentor, colleague..."
                />
              </label>
              <div className="flex flex-col gap-1 text-[12px] text-[var(--text-secondary)]">
                <span>Follow-up date</span>
                <DatePill
                  value={followUp}
                  onChange={setFollowUp}
                  ariaLabel="Quick-add follow-up date"
                  placeholder="Optional"
                  allowClear
                />
              </div>
              <label className="text-[12px] text-[var(--text-secondary)] sm:col-span-2">
                Relationship context
                <textarea
                  value={context}
                  onChange={(e) => setContext(e.target.value)}
                  rows={2}
                  className="ui-input mt-1 w-full px-2.5 py-1.5 text-[13px]"
                  placeholder="How you met, shared interests, or what matters to remember..."
                />
              </label>
              <div className="sm:col-span-2 flex justify-end pt-1">
                <ActionButton type="submit" variant="primary" size="sm">
                  <Plus className="h-3.5 w-3.5" /> Add first person
                </ActionButton>
              </div>
            </form>
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            artwork="contacts"
            title="No matching people"
            description="Try another name, organization or tag."
            action={
              <ActionButton size="xs" variant="secondary" onClick={() => setSearch('')}>
                Clear search
              </ActionButton>
            }
          />
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.25fr)_minmax(280px,0.75fr)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y xl:divide-y-0 xl:divide-x divide-[var(--border-subtle)]">
            <div className="divide-y divide-[var(--border-subtle)]">
              {visible.map((contact) => {
                const isDue = Boolean(
                  contact.contactFollowUpDate && contact.contactFollowUpDate <= today,
                );
                const isSelected = selectedId === contact.id;
                return (
                  <div
                    key={contact.id}
                    onClick={() => setSelectedId(contact.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedId(contact.id);
                      }
                    }}
                    className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-[var(--bg-active)]' : 'hover:bg-[var(--bg-hover)]/45'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Avatar name={contact.title} size="sm" className="mt-0.5" />
                      <div className="min-w-0">
                        <p className="font-medium text-[13px] truncate text-[var(--text-primary)]">
                          {contact.title}
                        </p>
                        <p className="text-[12px] text-[var(--text-muted)] mt-0.5 truncate">
                          {[contact.contactRole, contact.contactOrganization]
                            .filter(Boolean)
                            .join(' · ') || 'Relationship details not yet added'}
                        </p>
                        {(contact.contactTags ?? []).length > 0 && (
                          <p className="mt-1 truncate text-[11px] text-[var(--text-faint)]">
                            {(contact.contactTags ?? []).slice(0, 4).join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center justify-end gap-3">
                      <span className="w-20 text-right font-mono text-[11px] tabular-nums">
                        {contact.contactFollowUpDate ? (
                          isDue ? (
                            <span className="font-medium text-[var(--semantic-warning)]">Due</span>
                          ) : (
                            <span className="text-[var(--text-muted)]">
                              {contact.contactFollowUpDate}
                            </span>
                          )
                        ) : (
                          <span className="text-[var(--text-faint)]">—</span>
                        )}
                      </span>
                      <div
                        className="w-[118px] flex justify-end"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {contact.contactFollowUpDate ? (
                          <ActionButton
                            size="xs"
                            variant="secondary"
                            onClick={() => createFollowUp(contact)}
                            className="w-full justify-center"
                          >
                            <CalendarPlus className="h-3 w-3" /> Create task
                          </ActionButton>
                        ) : (
                          <ActionButton
                            size="xs"
                            variant="ghost"
                            onClick={() =>
                              onUpdateContact(contact.id, { contactLastContacted: today })
                            }
                            className="w-full justify-center border border-[var(--border-subtle)]"
                          >
                            Log today
                          </ActionButton>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-5 min-h-64">
              {selected ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={selected.title} size="md" />
                      <div className="min-w-0">
                        <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-[var(--text-primary)] truncate">
                          {selected.title}
                        </h3>
                        <p className="text-[12px] text-[var(--text-muted)] mt-0.5">
                          {[selected.contactRole, selected.contactOrganization]
                            .filter(Boolean)
                            .join(' · ') || 'No role recorded'}
                        </p>
                      </div>
                    </div>
                    <ActionButton
                      variant="ghost"
                      size="xs"
                      onClick={() => {
                        onDeleteContact(selected.id);
                        setSelectedId(null);
                      }}
                      className="text-[var(--semantic-danger)] hover:text-[var(--semantic-danger)]"
                    >
                      Delete
                    </ActionButton>
                  </div>
                  {selected.body && (
                    <p className="text-[13px] leading-relaxed mt-4 whitespace-pre-wrap text-[var(--text-secondary)]">
                      {selected.body}
                    </p>
                  )}
                  <div className="space-y-2 mt-4 pt-4 border-t border-[var(--border-subtle)] text-[12px]">
                    {selected.contactEmail && (
                      <p className="flex items-center gap-2 text-[var(--text-primary)]">
                        <Mail className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
                        <span className="break-all">{selected.contactEmail}</span>
                      </p>
                    )}
                    {selected.contactPhone && (
                      <p className="flex items-center gap-2 font-mono tabular-nums text-[var(--text-primary)]">
                        <Phone className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0" />
                        <span>{selected.contactPhone}</span>
                      </p>
                    )}
                    <p className="text-[var(--text-muted)]">
                      Last interaction:{' '}
                      {selected.contactLastContacted ? (
                        <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                          {selected.contactLastContacted}
                        </span>
                      ) : (
                        <span className="text-[var(--text-secondary)]">Not recorded</span>
                      )}
                    </p>
                    <p className="text-[var(--text-muted)]">
                      Follow-up:{' '}
                      {selected.contactFollowUpDate ? (
                        <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                          {selected.contactFollowUpDate}
                        </span>
                      ) : (
                        <span className="text-[var(--text-secondary)]">Not scheduled</span>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-5">
                    {selected.contactFollowUpDate && (
                      <ActionButton variant="primary" onClick={() => createFollowUp(selected)}>
                        <CalendarPlus className="h-3.5 w-3.5" /> Create follow-up task
                      </ActionButton>
                    )}
                    <ActionButton
                      variant="secondary"
                      onClick={() =>
                        onUpdateContact(selected.id, { contactLastContacted: today })
                      }
                    >
                      Log interaction today
                    </ActionButton>
                  </div>
                  <p className="text-[11px] text-[var(--text-faint)] mt-3">
                    Interaction dates change only when you explicitly log them.
                  </p>
                </>
              ) : (
                <div className="h-full min-h-56 flex flex-col items-center justify-center text-center text-[var(--text-muted)]">
                  <Users className="h-5 w-5 mb-2 opacity-60" strokeWidth={1.5} />
                  <p className="text-[13px]">Select a person to view their context.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
