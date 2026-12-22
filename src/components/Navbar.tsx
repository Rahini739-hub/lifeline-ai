import { AnimatePresence, motion } from 'framer-motion';
import { Bell, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { useState } from 'react';
import type { Language } from '../i18n/translations';
import { TRANSLATIONS } from '../i18n/translations';
import type { AppView, AuthUser } from '../lib/types';

interface NavbarProps {
  view: AppView;
  onNavigate: (view: AppView, anchor?: string) => void;
  lang: Language;
  onToggleLang: () => void;
  dark: boolean;
  onToggleTheme: () => void;
  user: AuthUser | null;
  unreadNotifications: number;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onLogout: () => void;
}

export function Navbar({
  view,
  onNavigate,
  lang,
  onToggleLang,
  dark,
  onToggleTheme,
  user,
  unreadNotifications,
  onOpenAuth,
  onLogout,
}: NavbarProps) {
  const t = TRANSLATIONS[lang];
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ label: string; target: AppView; anchor?: string }> = [
    { label: t.nav.home, target: 'home' },
    { label: t.nav.findDonors, target: 'donors' },
    { label: t.nav.emergency, target: 'emergency' },
    { label: t.nav.howItWorks, target: 'home', anchor: 'how-it-works' },
    { label: t.nav.hospitals, target: 'hospitals' },
  ];

  const handleLink = (target: AppView, anchor?: string) => {
    setMobileOpen(false);
    onNavigate(target, anchor);
  };

  return (
    <header className="sticky top-0 z-40 px-3 sm:px-6 pt-3 pb-2 pointer-events-none">
      <div className="mx-auto max-w-[1280px] glass-nav rounded-full px-4 sm:px-6 h-14 flex items-center justify-between gap-4 pointer-events-auto">
        {/* Zone 1: Single-line Dancing Script wordmark */}
        <button
          type="button"
          onClick={() => handleLink('home')}
          className="font-script text-2xl sm:text-[26px] font-bold tracking-tight text-[#6B1835] dark:text-[#F8DDE3] whitespace-nowrap shrink-0 cursor-pointer hover:opacity-85 transition-opacity"
        >
          {t.brand}
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden lg:flex items-center gap-6 text-[13px] font-medium text-[#3B1023]/80 dark:text-[#F8DDE3]/80">
          {navItems.map((item) => {
            const active = !item.anchor && view === item.target;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => handleLink(item.target, item.anchor)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#6B1835] dark:text-[#FFF9F8] font-semibold'
                    : 'hover:text-[#6B1835] dark:hover:text-[#FFF9F8]'
                }`}
              >
                {item.label}
                {active && (
                  <motion.span
                    layoutId="nav-underline"
                    className="absolute left-0 right-0 -bottom-0.5 h-[1.5px] bg-[#6B1835] dark:bg-[#F8DDE3]"
                  />
                )}
              </button>
            );
          })}
          {user && (
            <>
              <button
                type="button"
                onClick={() => handleLink('dashboard')}
                className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer ${
                  view === 'dashboard'
                    ? 'text-[#6B1835] dark:text-[#FFF9F8] font-semibold'
                    : 'hover:text-[#6B1835] dark:hover:text-[#FFF9F8]'
                }`}
              >
                {t.nav.dashboard}
              </button>
              <button
                type="button"
                onClick={() => handleLink('messages')}
                className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer ${
                  view === 'messages'
                    ? 'text-[#6B1835] dark:text-[#FFF9F8] font-semibold'
                    : 'hover:text-[#6B1835] dark:hover:text-[#FFF9F8]'
                }`}
              >
                {t.nav.messages}
              </button>
              {user.role === 'admin' && (
                <button
                  type="button"
                  onClick={() => handleLink('admin')}
                  className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer ${
                    view === 'admin'
                      ? 'text-[#6B1835] dark:text-[#FFF9F8] font-semibold'
                      : 'hover:text-[#6B1835] dark:hover:text-[#FFF9F8]'
                  }`}
                >
                  {t.nav.admin}
                </button>
              )}
            </>
          )}
        </nav>

        {/* Zone 3: Language, Theme & Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            aria-label="Switch Language"
            className="h-8 px-2.5 rounded-full text-xs font-semibold text-[#6B1835] dark:text-[#F8DDE3] hover:bg-[#6B1835]/10 dark:hover:bg-[#F8DDE3]/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {lang === 'en' ? 'தமிழ்' : 'EN'}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={dark ? t.common.lightMode : t.common.darkMode}
            className="h-8 w-8 rounded-full inline-flex items-center justify-center text-[#3B1023]/80 dark:text-[#F8DDE3]/85 hover:bg-[#6B1835]/10 dark:hover:bg-[#F8DDE3]/10 transition-colors shrink-0 cursor-pointer"
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <>
              <button
                type="button"
                onClick={() => handleLink('dashboard')}
                aria-label={t.dashboard.notifications}
                className="relative h-8 w-8 rounded-full inline-flex items-center justify-center text-[#3B1023]/85 dark:text-[#F8DDE3] hover:bg-[#6B1835]/10 dark:hover:bg-[#F8DDE3]/10 transition-colors shrink-0 cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#6B1835] text-[10px] font-bold text-[#FFF9F8] flex items-center justify-center tabular-nums">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium text-[#3B1023]/80 dark:text-[#F8DDE3]/85 hover:bg-[#6B1835]/10 dark:hover:bg-[#F8DDE3]/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t.nav.logout}
              </button>
            </>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="px-3 py-1.5 text-xs font-semibold text-[#3B1023] dark:text-[#F8DDE3] hover:text-[#6B1835] dark:hover:text-[#FFF9F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.nav.login}
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="btn-aurora-primary px-4 py-1.5 text-xs min-h-[34px] cursor-pointer"
              >
                <span>{t.nav.register}</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle Menu"
            className="lg:hidden h-9 w-9 rounded-full inline-flex items-center justify-center text-[#3B1023] dark:text-[#F8DDE3] hover:bg-[#6B1835]/10 transition-colors shrink-0 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Smooth Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2 }}
            className="lg:hidden mx-auto mt-2 max-w-[1280px] glass-nav rounded-3xl p-4 pointer-events-auto"
          >
            <div className="flex flex-col gap-1">
              {navItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleLink(item.target, item.anchor)}
                  className="text-left px-4 py-2.5 rounded-xl text-sm font-medium text-[#3B1023] dark:text-[#FFF9F8] hover:bg-[#6B1835]/10 dark:hover:bg-[#F8DDE3]/10 cursor-pointer"
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleLink('home', 'about')}
                className="text-left px-4 py-2.5 rounded-xl text-sm font-medium text-[#3B1023] dark:text-[#FFF9F8] hover:bg-[#6B1835]/10 dark:hover:bg-[#F8DDE3]/10 cursor-pointer"
              >
                {t.nav.about}
              </button>
              <button
                type="button"
                onClick={() => handleLink('home', 'contact')}
                className="text-left px-4 py-2.5 rounded-xl text-sm font-medium text-[#3B1023] dark:text-[#FFF9F8] hover:bg-[#6B1835]/10 dark:hover:bg-[#F8DDE3]/10 cursor-pointer"
              >
                {t.nav.contact}
              </button>

              {user ? (
                <>
                  <div className="my-1.5 border-t border-[#6B1835]/12 dark:border-[#F8DDE3]/15" />
                  <button
                    type="button"
                    onClick={() => handleLink('dashboard')}
                    className="text-left px-4 py-2.5 rounded-xl text-sm font-semibold text-[#6B1835] dark:text-[#F8DDE3] hover:bg-[#6B1835]/10 cursor-pointer"
                  >
                    {t.nav.dashboard}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLink('messages')}
                    className="text-left px-4 py-2.5 rounded-xl text-sm font-semibold text-[#6B1835] dark:text-[#F8DDE3] hover:bg-[#6B1835]/10 cursor-pointer"
                  >
                    {t.nav.messages}
                  </button>
                  {user.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => handleLink('admin')}
                      className="text-left px-4 py-2.5 rounded-xl text-sm font-semibold text-[#6B1835] dark:text-[#F8DDE3] hover:bg-[#6B1835]/10 cursor-pointer"
                    >
                      {t.nav.admin}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onLogout();
                    }}
                    className="text-left px-4 py-2.5 rounded-xl text-sm font-medium text-[#3B1023]/75 dark:text-[#F8DDE3]/75 hover:bg-[#6B1835]/10 cursor-pointer"
                  >
                    {t.nav.logout}
                  </button>
                </>
              ) : (
                <div className="mt-2 pt-3 border-t border-[#6B1835]/12 dark:border-[#F8DDE3]/15 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onOpenAuth('login');
                    }}
                    className="btn-aurora-secondary flex-1 py-2.5 text-sm cursor-pointer"
                  >
                    <span>{t.nav.login}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onOpenAuth('register');
                    }}
                    className="btn-aurora-primary flex-1 py-2.5 text-sm cursor-pointer"
                  >
                    <span>{t.nav.register}</span>
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
