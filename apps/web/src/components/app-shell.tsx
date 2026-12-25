'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Bell,
  ChartNoAxesCombined,
  ClipboardList,
  LogOut,
  LoaderCircle,
  Menu,
  Shield,
  Store,
  X,
} from 'lucide-react';
import { sections } from '@/lib/modules';
import { api, supabase } from '@/lib/api';
import { ConfirmationDialog } from './confirmation-dialog';

const extra = [
  { href: '/dashboard', label: 'Dashboard', icon: ChartNoAxesCombined },
  { href: '/vendors', label: 'Vendors', icon: Store },
  { href: '/reports', label: 'Reports', icon: ClipboardList },
  { href: '/admin', label: 'Administration', icon: Shield },
];
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState('');
  const [capabilities, setCapabilities] = useState<
    Record<string, { read: boolean; write: boolean }>
  >({});
  const [error, setError] = useState('');
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  useEffect(() => {
    void supabase()
      .auth.getSession()
      .then(async ({ data }) => {
        if (!data.session) {
          router.replace('/login');
          return;
        }
        try {
          const profile = await api<{ role: string }>('/operations/me');
          const permissions = await api<Record<string, { read: boolean; write: boolean }>>(
            '/operations/capabilities'
          );
          setRole(profile.role);
          setCapabilities(permissions);
          setReady(true);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to load workspace');
        }
      });
  }, [router]);
  useEffect(() => {
    if (!ready) return;
    const refresh = () => void api<{ readAt: string | null }[]>('/operations/notifications').then(items => setUnreadNotifications(items.filter(item => !item.readAt).length)).catch(() => setUnreadNotifications(0));
    refresh();
    window.addEventListener('notifications:changed', refresh);
    return () => window.removeEventListener('notifications:changed', refresh);
  }, [ready]);
  if (error)
    return (
      <div className="mx-auto mt-24 max-w-lg rounded-xl border bg-white p-8">
        <h1 className="text-xl font-semibold">Unable to load workspace</h1>
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
        <button className="btn mt-6" onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );
  if (!ready)
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6" role="status" aria-live="polite">
        <div className="card flex w-full max-w-sm flex-col items-center gap-4 p-10 text-center">
          <span className="rounded-2xl bg-teal-50 p-4 text-teal-700"><LoaderCircle className="animate-spin" size={28} /></span>
          <div><p className="font-semibold text-slate-800">Preparing your workspace</p><p className="mt-1 text-sm text-slate-500">Loading permissions and navigation…</p></div>
        </div>
      </div>
    );
  const manage = extra
    .slice(1)
    .filter((item) =>
      item.href === '/vendors'
        ? [
            'SUPER_ADMIN',
            'PROCUREMENT_OFFICER',
            'PROCUREMENT_MANAGER',
            'TENDER_COMMITTEE',
            'MANAGEMENT',
            'AUDITOR',
          ].includes(role)
        : item.href === '/reports'
          ? ['SUPER_ADMIN', 'PROCUREMENT_MANAGER', 'FINANCE', 'MANAGEMENT', 'AUDITOR'].includes(
              role
            )
          : ['SUPER_ADMIN', 'AUDITOR', 'FINANCE'].includes(role)
    );
  return (
    <div className={`min-h-screen transition-[padding] ${collapsed ? 'lg:pl-20' : 'lg:pl-72'}`}>
      <aside
        className={`${open ? 'translate-x-0' : '-translate-x-full'} fixed inset-y-0 left-0 z-40 w-72 ${collapsed ? 'lg:w-20' : 'lg:w-72'} overflow-y-auto bg-ink px-3 py-6 text-slate-300 transition-all lg:translate-x-0`}
      >
        <div className="flex items-center justify-between px-3">
          <Link href="/dashboard" className={`flex items-center gap-3 text-lg font-bold text-white ${collapsed ? 'lg:justify-center' : ''}`} title="E-Procurement">
            <span className="rounded-lg bg-teal-600 p-2 text-sm">EP</span><span className={collapsed ? 'lg:hidden' : ''}>E-Procurement</span>
          </Link>
          <button type="button" className="hidden rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white lg:block" onClick={() => setCollapsed(value => !value)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? '»' : '«'}</button>
          <button type="button" className="lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu" title="Close menu">
            <X />
          </button>
        </div>
        <nav className="mt-8 space-y-1" aria-label="Primary navigation">
          {extra.slice(0, 1).map((item) => (
            <NavLink
              key={item.href}
              {...item}
              active={pathname === item.href}
              onClick={() => setOpen(false)}
              collapsed={collapsed}
            />
          ))}
          {role === 'VENDOR' && (
            <NavLink
              href="/vendor/profile"
              label="Company profile"
              icon={Store}
              active={pathname.startsWith('/vendor/profile')}
              onClick={() => setOpen(false)}
              collapsed={collapsed}
            />
          )}
          {['Procurement', 'Sourcing', 'Fulfillment', 'Finance'].map((group) => {
            const available = sections.filter(
              (item) => item.group === group && capabilities[item.slug]?.read
            );
            return available.length ? (
              <div key={group}>
                <p className={`px-3 pb-2 pt-6 text-xs font-semibold uppercase tracking-wider text-slate-500 ${collapsed ? 'lg:hidden' : ''}`}>
                  {group}
                </p>
                {available.map((item) => (
                  <NavLink
                    key={item.slug}
                    href={`/modules/${item.slug}`}
                    label={item.label}
                    icon={ClipboardList}
                    active={pathname.startsWith(`/modules/${item.slug}`)}
                    onClick={() => setOpen(false)} collapsed={collapsed}
                  />
                ))}
              </div>
            ) : null;
          })}
          {manage.length > 0 && (
            <>
              <p className={`px-3 pb-2 pt-6 text-xs font-semibold uppercase tracking-wider text-slate-500 ${collapsed ? 'lg:hidden' : ''}`}>
                Manage
              </p>
              {manage.map((item) => (
                <NavLink
                  key={item.href}
                  {...item}
                  active={pathname.startsWith(item.href)}
                  onClick={() => setOpen(false)} collapsed={collapsed}
                />
              ))}
            </>
          )}
        </nav>
      </aside>
      {open && (
        <button
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="sticky top-0 z-20 flex h-16 items-center justify-between border-b bg-white px-5 lg:px-10">
        <button type="button" className="lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu" title="Open menu">
          <Menu />
        </button>
        <span className="hidden font-semibold lg:block">Integrated Procurement Management</span>
        <div className="flex items-center gap-4">
          <Link href="/notifications" aria-label={`Notifications${unreadNotifications ? `, ${unreadNotifications} unread` : ''}`} title="Notifications" className="btn-icon relative">
            <Bell size={20} />
            {unreadNotifications > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-5 text-white">{unreadNotifications > 99 ? '99+' : unreadNotifications}</span>}
          </Link>
          <button
            className="btn-secondary px-3 py-2 text-sm"
            onClick={() => setSignOutOpen(true)}
          >
            <LogOut size={18} /> Sign out
          </button>
        </div>
      </div>
      <main className="mx-auto max-w-7xl p-5 lg:p-10">{children}</main>
      <ConfirmationDialog
        open={signOutOpen}
        title="Sign out of E-Procurement?"
        description="Your current session will be closed and you will return to the sign-in page."
        confirmLabel="Sign out"
        danger
        onCancel={() => setSignOutOpen(false)}
        onConfirm={async () => {
          await supabase().auth.signOut();
          router.replace('/login');
        }}
      />
    </div>
  );
}
function NavLink({
  href,
  label,
  icon: Icon,
  active,
  onClick,
  collapsed = false,
}: {
  href: string;
  label: string;
  icon: typeof ClipboardList;
  active: boolean;
  onClick: () => void;
  collapsed?: boolean;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? label : undefined}
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${collapsed ? 'lg:justify-center' : ''} ${active ? 'bg-teal-700 text-white' : 'hover:bg-slate-800 hover:text-white'}`}
    >
      <Icon size={17} />
      <span className={collapsed ? 'lg:hidden' : ''}>{label}</span>
    </Link>
  );
}
