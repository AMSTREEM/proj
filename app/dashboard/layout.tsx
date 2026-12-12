import { RedesignDashboardGate } from '@/components/oryn/redesign-dashboard-gate'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return <RedesignDashboardGate>{children}</RedesignDashboardGate>
}
