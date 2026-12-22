import { motion, useScroll, useTransform } from 'framer-motion';
import {
  ArrowRight,
  ChevronDown,
  HeartPulse,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Language } from '../i18n/translations';
import { TRANSLATIONS } from '../i18n/translations';
import type { AppView, EmergencyRequestRecord, LocationSuggestion, PublicStats } from '../lib/types';
import {
  BLOOD_GROUP_NOTES,
  BLOOD_GROUPS,
  COMPATIBLE_DONOR_GROUPS,
  COMPATIBLE_RECIPIENT_GROUPS,
  getDistrictLabel,
  TAMIL_NADU_DISTRICTS,
  type BloodGroup,
} from '../shared/districts';
import { AuroraButton } from './AuroraButton';
import { LocationAutocomplete } from './LocationAutocomplete';
import { PWAInstallButton } from './PWAInstall';

const HERO_IMG = '/src/assets/images/hero_blood_drop_1797952786707.jpg';
const LOUNGE_IMG = '/src/assets/images/community_donor_lounge_1797952787456.jpg';
const REFRESH_IMG = '/src/assets/images/donor_care_refreshments_1797952786078.jpg';
const ATRIUM_IMG = '/src/assets/images/hospital_partner_atrium_1797952787139.jpg';

interface LandingPageProps {
  lang: Language;
  stats: PublicStats | null;
  recentRequests: EmergencyRequestRecord[];
  feedbackList: Array<{ id: string; name: string; district: string | null; rating: number; comment: string; created_at: string }>;
  onNavigate: (view: AppView, anchor?: string) => void;
  onQuickSearchDistrict: (district: string, bloodGroup?: BloodGroup, locationQuery?: string) => void;
  onFeedbackSubmitted: () => void;
}

function AnimatedCounter({ value }: { value: number }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const duration = 700;
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(value * eased));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span className="font-mono-num">{display}</span>;
}

export function LandingPage({
  lang,
  stats,
  recentRequests,
  feedbackList,
  onNavigate,
  onQuickSearchDistrict,
  onFeedbackSubmitted,
}: LandingPageProps) {
  const t = TRANSLATIONS[lang];
  const heroRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const dropY = useTransform(scrollYProgress, [0, 1], [0, 48]);

  const [quickDistrict, setQuickDistrict] = useState('Tirunelveli');
  const [quickLocation, setQuickLocation] = useState('');
  const [quickGroup, setQuickGroup] = useState<string>('');
  const [selectedGroup, setSelectedGroup] = useState<BloodGroup>('O+');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Feedback state
  const [fbName, setFbName] = useState('');
  const [fbDistrict, setFbDistrict] = useState('Tirunelveli');
  const [fbRating, setFbRating] = useState(5);
  const [fbComment, setFbComment] = useState('');
  const [fbStatus, setFbStatus] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');
  const [fbError, setFbError] = useState('');

  const handleFeedback = async (e: FormEvent) => {
    e.preventDefault();
    setFbStatus('saving');
    setFbError('');
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fbName,
          district: fbDistrict,
          rating: fbRating,
          comment: fbComment,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || t.common.error);
      }
      setFbStatus('done');
      setFbName('');
      setFbComment('');
      onFeedbackSubmitted();
    } catch (err) {
      setFbStatus('error');
      setFbError(err instanceof Error ? err.message : t.common.error);
    }
  };

  const faqItems = [
    { q: t.faq.q1, a: t.faq.a1 },
    { q: t.faq.q2, a: t.faq.a2 },
    { q: t.faq.q3, a: t.faq.a3 },
    { q: t.faq.q4, a: t.faq.a4 },
  ];

  const urgencyLabel = (level: string) => {
    if (level === 'critical') return t.emergency.critical;
    if (level === 'urgent') return t.emergency.urgent;
    return t.emergency.planned;
  };

  return (
    <div className="space-y-20 sm:space-y-28 pb-16">
      {/* =================================================================
          HERO SECTION — LIFELINE AI
          Layered aurora glow, floating decorative particles & 4 glass cards
          ================================================================= */}
      <section ref={heroRef} className="relative pt-6 sm:pt-12 pb-8 px-4 sm:px-6 overflow-hidden">
        {/* Ambient floating aurora orbs */}
        <div
          aria-hidden="true"
          className="aurora-orb pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#EAB9C6]/60 dark:bg-[#6B1835]/38 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="aurora-orb-delayed pointer-events-none absolute top-12 -right-24 w-[28rem] h-[28rem] rounded-full bg-[#6B1835]/20 dark:bg-[#EAB9C6]/14 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="aurora-orb pointer-events-none absolute bottom-0 left-1/3 w-72 h-72 rounded-full bg-[#FFF9F8]/65 dark:bg-[#6B1835]/22 blur-3xl"
        />

        {/* Floating decorative translucent particles (compositor-only GPU transforms) */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <span className="particle-float absolute top-[14%] left-[8%] h-3 w-3 rounded-full bg-[#6B1835]/25 dark:bg-[#F8DDE3]/30" />
          <span className="particle-float-alt absolute top-[28%] left-[42%] h-2 w-2 rounded-full bg-[#EAB9C6] dark:bg-[#EAB9C6]/45" />
          <span className="particle-float absolute top-[62%] left-[16%] h-4 w-4 rounded-full bg-[#FFF9F8]/70 dark:bg-[#6B1835]/55 blur-[1px]" />
          <span className="particle-float-alt absolute top-[18%] right-[12%] h-3.5 w-3.5 rounded-full bg-[#6B1835]/22 dark:bg-[#F8DDE3]/25" />
          <span className="particle-float absolute bottom-[22%] right-[24%] h-2.5 w-2.5 rounded-full bg-[#EAB9C6]/85 dark:bg-[#F8DDE3]/30" />
          <span className="particle-float-alt absolute bottom-[12%] left-[52%] h-3 w-3 rounded-full bg-[#6B1835]/18 dark:bg-[#EAB9C6]/25" />
        </div>

        <div className="relative mx-auto max-w-[1220px] grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 space-y-6"
          >
            <p className="text-xs sm:text-sm font-semibold tracking-wide text-[#6B1835] dark:text-[#F8DDE3]">
              {t.hero.eyebrow}
            </p>

            <div className="space-y-2">
              <div className="font-script text-3xl sm:text-4xl font-bold text-[#6B1835] dark:text-[#EAB9C6] leading-none">
                {t.brand}
              </div>
              <h1 className="font-script text-5xl sm:text-6xl lg:text-[68px] leading-[1.06] font-bold text-[#3B1023] dark:text-[#FFF9F8]">
                {t.hero.heading}
              </h1>
            </div>

            <p className="text-base sm:text-lg leading-relaxed text-[#3B1023]/78 dark:text-[#F8DDE3]/82 max-w-[58ch]">
              {t.hero.subtitle}
            </p>

            {/* Dual Aurora Glass CTAs */}
            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <AuroraButton variant="primary" size="lg" onClick={() => onNavigate('donors')}>
                <span>{t.hero.findCta}</span>
                <ArrowRight className="w-4 h-4" />
              </AuroraButton>
              <AuroraButton variant="secondary" size="lg" onClick={() => onNavigate('emergency')}>
                <HeartPulse className="w-4 h-4 text-[#6B1835] dark:text-[#F8DDE3]" />
                <span>{t.hero.emergencyCta}</span>
              </AuroraButton>
            </div>

            {/* Subtle SVG heartbeat pulse ribbon */}
            <div className="pt-2 max-w-md">
              <svg
                viewBox="0 0 420 44"
                fill="none"
                className="w-full h-9 text-[#6B1835]/65 dark:text-[#EAB9C6]/75"
                aria-hidden="true"
              >
                <path
                  d="M0 24 H110 L126 10 L144 38 L162 4 L178 30 L194 24 H420"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="ecg-line"
                />
              </svg>
              <p className="text-xs text-[#3B1023]/65 dark:text-[#F8DDE3]/68 mt-1 flex items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#6B1835] dark:text-[#EAB9C6]" />
                <span>{t.hero.privacyNote}</span>
              </p>
            </div>
          </motion.div>

          {/* 3D Glass Blood Drop Visual + 4 Floating Feature Glass Cards */}
          <motion.div
            style={{ y: dropY }}
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 relative"
          >
            <div className="relative mx-auto max-w-[500px] sm:py-6 sm:px-6">
              {/* Primary 3D Blood Drop Frame */}
              <div className="relative mx-auto max-w-[400px] aspect-square rounded-[2.4rem] overflow-hidden glass-panel p-2.5 shadow-2xl shadow-[#6B1835]/20">
                <div className="relative w-full h-full rounded-[1.9rem] overflow-hidden bg-gradient-to-br from-[#F8DDE3] to-[#EAB9C6] dark:from-[#3B1023] dark:to-[#6B1835]">
                  <img
                    src={HERO_IMG}
                    alt="Translucent deep wine 3D glass blood droplet sculpture above a heartbeat wave"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#3B1023]/75 via-[#3B1023]/25 to-transparent flex items-end p-5">
                    <div className="text-[#FFF9F8]">
                      <div className="font-script text-2xl leading-none">{t.brand}</div>
                      <div className="text-xs text-[#F8DDE3]/90 mt-1">
                        38 {t.hero.districtLabel} · Tamil & English
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4 Floating Translucent Glass Feature Cards */}
              <div className="mt-4 grid grid-cols-2 gap-3 sm:mt-0 sm:block">
                <button
                  type="button"
                  onClick={() => onNavigate('donors')}
                  className="glass-hero-card hero-card-float sm:absolute sm:top-2 sm:left-0 sm:w-[196px] rounded-2xl p-3.5 text-left transition-transform hover:-translate-y-1 cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-[#6B1835] dark:text-[#F8DDE3]">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#6B1835]/12 dark:bg-[#F8DDE3]/15">
                      <MapPin className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-xs font-bold leading-tight">{t.hero.floatingCards.nearbyTitle}</span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-[#3B1023]/72 dark:text-[#F8DDE3]/76">
                    {t.hero.floatingCards.nearbyDesc}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('donors')}
                  className="glass-hero-card hero-card-float-alt sm:absolute sm:top-10 sm:right-0 sm:w-[202px] rounded-2xl p-3.5 text-left transition-transform hover:-translate-y-1 cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-[#6B1835] dark:text-[#F8DDE3]">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#6B1835]/12 dark:bg-[#F8DDE3]/15">
                      <Sparkles className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-xs font-bold leading-tight">{t.hero.floatingCards.smartTitle}</span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-[#3B1023]/72 dark:text-[#F8DDE3]/76">
                    {t.hero.floatingCards.smartDesc}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('emergency')}
                  className="glass-hero-card hero-card-float-alt sm:absolute sm:bottom-12 sm:left-0 sm:w-[196px] rounded-2xl p-3.5 text-left transition-transform hover:-translate-y-1 cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-[#6B1835] dark:text-[#F8DDE3]">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#6B1835]/12 dark:bg-[#F8DDE3]/15">
                      <HeartPulse className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-xs font-bold leading-tight">{t.hero.floatingCards.emergencyTitle}</span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-[#3B1023]/72 dark:text-[#F8DDE3]/76">
                    {t.hero.floatingCards.emergencyDesc}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('donors')}
                  className="glass-hero-card hero-card-float sm:absolute sm:bottom-2 sm:right-0 sm:w-[198px] rounded-2xl p-3.5 text-left transition-transform hover:-translate-y-1 cursor-pointer"
                >
                  <div className="flex items-center gap-2 text-[#6B1835] dark:text-[#F8DDE3]">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-[#6B1835]/12 dark:bg-[#F8DDE3]/15">
                      <ShieldCheck className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-xs font-bold leading-tight">{t.hero.floatingCards.verifiedTitle}</span>
                  </div>
                  <p className="mt-1.5 text-[11px] leading-snug text-[#3B1023]/72 dark:text-[#F8DDE3]/76">
                    {t.hero.floatingCards.verifiedDesc}
                  </p>
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* =================================================================
          LIVE COMMUNITY STATISTICS (FROM SQLITE)
          ================================================================= */}
      <section className="px-4 sm:px-6">
        <div className="mx-auto max-w-[1220px]">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#3B1023] dark:text-[#FFF9F8]">
                {t.stats.title}
              </h2>
              <p className="text-sm text-[#3B1023]/70 dark:text-[#F8DDE3]/75 mt-1">
                {t.stats.subtitle}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 sm:gap-4">
            {[
              { label: t.stats.totalDonors, value: stats?.totalDonors ?? 0 },
              { label: t.stats.availableNow, value: stats?.availableDonors ?? 0 },
              { label: t.stats.verifiedProfiles, value: stats?.verifiedDonors ?? 0 },
              { label: t.stats.districtsActive, value: stats?.districtsCovered ?? 0 },
              { label: t.stats.fulfilled, value: stats?.fulfilledRequests ?? 0 },
              { label: t.stats.activeEmergency, value: stats?.activeEmergencyRequests ?? 0 },
            ].map((item, idx) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ delay: idx * 0.05, duration: 0.45 }}
                className="glass-panel rounded-2xl p-5 flex flex-col justify-between"
              >
                <span className="text-xs font-medium text-[#3B1023]/70 dark:text-[#F8DDE3]/75 leading-snug">
                  {item.label}
                </span>
                <div className="text-3xl sm:text-[34px] font-bold text-[#6B1835] dark:text-[#F8DDE3] mt-3 tabular-nums">
                  {stats ? <AnimatedCounter value={item.value} /> : '—'}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* =================================================================
          QUICK LOCATION & DISTRICT DONOR SEARCH LAUNCHER
          ================================================================= */}
      <section className="px-4 sm:px-6">
        <div className="mx-auto max-w-[1220px] glass-panel rounded-[2rem] p-6 sm:p-9">
          <div className="grid lg:grid-cols-12 gap-6 items-end">
            <div className="lg:col-span-4">
              <h2 className="font-script text-3xl sm:text-4xl font-bold text-[#6B1835] dark:text-[#F8DDE3]">
                {t.search.title}
              </h2>
              <p className="text-sm text-[#3B1023]/75 dark:text-[#F8DDE3]/78 mt-2 leading-relaxed">
                {t.hero.quickSearchLabel}
              </p>
            </div>
            <div className="lg:col-span-8 grid sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-6">
                <label className="block text-xs font-semibold text-[#3B1023]/80 dark:text-[#F8DDE3]/85 mb-1.5">
                  {t.search.locationLabel}
                </label>
                <LocationAutocomplete
                  value={quickLocation}
                  onChange={setQuickLocation}
                  onSelect={(item: LocationSuggestion) => {
                    const targetLoc = item.type === 'district' ? '' : item.pincode || item.city || item.label;
                    setQuickDistrict(item.district);
                    setQuickLocation(item.type === 'district' ? item.label : targetLoc);
                    onQuickSearchDistrict(
                      item.district,
                      quickGroup ? (quickGroup as BloodGroup) : undefined,
                      targetLoc
                    );
                  }}
                  onSubmit={() =>
                    onQuickSearchDistrict(
                      quickDistrict,
                      quickGroup ? (quickGroup as BloodGroup) : undefined,
                      quickLocation.trim()
                    )
                  }
                  lang={lang}
                  compact
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-semibold text-[#3B1023]/80 dark:text-[#F8DDE3]/85 mb-1.5">
                  {t.search.bloodGroup}
                </label>
                <select
                  value={quickGroup}
                  onChange={(e) => setQuickGroup(e.target.value)}
                  className="w-full h-[42px] rounded-2xl border border-[#6B1835]/18 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/85 px-3 text-sm text-[#3B1023] dark:text-[#FFF9F8] focus:outline-none focus:ring-2 focus:ring-[#EAB9C6]/70"
                >
                  <option value="">{t.search.anyGroup}</option>
                  {BLOOD_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <AuroraButton
                  variant="primary"
                  size="md"
                  className="w-full h-[42px]"
                  onClick={() =>
                    onQuickSearchDistrict(
                      quickDistrict,
                      quickGroup ? (quickGroup as BloodGroup) : undefined,
                      quickLocation.trim()
                    )
                  }
                >
                  <span>{t.hero.quickSearchBtn}</span>
                  <ArrowRight className="w-4 h-4" />
                </AuroraButton>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================
          HOW IT WORKS + EDITORIAL PHOTO
          ================================================================= */}
      <section id="how-it-works" className="px-4 sm:px-6 scroll-mt-24">
        <div className="mx-auto max-w-[1220px] grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
            <div>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#3B1023] dark:text-[#FFF9F8]">
                {t.howItWorks.title}
              </h2>
              <p className="text-sm sm:text-base text-[#3B1023]/72 dark:text-[#F8DDE3]/78 mt-2">
                {t.howItWorks.subtitle}
              </p>
            </div>

            <div className="divide-y divide-[#6B1835]/12 dark:divide-[#F8DDE3]/14">
              {[
                { title: t.howItWorks.step1Title, desc: t.howItWorks.step1Desc },
                { title: t.howItWorks.step2Title, desc: t.howItWorks.step2Desc },
                { title: t.howItWorks.step3Title, desc: t.howItWorks.step3Desc },
              ].map((s, idx) => (
                <motion.div
                  key={s.title}
                  initial={{ opacity: 0, x: -12 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ delay: idx * 0.08 }}
                  className="py-5 first:pt-2"
                >
                  <h3 className="text-lg font-semibold text-[#6B1835] dark:text-[#F8DDE3]">
                    {s.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#3B1023]/76 dark:text-[#F8DDE3]/78 mt-1.5">
                    {s.desc}
                  </p>
                </motion.div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] rounded-[2rem] overflow-hidden glass-panel p-2">
              <img
                src={LOUNGE_IMG}
                alt="Serene sunlit South Indian blood donation wellness lounge"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover rounded-[1.6rem]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================
          RECENT EMERGENCY REQUESTS PREVIEW
          ================================================================= */}
      <section className="px-4 sm:px-6">
        <div className="mx-auto max-w-[1220px]">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#3B1023] dark:text-[#FFF9F8]">
                {t.emergency.recentTitle}
              </h2>
              <p className="text-sm text-[#3B1023]/72 dark:text-[#F8DDE3]/78 mt-1">
                {t.emergency.subtitle}
              </p>
            </div>
            <AuroraButton variant="primary" size="md" onClick={() => onNavigate('emergency')}>
              <HeartPulse className="w-4 h-4" />
              <span>{t.hero.emergencyCta}</span>
            </AuroraButton>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {recentRequests.slice(0, 3).map((req) => (
              <div
                key={req.id}
                className="glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-[#6B1835] dark:text-[#F8DDE3] font-medium">
                    <span>{urgencyLabel(req.urgency_level)}</span>
                    <span className="font-mono-num">{t.emergency.statuses[req.status]}</span>
                  </div>
                  <div className="mt-2.5 flex items-baseline gap-3">
                    <span className="text-3xl font-bold text-[#6B1835] dark:text-[#F8DDE3] font-mono-num">
                      {req.blood_group}
                    </span>
                    <span className="text-sm text-[#3B1023]/75 dark:text-[#F8DDE3]/80">
                      {req.units_required} {t.emergency.units}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-[#3B1023] dark:text-[#FFF9F8] mt-2">
                    {req.hospital_name}
                  </h3>
                  <p className="text-xs text-[#3B1023]/70 dark:text-[#F8DDE3]/72 mt-1 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {req.city}, {getDistrictLabel(req.district, lang)}
                    </span>
                  </p>
                </div>
                <div className="pt-3 border-t border-[#6B1835]/10 dark:border-[#F8DDE3]/12 flex items-center justify-between text-xs">
                  <span className="text-[#3B1023]/65 dark:text-[#F8DDE3]/65 font-mono-num">
                    {req.required_date}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('emergency')}
                    className="font-semibold text-[#6B1835] dark:text-[#F8DDE3] hover:underline cursor-pointer"
                  >
                    {t.emergency.title} →
                  </button>
                </div>
              </div>
            ))}
          </div>
          <p className="text-xs text-[#3B1023]/68 dark:text-[#F8DDE3]/70 mt-4 max-w-4xl">
            {t.emergency.disclaimer}
          </p>
        </div>
      </section>

      {/* =================================================================
          BLOOD GROUP COMPATIBILITY GUIDE
          ================================================================= */}
      <section className="px-4 sm:px-6">
        <div className="mx-auto max-w-[1220px] glass-panel rounded-[2rem] p-6 sm:p-10">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#3B1023] dark:text-[#FFF9F8]">
            {t.bloodGuide.title}
          </h2>
          <p className="text-sm text-[#3B1023]/72 dark:text-[#F8DDE3]/78 mt-1.5">
            {t.bloodGuide.subtitle}
          </p>

          <div className="mt-6 flex flex-wrap gap-2">
            {BLOOD_GROUPS.map((group) => {
              const active = group === selectedGroup;
              return (
                <button
                  key={group}
                  type="button"
                  onClick={() => setSelectedGroup(group)}
                  className={`min-w-[68px] h-11 px-4 rounded-xl font-mono-num text-sm font-semibold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#6B1835] text-[#FFF9F8] shadow-lg'
                      : 'bg-[#FFF9F8]/70 dark:bg-[#2B0B19]/70 text-[#3B1023] dark:text-[#F8DDE3] border border-[#6B1835]/15 dark:border-[#F8DDE3]/18 hover:border-[#6B1835]/40'
                  }`}
                >
                  {group}
                </button>
              );
            })}
          </div>

          <div className="mt-7 grid md:grid-cols-12 gap-6 items-start pt-6 border-t border-[#6B1835]/12 dark:border-[#F8DDE3]/14">
            <div className="md:col-span-5">
              <div className="text-5xl font-bold font-mono-num text-[#6B1835] dark:text-[#F8DDE3]">
                {selectedGroup}
              </div>
              <div className="text-base font-semibold text-[#3B1023] dark:text-[#FFF9F8] mt-1">
                {lang === 'ta'
                  ? BLOOD_GROUP_NOTES[selectedGroup].ta
                  : BLOOD_GROUP_NOTES[selectedGroup].en}
              </div>
              <p className="text-sm text-[#3B1023]/75 dark:text-[#F8DDE3]/78 mt-2 leading-relaxed">
                {lang === 'ta'
                  ? BLOOD_GROUP_NOTES[selectedGroup].summaryTa
                  : BLOOD_GROUP_NOTES[selectedGroup].summaryEn}
              </p>
            </div>

            <div className="md:col-span-7 grid sm:grid-cols-2 gap-6">
              <div>
                <div className="text-xs font-semibold text-[#6B1835] dark:text-[#EAB9C6] mb-2.5">
                  {t.bloodGuide.canReceiveFrom}
                </div>
                <div className="flex flex-wrap gap-2">
                  {COMPATIBLE_DONOR_GROUPS[selectedGroup].map((g) => (
                    <span
                      key={g}
                      className="px-3 py-1.5 rounded-lg bg-[#6B1835]/10 dark:bg-[#F8DDE3]/14 text-sm font-mono-num font-semibold text-[#3B1023] dark:text-[#FFF9F8]"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-[#6B1835] dark:text-[#EAB9C6] mb-2.5">
                  {t.bloodGuide.canDonateTo}
                </div>
                <div className="flex flex-wrap gap-2">
                  {COMPATIBLE_RECIPIENT_GROUPS[selectedGroup].map((g) => (
                    <span
                      key={g}
                      className="px-3 py-1.5 rounded-lg bg-[#EAB9C6]/45 dark:bg-[#6B1835]/55 text-sm font-mono-num font-semibold text-[#3B1023] dark:text-[#FFF9F8]"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================
          WHY CHOOSE LIFELINE (ABOUT)
          ================================================================= */}
      <section id="about" className="px-4 sm:px-6 scroll-mt-24">
        <div className="mx-auto max-w-[1220px] space-y-8">
          <div className="grid lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 rounded-[2rem] overflow-hidden glass-panel p-2">
              <img
                src={ATRIUM_IMG}
                alt="Modern sunlit hospital atrium with warm ivory limestone and deep burgundy accents"
                referrerPolicy="no-referrer"
                className="w-full h-full min-h-[260px] object-cover rounded-[1.6rem]"
              />
            </div>
            <div className="lg:col-span-5 rounded-[2rem] overflow-hidden glass-panel p-2">
              <img
                src={REFRESH_IMG}
                alt="Post-donation herbal tea and pomegranate refreshments on travertine tray"
                referrerPolicy="no-referrer"
                className="w-full h-full min-h-[260px] object-cover rounded-[1.6rem]"
              />
            </div>
          </div>

          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#3B1023] dark:text-[#FFF9F8] mb-6">
              {t.whyChoose.title}
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                { icon: MapPin, title: t.whyChoose.p1Title, desc: t.whyChoose.p1Desc },
                { icon: ShieldCheck, title: t.whyChoose.p2Title, desc: t.whyChoose.p2Desc },
                { icon: Sparkles, title: t.whyChoose.p3Title, desc: t.whyChoose.p3Desc },
                { icon: MessageSquare, title: t.whyChoose.p4Title, desc: t.whyChoose.p4Desc },
              ].map((item) => (
                <div key={item.title} className="pt-5 border-t border-[#6B1835]/18 dark:border-[#F8DDE3]/18">
                  <item.icon className="w-5 h-5 text-[#6B1835] dark:text-[#EAB9C6] mb-3" />
                  <h3 className="text-base font-semibold text-[#3B1023] dark:text-[#FFF9F8]">
                    {item.title}
                  </h3>
                  <p className="text-sm text-[#3B1023]/74 dark:text-[#F8DDE3]/76 mt-1.5 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================
          COMMUNITY STORIES + FEEDBACK FORM
          ================================================================= */}
      <section className="px-4 sm:px-6">
        <div className="mx-auto max-w-[1220px] grid lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-5">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#3B1023] dark:text-[#FFF9F8]">
                {t.stories.title}
              </h2>
              <p className="text-sm text-[#3B1023]/72 dark:text-[#F8DDE3]/78 mt-1">
                {t.stories.subtitle}
              </p>
            </div>
            <div className="space-y-4">
              {feedbackList.slice(0, 4).map((fb) => (
                <div key={fb.id} className="glass-panel rounded-2xl p-5">
                  <p className="text-sm leading-relaxed text-[#3B1023]/84 dark:text-[#FFF9F8]/88">
                    “{fb.comment}”
                  </p>
                  <div className="mt-3 flex items-center gap-2 text-xs text-[#6B1835] dark:text-[#EAB9C6]">
                    <span className="font-semibold">{fb.name}</span>
                    {fb.district && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{getDistrictLabel(fb.district, lang)}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{fb.rating}/5</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleFeedback}
            className="lg:col-span-5 glass-panel rounded-[2rem] p-6 sm:p-7 space-y-4"
          >
            <h3 className="text-xl font-semibold text-[#3B1023] dark:text-[#FFF9F8]">
              {t.stories.shareTitle}
            </h3>
            <input
              type="text"
              required
              minLength={2}
              value={fbName}
              onChange={(e) => setFbName(e.target.value)}
              placeholder={t.stories.namePlaceholder}
              className="w-full h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-3.5 text-sm text-[#3B1023] dark:text-[#FFF9F8] focus:outline-none focus:ring-2 focus:ring-[#6B1835]"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={fbDistrict}
                onChange={(e) => setFbDistrict(e.target.value)}
                className="h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-3 text-sm text-[#3B1023] dark:text-[#FFF9F8]"
              >
                {TAMIL_NADU_DISTRICTS.map((d) => (
                  <option key={d.name} value={d.name}>
                    {getDistrictLabel(d.name, lang)}
                  </option>
                ))}
              </select>
              <select
                value={fbRating}
                onChange={(e) => setFbRating(Number(e.target.value))}
                className="h-11 rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-3 text-sm text-[#3B1023] dark:text-[#FFF9F8]"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>
                    {n} / 5
                  </option>
                ))}
              </select>
            </div>
            <textarea
              required
              minLength={10}
              rows={3}
              value={fbComment}
              onChange={(e) => setFbComment(e.target.value)}
              placeholder={t.stories.commentPlaceholder}
              className="w-full rounded-xl border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 p-3.5 text-sm text-[#3B1023] dark:text-[#FFF9F8] focus:outline-none focus:ring-2 focus:ring-[#6B1835]"
            />
            {fbStatus === 'done' && (
              <p className="text-xs font-medium text-[#1E6B45] dark:text-[#86EFAC]">
                {t.stories.feedbackThanks}
              </p>
            )}
            {fbStatus === 'error' && (
              <p className="text-xs font-medium text-[#8B1D3B] dark:text-[#FDA4AF]">{fbError}</p>
            )}
            <AuroraButton type="submit" variant="primary" disabled={fbStatus === 'saving'} className="w-full">
              <span>{fbStatus === 'saving' ? t.common.loading : t.stories.submitFeedback}</span>
            </AuroraButton>
          </form>
        </div>
      </section>

      {/* =================================================================
          FAQ ACCORDION
          ================================================================= */}
      <section className="px-4 sm:px-6">
        <div className="mx-auto max-w-[900px]">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#3B1023] dark:text-[#FFF9F8] mb-6 text-center">
            {t.faq.title}
          </h2>
          <div className="divide-y divide-[#6B1835]/14 dark:divide-[#F8DDE3]/14 border-y border-[#6B1835]/14 dark:border-[#F8DDE3]/14">
            {faqItems.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full py-5 flex items-center justify-between gap-4 text-left text-base font-semibold text-[#3B1023] dark:text-[#FFF9F8] cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-[#6B1835] dark:text-[#EAB9C6] transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <motion.p
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="pb-5 text-sm leading-relaxed text-[#3B1023]/76 dark:text-[#F8DDE3]/78 max-w-[70ch]"
                    >
                      {item.a}
                    </motion.p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =================================================================
          FOOTER
          ================================================================= */}
      <footer id="contact" className="px-4 sm:px-6 pt-8 border-t border-[#6B1835]/12 dark:border-[#F8DDE3]/14 scroll-mt-24">
        <div className="mx-auto max-w-[1220px] grid sm:grid-cols-2 lg:grid-cols-12 gap-8 pb-10">
          <div className="lg:col-span-5 space-y-3">
            <div className="font-script text-3xl font-bold text-[#6B1835] dark:text-[#F8DDE3]">
              {t.brand}
            </div>
            <p className="text-sm text-[#3B1023]/75 dark:text-[#F8DDE3]/78 max-w-sm leading-relaxed">
              {t.footer.mission}
            </p>
            <div className="pt-1">
              <PWAInstallButton label={t.common.installApp} />
            </div>
          </div>

          <div className="lg:col-span-3 space-y-2.5 text-sm">
            <div className="font-semibold text-[#3B1023] dark:text-[#FFF9F8]">{t.footer.links}</div>
            <div className="flex flex-col items-start gap-2 text-[#3B1023]/75 dark:text-[#F8DDE3]/78">
              <button type="button" onClick={() => onNavigate('donors')} className="hover:text-[#6B1835] dark:hover:text-[#FFF9F8] cursor-pointer">
                {t.nav.findDonors}
              </button>
              <button type="button" onClick={() => onNavigate('emergency')} className="hover:text-[#6B1835] dark:hover:text-[#FFF9F8] cursor-pointer">
                {t.nav.emergency}
              </button>
              <button type="button" onClick={() => onNavigate('hospitals')} className="hover:text-[#6B1835] dark:hover:text-[#FFF9F8] cursor-pointer">
                {t.nav.hospitals}
              </button>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-2.5 text-sm">
            <div className="font-semibold text-[#3B1023] dark:text-[#FFF9F8]">{t.footer.contact}</div>
            <p className="text-[#3B1023]/75 dark:text-[#F8DDE3]/78 flex items-center gap-2">
              <Phone className="w-4 h-4 text-[#6B1835] dark:text-[#EAB9C6]" />
              <span>Emergency Ambulance (Tamil Nadu): 108</span>
            </p>
            <p className="text-xs text-[#3B1023]/65 dark:text-[#F8DDE3]/68 leading-relaxed">
              {t.footer.disclaimer}
            </p>
          </div>
        </div>
        <div className="mx-auto max-w-[1220px] pt-5 border-t border-[#6B1835]/10 dark:border-[#F8DDE3]/12 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#3B1023]/65 dark:text-[#F8DDE3]/68">
          <span>{t.footer.copyright}</span>
          <span>{t.footer.tagline}</span>
        </div>
      </footer>
    </div>
  );
}
