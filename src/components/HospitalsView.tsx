import { Building2, MapPin, Phone } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Language } from '../i18n/translations';
import { TRANSLATIONS } from '../i18n/translations';
import type { HospitalRecord } from '../lib/types';
import { getDistrictLabel, TAMIL_NADU_DISTRICTS } from '../shared/districts';

export function HospitalsView({ lang }: { lang: Language }) {
  const t = TRANSLATIONS[lang];
  const [district, setDistrict] = useState('');
  const [hospitals, setHospitals] = useState<HospitalRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const q = district ? `?district=${encodeURIComponent(district)}` : '';
    fetch(`/api/meta/hospitals${q}`)
      .then((r) => r.json())
      .then((d) => setHospitals(d.hospitals || []))
      .finally(() => setLoading(false));
  }, [district]);

  return (
    <div className="mx-auto max-w-[1260px] px-4 sm:px-6 pt-4 pb-16 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-script text-4xl sm:text-5xl font-bold text-[#6B1835] dark:text-[#F8DDE3]">
            {t.hospitals.title}
          </h1>
          <p className="text-sm text-[#3B1023]/75 dark:text-[#F8DDE3]/78 mt-1">{t.hospitals.subtitle}</p>
        </div>
        <select
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          className="h-11 rounded-full border border-[#6B1835]/20 dark:border-[#F8DDE3]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-4 text-sm"
        >
          <option value="">{t.search.allDistricts}</option>
          {TAMIL_NADU_DISTRICTS.map((d) => (
            <option key={d.name} value={d.name}>
              {getDistrictLabel(d.name, lang)}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="glass-panel rounded-2xl h-36 animate-pulse" />
          ))}
        </div>
      ) : hospitals.length === 0 ? (
        <div className="glass-panel rounded-2xl p-8 text-center text-sm opacity-75">
          {lang === 'ta'
            ? 'இந்த மாவட்டத்தில் மருத்துவமனை பதிவுகள் இல்லை.'
            : 'No hospital entries listed for this district yet.'}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {hospitals.map((h) => (
            <div key={h.id} className="glass-panel rounded-2xl p-5 space-y-2.5">
              <div className="text-xs font-medium text-[#6B1835] dark:text-[#EAB9C6] flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                <span>{h.type}</span>
              </div>
              <h2 className="text-base font-semibold text-[#3B1023] dark:text-[#FFF9F8]">{h.name}</h2>
              <p className="text-xs text-[#3B1023]/72 dark:text-[#F8DDE3]/75 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                <span>
                  {h.city}, {getDistrictLabel(h.district, lang)}
                </span>
              </p>
              <p className="text-xs font-mono-num text-[#6B1835] dark:text-[#F8DDE3] pt-2 border-t border-[#6B1835]/10 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" />
                <span>
                  {t.hospitals.emergencyLine}: {h.emergency_line}
                </span>
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
