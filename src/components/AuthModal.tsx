import { AnimatePresence, motion } from 'framer-motion';
import { ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Language } from '../i18n/translations';
import { TRANSLATIONS } from '../i18n/translations';
import type { AuthUser, DonorProfile } from '../lib/types';
import {
  BLOOD_GROUPS,
  getDistrictLabel,
  TAMIL_NADU_DISTRICTS,
  type BloodGroup,
} from '../shared/districts';
import { AuroraButton } from './AuroraButton';

interface AuthModalProps {
  open: boolean;
  initialMode: 'login' | 'register';
  lang: Language;
  adminSetupRequired: boolean;
  onClose: () => void;
  onSuccess: (token: string, user: AuthUser, donorProfile: DonorProfile | null) => void;
}

export function AuthModal({
  open,
  initialMode,
  lang,
  adminSetupRequired,
  onClose,
  onSuccess,
}: AuthModalProps) {
  const t = TRANSLATIONS[lang];
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(initialMode);
  const [role, setRole] = useState<'donor' | 'requester' | 'admin'>('donor');

  // Common fields
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [district, setDistrict] = useState('Tirunelveli');
  const [city, setCity] = useState('Palayamkottai');
  const [town, setTown] = useState('');
  const [village, setVillage] = useState('');
  const [pincode, setPincode] = useState('627002');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>('O+');
  const [dob, setDob] = useState('1996-05-15');
  const [isAvailable, setIsAvailable] = useState(true);
  const [preferredLanguage, setPreferredLanguage] = useState<Language>(lang);
  const [consent, setConsent] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [needsAdminSetup, setNeedsAdminSetup] = useState(adminSetupRequired);

  useEffect(() => {
    setMode(initialMode);
    setPreferredLanguage(lang);
    setError('');
    setNotice('');
  }, [initialMode, lang, open]);

  useEffect(() => {
    setNeedsAdminSetup(adminSetupRequired);
  }, [adminSetupRequired]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'forgot') {
        const res = await fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || t.common.error);
        setNotice(body.message);
        return;
      }

      if (mode === 'login') {
        if (role === 'admin' && needsAdminSetup) {
          const res = await fetch('/api/auth/admin-claim', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fullName, email, password, district }),
          });
          const body = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(body.error || t.common.error);
          setNeedsAdminSetup(false);
          onSuccess(body.token, body.user, null);
          onClose();
          return;
        }
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, role }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || t.common.error);
        onSuccess(body.token, body.user, body.donorProfile || null);
        onClose();
        return;
      }

      // Register Donor or Requester
      if (role === 'donor') {
        if (!consent) {
          throw new Error(
            lang === 'ta'
              ? 'தொடர சம்மதப் பெட்டியைத் தேர்ந்தெடுக்கவும்.'
              : 'Please accept the donation request consent checkbox.'
          );
        }
        const res = await fetch('/api/auth/register-donor', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName,
            email,
            password,
            phone,
            bloodGroup,
            dateOfBirth: dob,
            district,
            city,
            town: town.trim() || undefined,
            village: village.trim() || undefined,
            pincode,
            isAvailable,
            preferredLanguage,
            consentGiven: true,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || t.common.error);
        onSuccess(body.token, body.user, body.donorProfile || null);
        onClose();
      } else {
        const res = await fetch('/api/auth/register-requester', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName,
            email,
            password,
            phone,
            district,
            city,
            pincode,
            preferredLanguage,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || t.common.error);
        onSuccess(body.token, body.user, null);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3B1023]/60 backdrop-blur-sm p-4 overflow-y-auto"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-[2rem] bg-[#FFF9F8] dark:bg-[#260916] border border-[#6B1835]/18 dark:border-[#F8DDE3]/18 p-6 sm:p-8 shadow-2xl text-[#3B1023] dark:text-[#FFF9F8]"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label={t.common.close}
              className="absolute top-5 right-5 h-9 w-9 rounded-full inline-flex items-center justify-center hover:bg-[#6B1835]/10 dark:hover:bg-[#F8DDE3]/10 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <h2 className="font-script text-4xl font-bold text-[#6B1835] dark:text-[#F8DDE3]">
              {mode === 'forgot'
                ? t.auth.forgotPassword
                : mode === 'login'
                  ? role === 'admin' && needsAdminSetup
                    ? t.auth.adminSetupTitle
                    : t.auth.loginTitle
                  : t.auth.registerTitle}
            </h2>

            {mode !== 'forgot' && (
              <div className="mt-5 flex items-center gap-1 p-1 rounded-full bg-[#F8DDE3]/70 dark:bg-[#3B1023]/80">
                {(['donor', 'requester', 'admin'] as const)
                  .filter((r) => mode === 'login' || r !== 'admin')
                  .map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        setRole(r);
                        setError('');
                      }}
                      className={`flex-1 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                        role === r
                          ? 'bg-[#6B1835] text-[#FFF9F8]'
                          : 'text-[#3B1023]/75 dark:text-[#F8DDE3]/80'
                      }`}
                    >
                      {r === 'donor'
                        ? t.auth.donorTab
                        : r === 'requester'
                          ? t.auth.requesterTab
                          : t.auth.adminTab}
                    </button>
                  ))}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {mode === 'login' && role === 'admin' && needsAdminSetup && (
                <div className="rounded-xl bg-[#F8DDE3]/60 dark:bg-[#3B1023]/60 p-3.5 text-xs text-[#3B1023]/85 dark:text-[#F8DDE3]/85 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 shrink-0 text-[#6B1835] dark:text-[#EAB9C6] mt-0.5" />
                  <span>{t.auth.adminSetupDesc}</span>
                </div>
              )}

              {(mode === 'register' || (mode === 'login' && role === 'admin' && needsAdminSetup)) && (
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.auth.fullName}</label>
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-white/85 dark:bg-[#1E0611]/70 px-3 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">{t.auth.email}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-white/85 dark:bg-[#1E0611]/70 px-3 text-sm"
                />
              </div>

              {mode !== 'forgot' && (
                <div>
                  <label className="block text-xs font-semibold mb-1">{t.auth.password}</label>
                  <input
                    type="password"
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-white/85 dark:bg-[#1E0611]/70 px-3 text-sm"
                  />
                </div>
              )}

              {mode === 'register' && (
                <>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">{t.auth.phone}</label>
                      <input
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91"
                        className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-white/85 dark:bg-[#1E0611]/70 px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">{t.auth.preferredLang}</label>
                      <select
                        value={preferredLanguage}
                        onChange={(e) => setPreferredLanguage(e.target.value as Language)}
                        className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-white/85 dark:bg-[#1E0611]/70 px-3 text-sm"
                      >
                        <option value="en">English</option>
                        <option value="ta">தமிழ் (Tamil)</option>
                      </select>
                    </div>
                  </div>

                  {role === 'donor' && (
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold mb-1">{t.auth.bloodGroup}</label>
                        <select
                          value={bloodGroup}
                          onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
                          className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-white/85 dark:bg-[#1E0611]/70 px-3 text-sm"
                        >
                          {BLOOD_GROUPS.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">{t.auth.dob}</label>
                        <input
                          type="date"
                          required
                          value={dob}
                          onChange={(e) => setDob(e.target.value)}
                          className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-white/85 dark:bg-[#1E0611]/70 px-3 text-sm font-mono-num"
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold mb-1">{t.auth.district}</label>
                      <select
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-white/85 dark:bg-[#1E0611]/70 px-2.5 text-sm"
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
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-white/85 dark:bg-[#1E0611]/70 px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">{t.auth.pincode}</label>
                      <input
                        required={role === 'donor'}
                        pattern="\d{6}"
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value)}
                        className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-white/85 dark:bg-[#1E0611]/70 px-3 text-sm font-mono-num"
                      />
                    </div>
                  </div>

                  {role === 'donor' && (
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold mb-1">{t.auth.town}</label>
                        <input
                          value={town}
                          onChange={(e) => setTown(e.target.value)}
                          placeholder="e.g. Palayamkottai"
                          className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-white/85 dark:bg-[#1E0611]/70 px-3 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold mb-1">{t.auth.village}</label>
                        <input
                          value={village}
                          onChange={(e) => setVillage(e.target.value)}
                          placeholder="Optional"
                          className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-white/85 dark:bg-[#1E0611]/70 px-3 text-sm"
                        />
                      </div>
                    </div>
                  )}

                  {role === 'donor' && (
                    <div className="space-y-2.5 pt-1 text-xs">
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={isAvailable}
                          onChange={(e) => setIsAvailable(e.target.checked)}
                          className="accent-[#6B1835] w-4 h-4 mt-0.5"
                        />
                        <span>{t.auth.availableNow}</span>
                      </label>
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={consent}
                          onChange={(e) => setConsent(e.target.checked)}
                          className="accent-[#6B1835] w-4 h-4 mt-0.5"
                        />
                        <span className="leading-relaxed">{t.auth.consent}</span>
                      </label>
                    </div>
                  )}
                </>
              )}

              {error && <p className="text-xs font-medium text-[#8B1D3B] dark:text-[#FDA4AF]">{error}</p>}
              {notice && <p className="text-xs font-medium text-[#1E6B45] dark:text-[#86EFAC]">{notice}</p>}

              <AuroraButton type="submit" variant="primary" size="lg" disabled={loading} className="w-full">
                <span>
                  {loading
                    ? t.common.loading
                    : mode === 'forgot'
                      ? t.auth.resetBtn
                      : mode === 'login'
                        ? role === 'admin' && needsAdminSetup
                          ? t.auth.adminClaimBtn
                          : t.auth.signInBtn
                        : role === 'donor'
                          ? t.auth.registerDonorBtn
                          : t.auth.registerRequesterBtn}
                </span>
              </AuroraButton>
            </form>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B1835] dark:text-[#EAB9C6]">
              {mode === 'login' && (
                <>
                  <button type="button" onClick={() => setMode('forgot')} className="hover:underline cursor-pointer">
                    {t.auth.forgotPassword}
                  </button>
                  <button type="button" onClick={() => { setMode('register'); setRole('donor'); }} className="hover:underline cursor-pointer">
                    {t.auth.switchToRegister}
                  </button>
                </>
              )}
              {mode === 'register' && (
                <button type="button" onClick={() => setMode('login')} className="hover:underline cursor-pointer">
                  {t.auth.switchToLogin}
                </button>
              )}
              {mode === 'forgot' && (
                <button type="button" onClick={() => setMode('login')} className="hover:underline cursor-pointer">
                  {t.auth.backToLogin}
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
