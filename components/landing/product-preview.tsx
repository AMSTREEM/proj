import { CheckCircle2, Circle, LayoutDashboard, ListTodo, Repeat, Target, Wallet, Mic } from 'lucide-react'

const nav = [
  { icon: LayoutDashboard, label: 'Overview', active: true },
  { icon: ListTodo, label: 'Tasks' },
  { icon: Repeat, label: 'Habits' },
  { icon: Target, label: 'Goals' },
  { icon: Wallet, label: 'Finance' },
]

const bars = [38, 52, 44, 70, 58, 82, 66, 90, 74, 96, 84, 100]

export function ProductPreview() {
  return (
    <div className="relative mx-auto max-w-5xl">
      <div className="absolute -inset-x-10 -bottom-10 top-1/3 bg-[radial-gradient(ellipse_at_center,hsl(var(--primary)/0.18),transparent_70%)] blur-2xl" />
      <div className="surface relative overflow-hidden rounded-2xl p-2 text-left">
        <div className="flex items-center gap-1.5 px-3 py-2">
          <span className="size-2.5 rounded-full bg-muted" />
          <span className="size-2.5 rounded-full bg-muted" />
          <span className="size-2.5 rounded-full bg-muted" />
          <span className="ml-3 text-xs text-muted-foreground">oryn.app/dashboard</span>
        </div>
        <div className="flex overflow-hidden rounded-xl border bg-background">
          <aside className="hidden w-48 shrink-0 flex-col gap-1 border-r bg-sidebar p-3 sm:flex">
            {nav.map((n) => (
              <div
                key={n.label}
                className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs ${n.active ? 'bg-sidebar-accent text-foreground' : 'text-muted-foreground'}`}
              >
                <n.icon className="size-3.5" />
                {n.label}
              </div>
            ))}
          </aside>
          <div className="flex flex-1 flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground">Friday, Dec 12</p>
                <p className="font-display text-base font-semibold">Good evening, Alex</p>
              </div>
              <div className="flex items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-xs text-muted-foreground">
                <Mic className="size-3 text-primary" />
                {'"What\u2019s left today?"'}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                ['Today', '72%'],
                ['Habit streak', '14 days'],
                ['Monthly net', '+$2,480'],
                ['Active goals', '5'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl border bg-card p-3">
                  <p className="text-[11px] text-muted-foreground">{k}</p>
                  <p className="font-display mt-1 text-lg font-semibold">{v}</p>
                </div>
              ))}
            </div>
            <div className="grid gap-3 md:grid-cols-5">
              <div className="rounded-xl border bg-card p-3 md:col-span-3">
                <p className="text-[11px] text-muted-foreground">Focus momentum</p>
                <div className="mt-3 flex h-28 items-end gap-1.5">
                  {bars.map((h, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-t-sm bg-gradient-to-t from-primary/20 to-primary"
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-2 rounded-xl border bg-card p-3 md:col-span-2">
                <p className="text-[11px] text-muted-foreground">Up next</p>
                {['Ship client proposal', 'Read 20 pages', 'Review budget', 'Evening run'].map((t, i) => (
                  <div key={t} className="flex items-center gap-2 text-xs">
                    {i < 2 ? <CheckCircle2 className="size-3.5 text-primary" /> : <Circle className="size-3.5 text-muted-foreground" />}
                    <span className={i < 2 ? 'text-muted-foreground line-through' : ''}>{t}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
