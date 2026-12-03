import { formatDate, todayInChisinau } from '@wc/core';
import { Calculator, FileText, Tags, TriangleAlert, Users } from 'lucide-react';
import { Link, NavLink, Outlet, ScrollRestoration, useRouteError } from 'react-router';
import { useBackupStatus } from '@/lib/queries';
import { cn } from '@/lib/utils';

const LINKS = [
  { to: '/', label: 'Расчёт', icon: Calculator },
  { to: '/offers', label: 'Оферты', icon: FileText },
  { to: '/clients', label: 'Клиенты', icon: Users },
  { to: '/prices', label: 'Прайс', icon: Tags },
];

/** Shown only when the nightly copies of the database have stopped. */
function BackupWarning() {
  const { data } = useBackupStatus();
  if (!data?.stale) return null;
  return (
    <div role="alert" className="bg-[#fbe7e2] text-[#9a2b15]">
      <p className="mx-auto flex max-w-7xl gap-2 px-4 py-2.5 text-sm md:px-6">
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          {data.lastAt
            ? `Последняя удачная резервная копия: ${formatDate(todayInChisinau(new Date(data.lastAt)))}. `
            : 'Резервной копии базы ещё нет. '}
          Сообщите тому, кто обслуживает сервер, и{' '}
          <Link to="/prices" className="font-semibold underline underline-offset-2">
            скачайте копию
          </Link>
          .
        </span>
      </p>
    </div>
  );
}

export function AppLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-band text-white">
        <div className="mx-auto flex max-w-7xl items-end justify-between gap-6 px-4 pt-3 md:px-6">
          <p className="pb-3 text-lg font-semibold tracking-tight md:text-xl">Калькулятор окон</p>
          <nav aria-label="Разделы" className="hidden gap-1 md:flex">
            {LINKS.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  cn(
                    'rounded-t-lg px-4 py-2.5 text-sm font-medium text-white/80 hover:text-white',
                    isActive && 'bg-background text-foreground hover:text-foreground',
                  )
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <BackupWarning />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-28 md:px-6 md:pt-7 md:pb-12">
        <Outlet />
      </main>

      <nav
        aria-label="Разделы"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {LINKS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              cn(
                'flex h-14 flex-col items-center justify-center gap-0.5 text-xs text-muted-foreground',
                isActive && 'font-semibold text-primary',
              )
            }
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </NavLink>
        ))}
      </nav>
      <ScrollRestoration />
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="py-20 text-center">
      <h1 className="text-2xl font-semibold">Нет такой страницы</h1>
      <p className="mt-2 text-muted-foreground">Выберите раздел в меню.</p>
    </div>
  );
}

export function ErrorPage() {
  const error = useRouteError();
  console.error(error);
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <h1 className="text-2xl font-semibold">Страница не открылась</h1>
        <p className="mt-2 text-muted-foreground">
          Обновите её. Сохранённые оферты и клиенты не пострадали.
        </p>
      </div>
    </div>
  );
}
