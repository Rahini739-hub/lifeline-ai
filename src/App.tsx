import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { Bell, X } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AuthModal } from './components/AuthModal';
import { DashboardView } from './components/DashboardView';
import { DonorSearchView } from './components/DonorSearchView';
import { EmergencyRequestView } from './components/EmergencyRequestView';
import { HospitalsView } from './components/HospitalsView';
import { LandingPage } from './components/LandingPage';
import { MessagesView } from './components/MessagesView';
import { Navbar } from './components/Navbar';
import { OfflineIndicator } from './components/PWAInstall';
import type { Language } from './i18n/translations';
import { TRANSLATIONS } from './i18n/translations';
import type {
  AppView,
  AuthUser,
  DonorCandidate,
  DonorProfile,
  EmergencyRequestRecord,
  NotificationRecord,
  PublicStats,
} from './lib/types';
import type { BloodGroup } from './shared/districts';

export default function App() {
  const [lang, setLang] = useState<Language>(() => {
    const saved = typeof window !== 'undefined' ? window.localStorage.getItem('lifeline_lang') : null;
    return saved === 'ta' ? 'ta' : 'en';
  });

  const [dark, setDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem('lifeline_theme') === 'dark';
  });

  const [view, setView] = useState<AppView>('home');
  const [searchSeedDistrict, setSearchSeedDistrict] = useState<string>('Tirunelveli');
  const [searchSeedLocation, setSearchSeedLocation] = useState<string>('');
  const [searchSeedGroup, setSearchSeedGroup] = useState<BloodGroup | undefined>(undefined);
  const [emergencySeedDistrict, setEmergencySeedDistrict] = useState<string>('Tirunelveli');
  const [emergencySeedGroup, setEmergencySeedGroup] = useState<BloodGroup | undefined>(undefined);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);

  // Auth held strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [donorProfile, setDonorProfile] = useState<DonorProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');

  // Server data
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [recentRequests, setRecentRequests] = useState<EmergencyRequestRecord[]>([]);
  const [feedbackList, setFeedbackList] = useState<
    Array<{ id: string; name: string; district: string | null; rating: number; comment: string; created_at: string }>
  >([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [toast, setToast] = useState<{ title: string; body: string } | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);

  const t = TRANSLATIONS[lang];

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (dark) root.classList.add('dark');
    else root.classList.remove('dark');
    window.localStorage.setItem('lifeline_theme', dark ? 'dark' : 'light');
  }, [dark]);

  // Persist language preference
  useEffect(() => {
    document.documentElement.lang = lang;
    window.localStorage.setItem('lifeline_lang', lang);
  }, [lang]);

  const loadPublicMeta = useCallback(async () => {
    try {
      const [sRes, rRes, fRes] = await Promise.all([
        fetch('/api/meta/stats'),
        fetch('/api/requests/public'),
        fetch('/api/meta/feedback'),
      ]);
      if (sRes.ok) setStats(await sRes.json());
      if (rRes.ok) {
        const rd = await rRes.json();
        setRecentRequests(rd.requests || []);
      }
      if (fRes.ok) {
        const fd = await fRes.json();
        setFeedbackList(fd.feedback || []);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    loadPublicMeta();
  }, [loadPublicMeta]);

  const loadNotifications = useCallback(async () => {
    if (!token) {
      setNotifications([]);
      setUnreadNotifications(0);
      return;
    }
    try {
      const res = await fetch('/api/notifications', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadNotifications(data.unreadCount || 0);
      }
    } catch {
      // ignore
    }
  }, [token]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  // Authenticated Socket.IO real-time connection
  useEffect(() => {
    if (!token) {
      setSocket((prev) => {
        prev?.disconnect();
        return null;
      });
      return;
    }

    const s = io({
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    s.on('notification:new', (notif: {
      id: string;
      type: string;
      titleEn: string;
      titleTa: string;
      bodyEn: string;
      bodyTa: string;
      linkView: string | null;
      relatedId: string | null;
      createdAt: string;
    }) => {
      const mapped: NotificationRecord = {
        id: notif.id,
        type: notif.type,
        title_en: notif.titleEn,
        title_ta: notif.titleTa,
        body_en: notif.bodyEn,
        body_ta: notif.bodyTa,
        link_view: notif.linkView,
        related_id: notif.relatedId,
        is_read: 0,
        created_at: notif.createdAt,
      };
      setNotifications((prev) => (prev.some((n) => n.id === mapped.id) ? prev : [mapped, ...prev]));
      setUnreadNotifications((c) => c + 1);
      const title = lang === 'ta' ? notif.titleTa : notif.titleEn;
      const body = lang === 'ta' ? notif.bodyTa : notif.bodyEn;
      setToast({ title, body });

      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(title, { body });
        } catch {
          // ignore if blocked by iframe
        }
      }
    });

    s.on('request:created', () => {
      loadPublicMeta();
    });

    s.on('request:updated', () => {
      loadPublicMeta();
    });

    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, [lang, loadPublicMeta, token]);

  // Auto-dismiss toast after 6 seconds
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleToggleLang = async () => {
    const next: Language = lang === 'en' ? 'ta' : 'en';
    setLang(next);
    if (token) {
      fetch('/api/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ preferredLanguage: next }),
      }).catch(() => undefined);
    }
  };

  const handleToggleTheme = () => {
    const next = !dark;
    setDark(next);
    if (token) {
      fetch('/api/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ themePreference: next ? 'dark' : 'light' }),
      }).catch(() => undefined);
    }
  };

  const handleNavigate = (target: AppView, anchor?: string) => {
    if ((target === 'dashboard' || target === 'messages') && !user) {
      setAuthModalMode('login');
      setAuthModalOpen(true);
      return;
    }
    if (target === 'admin' && user?.role !== 'admin') {
      setAuthModalMode('login');
      setAuthModalOpen(true);
      return;
    }
    setView(target);
    if (anchor) {
      window.setTimeout(() => {
        document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAuthSuccess = (newToken: string, newUser: AuthUser, dp: DonorProfile | null) => {
    setToken(newToken);
    setUser(newUser);
    setDonorProfile(dp);
    setLang(newUser.preferredLanguage || lang);
    setDark(newUser.themePreference === 'dark' ? true : dark);
    loadPublicMeta();
    if (newUser.role === 'admin') {
      setView('admin');
    } else if (view === 'home' || view === 'auth') {
      setView('dashboard');
    }
  };

  const handleLogout = async () => {
    if (token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    }
    setToken(null);
    setUser(null);
    setDonorProfile(null);
    setNotifications([]);
    setUnreadNotifications(0);
    setActiveConvId(null);
    setView('home');
  };

  const handleOpenChatWith = async (otherUserId: string) => {
    if (!token) {
      setAuthModalMode('login');
      setAuthModalOpen(true);
      return;
    }
    try {
      const res = await fetch('/api/conversations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ otherUserId }),
      });
      if (res.ok) {
        const data = await res.json();
        setActiveConvId(data.conversation.id);
        setView('messages');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        const body = await res.json().catch(() => ({}));
        setToast({ title: t.messages.title, body: body.error || t.common.error });
      }
    } catch {
      setToast({ title: t.messages.title, body: t.common.error });
    }
  };

  const handleMessageDonor = (donor: DonorCandidate) => {
    if (!token) {
      setToast({ title: t.search.messageDonor, body: t.search.signInToMessage });
      setAuthModalMode('login');
      setAuthModalOpen(true);
      return;
    }
    handleOpenChatWith(donor.id);
  };

  const handleQuickSearchDistrict = (district: string, bloodGroup?: BloodGroup, locationQuery?: string) => {
    setSearchSeedDistrict(district);
    setSearchSeedLocation(locationQuery || '');
    setSearchSeedGroup(bloodGroup);
    setView('donors');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRequestBlood = (district: string, bloodGroup?: BloodGroup) => {
    setEmergencySeedDistrict(district);
    setEmergencySeedGroup(bloodGroup);
    setView('emergency');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen aurora-canvas text-[#3B1023] dark:text-[#FFF9F8] transition-colors duration-300">
        <Navbar
          view={view}
          onNavigate={handleNavigate}
          lang={lang}
          onToggleLang={handleToggleLang}
          dark={dark}
          onToggleTheme={handleToggleTheme}
          user={user}
          unreadNotifications={unreadNotifications}
          onOpenAuth={(mode) => {
            setAuthModalMode(mode);
            setAuthModalOpen(true);
          }}
          onLogout={handleLogout}
        />

        <main className="relative z-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            >
              {view === 'home' && (
                <LandingPage
                  lang={lang}
                  stats={stats}
                  recentRequests={recentRequests}
                  feedbackList={feedbackList}
                  onNavigate={handleNavigate}
                  onQuickSearchDistrict={handleQuickSearchDistrict}
                  onFeedbackSubmitted={loadPublicMeta}
                />
              )}

              {view === 'donors' && (
                <DonorSearchView
                  lang={lang}
                  token={token}
                  user={user}
                  stats={stats}
                  initialDistrict={searchSeedDistrict}
                  initialLocationQuery={searchSeedLocation}
                  initialBloodGroup={searchSeedGroup}
                  onMessageDonor={handleMessageDonor}
                  onRequestBlood={handleRequestBlood}
                  onRequireLogin={() => {
                    setAuthModalMode('login');
                    setAuthModalOpen(true);
                  }}
                />
              )}

              {view === 'emergency' && (
                <EmergencyRequestView
                  lang={lang}
                  token={token}
                  user={user}
                  initialDistrict={emergencySeedDistrict}
                  initialBloodGroup={emergencySeedGroup}
                  onRequireLogin={() => {
                    setAuthModalMode('login');
                    setAuthModalOpen(true);
                  }}
                  onRequestCreated={() => {
                    loadPublicMeta();
                    loadNotifications();
                  }}
                />
              )}

              {view === 'hospitals' && <HospitalsView lang={lang} />}

              {view === 'dashboard' && user && token && (
                <DashboardView
                  lang={lang}
                  token={token}
                  user={user}
                  donorProfile={donorProfile}
                  notifications={notifications}
                  onRefreshNotifications={loadNotifications}
                  onUserUpdated={(u, dp) => {
                    setUser(u);
                    setDonorProfile(dp);
                    loadPublicMeta();
                  }}
                  onOpenEmergency={() => handleNavigate('emergency')}
                  onOpenChatWith={handleOpenChatWith}
                />
              )}

              {view === 'messages' && user && token && (
                <MessagesView
                  lang={lang}
                  token={token}
                  user={user}
                  socket={socket}
                  initialConversationId={activeConvId}
                />
              )}

              {view === 'admin' && user?.role === 'admin' && token && (
                <AdminDashboardView lang={lang} token={token} />
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Live In-App Notification Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.96 }}
              className="fixed bottom-5 right-5 z-50 w-[330px] max-w-[calc(100vw-2.5rem)] glass-nav rounded-2xl p-4 shadow-2xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/25"
            >
              <div className="flex items-start gap-3">
                <Bell className="w-4 h-4 text-[#6B1835] dark:text-[#EAB9C6] shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-[#3B1023] dark:text-[#FFF9F8]">
                    {toast.title}
                  </div>
                  <div className="text-xs text-[#3B1023]/75 dark:text-[#F8DDE3]/78 mt-0.5 leading-snug">
                    {toast.body}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  className="opacity-65 hover:opacity-100 cursor-pointer"
                  aria-label="Dismiss"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <AuthModal
          open={authModalOpen}
          initialMode={authModalMode}
          lang={lang}
          adminSetupRequired={Boolean(stats?.adminSetupRequired)}
          onClose={() => setAuthModalOpen(false)}
          onSuccess={handleAuthSuccess}
        />

        <OfflineIndicator label={t.common.offlineNotice} />
      </div>
    </MotionConfig>
  );
}
