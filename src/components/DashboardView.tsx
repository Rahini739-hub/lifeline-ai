import {
  Award,
  Bell,
  CheckCircle2,
  HeartPulse,
  MessageSquare,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Language } from '../i18n/translations';
import { TRANSLATIONS } from '../i18n/translations';
import type {
  AuthUser,
  DonorProfile,
  EmergencyRequestRecord,
  NotificationRecord,
} from '../lib/types';
import { BLOOD_GROUPS, getDistrictLabel, TAMIL_NADU_DISTRICTS, type BloodGroup } from '../shared/districts';
import { AuroraButton } from './AuroraButton';

interface DashboardViewProps {
  lang: Language;
  token: string;
  user: AuthUser;
  donorProfile: DonorProfile | null;
  notifications: NotificationRecord[];
  onRefreshNotifications: () => void;
  onUserUpdated: (user: AuthUser, donorProfile: DonorProfile | null) => void;
  onOpenEmergency: () => void;
  onOpenChatWith: (otherUserId: string) => void;
}

export function DashboardView({
  lang,
  token,
  user,
  donorProfile,
  notifications,
  onRefreshNotifications,
  onUserUpdated,
  onOpenEmergency,
  onOpenChatWith,
}: DashboardViewProps) {
  const t = TRANSLATIONS[lang];
  const [incoming, setIncoming] = useState<EmergencyRequestRecord[]>([]);
  const [myRequests, setMyRequests] = useState<EmergencyRequestRecord[]>([]);
  const [donations, setDonations] = useState<
    Array<{
      id: string;
      hospital_name: string;
      district: string;
      blood_group: string;
      units: number;
      donated_at: string;
      certificate_code: string;
    }>
  >([]);
  const [savedDonors, setSavedDonors] = useState<
    Array<{
      id: string;
      display_name: string;
      blood_group: string;
      district: string;
      city: string;
      is_available: number;
      is_verified: number;
    }>
  >([]);

  // Profile form state
  const [fullName, setFullName] = useState(user.fullName);
  const [phone, setPhone] = useState(user.phone || '');
  const [district, setDistrict] = useState(user.district);
  const [city, setCity] = useState(user.city);
  const [town, setTown] = useState(user.town || donorProfile?.town || '');
  const [village, setVillage] = useState(user.village || donorProfile?.village || '');
  const [pincode, setPincode] = useState(user.pincode || '');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>(donorProfile?.blood_group || 'O+');
  const [isAvailable, setIsAvailable] = useState(Boolean(donorProfile?.is_available ?? 1));
  const [hideDir, setHideDir] = useState(Boolean(donorProfile?.hide_from_directory ?? 0));
  const [lastDonationDate, setLastDonationDate] = useState(donorProfile?.last_donation_date || '');
  const [saving, setSaving] = useState(false);
  const [profileNotice, setProfileNotice] = useState('');
  const [selectedCert, setSelectedCert] = useState<{
    certificate_code: string;
    hospital_name: string;
    donated_at: string;
    blood_group: string;
  } | null>(null);

  const authHeaders = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };

  const loadData = useCallback(async () => {
    try {
      const [reqRes, donRes, savRes] = await Promise.all([
        fetch('/api/requests/mine', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/donations/mine', { headers: { Authorization: `Bearer ${token}` } }),
        fetch('/api/donors/saved', { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      if (reqRes.ok) {
        const d = await reqRes.json();
        setIncoming(d.incoming || []);
        setMyRequests(d.requests || []);
      }
      if (donRes.ok) {
        const d = await donRes.json();
        setDonations(d.donations || []);
      }
      if (savRes.ok) {
        const d = await savRes.json();
        setSavedDonors(d.savedDonors || []);
      }
    } catch {
      // ignore transient
    }
  }, [token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setProfileNotice('');
    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          fullName,
          phone,
          district,
          city,
          town: town.trim(),
          village: village.trim(),
          pincode,
          bloodGroup: user.role === 'donor' ? bloodGroup : undefined,
          isAvailable: user.role === 'donor' ? isAvailable : undefined,
          hideFromDirectory: user.role === 'donor' ? hideDir : undefined,
          lastDonationDate: user.role === 'donor' ? lastDonationDate : undefined,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        onUserUpdated(data.user, data.donorProfile || null);
        setProfileNotice(t.dashboard.profileSaved);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailability = async () => {
    const next = !isAvailable;
    setIsAvailable(next);
    const res = await fetch('/api/profile', {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ isAvailable: next }),
    });
    if (res.ok) {
      const data = await res.json();
      onUserUpdated(data.user, data.donorProfile || null);
    }
  };

  const handleVerifyEmail = async () => {
    const res = await fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      onUserUpdated(data.user, donorProfile);
      onRefreshNotifications();
    }
  };

  const handleRespond = async (requestId: string, response: 'accepted' | 'declined') => {
    const res = await fetch(`/api/requests/${requestId}/respond`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ response }),
    });
    if (res.ok) {
      loadData();
      onRefreshNotifications();
    }
  };

  const handleUpdateStatus = async (requestId: string, status: 'fulfilled' | 'completed' | 'cancelled') => {
    const res = await fetch(`/api/requests/${requestId}/status`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      loadData();
      onRefreshNotifications();
    }
  };

  const handleMarkAllRead = async () => {
    await fetch('/api/notifications/read-all', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    onRefreshNotifications();
  };

  const enableBrowserPush = async () => {
    if ('Notification' in window) {
      await Notification.requestPermission();
    }
  };

  return (
    <div className="mx-auto max-w-[1260px] px-4 sm:px-6 pt-4 pb-16 space-y-6">
      {/* Header Welcome */}
      <div className="glass-panel rounded-[2rem] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div>
          <div className="text-xs font-medium text-[#6B1835] dark:text-[#EAB9C6] flex flex-wrap items-center gap-x-2">
            <span className="capitalize">{user.role}</span>
            <span aria-hidden="true">·</span>
            <span>{getDistrictLabel(user.district, lang)}</span>
            {user.role === 'donor' && donorProfile && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num font-bold">{donorProfile.blood_group}</span>
                {donorProfile.is_verified === 1 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t.search.verified}
                    </span>
                  </>
                )}
              </>
            )}
          </div>
          <h1 className="font-script text-4xl sm:text-5xl font-bold text-[#3B1023] dark:text-[#FFF9F8] mt-1">
            {t.dashboard.welcome}, {user.fullName}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#3B1023]/72 dark:text-[#F8DDE3]/75">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#6B1835] dark:text-[#EAB9C6]" />
              {user.emailVerified ? t.dashboard.emailVerified : t.dashboard.emailUnverified}
            </span>
            {!user.emailVerified && (
              <button
                type="button"
                onClick={handleVerifyEmail}
                className="font-semibold text-[#6B1835] dark:text-[#F8DDE3] underline cursor-pointer"
              >
                {t.dashboard.verifyEmailBtn}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {user.role === 'donor' && (
            <button
              type="button"
              onClick={handleToggleAvailability}
              className={`h-11 px-5 rounded-full text-xs font-semibold transition-all inline-flex items-center gap-2 cursor-pointer ${
                isAvailable
                  ? 'bg-[#6B1835] text-[#FFF9F8] shadow-md'
                  : 'bg-[#FFF9F8]/80 dark:bg-[#2B0B19]/80 text-[#3B1023] dark:text-[#F8DDE3] border border-[#6B1835]/20'
              }`}
            >
              <UserCheck className="w-4 h-4" />
              <span>{isAvailable ? t.dashboard.availableState : t.dashboard.pausedState}</span>
            </button>
          )}
          <AuroraButton variant="primary" size="md" onClick={onOpenEmergency}>
            <HeartPulse className="w-4 h-4" />
            <span>{t.dashboard.createRequest}</span>
          </AuroraButton>
        </div>
      </div>

      {/* Main 2-column Dashboard Grid */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Donor: Incoming Requests */}
          {user.role === 'donor' && (
            <section className="glass-panel rounded-[2rem] p-6 space-y-4">
              <h2 className="text-xl font-semibold text-[#3B1023] dark:text-[#FFF9F8]">
                {t.dashboard.incomingRequests}
              </h2>
              {incoming.length === 0 ? (
                <p className="text-sm text-[#3B1023]/68 dark:text-[#F8DDE3]/72">{t.dashboard.noIncoming}</p>
              ) : (
                <div className="space-y-3">
                  {incoming.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-2xl border border-[#6B1835]/14 dark:border-[#F8DDE3]/14 bg-[#FFF9F8]/65 dark:bg-[#2B0B19]/55 p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-xs font-medium text-[#6B1835] dark:text-[#EAB9C6]">
                            {req.urgency_level === 'critical'
                              ? t.emergency.critical
                              : req.urgency_level === 'urgent'
                                ? t.emergency.urgent
                                : t.emergency.planned}{' '}
                            · {t.emergency.statuses[req.status]}
                          </div>
                          <div className="font-semibold text-[#3B1023] dark:text-[#FFF9F8] mt-0.5">
                            {req.hospital_name}
                          </div>
                          <div className="text-xs text-[#3B1023]/70 dark:text-[#F8DDE3]/72">
                            {req.city}, {getDistrictLabel(req.district, lang)} · {req.required_date}
                          </div>
                        </div>
                        <div className="text-2xl font-bold font-mono-num text-[#6B1835] dark:text-[#F8DDE3]">
                          {req.blood_group}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#6B1835]/10 dark:border-[#F8DDE3]/10">
                        {req.my_response === 'accepted' ? (
                          <>
                            <span className="text-xs font-semibold text-[#1E6B45] dark:text-[#86EFAC]">
                              {t.dashboard.accepted}
                            </span>
                            {req.requester_id && (
                              <AuroraButton
                                variant="secondary"
                                size="sm"
                                onClick={() => onOpenChatWith(req.requester_id!)}
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                <span>{t.nav.messages}</span>
                              </AuroraButton>
                            )}
                          </>
                        ) : req.my_response === 'declined' ? (
                          <span className="text-xs text-[#3B1023]/60 dark:text-[#F8DDE3]/60">
                            {t.dashboard.declined}
                          </span>
                        ) : (
                          <>
                            <AuroraButton
                              variant="primary"
                              size="sm"
                              onClick={() => handleRespond(req.id, 'accepted')}
                            >
                              {t.dashboard.accept}
                            </AuroraButton>
                            <button
                              type="button"
                              onClick={() => handleRespond(req.id, 'declined')}
                              className="h-[38px] px-4 rounded-full border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 text-xs font-medium cursor-pointer"
                            >
                              {t.dashboard.decline}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* My Created Requests (Requester or Donor) */}
          <section className="glass-panel rounded-[2rem] p-6 space-y-4">
            <h2 className="text-xl font-semibold text-[#3B1023] dark:text-[#FFF9F8]">
              {t.dashboard.myRequests}
            </h2>
            {myRequests.length === 0 ? (
              <p className="text-sm text-[#3B1023]/68 dark:text-[#F8DDE3]/72">{t.dashboard.noRequests}</p>
            ) : (
              <div className="space-y-4">
                {myRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-2xl border border-[#6B1835]/14 dark:border-[#F8DDE3]/14 bg-[#FFF9F8]/65 dark:bg-[#2B0B19]/55 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-medium text-[#6B1835] dark:text-[#EAB9C6]">
                          {t.emergency.statuses[req.status]} · {req.required_date}
                        </div>
                        <div className="font-semibold text-[#3B1023] dark:text-[#FFF9F8] mt-0.5">
                          {req.hospital_name}
                        </div>
                        <div className="text-xs text-[#3B1023]/72 dark:text-[#F8DDE3]/75">
                          {getDistrictLabel(req.district, lang)} · {req.units_required} {t.emergency.units}
                        </div>
                      </div>
                      <div className="text-2xl font-bold font-mono-num text-[#6B1835] dark:text-[#F8DDE3]">
                        {req.blood_group}
                      </div>
                    </div>

                    {req.responses && req.responses.length > 0 && (
                      <div className="pt-2 border-t border-[#6B1835]/10 dark:border-[#F8DDE3]/10 space-y-1.5">
                        {req.responses.map((r) => (
                          <div
                            key={r.id}
                            className="flex items-center justify-between text-xs gap-2"
                          >
                            <span>
                              <strong>{r.display_name}</strong> ({r.blood_group}) · {r.response}
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenChatWith(r.donor_id)}
                              className="text-[#6B1835] dark:text-[#EAB9C6] font-semibold underline cursor-pointer"
                            >
                              {t.search.messageDonor}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {['pending', 'notified', 'accepted', 'fulfilled'].includes(req.status) && (
                      <div className="flex flex-wrap gap-2 pt-2">
                        {req.status === 'accepted' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateStatus(req.id, 'fulfilled')}
                            className="px-3.5 py-1.5 rounded-full bg-[#6B1835]/10 dark:bg-[#F8DDE3]/14 text-xs font-semibold cursor-pointer"
                          >
                            {t.emergency.markFulfilled}
                          </button>
                        )}
                        {['accepted', 'fulfilled'].includes(req.status) && (
                          <AuroraButton
                            variant="primary"
                            size="sm"
                            onClick={() => handleUpdateStatus(req.id, 'completed')}
                          >
                            {t.emergency.markCompleted}
                          </AuroraButton>
                        )}
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(req.id, 'cancelled')}
                          className="px-3.5 py-1.5 rounded-full border border-[#6B1835]/20 text-xs font-medium cursor-pointer"
                        >
                          {t.emergency.cancelBtn}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Donation History & Certificates */}
          <section className="glass-panel rounded-[2rem] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold text-[#3B1023] dark:text-[#FFF9F8]">
                {t.dashboard.donationHistory}
              </h2>
              <span className="text-xs font-mono-num font-semibold text-[#6B1835] dark:text-[#EAB9C6]">
                {donorProfile?.donation_count ?? donations.length} {t.dashboard.totalDonations}
              </span>
            </div>
            {donations.length === 0 ? (
              <p className="text-sm text-[#3B1023]/68 dark:text-[#F8DDE3]/72">
                {lang === 'ta'
                  ? 'முடிந்த இரத்ததானங்களும் சான்றிதழ்களும் இங்கு காண்பிக்கப்படும்.'
                  : 'Completed donations and verifiable appreciation certificates appear here.'}
              </p>
            ) : (
              <div className="divide-y divide-[#6B1835]/10 dark:divide-[#F8DDE3]/12">
                {donations.map((don) => (
                  <div key={don.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div>
                      <div className="font-semibold text-[#3B1023] dark:text-[#FFF9F8]">
                        {don.hospital_name}
                      </div>
                      <div className="text-xs text-[#3B1023]/70 dark:text-[#F8DDE3]/72 font-mono-num">
                        {don.donated_at} · {don.blood_group} · {don.certificate_code}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedCert(don)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B1835] dark:text-[#EAB9C6] hover:underline cursor-pointer"
                    >
                      <Award className="w-4 h-4" />
                      <span>Certificate</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Saved Donors */}
          <section className="glass-panel rounded-[2rem] p-6 space-y-4">
            <h2 className="text-xl font-semibold text-[#3B1023] dark:text-[#FFF9F8]">
              {t.dashboard.savedDonors}
            </h2>
            {savedDonors.length === 0 ? (
              <p className="text-sm text-[#3B1023]/68 dark:text-[#F8DDE3]/72">
                {lang === 'ta' ? 'இன்னும் கொடையாளர்கள் சேமிக்கப்படவில்லை.' : 'Bookmark donors from District Search to access them quickly here.'}
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3">
                {savedDonors.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-xl border border-[#6B1835]/14 dark:border-[#F8DDE3]/14 p-3.5 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-semibold text-sm">{d.display_name}</div>
                      <div className="text-xs text-[#3B1023]/70 dark:text-[#F8DDE3]/72">
                        {d.blood_group} · {getDistrictLabel(d.district, lang)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenChatWith(d.id)}
                      className="text-xs font-semibold text-[#6B1835] dark:text-[#EAB9C6] underline cursor-pointer"
                    >
                      {t.search.messageDonor}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Notifications & Profile Editor */}
        <div className="lg:col-span-5 space-y-6">
          <section className="glass-panel rounded-[2rem] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#6B1835] dark:text-[#EAB9C6]" />
                <span>{t.dashboard.notifications}</span>
              </h2>
              <div className="flex items-center gap-3 text-xs">
                <button type="button" onClick={enableBrowserPush} className="text-[#6B1835] dark:text-[#EAB9C6] hover:underline cursor-pointer">
                  Alerts
                </button>
                <button type="button" onClick={handleMarkAllRead} className="text-[#3B1023]/70 dark:text-[#F8DDE3]/75 hover:underline cursor-pointer">
                  {t.dashboard.markAllRead}
                </button>
              </div>
            </div>

            {notifications.length === 0 ? (
              <p className="text-xs text-[#3B1023]/65 dark:text-[#F8DDE3]/70">{t.dashboard.noNotifications}</p>
            ) : (
              <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-xl p-3.5 text-xs border ${
                      n.is_read
                        ? 'border-[#6B1835]/8 dark:border-[#F8DDE3]/10 opacity-75'
                        : 'border-[#6B1835]/25 dark:border-[#F8DDE3]/25 bg-[#FFF9F8]/80 dark:bg-[#3B1023]/75'
                    }`}
                  >
                    <div className="font-semibold text-[#3B1023] dark:text-[#FFF9F8]">
                      {lang === 'ta' ? n.title_ta : n.title_en}
                    </div>
                    <p className="mt-1 text-[#3B1023]/75 dark:text-[#F8DDE3]/78 leading-relaxed">
                      {lang === 'ta' ? n.body_ta : n.body_en}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <form onSubmit={handleSaveProfile} className="glass-panel rounded-[2rem] p-6 space-y-4">
            <h2 className="text-lg font-semibold">{t.dashboard.profileTitle}</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">{t.auth.fullName}</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{t.auth.phone}</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full h-10 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.auth.district}</label>
                  <select
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full h-10 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-2.5 text-sm"
                  >
                    {TAMIL_NADU_DISTRICTS.map((d) => (
                      <option key={d.name} value={d.name}>
                        {getDistrictLabel(d.name, lang)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.auth.city}</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full h-10 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-3 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.auth.town}</label>
                  <input
                    value={town}
                    onChange={(e) => setTown(e.target.value)}
                    className="w-full h-10 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.auth.village}</label>
                  <input
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    className="w-full h-10 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-3 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.auth.pincode}</label>
                  <input
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    className="w-full h-10 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-3 text-sm font-mono-num"
                  />
                </div>
                {user.role === 'donor' && (
                  <div>
                    <label className="block text-xs font-semibold mb-1">{t.auth.bloodGroup}</label>
                    <select
                      value={bloodGroup}
                      onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
                      className="w-full h-10 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-2.5 text-sm"
                    >
                      {BLOOD_GROUPS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              {user.role === 'donor' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold mb-1">{t.search.lastDonation}</label>
                    <input
                      type="date"
                      value={lastDonationDate}
                      onChange={(e) => setLastDonationDate(e.target.value)}
                      className="w-full h-10 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-3 text-sm font-mono-num"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hideDir}
                      onChange={(e) => setHideDir(e.target.checked)}
                      className="accent-[#6B1835] w-4 h-4"
                    />
                    <span>{t.dashboard.privacyHide}</span>
                  </label>
                </>
              )}
            </div>
            {profileNotice && (
              <p className="text-xs font-medium text-[#1E6B45] dark:text-[#86EFAC]">{profileNotice}</p>
            )}
            <AuroraButton type="submit" variant="primary" disabled={saving} className="w-full">
              <span>{saving ? t.common.loading : t.dashboard.saveProfile}</span>
            </AuroraButton>
          </form>
        </div>
      </div>

      {/* Donation Certificate Modal */}
      {selectedCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B1023]/65 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-[2rem] bg-[#FFF9F8] text-[#3B1023] p-8 border-2 border-[#6B1835] shadow-2xl text-center space-y-4">
            <div className="font-script text-4xl font-bold text-[#6B1835]">LIFELINE AI</div>
            <div className="text-xs tracking-widest uppercase text-[#6B1835]/80">
              Certificate of Voluntary Blood Donation Appreciation
            </div>
            <div className="text-2xl font-bold pt-2">{user.fullName}</div>
            <p className="text-sm text-[#3B1023]/78 leading-relaxed">
              Recognized for supporting voluntary blood group <strong>{selectedCert.blood_group}</strong> care at{' '}
              <strong>{selectedCert.hospital_name}</strong> on{' '}
              <span className="font-mono-num">{selectedCert.donated_at}</span>.
            </p>
            <div className="pt-2 text-xs font-mono-num text-[#6B1835]">
              {t.dashboard.certificateCode}: {selectedCert.certificate_code}
            </div>
            <div className="pt-4 flex justify-center gap-3">
              <AuroraButton variant="primary" size="sm" onClick={() => window.print()}>
                Print Certificate
              </AuroraButton>
              <AuroraButton variant="secondary" size="sm" onClick={() => setSelectedCert(null)}>
                {t.common.close}
              </AuroraButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
