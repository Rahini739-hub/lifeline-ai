import L from 'leaflet';
import { useEffect, useRef } from 'react';
import type { Language } from '../i18n/translations';
import type { DonorCandidate, FocusCenter } from '../lib/types';
import { DISTRICT_MAP, getDistrictLabel, TAMIL_NADU_DISTRICTS } from '../shared/districts';

interface DistrictMapProps {
  lang: Language;
  selectedDistrict: string;
  selectedLocationLabel?: string;
  focusCenter?: FocusCenter | null;
  bloodGroupFilter?: string;
  onSelectDistrict: (district: string) => void;
  districtCounts: Array<{ district: string; total: number; available: number; verified: number }>;
  donors: DonorCandidate[];
}

export function DistrictMap({
  lang,
  selectedDistrict,
  selectedLocationLabel,
  focusCenter,
  bloodGroupFilter,
  onSelectDistrict,
  districtCounts,
  donors,
}: DistrictMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [10.79, 78.7],
      zoom: 7,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 14,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const countLookup = new Map(districtCounts.map((c) => [c.district, c]));

    // District summary bubbles (click to filter strictly by district)
    for (const d of TAMIL_NADU_DISTRICTS) {
      const stats = countLookup.get(d.name);
      const count = stats?.total ?? 0;
      const isSelected = d.name === selectedDistrict;

      const marker = L.circleMarker([d.lat, d.lng], {
        radius: isSelected ? 15 : Math.min(13, 6 + count * 0.7),
        fillColor: isSelected ? '#6B1835' : count > 0 ? '#9B2D54' : '#EAB9C6',
        color: isSelected ? '#FFF9F8' : '#3B1023',
        weight: isSelected ? 3 : 1,
        opacity: 0.9,
        fillOpacity: isSelected ? 0.92 : 0.72,
      });

      const label = getDistrictLabel(d.name, lang);
      const tooltipEl = document.createElement('div');
      const titleEl = document.createElement('div');
      titleEl.style.fontSize = '12px';
      titleEl.style.fontWeight = '700';
      titleEl.style.color = '#3B1023';
      titleEl.textContent = label;
      const subEl = document.createElement('div');
      subEl.style.fontSize = '11px';
      subEl.style.color = '#6B1835';
      subEl.textContent = `${count} ${lang === 'ta' ? 'கொடையாளர்கள்' : 'donors'} · ${stats?.available ?? 0} ${lang === 'ta' ? 'கிடைக்கும்' : 'available'}`;
      tooltipEl.appendChild(titleEl);
      tooltipEl.appendChild(subEl);

      marker.bindTooltip(tooltipEl, { direction: 'top', offset: [0, -8] });
      marker.on('click', () => onSelectDistrict(d.name));
      marker.addTo(layer);
    }

    // Highlight focused locality / city / pincode ring
    if (focusCenter) {
      const halo = L.circle([focusCenter.lat, focusCenter.lng], {
        radius: selectedLocationLabel && selectedLocationLabel !== selectedDistrict ? 3200 : 12000,
        fillColor: '#EAB9C6',
        color: '#6B1835',
        weight: 2,
        dashArray: '6 5',
        fillOpacity: 0.22,
      });
      const focusTip = document.createElement('div');
      focusTip.style.fontSize = '12px';
      focusTip.style.fontWeight = '700';
      focusTip.style.color = '#6B1835';
      focusTip.textContent = selectedLocationLabel || focusCenter.label;
      halo.bindTooltip(focusTip, { direction: 'center' });
      halo.addTo(layer);
    }

    // Group donors by approximate locality for location-count badges when zoomed in
    if (donors.length > 0 && (selectedDistrict || focusCenter || bloodGroupFilter)) {
      const locCounts = new Map<string, { lat: number; lng: number; count: number; avail: number; label: string }>();

      for (const donor of donors) {
        const key = `${donor.district}|${donor.village || donor.town || donor.city}`;
        const existing = locCounts.get(key);
        if (existing) {
          existing.count += 1;
          existing.avail += donor.isAvailable ? 1 : 0;
        } else {
          locCounts.set(key, {
            lat: donor.approxLat,
            lng: donor.approxLng,
            count: 1,
            avail: donor.isAvailable ? 1 : 0,
            label: donor.village || donor.town || donor.city,
          });
        }

        const circle = L.circle([donor.approxLat, donor.approxLng], {
          radius: 1500,
          fillColor: donor.isNearbyDistrict ? '#B96B84' : donor.isAvailable ? '#6B1835' : '#8C6270',
          color: '#FFF9F8',
          weight: 1.5,
          fillOpacity: donor.isAvailable ? 0.44 : 0.22,
        });
        const popupEl = document.createElement('div');
        popupEl.style.fontSize = '12px';
        const nameLine = document.createElement('div');
        nameLine.style.fontWeight = '700';
        nameLine.textContent = `${donor.displayName} (${donor.bloodGroup})`;
        const locLine = document.createElement('div');
        locLine.textContent = `${donor.approximateLocation} · ${getDistrictLabel(donor.district, lang)}`;
        const statusLine = document.createElement('div');
        statusLine.style.marginTop = '2px';
        statusLine.style.fontWeight = '600';
        statusLine.style.color = '#6B1835';
        statusLine.textContent = donor.isAvailable
          ? lang === 'ta' ? 'தற்போது கிடைப்பார்' : 'Currently available'
          : lang === 'ta' ? 'தற்காலிகமாக கிடைக்கவில்லை' : 'Currently unavailable';
        const noteLine = document.createElement('div');
        noteLine.style.opacity = '0.72';
        noteLine.style.marginTop = '4px';
        noteLine.textContent =
          lang === 'ta'
            ? 'தோராயமான பகுதி மட்டும் (வீட்டு முகவரி மறைக்கப்படும்)'
            : 'Approximate area only (exact home address hidden)';
        popupEl.appendChild(nameLine);
        popupEl.appendChild(locLine);
        popupEl.appendChild(statusLine);
        popupEl.appendChild(noteLine);
        circle.bindPopup(popupEl);
        circle.addTo(layer);
      }

      // Add compact count badges per locality
      for (const loc of locCounts.values()) {
        if (loc.count < 2) continue;
        const badgeIcon = L.divIcon({
          className: 'lifeline-loc-badge',
          html: `<div style="background:#6B1835;color:#FFF9F8;border:1.5px solid #FFF9F8;border-radius:9999px;padding:1px 7px;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 4px 12px rgba(59,16,35,0.35);">${loc.count}</div>`,
          iconSize: [24, 18],
          iconAnchor: [12, 9],
        });
        const badge = L.marker([loc.lat, loc.lng], { icon: badgeIcon, interactive: false });
        badge.addTo(layer);
      }
    }

    if (focusCenter) {
      const isLocality = Boolean(selectedLocationLabel && selectedLocationLabel !== selectedDistrict);
      map.flyTo([focusCenter.lat, focusCenter.lng], isLocality ? 12 : 10, { duration: 0.7 });
    } else if (selectedDistrict && DISTRICT_MAP[selectedDistrict]) {
      const dInfo = DISTRICT_MAP[selectedDistrict];
      map.flyTo([dInfo.lat, dInfo.lng], 10, { duration: 0.7 });
    } else {
      map.flyTo([10.79, 78.7], 7, { duration: 0.7 });
    }
  }, [bloodGroupFilter, districtCounts, donors, focusCenter, lang, onSelectDistrict, selectedDistrict, selectedLocationLabel]);

  return (
    <div className="relative w-full overflow-hidden rounded-[1.5rem] border border-[#6B1835]/15 dark:border-[#F8DDE3]/15">
      <div ref={containerRef} className="w-full h-[380px] sm:h-[460px]" />
      <div className="absolute top-3 right-3 z-[20] flex flex-wrap items-center gap-2 rounded-full bg-[#FFF9F8]/92 dark:bg-[#2B0B19]/92 px-3.5 py-1.5 text-[11px] font-semibold text-[#3B1023] dark:text-[#F8DDE3] border border-[#6B1835]/15 shadow-sm">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#6B1835]" />
          {lang === 'ta' ? 'கிடைக்கும்' : 'Available'}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#8C6270]" />
          {lang === 'ta' ? 'இல்லை' : 'Unavailable'}
        </span>
        {bloodGroupFilter && (
          <span className="rounded-full bg-[#6B1835] px-2 py-0.5 text-[#FFF9F8] font-mono-num">
            {bloodGroupFilter}
          </span>
        )}
      </div>
      <div className="absolute bottom-3 left-3 z-[20] rounded-full bg-[#FFF9F8]/92 dark:bg-[#2B0B19]/92 px-3.5 py-1.5 text-[11px] font-medium text-[#3B1023] dark:text-[#F8DDE3] border border-[#6B1835]/15 shadow-sm">
        {lang === 'ta'
          ? 'தோராயமான பகுதிகள் மட்டுமே · வீட்டு முகவரிகள் மற்றும் பின்கோடுகள் பாதுகாக்கப்படும்'
          : 'Approximate donor zones only · exact addresses & pincodes stay private'}
      </div>
    </div>
  );
}
