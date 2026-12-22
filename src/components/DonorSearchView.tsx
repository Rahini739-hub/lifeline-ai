import { motion } from 'framer-motion';
import {
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  HeartPulse,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { Language } from '../i18n/translations';
import { TRANSLATIONS } from '../i18n/translations';
import type { AuthUser, DonorCandidate, FocusCenter, LocationSuggestion, PublicStats } from '../lib/types';
import {
  BLOOD_GROUPS,
  getDistrictLabel,
  TAMIL_NADU_DISTRICTS,
  type BloodGroup,
} from '../shared/districts';
import { AuroraButton } from './AuroraButton';
import { DistrictMap } from './DistrictMap';
import { LocationAutocomplete } from './LocationAutocomplete';

interface DonorSearchViewProps {
  lang: Language;
  token: string | null;
  user: AuthUser | null;
  stats: PublicStats | null;
  initialDistrict?: string;
  initialLocationQuery?: string;
  initialBloodGroup?: BloodGroup;
  onMessageDonor: (donor: DonorCandidate) => void;
  onRequestBlood: (district: string, bloodGroup?: BloodGroup) => void;
  onRequireLogin: () => void;
}

const MATCHED_BY_LABELS: Record<string, { en: string; ta: string }> = {
  district: { en: 'District match', ta: 'மாவட்டப் பொருத்தம்' },
  city: { en: 'City match', ta: 'நகரப் பொருத்தம்' },
  town: { en: 'Town match', ta: 'நகராட்சிப் பொருத்தம்' },
  village: { en: 'Village match', ta: 'கிராமப் பொருத்தம்' },
  pincode: { en: 'Pincode match', ta: 'பின்கோடு பொருத்தம்' },
  nearby: { en: 'Nearby area', ta: 'அருகிலுள்ள பகுதி' },
};

export function DonorSearchView({
  lang,
  token,
  user,
  stats,
  initialDistrict = 'Tirunelveli',
  initialLocationQuery = '',
  initialBloodGroup,
  onMessageDonor,
  onRequestBlood,
  onRequireLogin,
}: DonorSearchViewProps) {
  const t = TRANSLATIONS[lang];
  const [district, setDistrict] = useState(initialLocationQuery ? '' : initialDistrict);
  const [locationQuery, setLocationQuery] = useState(initialLocationQuery);
  const [bloodGroup, setBloodGroup] = useState<string>(initialBloodGroup || '');
  const [pincode, setPincode] = useState('');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [includeCompatible, setIncludeCompatible] = useState(true);
  const [maxDistance, setMaxDistance] = useState('');
  const [expandNearby, setExpandNearby] = useState(false);
  const [displayMode, setDisplayMode] = useState<'list' | 'map'>('list');

  const [donors, setDonors] = useState<DonorCandidate[]>([]);
  const [exactEmpty, setExactEmpty] = useState(false);
  const [expandedApplied, setExpandedApplied] = useState(false);
  const [nearbyDistricts, setNearbyDistricts] = useState<string[]>([]);
  const [activeQueryLabel, setActiveQueryLabel] = useState<string | null>(null);
  const [focusCenter, setFocusCenter] = useState<FocusCenter | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());

  // Server-side AI coordination guidance
  const [aiInsight, setAiInsight] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const fetchSaved = useCallback(async () => {
    if (!token) {
      setSavedIds(new Set());
      return;
    }
    try {
      const res = await fetch('/api/donors/saved', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setSavedIds(new Set((data.savedDonors || []).map((d: { id: string }) => d.id)));
      }
    } catch {
      // ignore
    }
  }, [token]);

  useEffect(() => {
    fetchSaved();
  }, [fetchSaved]);

  const runSearch = useCallback(
    async (opts?: {
      expand?: boolean;
      districtOverride?: string;
      locationOverride?: string;
      pincodeOverride?: string;
    }) => {
      const targetDistrict = opts?.districtOverride !== undefined ? opts.districtOverride : district;
      const targetLocation = opts?.locationOverride !== undefined ? opts.locationOverride : locationQuery;
      const targetPincode = opts?.pincodeOverride !== undefined ? opts.pincodeOverride : pincode;
      const shouldExpand = opts?.expand !== undefined ? opts.expand : expandNearby;

      setLoading(true);
      setError('');
      try {
        const params = new URLSearchParams();
        if (targetDistrict) params.set('district', targetDistrict);
        if (targetLocation.trim()) params.set('location', targetLocation.trim());
        if (targetPincode.trim()) params.set('pincode', targetPincode.trim());
        if (bloodGroup) params.set('bloodGroup', bloodGroup);
        if (availableOnly) params.set('available', 'true');
        if (verifiedOnly) params.set('verified', 'true');
        if (includeCompatible) params.set('includeCompatible', 'true');
        if (maxDistance) params.set('maxDistance', maxDistance);
        if (shouldExpand) params.set('expandNearby', 'true');

        const res = await fetch(`/api/donors?${params.toString()}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || t.common.error);
        }
        const data = await res.json();
        setDonors(data.donors || []);
        setExactEmpty(Boolean(data.exactLocationEmpty ?? data.exactDistrictEmpty));
        setExpandedApplied(Boolean(data.expandedNearby));
        setNearbyDistricts(data.nearbyDistricts || []);
        setActiveQueryLabel(data.queryLabel || targetLocation || targetPincode || targetDistrict || null);
        setFocusCenter(data.focusCenter || null);
      } catch (err) {
        setError(err instanceof Error ? err.message : t.common.error);
      } finally {
        setLoading(false);
      }
    },
    [
      availableOnly,
      bloodGroup,
      district,
      expandNearby,
      includeCompatible,
      locationQuery,
      maxDistance,
      pincode,
      t.common.error,
      token,
      verifiedOnly,
    ]
  );

  // Sync incoming landing-page quick search seed
  useEffect(() => {
    if (initialLocationQuery) {
      setLocationQuery(initialLocationQuery);
      setDistrict('');
      setPincode('');
      setExpandNearby(false);
      runSearch({ expand: false, districtOverride: '', locationOverride: initialLocationQuery, pincodeOverride: '' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLocationQuery]);

  // Run strict backend search whenever primary dropdown/checkbox filters change
  useEffect(() => {
    runSearch({ expand: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [district, bloodGroup, availableOnly, verifiedOnly, includeCompatible, maxDistance]);

  const handleSuggestionSelect = (item: LocationSuggestion) => {
    setExpandNearby(false);
    setAiInsight('');
    if (item.type === 'district') {
      setDistrict(item.district);
      setLocationQuery(item.label);
      setPincode('');
      runSearch({ expand: false, districtOverride: item.district, locationOverride: '', pincodeOverride: '' });
    } else if (item.type === 'pincode' && item.pincode) {
      setDistrict(item.district);
      setLocationQuery(item.pincode);
      setPincode(item.pincode);
      runSearch({
        expand: false,
        districtOverride: item.district,
        locationOverride: '',
        pincodeOverride: item.pincode,
      });
    } else {
      const nextLoc = item.city || item.label;
      setDistrict(item.district);
      setLocationQuery(nextLoc);
      setPincode('');
      runSearch({
        expand: false,
        districtOverride: item.district,
        locationOverride: nextLoc,
        pincodeOverride: '',
      });
    }
  };

  const handleToggleSave = async (donorId: string) => {
    if (!token) {
      onRequireLogin();
      return;
    }
    try {
      const res = await fetch(`/api/donors/${donorId}/save`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setSavedIds((prev) => {
          const next = new Set(prev);
          if (data.saved) next.add(donorId);
          else next.delete(donorId);
          return next;
        });
      }
    } catch {
      // ignore
    }
  };

  const handleAiInsight = async () => {
    const targetDist = district || (donors[0]?.district ?? '');
    if (!targetDist || !bloodGroup) {
      setAiError(
        lang === 'ta'
          ? 'வழிகாட்டலைப் பெற மாவட்டம் மற்றும் இரத்தப் பிரிவைத் தேர்ந்தெடுக்கவும்.'
          : 'Select both a district and blood group to generate coordination guidance.'
      );
      return;
    }
    setAiLoading(true);
    setAiError('');
    setAiInsight('');
    try {
      const res = await fetch('/api/ai/match-insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ district: targetDist, bloodGroup, language: lang }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || t.common.error);
      }
      setAiInsight(body.insight || '');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : t.common.error);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1260px] px-4 sm:px-6 pt-4 pb-16 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-script text-4xl sm:text-5xl font-bold text-[#6B1835] dark:text-[#F8DDE3]">
            {t.search.title}
          </h1>
          <p className="text-sm text-[#3B1023]/75 dark:text-[#F8DDE3]/78 mt-1.5 max-w-2xl">
            {t.search.subtitle}
          </p>
        </div>
        <div className="inline-flex items-center p-1 rounded-full glass-panel self-start">
          <button
            type="button"
            onClick={() => setDisplayMode('list')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              displayMode === 'list'
                ? 'bg-[#6B1835] text-[#FFF9F8]'
                : 'text-[#3B1023]/75 dark:text-[#F8DDE3]/80'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            {t.search.listToggle}
          </button>
          <button
            type="button"
            onClick={() => setDisplayMode('map')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              displayMode === 'map'
                ? 'bg-[#6B1835] text-[#FFF9F8]'
                : 'text-[#3B1023]/75 dark:text-[#F8DDE3]/80'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            {t.search.mapToggle}
          </button>
        </div>
      </div>

      {/* Filter Panel */}
      <div className="glass-panel rounded-[2rem] p-5 sm:p-6 space-y-4">
        {/* Primary Location Autocomplete Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-6">
            <label className="block text-xs font-semibold text-[#3B1023]/80 dark:text-[#F8DDE3]/85 mb-1.5">
              {t.search.locationLabel}
            </label>
            <LocationAutocomplete
              value={locationQuery}
              onChange={(val) => {
                setLocationQuery(val);
                if (!val.trim()) {
                  setPincode('');
                }
              }}
              onSelect={handleSuggestionSelect}
              onClear={() => {
                setLocationQuery('');
                setPincode('');
                setExpandNearby(false);
                runSearch({ expand: false, locationOverride: '', pincodeOverride: '' });
              }}
              onSubmit={() => {
                setExpandNearby(false);
                runSearch({ expand: false });
              }}
              lang={lang}
              placeholder={t.search.locationPlaceholder}
            />
          </div>

          <div className="lg:col-span-3">
            <label className="block text-xs font-semibold text-[#3B1023]/80 dark:text-[#F8DDE3]/85 mb-1.5">
              {t.search.pincode}
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={pincode}
              onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setExpandNearby(false);
                  runSearch({ expand: false });
                }
              }}
              placeholder={t.search.pincodePlaceholder}
              className="w-full h-[46px] rounded-2xl border border-[#6B1835]/18 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/85 px-3.5 text-sm font-mono-num text-[#3B1023] dark:text-[#FFF9F8] focus:outline-none focus:ring-2 focus:ring-[#EAB9C6]/70"
            />
          </div>

          <div className="lg:col-span-3">
            <AuroraButton
              variant="primary"
              size="md"
              className="w-full h-[46px]"
              onClick={() => {
                setExpandNearby(false);
                runSearch({ expand: false });
              }}
            >
              <span>{t.search.searchBtn}</span>
            </AuroraButton>
          </div>
        </div>

        {/* Secondary Structured Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#3B1023]/80 dark:text-[#F8DDE3]/85 mb-1.5">
              {t.search.district}
            </label>
            <select
              value={district}
              onChange={(e) => {
                setDistrict(e.target.value);
                setLocationQuery('');
                setPincode('');
                setExpandNearby(false);
                setAiInsight('');
              }}
              className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/95 dark:bg-[#2B0B19]/90 px-3 text-sm text-[#3B1023] dark:text-[#FFF9F8] focus:outline-none focus:ring-2 focus:ring-[#6B1835]"
            >
              <option value="">{t.search.allDistricts}</option>
              {TAMIL_NADU_DISTRICTS.map((d) => (
                <option key={d.name} value={d.name}>
                  {getDistrictLabel(d.name, lang)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3B1023]/80 dark:text-[#F8DDE3]/85 mb-1.5">
              {t.search.bloodGroup}
            </label>
            <select
              value={bloodGroup}
              onChange={(e) => {
                setBloodGroup(e.target.value);
                setAiInsight('');
              }}
              className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/95 dark:bg-[#2B0B19]/90 px-3 text-sm text-[#3B1023] dark:text-[#FFF9F8] focus:outline-none focus:ring-2 focus:ring-[#6B1835]"
            >
              <option value="">{t.search.anyGroup}</option>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#3B1023]/80 dark:text-[#F8DDE3]/85 mb-1.5">
              {t.search.maxDistance}
            </label>
            <select
              value={maxDistance}
              onChange={(e) => setMaxDistance(e.target.value)}
              className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/95 dark:bg-[#2B0B19]/90 px-3 text-sm text-[#3B1023] dark:text-[#FFF9F8]"
            >
              <option value="">{t.search.anyDistance}</option>
              <option value="10">10 km</option>
              <option value="25">25 km</option>
              <option value="50">50 km</option>
              <option value="100">100 km</option>
              <option value="150">150 km</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#6B1835]/10 dark:border-[#F8DDE3]/12">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#3B1023]/80 dark:text-[#F8DDE3]/85">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={(e) => setAvailableOnly(e.target.checked)}
                className="accent-[#6B1835] w-4 h-4 rounded"
              />
              <span>{t.search.availableOnly}</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => setVerifiedOnly(e.target.checked)}
                className="accent-[#6B1835] w-4 h-4 rounded"
              />
              <span>{t.search.verifiedOnly}</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeCompatible}
                onChange={(e) => setIncludeCompatible(e.target.checked)}
                className="accent-[#6B1835] w-4 h-4 rounded"
              />
              <span>{t.search.includeCompatible}</span>
            </label>
          </div>

          <button
            type="button"
            onClick={handleAiInsight}
            disabled={aiLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold text-[#6B1835] dark:text-[#F8DDE3] bg-[#6B1835]/8 dark:bg-[#F8DDE3]/12 hover:bg-[#6B1835]/15 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{aiLoading ? t.search.aiLoading : t.search.aiInsightBtn}</span>
          </button>
        </div>

        {(aiInsight || aiError) && (
          <div className="pt-3 border-t border-[#6B1835]/10 dark:border-[#F8DDE3]/12">
            {aiInsight && (
              <div className="rounded-2xl bg-[#FFF9F8]/80 dark:bg-[#2B0B19]/75 p-4 text-sm text-[#3B1023] dark:text-[#FFF9F8] leading-relaxed border border-[#6B1835]/15">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#6B1835] dark:text-[#EAB9C6] mb-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{t.search.aiInsightBtn}</span>
                </div>
                {aiInsight}
              </div>
            )}
            {aiError && <p className="text-xs text-[#6B1835] dark:text-[#FDA4AF]">{aiError}</p>}
          </div>
        )}
      </div>

      {/* Strict Location Status Line */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm">
        <div className="text-[#3B1023]/80 dark:text-[#F8DDE3]/82">
          <span className="font-mono-num font-bold text-[#6B1835] dark:text-[#F8DDE3]">{donors.length}</span>{' '}
          {t.search.resultsCount}
          {(activeQueryLabel || district) && !expandedApplied && (
            <>
              {' '}· {t.search.strictBannerPrefix}{' '}
              <strong className="text-[#6B1835] dark:text-[#FFF9F8]">
                {activeQueryLabel || getDistrictLabel(district, lang)}
              </strong>
            </>
          )}
          {expandedApplied && nearbyDistricts.length > 0 && (
            <>
              {' '}· {t.search.expandedBanner}{' '}
              <strong>{nearbyDistricts.map((nd) => getDistrictLabel(nd, lang)).join(', ')}</strong>
            </>
          )}
        </div>
        {expandedApplied && (
          <button
            type="button"
            onClick={() => {
              setExpandNearby(false);
              runSearch({ expand: false });
            }}
            className="text-xs font-semibold text-[#6B1835] dark:text-[#F8DDE3] underline cursor-pointer"
          >
            {t.search.keepStrictBtn}
          </button>
        )}
      </div>

      {/* Map View */}
      {displayMode === 'map' && (
        <DistrictMap
          lang={lang}
          selectedDistrict={district}
          selectedLocationLabel={activeQueryLabel || undefined}
          focusCenter={focusCenter}
          bloodGroupFilter={bloodGroup || undefined}
          onSelectDistrict={(d) => {
            setDistrict(d);
            setLocationQuery('');
            setPincode('');
            setExpandNearby(false);
          }}
          districtCounts={stats?.districtCounts || []}
          donors={donors}
        />
      )}

      {/* Error State */}
      {error && (
        <div className="glass-panel rounded-2xl p-4 text-sm text-[#8B1D3B] dark:text-[#FDA4AF]">
          {error}
        </div>
      )}

      {/* Loading Skeletons */}
      {loading && (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="glass-panel rounded-2xl p-5 h-48 animate-pulse" />
          ))}
        </div>
      )}

      {/* Strict Zero-Result Opt-In Expansion Card */}
      {!loading && exactEmpty && !expandedApplied && (
        <div className="glass-panel rounded-[2rem] p-8 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-full bg-[#6B1835]/10 dark:bg-[#F8DDE3]/14 flex items-center justify-center text-[#6B1835] dark:text-[#F8DDE3]">
            <MapPin className="w-5 h-5" />
          </div>
          <h3 className="text-xl font-semibold text-[#3B1023] dark:text-[#FFF9F8]">
            {t.search.noResultsTitle} {activeQueryLabel || getDistrictLabel(district, lang)}
          </h3>
          <p className="text-sm text-[#3B1023]/75 dark:text-[#F8DDE3]/78 max-w-lg mx-auto leading-relaxed">
            {t.search.noResultsBody}
          </p>
          {nearbyDistricts.length > 0 && (
            <p className="text-xs font-medium text-[#6B1835] dark:text-[#EAB9C6]">
              {nearbyDistricts.map((nd) => getDistrictLabel(nd, lang)).join(' · ')}
            </p>
          )}
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            {nearbyDistricts.length > 0 && (
              <AuroraButton
                variant="primary"
                onClick={() => {
                  setExpandNearby(true);
                  runSearch({ expand: true });
                }}
              >
                <span>{t.search.expandBtn}</span>
              </AuroraButton>
            )}
            <AuroraButton
              variant="secondary"
              onClick={() =>
                onRequestBlood(district || 'Tirunelveli', bloodGroup ? (bloodGroup as BloodGroup) : undefined)
              }
            >
              <HeartPulse className="w-4 h-4" />
              <span>{t.hero.emergencyCta}</span>
            </AuroraButton>
          </div>
        </div>
      )}

      {/* Donor Result Cards */}
      {!loading && donors.length > 0 && (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {donors.map((donor, idx) => {
            const isSaved = savedIds.has(donor.id);
            const isSelf = user?.id === donor.id;
            const localityLine = [donor.village, donor.town, donor.city]
              .filter((v, i, arr): v is string => Boolean(v) && arr.indexOf(v) === i)
              .join(', ');
            return (
              <motion.div
                key={donor.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(idx * 0.03, 0.25), duration: 0.35 }}
                className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4 hover:-translate-y-0.5 transition-transform"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-[#6B1835] dark:text-[#EAB9C6] font-medium flex flex-wrap items-center gap-x-2">
                        <span>{donor.isAvailable ? t.search.available : t.search.unavailable}</span>
                        {donor.isVerified && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              {t.search.verified}
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="text-lg font-semibold text-[#3B1023] dark:text-[#FFF9F8] mt-1">
                        {donor.displayName}
                      </h3>
                      <p className="text-xs text-[#3B1023]/72 dark:text-[#F8DDE3]/75 mt-0.5 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {localityLine || donor.approximateLocation} · {getDistrictLabel(donor.district, lang)}
                        </span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-2xl font-bold font-mono-num text-[#6B1835] dark:text-[#F8DDE3]">
                        {donor.bloodGroup}
                      </div>
                      {donor.matchScore !== undefined && (
                        <div className="text-[11px] font-mono-num text-[#3B1023]/65 dark:text-[#F8DDE3]/68">
                          {donor.matchScore}% {t.search.matchScore}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Compatibility & location-match metadata */}
                  <div className="text-xs text-[#3B1023]/74 dark:text-[#F8DDE3]/76 space-y-1 pt-2 border-t border-[#6B1835]/10 dark:border-[#F8DDE3]/12">
                    <div className="flex flex-wrap items-center gap-x-2">
                      {donor.compatibilityType && (
                        <span>
                          {donor.compatibilityType === 'exact'
                            ? t.search.exactMatch
                            : t.search.compatibleMatch}
                        </span>
                      )}
                      {donor.distanceKm !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">~{donor.distanceKm} km</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {donor.donationCount} {t.search.donationsLogged}
                      </span>
                    </div>
                    {donor.matchedBy && MATCHED_BY_LABELS[donor.matchedBy] && (
                      <div className="text-[#6B1835] dark:text-[#EAB9C6] font-medium">
                        {MATCHED_BY_LABELS[donor.matchedBy][lang]}
                        {donor.isNearbyDistrict ? ` (${getDistrictLabel(donor.district, lang)})` : ''}
                      </div>
                    )}
                    {donor.isSample && (
                      <div className="opacity-65 italic">{t.search.sampleNote}</div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 pt-1">
                  <AuroraButton
                    variant="primary"
                    size="sm"
                    disabled={isSelf}
                    onClick={() => onMessageDonor(donor)}
                    className="flex-1"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{t.search.messageDonor}</span>
                  </AuroraButton>
                  <button
                    type="button"
                    onClick={() => onRequestBlood(donor.district, donor.bloodGroup)}
                    className="h-[38px] px-3 rounded-full border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 text-xs font-semibold text-[#3B1023] dark:text-[#F8DDE3] hover:bg-[#6B1835]/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.search.requestBlood}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleSave(donor.id)}
                    aria-label={isSaved ? t.search.saved : t.search.saveDonor}
                    className="h-[38px] w-[38px] rounded-full border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 inline-flex items-center justify-center text-[#6B1835] dark:text-[#F8DDE3] hover:bg-[#6B1835]/10 transition-colors shrink-0 cursor-pointer"
                  >
                    {isSaved ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Prominent Clinical Disclaimer */}
      <div className="rounded-2xl bg-[#FFF9F8]/65 dark:bg-[#2B0B19]/65 border border-[#6B1835]/14 dark:border-[#F8DDE3]/14 p-4 flex items-start gap-3 text-xs text-[#3B1023]/75 dark:text-[#F8DDE3]/78 leading-relaxed">
        <ShieldCheck className="w-4 h-4 shrink-0 text-[#6B1835] dark:text-[#EAB9C6] mt-0.5" />
        <span>{t.search.medicalDisclaimer}</span>
      </div>
    </div>
  );
}
