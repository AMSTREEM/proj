import React, { useMemo, useState } from 'react';
import { CalendarPlus, Mail, Phone, Plus, Search, Users, X } from 'lucide-react';
import { TaskItem, VaultEntry } from '../types/os';
import { makeSafeId, toLocalIsoDate } from '../utils/osLogic';
import { ActionButton, EmptyState, SectionHeader, Surface } from './DesignSystem';

interface PersonalCRMViewProps {
  contacts: VaultEntry[];
  onAddContact: (entry: VaultEntry) => void;
  onUpdateContact: (id: string, patch: Partial<VaultEntry>) => void;
  onDeleteContact: (id: string) => void;
  onAddTask: (task: TaskItem) => void;
}

export const PersonalCRMView: React.FC<PersonalCRMViewProps> = ({
  contacts, onAddContact, onUpdateContact, onDeleteContact, onAddTask,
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
  const visible = useMemo(() => contacts.filter((contact) =>
    [contact.title, contact.contactOrganization, contact.contactRole, contact.body, ...(contact.contactTags ?? [])]
      .join(' ').toLowerCase().includes(search.toLowerCase())
  ).sort((a, b) => (a.contactFollowUpDate || '9999').localeCompare(b.contactFollowUpDate || '9999')), [contacts, search]);
  const due = contacts.filter((contact) => contact.contactFollowUpDate && contact.contactFollowUpDate <= today).length;
  const upcoming = contacts.filter((contact) => contact.contactFollowUpDate && contact.contactFollowUpDate > today).length;

  const resetForm = () => {
    setName(''); setOrganization(''); setRole(''); setEmail(''); setPhone('');
    setContext(''); setTags(''); setLastContacted(''); setFollowUp('');
    setShowForm(false);
  };
  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    onAddContact({
      id: makeSafeId('contact'), kind: 'contact', title: cleanName, body: context.trim(),
      topic: 'Personal CRM', areaId: 'relationships', favorite: false, status: 'active',
      createdDate: today, contactOrganization: organization.trim(), contactRole: role.trim(),
      contactEmail: email.trim(), contactPhone: phone.trim(), contactLastContacted: lastContacted,
      contactFollowUpDate: followUp, contactTags: tags.split(',').map((tag) => tag.trim()).filter(Boolean),
    });
    resetForm();
  };
  const createFollowUp = (contact: VaultEntry) => {
    const dueDate = contact.contactFollowUpDate || today;
    onAddTask({
      id: makeSafeId('task'), title: `Follow up with ${contact.title}`, domain: 'life',
      status: 'todo', priority: 'normal', dueDate, areaId: 'relationships', isExam: false,
    });
    onUpdateContact(contact.id, { contactFollowUpDate: '' });
  };

  return (
    <div className="oryn-module oryn-module--contacts space-y-5">
      <SectionHeader
        title="Personal CRM"
        subtitle="RELATIONSHIPS / DIRECTORY · Keep the context that helps you show up for people. Follow-ups are explicit; no interaction history is invented."
        rightSlot={<ActionButton variant="primary" aria-expanded={showForm} onClick={() => setShowForm((value) => !value)}><Plus className="h-3.5 w-3.5" /> Add person</ActionButton>}
      />
      <div className="grid grid-cols-2 sm:grid-cols-4 border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-x divide-y sm:divide-y-0 divide-[var(--border-subtle)]">
        <div className="p-3"><p className="ui-section-label">People tracked</p><p className="mt-1.5 font-mono text-2xl">{contacts.length}</p></div>
        <div className="p-3"><p className="ui-section-label">Follow-ups due</p><p className="mt-1.5 font-mono text-2xl text-[var(--semantic-warning)]">{due}</p></div>
        <div className="p-3"><p className="ui-section-label">Upcoming</p><p className="mt-1.5 font-mono text-2xl">{upcoming}</p></div>
        <div className="p-3"><p className="ui-section-label">With contact details</p><p className="mt-1.5 font-mono text-2xl">{contacts.filter((c) => c.contactEmail || c.contactPhone).length}</p></div>
      </div>

      {showForm && <Surface className="p-4">
        <div className="flex items-center justify-between mb-3"><h3 className="font-semibold text-lg font-normal">New relationship record</h3><button type="button" onClick={resetForm} aria-label="Close form"><X className="h-4 w-4" /></button></div>
        <form onSubmit={save} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-xs text-[var(--text-secondary)]">Name *<input required value={name} onChange={(e) => setName(e.target.value)} className="ui-input mt-1 w-full px-3 py-2" placeholder="Full name" /></label>
          <label className="text-xs text-[var(--text-secondary)]">Organization<input value={organization} onChange={(e) => setOrganization(e.target.value)} className="ui-input mt-1 w-full px-3 py-2" placeholder="Company, school, community..." /></label>
          <label className="text-xs text-[var(--text-secondary)]">Role / relationship<input value={role} onChange={(e) => setRole(e.target.value)} className="ui-input mt-1 w-full px-3 py-2" placeholder="Friend, mentor, colleague..." /></label>
          <label className="text-xs text-[var(--text-secondary)]">Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="ui-input mt-1 w-full px-3 py-2" /></label>
          <label className="text-xs text-[var(--text-secondary)]">Phone<input value={phone} onChange={(e) => setPhone(e.target.value)} className="ui-input mt-1 w-full px-3 py-2" /></label>
          <label className="text-xs text-[var(--text-secondary)]">Last interaction<input type="date" value={lastContacted} onChange={(e) => setLastContacted(e.target.value)} className="ui-input mt-1 w-full px-3 py-2 font-mono" /></label>
          <label className="text-xs text-[var(--text-secondary)]">Follow-up date<input type="date" value={followUp} onChange={(e) => setFollowUp(e.target.value)} className="ui-input mt-1 w-full px-3 py-2 font-mono" /></label>
          <label className="text-xs text-[var(--text-secondary)]">Tags (comma separated)<input value={tags} onChange={(e) => setTags(e.target.value)} className="ui-input mt-1 w-full px-3 py-2" placeholder="Mentor, university, family..." /></label>
          <label className="text-xs text-[var(--text-secondary)] sm:col-span-2">Relationship context<textarea value={context} onChange={(e) => setContext(e.target.value)} rows={3} className="ui-input mt-1 w-full px-3 py-2" placeholder="How you know them, shared context, what matters to remember..." /></label>
          <div className="sm:col-span-2 flex justify-end"><ActionButton type="submit" variant="primary">Save person</ActionButton></div>
        </form>
      </Surface>}

      <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-between">
        <div><h3 className="font-semibold text-lg font-normal">People directory</h3><p className="text-xs text-[var(--text-muted)] mt-0.5">Sorted by the next recorded follow-up.</p></div>
        <div className="relative w-full sm:max-w-xs"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" /><input type="search" aria-label="Search personal contacts" value={search} onChange={(e) => setSearch(e.target.value)} className="ui-input w-full pl-9 pr-3 py-2 text-xs" placeholder="Search people, roles, tags..." /></div>
      </div>

      {visible.length === 0 ? <EmptyState title={contacts.length ? 'No matching people' : 'Start with one meaningful connection'} description={contacts.length ? 'Try another name, organization or tag.' : 'Add a person and preserve the context you would otherwise have to remember.'} /> :
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.2fr)_minmax(280px,0.8fr)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y xl:divide-y-0 xl:divide-x divide-[var(--border-subtle)]">
          <div className="divide-y divide-[var(--border-subtle)]">{visible.map((contact) => {
            const isDue = Boolean(contact.contactFollowUpDate && contact.contactFollowUpDate <= today);
            return <button key={contact.id} onClick={() => setSelectedId(contact.id)} className={`w-full text-left p-3.5 transition-colors ${selectedId === contact.id ? 'bg-[var(--bg-elevated)] border-l-2 border-l-[var(--text-primary)]' : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)]'}`}>
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-medium text-sm truncate text-[var(--text-primary)]">{contact.title}</p><p className="text-xs text-[var(--text-muted)] mt-0.5">{[contact.contactRole, contact.contactOrganization].filter(Boolean).join(' · ') || 'Relationship details not yet added'}</p></div><span className={`shrink-0 text-[11px] font-mono ${isDue ? 'text-[var(--semantic-warning)]' : 'text-[var(--text-muted)]'}`}>{contact.contactFollowUpDate ? (isDue ? 'DUE' : contact.contactFollowUpDate) : 'NO FOLLOW-UP'}</span></div>
              <div className="flex flex-wrap gap-1 mt-2">{(contact.contactTags ?? []).slice(0,4).map((tag) => <span key={tag} className="px-1.5 py-0.5 border border-[var(--border-subtle)] bg-[var(--bg-sunken)] font-mono text-[11px] text-[var(--text-muted)]">{tag}</span>)}</div>
            </button>;
          })}</div>
          <div className="p-4 min-h-64">
            {selected ? <>
              <div className="flex items-start justify-between gap-2"><div><p className="ui-section-label">RELATIONSHIP PROFILE</p><h3 className="font-semibold text-xl font-normal mt-1">{selected.title}</h3><p className="text-xs text-[var(--text-muted)] mt-1">{[selected.contactRole, selected.contactOrganization].filter(Boolean).join(' · ')}</p></div><button onClick={() => { onDeleteContact(selected.id); setSelectedId(null); }} className="font-mono text-xs text-[var(--semantic-danger)] hover:underline">Delete</button></div>
              {selected.body && <p className="text-xs leading-relaxed mt-4 whitespace-pre-wrap text-[var(--text-secondary)]">{selected.body}</p>}
              <div className="space-y-2 mt-4 text-xs">
                {selected.contactEmail && <p className="flex items-center gap-2 font-mono"><Mail className="h-3.5 w-3.5 text-[var(--text-muted)]" />{selected.contactEmail}</p>}
                {selected.contactPhone && <p className="flex items-center gap-2 font-mono"><Phone className="h-3.5 w-3.5 text-[var(--text-muted)]" />{selected.contactPhone}</p>}
                <p className="text-[var(--text-muted)]">Last interaction: <span className="font-mono text-[var(--text-secondary)]">{selected.contactLastContacted || 'Not recorded'}</span></p>
                <p className="text-[var(--text-muted)]">Follow-up: <span className="font-mono text-[var(--text-secondary)]">{selected.contactFollowUpDate || 'Not scheduled'}</span></p>
              </div>
              <div className="flex flex-wrap gap-2 mt-5">
                {selected.contactFollowUpDate && <ActionButton variant="primary" onClick={() => createFollowUp(selected)}><CalendarPlus className="h-3.5 w-3.5" /> Create follow-up task</ActionButton>}
                <ActionButton variant="secondary" onClick={() => onUpdateContact(selected.id, { contactLastContacted: today })}>Log interaction today</ActionButton>
              </div>
              <p className="text-[11px] text-[var(--text-muted)] mt-3">Interaction dates change only when you explicitly log them.</p>
            </> : <div className="h-full min-h-56 flex flex-col items-center justify-center text-center text-[var(--text-muted)]"><Users className="h-6 w-6 mb-2 opacity-60" /><p className="text-sm">Select a person to view their context.</p></div>}
          </div>
        </div>}
    </div>
  );
};
