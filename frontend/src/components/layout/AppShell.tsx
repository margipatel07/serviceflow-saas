import { useState, type ReactNode } from 'react';
import { Calendar, FileText, LayoutDashboard, Sparkles, Building2 } from 'lucide-react';
import type { AuthSession } from '../../api/client';
import { AiAssistantDrawer } from '../ui/AiAssistantDrawer';

export type NavTab = 'overview' | 'calendar' | 'invoices';

interface AppShellProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  session: AuthSession | null;
  workspaces: { id: string; name: string; slug: string }[];
  onWorkspaceSwitch: (slug: string) => void;
  children: ReactNode;
}

export function AppShell({
  activeTab,
  onTabChange,
  session,
  workspaces,
  onWorkspaceSwitch,
  children,
}: AppShellProps) {
  const [aiOpen, setAiOpen] = useState(false);

  const navItems: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'calendar', label: 'Bookings', icon: Calendar },
    { id: 'invoices', label: 'Quotes & Invoices', icon: FileText },
  ];

  return (
    <div className="flex min-h-screen bg-[#090A0F] text-slate-100">
      <aside className="flex w-64 flex-col border-r border-[#1E2433] bg-[#0B0D14]">
        <div className="border-b border-[#1E2433] px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#6366F1]" />
            <span className="text-sm font-semibold tracking-wide text-white">ServiceFlow</span>
          </div>
          <p className="mt-1 text-xs text-slate-400">Multi-Tenant SaaS</p>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? 'bg-[#6366F1]/15 text-indigo-300 border border-[#6366F1]/40'
                    : 'text-slate-400 hover:bg-[#131722] hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {session && (
          <div className="border-t border-[#1E2433] p-4 text-xs">
            <p className="font-medium text-slate-200">{session.full_name}</p>
            <p className="text-slate-400 uppercase">{session.role}</p>
          </div>
        )}
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-[#1E2433] bg-[#0B0D14]/80 px-6 backdrop-blur">
          <div className="flex items-center gap-3">
            <Building2 className="h-4 w-4 text-slate-400" />
            <select
              aria-label="Workspace Switcher"
              value={session?.tenant_slug || ''}
              onChange={(e) => onWorkspaceSwitch(e.target.value)}
              className="rounded-lg border border-[#1E2433] bg-[#131722] px-3 py-1.5 text-sm text-slate-100 focus:border-[#6366F1] focus:outline-none"
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.slug}>
                  {ws.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setAiOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#6366F1] px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            <Sparkles className="h-4 w-4" />
            AI Co-Pilot
          </button>
        </header>

        <main className="flex-1 p-6">{children}</main>
      </div>

      <AiAssistantDrawer open={aiOpen} onClose={() => setAiOpen(false)} session={session} />
    </div>
  );
}
