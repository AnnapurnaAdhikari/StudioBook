import { NavLink } from 'react-router-dom';
import { X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useAlerts } from '../../context/AlertsContext.jsx';
import { navItems } from '../../navigation.js';
import { initials, roleLabel } from '../../lib/format.js';

export default function Sidebar({ open, onClose }) {
  const { user } = useAuth();
  const { count } = useAlerts();
  const items = navItems.filter((item) => item.roles.includes(user.role));

  return (
    <>
      {open ? (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-ink-950/50 backdrop-blur-[1px] lg:hidden"
        />
      ) : null}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col bg-ink-900 transition-transform duration-200 lg:static lg:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/10 px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-500 text-sm font-bold text-ink-950">
              N
            </span>
            <span>
              <span className="block text-sm font-semibold tracking-tight text-white">
                Studio North
              </span>
              <span className="block text-[11px] text-ink-400">Class booking</span>
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-ink-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
          <div>
            <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-500">
              Workspace
            </p>
            <ul className="space-y-1">
              {items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      onClick={onClose}
                      aria-label={
                        item.to === '/alerts' && count > 0
                          ? `${item.label}, ${count} membership ${count === 1 ? 'alert' : 'alerts'}`
                          : item.label
                      }
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                          isActive
                            ? 'bg-white/10 text-white'
                            : 'text-ink-400 hover:bg-white/5 hover:text-white'
                        }`
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            className={`h-4 w-4 ${isActive ? 'text-brand-400' : 'text-ink-500'}`}
                          />
                          {item.label}
                          {item.to === '/alerts' && count > 0 ? (
                            <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-500 px-1.5 text-[10px] font-semibold text-ink-950">
                              {count > 99 ? '99+' : count}
                            </span>
                          ) : null}
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white">
              {initials(user.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-white">{user.name}</p>
              <p className="truncate text-[11px] text-ink-400">{roleLabel(user.role)}</p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
