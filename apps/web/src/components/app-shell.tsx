'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Bell,
  BarChart3,
  ChartNoAxesCombined,
  ClipboardList,
  Command,
  FileText,
  Gavel,
  LogOut,
  LoaderCircle,
  Menu,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Receipt,
  Search,
  Shield,
  Store,
  UserRound,
  X,
} from 'lucide-react';
import { sections } from '@/lib/modules';
import { api, supabase } from '@/lib/api';
import { ConfirmationDialog } from './confirmation-dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from './ui/breadcrumb';
import { Alert, AlertDescription, AlertTitle } from './ui/alert';
import { Card } from './ui/card';

const extra = [
  { href: '/dashboard', label: 'Dashboard', icon: ChartNoAxesCombined },
  { href: '/vendors', label: 'Vendors', icon: Store },
  { href: '/reports', label: 'Reports', icon: ClipboardList },
  { href: '/admin', label: 'Administration', icon: Shield },
];
const moduleIcons: Record<string, typeof ClipboardList> = {
  planning: ChartNoAxesCombined,
  requisitions: ClipboardList,
  rfqs: Search,
  tenders: Gavel,
  evaluations: BarChart3,
  orders: PackageCheck,
  contracts: FileText,
  receipts: PackageCheck,
  invoices: Receipt,
  performance: BarChart3,
};
export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? '';
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState('');
  const [capabilities, setCapabilities] = useState<
    Record<string, { read: boolean; write: boolean }>
  >({});
  const [error, setError] = useState('');
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => {
    let active = true;
    let timedOut = false;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
      if (active) setError('Workspace loading timed out. Check your connection and retry.');
    }, 20000);
    void (async () => {
      try {
        const { data, error: sessionError } = await supabase().auth.getSession();
        if (sessionError) throw sessionError;
        if (!data.session) {
          window.location.replace('/login');
          return;
        }
        const [profile, permissions] = await Promise.all([
          api<{ role: string }>('/operations/me', { signal: controller.signal }),
          api<Record<string, { read: boolean; write: boolean }>>('/operations/capabilities', { signal: controller.signal }),
        ]);
        if (!active) return;
        setRole(profile.role);
        setCapabilities(permissions);
        setReady(true);
      } catch (err) {
        if (!active) return;
        setError(timedOut ? 'Workspace loading timed out. Check your connection and retry.' : err instanceof Error ? err.message : 'Unable to load workspace. Please retry.');
      } finally {
        window.clearTimeout(timeout);
      }
    })();
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    const refresh = () => void api<{ count: number }>('/operations/notifications/unread-count').then(result => setUnreadNotifications(result.count)).catch(() => setUnreadNotifications(0));
    refresh();
    window.addEventListener('notifications:changed', refresh);
    return () => window.removeEventListener('notifications:changed', refresh);
  }, [ready]);
  useEffect(() => {
    setOpen(false);
    setSearchOpen(false);
    setSearch('');
  }, [pathname]);
  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && window.matchMedia('(min-width: 768px)').matches) {
        event.preventDefault();
        setSearchOpen(true);
        document.querySelector<HTMLInputElement>('[aria-label="Search workspace navigation"]')?.focus();
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [open]);
  if (error)
    return (
      <Card className="mx-auto mt-24 max-w-lg space-y-4 p-6 sm:p-8"><Alert variant="destructive"><AlertTitle>Unable to load workspace</AlertTitle><AlertDescription>{error}</AlertDescription></Alert><Button type="button" onClick={() => window.location.reload()}>Retry</Button></Card>
    );
  if (!ready)
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6" role="status" aria-live="polite">
        <Card className="flex w-full max-w-sm flex-col items-center gap-4 p-10 text-center">
          <span className="rounded-2xl bg-teal-50 p-4 text-teal-700"><LoaderCircle className="workspace-loader-spin" size={28} /></span>
          <div><p className="font-semibold text-slate-800">Preparing your workspace</p><p className="mt-1 text-sm text-slate-500">Loading permissions and navigation…</p></div>
        </Card>
      </div>
    );
  const activeModule = sections.find((item) => pathname.startsWith(`/modules/${item.slug}`));
  const pageLabel = pathname === '/dashboard' ? 'Dashboard' : pathname === '/notifications' ? 'Notifications' : pathname.startsWith('/admin') ? 'Administration' : pathname.startsWith('/vendors') ? 'Vendors' : pathname.startsWith('/vendor/profile') ? 'Company profile' : activeModule?.label ?? 'Workspace';
  const availableSearch = [
    { href: '/dashboard', label: 'Dashboard' },
    ...sections.filter((item) => capabilities[item.slug]?.read).map((item) => ({ href: `/modules/${item.slug}`, label: item.label })),
    ...extra.slice(1).filter((item) => item.href === '/vendors' ? ['SUPER_ADMIN','PROCUREMENT_OFFICER','PROCUREMENT_MANAGER','TENDER_COMMITTEE','MANAGEMENT','AUDITOR'].includes(role) : item.href === '/reports' ? ['SUPER_ADMIN','PROCUREMENT_MANAGER','FINANCE','MANAGEMENT','AUDITOR'].includes(role) : ['SUPER_ADMIN','AUDITOR','FINANCE'].includes(role)),
  ].filter((item) => item.label.toLowerCase().includes(search.trim().toLowerCase()));
  const formattedRole = role.toLowerCase().replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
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
      <aside id="workspace-sidebar" aria-label="Workspace navigation" className={`${open ? 'translate-x-0' : '-translate-x-full'} fixed inset-y-0 left-0 z-40 w-[288px] ${collapsed ? 'lg:w-[76px]' : 'lg:w-[288px]'} overflow-y-auto border-r border-slate-200/80 bg-white px-3 py-5 text-slate-600 shadow-[8px_0_32px_-26px_rgba(15,23,42,.3)] transition-all duration-300 lg:translate-x-0`}>
        <div className={`flex items-center justify-between px-3 ${collapsed ? 'lg:flex-col lg:gap-2 lg:px-0' : ''}`}>
          <a href="/dashboard" className={`flex items-center gap-3 text-base font-bold text-slate-900 ${collapsed ? 'lg:justify-center' : ''}`} title="E-Procurement">
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-teal-500 via-teal-600 to-cyan-700 text-sm font-black text-white shadow-lg shadow-teal-700/20 ${collapsed ? '' : 'lg:hidden'}`}>EP</span>
            <img src="/e-procurement-logo.webp" alt="E-Procurement" className={`h-12 w-auto max-w-[210px] object-contain ${collapsed ? 'hidden' : 'hidden lg:block'}`} />
            <span className="lg:hidden">E-Procurement<span className="block text-[10px] font-medium uppercase tracking-[.18em] text-slate-400">Workspace</span></span>
          </a>
          <Button type="button" variant="ghost" size="icon" className="hidden h-9 w-9 shrink-0 text-slate-400 hover:text-slate-800 lg:inline-flex" onClick={() => setCollapsed(value => !value)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}</Button>
          <Button type="button" variant="ghost" size="icon" className="h-9 w-9 text-slate-400 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu" title="Close menu">
            <X />
          </Button>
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
                <p className={`px-3 pb-2 pt-7 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400 ${collapsed ? 'lg:hidden' : ''}`}>
                  {group}
                </p>
                {available.map((item) => (
                  <NavLink
                    key={item.slug}
                    href={`/modules/${item.slug}`}
                    label={item.label}
                    icon={moduleIcons[item.slug] ?? ClipboardList}
                    active={pathname.startsWith(`/modules/${item.slug}`)}
                    onClick={() => setOpen(false)} collapsed={collapsed}
                  />
                ))}
              </div>
            ) : null;
          })}
          {manage.length > 0 && (
            <>
              <p className={`px-3 pb-2 pt-7 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400 ${collapsed ? 'lg:hidden' : ''}`}>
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
        <Button
          type="button"
          variant="ghost"
          className="fixed inset-0 z-30 h-auto w-auto rounded-none bg-black/40 hover:bg-black/40 lg:hidden"
          aria-label="Close navigation"
          onClick={() => setOpen(false)}
        />
      )}
      <div className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-4 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-xl sm:px-6 lg:px-9">
        <Button type="button" variant="ghost" size="icon" className="h-10 w-10 text-slate-600 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu" aria-controls="workspace-sidebar" aria-expanded={open} title="Open menu">
          <Menu />
        </Button>
        <Breadcrumb className="hidden min-w-0 sm:block"><BreadcrumbList className="flex-nowrap"><BreadcrumbItem><BreadcrumbLink href="/dashboard">Workspace</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem className="min-w-0"><BreadcrumbPage className="truncate">{pageLabel}</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb>
        <div className="relative ml-auto hidden w-full max-w-xs md:block">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input aria-label="Search workspace navigation" placeholder="Search workspace…" value={search} onFocus={() => setSearchOpen(true)} onChange={(event) => { setSearch(event.target.value); setSearchOpen(true); }} onKeyDown={(event) => { if (event.key === 'Escape') { setSearchOpen(false); setSearch(''); } if (event.key === 'Enter' && availableSearch[0]) window.location.assign(availableSearch[0].href); }} className="h-9 rounded-xl bg-slate-50 pl-9 pr-12 text-xs focus:bg-white" />
          <span className="pointer-events-none absolute right-2 top-1/2 flex items-center gap-0.5 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] text-slate-400"><Command size={10} /> K</span>
          {searchOpen && search && <div className="absolute left-0 right-0 top-11 z-50 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false); }} role="group" aria-label="Navigation results">{availableSearch.length ? availableSearch.slice(0, 6).map((item) => <a key={item.href} href={item.href} className="block rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-teal-50 hover:text-teal-900">{item.label}</a>) : <p className="px-3 py-2 text-xs text-slate-500">No matching sections</p>}</div>}
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <a href="/notifications" aria-label={`Notifications${unreadNotifications ? `, ${unreadNotifications} unread` : ''}`} title="Notifications" className="relative grid h-10 w-10 place-items-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900">
            <Bell size={19} />
            {unreadNotifications > 0 && <span className="absolute right-1 top-1 min-w-[17px] rounded-full bg-rose-500 px-1 text-center text-[9px] font-bold leading-[17px] text-white ring-2 ring-white">{unreadNotifications > 99 ? '99+' : unreadNotifications}</span>}
          </a>
          <div className="hidden items-center gap-2 border-l border-slate-200 pl-3 sm:flex"><span className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-indigo-100 to-teal-100 text-teal-800"><UserRound size={17} /></span><div className="hidden xl:block"><p className="max-w-36 truncate text-xs font-semibold text-slate-800">{formattedRole || 'Workspace user'}</p><p className="text-[10px] text-slate-400">Active session</p></div></div>
          <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-500" onClick={() => setSignOutOpen(true)} aria-label="Sign out" title="Sign out"><LogOut size={17} /></Button>
        </div>
      </div>
      <main className="mx-auto min-h-[calc(100vh-4rem)] w-full max-w-[1600px] p-4 sm:p-6 lg:px-9 lg:py-8">{children}</main>
      <ConfirmationDialog
        open={signOutOpen}
        title="Sign out of E-Procurement?"
        description="Your current session will be closed and you will return to the sign-in page."
        confirmLabel="Sign out"
        danger
        busy={signingOut}
        onCancel={() => { setSignOutOpen(false); setSignOutError(''); }}
        onConfirm={async () => {
          setSigningOut(true);
          setSignOutError('');
          let timeout: ReturnType<typeof setTimeout> | undefined;
          try {
            const { error } = await Promise.race([
              supabase().auth.signOut({ scope: 'local' }),
              new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('Sign out took too long. Please try again.')), 15000); }),
            ]);
            if (error) throw error;
            window.location.assign('/login');
          } catch (cause) {
            setSignOutError(cause instanceof Error ? cause.message : 'Unable to sign out. Please try again.');
            setSigningOut(false);
          } finally {
            if (timeout) clearTimeout(timeout);
          }
        }}
      >{signOutError && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{signOutError}</p>}</ConfirmationDialog>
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
    <a
      href={href}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      title={collapsed ? label : undefined}
      className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${collapsed ? 'lg:justify-center' : ''} ${active ? 'bg-teal-50 text-teal-800 shadow-sm ring-1 ring-teal-100 before:absolute before:bottom-2 before:left-0 before:top-2 before:w-[3px] before:rounded-r-full before:bg-teal-600' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'}`}
    >
      <Icon size={17} className={active ? 'text-teal-700' : 'text-slate-400 transition-colors group-hover:text-teal-600'} />
      <span className={collapsed ? 'lg:hidden' : ''}>{label}</span>
    </a>
  );
}
