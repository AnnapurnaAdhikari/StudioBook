import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronDown, LogOut, Menu } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { initials, roleLabel } from '../../lib/format.js';
import Badge from '../ui/Badge.jsx';
import { titleForPath } from '../../navigation.js';

export default function Topbar({ onOpenMenu }) {
  const { user, logout } = useAuth();
  const { notify } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  async function handleSignOut() {
    await logout();
    notify.info('You have been signed out.');
    navigate('/login', { replace: true });
  }

  return (
    <header className="sticky top-0 z-20 border-b border-stone-200/80 bg-paper/85 backdrop-blur">
      <div className="flex h-16 items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMenu}
            className="rounded-lg p-2 text-ink-500 transition hover:bg-stone-200/60 hover:text-ink-800 lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>
          <h2 className="text-sm font-semibold text-ink-800">{titleForPath(location.pathname)}</h2>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <Badge tone={user.role === 'STAFF' ? 'brand' : 'blue'} className="hidden sm:inline-flex">
            {roleLabel(user.role)}
          </Badge>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              className="flex items-center gap-2 rounded-lg p-1 pr-2 transition hover:bg-stone-200/60"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-900 text-[11px] font-semibold text-white">
                {initials(user.name)}
              </span>
              <span className="hidden text-left sm:block">
                <span className="block max-w-[10rem] truncate text-xs font-semibold text-ink-800">
                  {user.name}
                </span>
                <span className="block text-[11px] text-ink-500">{roleLabel(user.role)}</span>
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-ink-400" />
            </button>

            {menuOpen ? (
              <div
                role="menu"
                className="absolute right-0 top-full z-30 mt-2 w-60 overflow-hidden rounded-lg border border-stone-200 bg-white shadow-[var(--shadow-lift)]"
              >
                <div className="border-b border-stone-100 px-4 py-3">
                  <p className="text-sm font-semibold text-ink-900">{user.name}</p>
                  <p className="truncate text-xs text-ink-500">{user.email}</p>
                </div>
                <div className="p-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleSignOut}
                    className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-ink-600 transition hover:bg-stone-100 hover:text-ink-900"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
