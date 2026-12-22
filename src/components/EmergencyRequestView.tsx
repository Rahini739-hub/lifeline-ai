import { CheckCircle2, HeartPulse, MapPin, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Language } from '../i18n/translations';
import { TRANSLATIONS } from '../i18n/translations';
import type { AuthUser, EmergencyRequestRecord } from '../lib/types';
import {
  BLOOD_GROUPS,
  getDistrictLabel,
  TAMIL_NADU_DISTRICTS,
  type BloodGroup,
} from '../shared/districts';
import { AuroraButton } from './AuroraButton';

interface EmergencyRequestViewProps {
  lang: Language;
  token: string | null;
  user: AuthUser | null;
  initialDistrict?: string;
  initialBloodGroup?: BloodGroup;
  onRequireLogin: () => void;
  onRequestCreated: () => void;
}

const PIPELINE: Array<EmergencyRequestRecord['status']> = [
  'pending',
  'notified',
  'accepted',
  'fulfilled',
  'completed',
];

export function EmergencyRequestView({
  lang,
  token,
  user,
  initialDistrict = 'Tirunelveli',
  initialBloodGroup = 'O+',
  onRequireLogin,
  onRequestCreated,
}: EmergencyRequestViewProps) {
  const t = TRANSLATIONS[lang];
  const [patientName, setPatientName] = useState('');
  const [contactName, setContactName] = useState(user?.fullName || '');
  const [contactPhone, setContactPhone] = useState(user?.phone || '');
  const [bloodGroup, setBloodGroup] = useState<BloodGroup>(initialBloodGroup);
  const [unitsRequired, setUnitsRequired] = useState(1);
  const [hospitalName, setHospitalName] = useState('');
  const [hospitalLocation, setHospitalLocation] = useState('');
  const [district, setDistrict] = useState(initialDistrict);
  const [city, setCity] = useState(user?.city || 'Palayamkottai');
  const [urgencyLevel, setUrgencyLevel] = useState<'critical' | 'urgent' | 'planned'>('urgent');
  const [requiredDate, setRequiredDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    request: EmergencyRequestRecord;
    notifiedCount: number;
    noMatchesInDistrict: boolean;
    nearbyDistricts: string[];
  } | null>(null);
  const [expanding, setExpanding] = useState(false);

  const [feedDistrict, setFeedDistrict] = useState('');
  const [publicFeed, setPublicFeed] = useState<EmergencyRequestRecord[]>([]);

  useEffect(() => {
    if (user) {
      setContactName((prev) => prev || user.fullName);
      setContactPhone((prev) => prev || user.phone || '');
    }
  }, [user]);

  const loadFeed = async (target: string) => {
    const query = target ? `?district=${encodeURIComponent(target)}` : '';
    const res = await fetch(`/api/requests/public${query}`);
    if (res.ok) {
      const data = await res.json();
      setPublicFeed(data.requests || []);
    }
  };

  useEffect(() => {
    loadFeed(feedDistrict);
  }, [feedDistrict]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) {
      onRequireLogin();
      return;
    }
    setSubmitting(true);
    setError('');
    setResult(null);
    try {
      const res = await fetch('/api/requests', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          patientName,
          contactName,
          contactPhone,
          bloodGroup,
          unitsRequired,
          hospitalName,
          hospitalLocation,
          district,
          city,
          urgencyLevel,
          requiredDate,
          notes,
          expandNearby: false,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || t.common.error);
      setResult(body);
      setPatientName('');
      setHospitalName('');
      setHospitalLocation('');
      setNotes('');
      loadFeed(feedDistrict);
      onRequestCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleExpandNearby = async () => {
    if (!result || !token) return;
    setExpanding(true);
    try {
      const res = await fetch(`/api/requests/${result.request.id}/expand-nearby`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) {
        setResult({
          ...result,
          notifiedCount: body.totalNotified ?? result.notifiedCount,
          noMatchesInDistrict: false,
          request: {
            ...result.request,
            expanded_nearby: 1,
            status: body.totalNotified > 0 ? 'notified' : result.request.status,
          },
        });
        loadFeed(feedDistrict);
      }
    } finally {
      setExpanding(false);
    }
  };

  const stageIndex = (status: EmergencyRequestRecord['status']) => PIPELINE.indexOf(status);

  return (
    <div className="mx-auto max-w-[1260px] px-4 sm:px-6 pt-4 pb-16 space-y-8">
      <div>
        <h1 className="font-script text-4xl sm:text-5xl font-bold text-[#6B1835] dark:text-[#F8DDE3]">
          {t.emergency.title}
        </h1>
        <p className="text-sm text-[#3B1023]/75 dark:text-[#F8DDE3]/78 mt-1.5 max-w-2xl">
          {t.emergency.subtitle}
        </p>
      </div>

      {/* Request Result Banner */}
      {result && (
        <div className="glass-panel rounded-[2rem] p-6 space-y-4 border-[#6B1835]/30">
          <div className="flex items-start gap-3">
            {result.noMatchesInDistrict ? (
              <ShieldAlert className="w-6 h-6 text-[#8B1D3B] dark:text-[#FDA4AF] shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-6 h-6 text-[#1E6B45] dark:text-[#86EFAC] shrink-0 mt-0.5" />
            )}
            <div className="space-y-1.5 flex-1">
              <h3 className="text-lg font-semibold text-[#3B1023] dark:text-[#FFF9F8]">
                {result.noMatchesInDistrict ? t.emergency.noMatchTitle : t.emergency.successTitle}
              </h3>
              {result.noMatchesInDistrict ? (
                <>
                  <p className="text-sm text-[#3B1023]/78 dark:text-[#F8DDE3]/80">
                    {t.emergency.noMatchBody}
                  </p>
                  {result.nearbyDistricts.length > 0 && (
                    <div className="pt-2">
                      <AuroraButton
                        variant="primary"
                        size="sm"
                        disabled={expanding}
                        onClick={handleExpandNearby}
                      >
                        <span>
                          {expanding ? t.common.loading : t.emergency.expandConfirmBtn} (
                          {result.nearbyDistricts.map((d) => getDistrictLabel(d, lang)).join(', ')})
                        </span>
                      </AuroraButton>
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm text-[#3B1023]/80 dark:text-[#F8DDE3]/85">
                  <strong className="font-mono-num">{result.notifiedCount}</strong>{' '}
                  {t.emergency.notifiedMsg} {getDistrictLabel(result.request.district, lang)}.
                </p>
              )}
              <p className="text-xs text-[#3B1023]/65 dark:text-[#F8DDE3]/68 pt-1">
                {t.emergency.disclaimer}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Emergency Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-7 glass-panel rounded-[2rem] p-6 sm:p-8 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-[#3B1023] dark:text-[#FFF9F8]">
              {t.emergency.formTitle}
            </h2>
            {!user && (
              <button
                type="button"
                onClick={onRequireLogin}
                className="text-xs font-semibold text-[#6B1835] dark:text-[#F8DDE3] underline cursor-pointer"
              >
                {t.nav.login}
              </button>
            )}
          </div>

          {!user && (
            <div className="rounded-xl bg-[#EAB9C6]/35 dark:bg-[#6B1835]/30 p-3.5 text-xs text-[#3B1023] dark:text-[#F8DDE3]">
              {t.emergency.needLogin}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[#3B1023]/80 dark:text-[#F8DDE3]/85">
                {t.emergency.patientName}
              </label>
              <input
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/95 dark:bg-[#2B0B19]/90 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[#3B1023]/80 dark:text-[#F8DDE3]/85">
                {t.emergency.contactName}
              </label>
              <input
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/95 dark:bg-[#2B0B19]/90 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[#3B1023]/80 dark:text-[#F8DDE3]/85">
                {t.emergency.contactPhone}
              </label>
              <input
                required
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91"
                className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/95 dark:bg-[#2B0B19]/90 px-3 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1.5 text-[#3B1023]/80 dark:text-[#F8DDE3]/85">
                  {t.emergency.bloodGroup}
                </label>
                <select
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value as BloodGroup)}
                  className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/95 dark:bg-[#2B0B19]/90 px-3 text-sm"
                >
                  {BLOOD_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5 text-[#3B1023]/80 dark:text-[#F8DDE3]/85">
                  {t.emergency.unitsRequired}
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  required
                  value={unitsRequired}
                  onChange={(e) => setUnitsRequired(Number(e.target.value))}
                  className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/95 dark:bg-[#2B0B19]/90 px-3 text-sm font-mono-num"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[#3B1023]/80 dark:text-[#F8DDE3]/85">
                {t.emergency.hospitalName}
              </label>
              <input
                required
                value={hospitalName}
                onChange={(e) => setHospitalName(e.target.value)}
                className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/95 dark:bg-[#2B0B19]/90 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[#3B1023]/80 dark:text-[#F8DDE3]/85">
                {t.emergency.hospitalLocation}
              </label>
              <input
                required
                value={hospitalLocation}
                onChange={(e) => setHospitalLocation(e.target.value)}
                className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/95 dark:bg-[#2B0B19]/90 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[#3B1023]/80 dark:text-[#F8DDE3]/85">
                {t.emergency.district}
              </label>
              <select
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/95 dark:bg-[#2B0B19]/90 px-3 text-sm"
              >
                {TAMIL_NADU_DISTRICTS.map((d) => (
                  <option key={d.name} value={d.name}>
                    {getDistrictLabel(d.name, lang)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[#3B1023]/80 dark:text-[#F8DDE3]/85">
                {t.emergency.city}
              </label>
              <input
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/95 dark:bg-[#2B0B19]/90 px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[#3B1023]/80 dark:text-[#F8DDE3]/85">
                {t.emergency.urgencyLevel}
              </label>
              <select
                value={urgencyLevel}
                onChange={(e) => setUrgencyLevel(e.target.value as 'critical' | 'urgent' | 'planned')}
                className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/95 dark:bg-[#2B0B19]/90 px-3 text-sm"
              >
                <option value="critical">{t.emergency.critical}</option>
                <option value="urgent">{t.emergency.urgent}</option>
                <option value="planned">{t.emergency.planned}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[#3B1023]/80 dark:text-[#F8DDE3]/85">
                {t.emergency.requiredDate}
              </label>
              <input
                type="date"
                required
                value={requiredDate}
                onChange={(e) => setRequiredDate(e.target.value)}
                className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/95 dark:bg-[#2B0B19]/90 px-3 text-sm font-mono-num"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5 text-[#3B1023]/80 dark:text-[#F8DDE3]/85">
              {t.emergency.notes}
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.emergency.notesPlaceholder}
              className="w-full rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/95 dark:bg-[#2B0B19]/90 p-3 text-sm"
            />
          </div>

          {error && <p className="text-xs font-medium text-[#8B1D3B] dark:text-[#FDA4AF]">{error}</p>}

          <AuroraButton type="submit" variant="primary" size="lg" disabled={submitting} className="w-full">
            <HeartPulse className="w-4 h-4" />
            <span>{submitting ? t.emergency.submitting : t.emergency.submitBtn}</span>
          </AuroraButton>

          <p className="text-xs text-[#3B1023]/65 dark:text-[#F8DDE3]/68 leading-relaxed">
            {t.emergency.disclaimer}
          </p>
        </form>

        {/* Live District Emergency Feed */}
        <div className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold text-[#3B1023] dark:text-[#FFF9F8]">
              {t.emergency.recentTitle}
            </h2>
            <select
              value={feedDistrict}
              onChange={(e) => setFeedDistrict(e.target.value)}
              className="h-9 rounded-full border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-3 text-xs"
            >
              <option value="">{t.search.allDistricts}</option>
              {TAMIL_NADU_DISTRICTS.map((d) => (
                <option key={d.name} value={d.name}>
                  {getDistrictLabel(d.name, lang)}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-3">
            {publicFeed.length === 0 ? (
              <div className="glass-panel rounded-2xl p-6 text-sm text-[#3B1023]/70 dark:text-[#F8DDE3]/75 text-center">
                {lang === 'ta' ? 'இந்த மாவட்டத்தில் பதிவுகள் இல்லை.' : 'No requests recorded for this district yet.'}
              </div>
            ) : (
              publicFeed.map((req) => {
                const idx = stageIndex(req.status);
                return (
                  <div key={req.id} className="glass-panel rounded-2xl p-5 space-y-3">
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
                        <h3 className="text-base font-semibold text-[#3B1023] dark:text-[#FFF9F8] mt-1">
                          {req.hospital_name}
                        </h3>
                        <p className="text-xs text-[#3B1023]/72 dark:text-[#F8DDE3]/75 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3.5 h-3.5" />
                          {req.city}, {getDistrictLabel(req.district, lang)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-2xl font-bold font-mono-num text-[#6B1835] dark:text-[#F8DDE3]">
                          {req.blood_group}
                        </div>
                        <div className="text-xs text-[#3B1023]/65 dark:text-[#F8DDE3]/68 font-mono-num">
                          {req.units_required} {t.emergency.units}
                        </div>
                      </div>
                    </div>

                    {/* Lifecycle progress indicator */}
                    {req.status !== 'cancelled' && (
                      <div className="pt-2">
                        <div className="grid grid-cols-5 gap-1">
                          {PIPELINE.map((st, sIdx) => (
                            <div
                              key={st}
                              className={`h-1.5 rounded-full ${
                                sIdx <= idx ? 'bg-[#6B1835] dark:bg-[#F8DDE3]' : 'bg-[#6B1835]/15 dark:bg-[#F8DDE3]/15'
                              }`}
                            />
                          ))}
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#3B1023]/60 dark:text-[#F8DDE3]/65">
                          <span>{t.emergency.statuses.pending}</span>
                          <span>{t.emergency.statuses.accepted}</span>
                          <span>{t.emergency.statuses.completed}</span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
