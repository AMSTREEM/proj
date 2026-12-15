'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import type {
  AgencyClient,
  CurrencyCode,
  FinanceEntry,
  HabitItem,
  ProjectOrGoal,
  TaskItem,
  VaultEntry,
  WorkspaceData,
} from '@/lib/oryn/types'
import { convertCurrencyAmount, createBlankWorkspaceData, toLocalIsoDate } from '@/lib/oryn/os-logic'
import {
  deleteSubDocRemote,
  formatSyncErrorMessage,
  loadOrInitializeUserWorkspace,
  readCachedWorkspace,
  syncCurrencyChangeRemote,
  syncProfilePatch,
  upsertClientRemote,
  upsertFinanceRemote,
  upsertHabitRemote,
  upsertProjectRemote,
  upsertTaskRemote,
  upsertVaultRemote,
  writeCachedWorkspace,
} from '@/lib/oryn/firestore-sync'
import { useAuth } from './auth-provider'

type Status = 'loading' | 'ready' | 'saving' | 'error'

type Collection = 'tasks' | 'habits' | 'projects' | 'clients' | 'finance' | 'vault'

interface WorkspaceContextValue {
  data: WorkspaceData
  status: Status
  today: string
  addTask: (input: Omit<TaskItem, 'id'>) => Promise<TaskItem>
  updateTask: (task: TaskItem) => Promise<void>
  removeTask: (id: string) => Promise<void>
  addHabit: (input: Omit<HabitItem, 'id' | 'completedDates'>) => Promise<void>
  toggleHabit: (habit: HabitItem, iso?: string) => Promise<void>
  removeHabit: (id: string) => Promise<void>
  addProject: (input: Omit<ProjectOrGoal, 'id'>) => Promise<void>
  updateProject: (project: ProjectOrGoal) => Promise<void>
  removeProject: (id: string) => Promise<void>
  addClient: (input: Omit<AgencyClient, 'id'>) => Promise<void>
  updateClient: (client: AgencyClient) => Promise<void>
  removeClient: (id: string) => Promise<void>
  addFinance: (input: Omit<FinanceEntry, 'id'>) => Promise<void>
  removeFinance: (id: string) => Promise<void>
  addVault: (input: Omit<VaultEntry, 'id' | 'createdDate'>) => Promise<void>
  updateVault: (entry: VaultEntry) => Promise<void>
  removeVault: (id: string) => Promise<void>
  updateDisplayName: (name: string) => Promise<void>
  updateCurrency: (currencyCode: CurrencyCode) => Promise<void>
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null)

function newId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const uid = user?.uid ?? null
  const [data, setData] = useState<WorkspaceData>(() => createBlankWorkspaceData())
  const [status, setStatus] = useState<Status>('loading')
  const dataRef = useRef(data)
  useEffect(() => {
    dataRef.current = data
  }, [data])
  const today = toLocalIsoDate()

  useEffect(() => {
    if (!user) return
    let cancelled = false
    const cached = readCachedWorkspace(user.uid)
    if (cached) {
      queueMicrotask(() => {
        if (cancelled) return
        setData(cached.data)
        setStatus('ready')
      })
    }
    const fallback = createBlankWorkspaceData({ displayName: user.displayName ?? user.email?.split('@')[0] })
    loadOrInitializeUserWorkspace(user, cached?.data ?? fallback)
      .then((loaded) => {
        if (cancelled) return
        setData(loaded)
        writeCachedWorkspace(user.uid, loaded)
        setStatus('ready')
      })
      .catch((error) => {
        if (cancelled) return
        setStatus(cached ? 'ready' : 'error')
        toast.error(formatSyncErrorMessage(error, 'Could not load your workspace'))
      })
    return () => {
      cancelled = true
    }
  }, [user])

  const commit = useCallback(
    async (next: WorkspaceData, remote: () => Promise<void>, errorLabel: string) => {
      const previous = dataRef.current
      setData(next)
      dataRef.current = next
      if (!uid) return
      setStatus('saving')
      try {
        await remote()
        writeCachedWorkspace(uid, dataRef.current)
        setStatus('ready')
      } catch (error) {
        setData(previous)
        dataRef.current = previous
        setStatus('ready')
        toast.error(formatSyncErrorMessage(error, errorLabel))
        throw error
      }
    },
    [uid],
  )

  const upsertIn = useCallback(
    <T extends { id: string }>(key: Collection, item: T) => {
      const list = dataRef.current[key] as unknown as T[]
      const exists = list.some((x) => x.id === item.id)
      const nextList = exists ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list]
      return { ...dataRef.current, [key]: nextList } as WorkspaceData
    },
    [],
  )

  const removeFrom = useCallback(
    (key: Collection, id: string) =>
      ({ ...dataRef.current, [key]: (dataRef.current[key] as { id: string }[]).filter((x) => x.id !== id) }) as WorkspaceData,
    [],
  )

  const remove = useCallback(
    (key: Collection, id: string) =>
      commit(removeFrom(key, id), () => deleteSubDocRemote(uid!, key, id), 'Could not delete item'),
    [commit, removeFrom, uid],
  )

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      data,
      status,
      today,
      addTask: async (input) => {
        const task: TaskItem = { ...input, id: newId('task') }
        await commit(upsertIn('tasks', task), () => upsertTaskRemote(uid!, task, true), 'Could not save task')
        return task
      },
      updateTask: (task) => commit(upsertIn('tasks', task), () => upsertTaskRemote(uid!, task, false), 'Could not update task'),
      removeTask: (id) => remove('tasks', id),
      addHabit: async (input) => {
        const habit: HabitItem = { ...input, id: newId('habit'), completedDates: [], trackingStartDate: today }
        await commit(upsertIn('habits', habit), () => upsertHabitRemote(uid!, habit, true), 'Could not save habit')
      },
      toggleHabit: (habit, iso = today) => {
        const done = habit.completedDates.includes(iso)
        const next: HabitItem = {
          ...habit,
          completedDates: done ? habit.completedDates.filter((d) => d !== iso) : [...habit.completedDates, iso],
          missedDates: (habit.missedDates ?? []).filter((d) => d !== iso),
        }
        return commit(upsertIn('habits', next), () => upsertHabitRemote(uid!, next, false), 'Could not update habit')
      },
      removeHabit: (id) => remove('habits', id),
      addProject: async (input) => {
        const project: ProjectOrGoal = { ...input, id: newId('proj') }
        await commit(upsertIn('projects', project), () => upsertProjectRemote(uid!, project, true), 'Could not save project')
      },
      updateProject: (project) =>
        commit(upsertIn('projects', project), () => upsertProjectRemote(uid!, project, false), 'Could not update project'),
      removeProject: (id) => remove('projects', id),
      addClient: async (input) => {
        const client: AgencyClient = { ...input, id: newId('client') }
        await commit(upsertIn('clients', client), () => upsertClientRemote(uid!, client, true), 'Could not save client')
      },
      updateClient: (client) =>
        commit(upsertIn('clients', client), () => upsertClientRemote(uid!, client, false), 'Could not update client'),
      removeClient: (id) => remove('clients', id),
      addFinance: async (input) => {
        const entry: FinanceEntry = { ...input, id: newId('fin') }
        await commit(upsertIn('finance', entry), () => upsertFinanceRemote(uid!, entry, true), 'Could not save entry')
      },
      removeFinance: (id) => remove('finance', id),
      addVault: async (input) => {
        const entry: VaultEntry = { ...input, id: newId('vault'), createdDate: today }
        await commit(upsertIn('vault', entry), () => upsertVaultRemote(uid!, entry, true), 'Could not save note')
      },
      updateVault: (entry) => commit(upsertIn('vault', entry), () => upsertVaultRemote(uid!, entry, false), 'Could not update note'),
      removeVault: (id) => remove('vault', id),
      updateDisplayName: (name) =>
        commit({ ...dataRef.current, displayName: name }, () => syncProfilePatch(uid!, { displayName: name }), 'Could not save profile'),
      updateCurrency: (currencyCode) => {
        const current = dataRef.current
        const prevCurrency = current.currencyCode ?? 'USD'
        if (prevCurrency === currencyCode) return Promise.resolve()
        const finance = current.finance.map((entry) => {
          const originalAmount = entry.originalAmount ?? entry.amount
          const originalCurrencyCode = entry.originalCurrencyCode ?? prevCurrency
          return {
            ...entry,
            originalAmount,
            originalCurrencyCode,
            amount: convertCurrencyAmount(originalAmount, originalCurrencyCode, currencyCode),
          }
        })
        const clients = current.clients.map((client) => {
          const originalMonthlyValue = client.originalMonthlyValue ?? client.monthlyValue
          const originalCurrencyCode = client.originalCurrencyCode ?? prevCurrency
          return {
            ...client,
            originalMonthlyValue,
            originalCurrencyCode,
            monthlyValue: convertCurrencyAmount(originalMonthlyValue, originalCurrencyCode, currencyCode),
          }
        })
        const next: WorkspaceData = { ...current, currencyCode, finance, clients }
        return commit(
          next,
          () => syncCurrencyChangeRemote(uid!, currencyCode, finance, clients),
          'Could not update currency',
        )
      },
    }),
    [data, status, today, commit, upsertIn, remove, uid],
  )

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider')
  return ctx
}
