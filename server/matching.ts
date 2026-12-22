import {
  COMPATIBLE_DONOR_GROUPS,
  DISTRICT_MAP,
  getDistanceKm,
  type BloodGroup,
} from '../src/shared/districts.ts';

export interface PublicDonorCandidate {
  id: string;
  displayName: string;
  bloodGroup: BloodGroup;
  district: string;
  city: string;
  town?: string | null;
  village?: string | null;
  approximateLocation: string;
  approxLat: number;
  approxLng: number;
  isAvailable: boolean;
  isVerified: boolean;
  lastDonationDate: string | null;
  donationCount: number;
  preferredLanguage: 'en' | 'ta';
  isSample: boolean;
  matchedBy?: 'district' | 'city' | 'town' | 'village' | 'pincode' | 'nearby';
  compatibilityType?: 'exact' | 'compatible';
  matchScore?: number;
  distanceKm?: number;
  isNearbyDistrict?: boolean;
  intervalReminder?: 'standard_window_passed' | 'recent_donation' | 'unknown';
  daysSinceLastDonation?: number | null;
  matchReasonsEn?: string[];
  matchReasonsTa?: string[];
}

export function computeDaysSince(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const parsed = new Date(dateStr).getTime();
  if (Number.isNaN(parsed)) return null;
  return Math.max(0, Math.floor((Date.now() - parsed) / 86400000));
}

export function scoreDonorMatch(
  donor: PublicDonorCandidate,
  targetDistrict: string,
  targetBloodGroup?: BloodGroup
): PublicDonorCandidate {
  let score = 0;
  const reasonsEn: string[] = [];
  const reasonsTa: string[] = [];

  const isExactDistrict = donor.district === targetDistrict;
  if (isExactDistrict) {
    score += 32;
    reasonsEn.push(`Registered in ${donor.district}`);
    reasonsTa.push(`${donor.district} மாவட்டத்தில் பதிவு செய்யப்பட்டுள்ளார்`);
  } else {
    score += 12;
    reasonsEn.push(`Nearby district: ${donor.district}`);
    reasonsTa.push(`அருகிலுள்ள மாவட்டம்: ${donor.district}`);
  }

  let compatibilityType: 'exact' | 'compatible' | undefined;
  if (targetBloodGroup) {
    if (donor.bloodGroup === targetBloodGroup) {
      score += 30;
      compatibilityType = 'exact';
      reasonsEn.push(`Exact ${targetBloodGroup} match`);
      reasonsTa.push(`துல்லியமான ${targetBloodGroup} பொருத்தம்`);
    } else if (COMPATIBLE_DONOR_GROUPS[targetBloodGroup].includes(donor.bloodGroup)) {
      score += 22;
      compatibilityType = 'compatible';
      reasonsEn.push(`Clinically compatible RBC group (${donor.bloodGroup} -> ${targetBloodGroup})`);
      reasonsTa.push(`மருத்துவ ரீதியாக பொருந்தக்கூடிய பிரிவு (${donor.bloodGroup} -> ${targetBloodGroup})`);
    }
  } else {
    score += 15;
  }

  if (donor.isAvailable) {
    score += 18;
    reasonsEn.push('Listed as available');
    reasonsTa.push('கிடைப்பதாகக் குறித்துள்ளார்');
  } else {
    reasonsEn.push('Currently marked unavailable');
    reasonsTa.push('தற்போது கிடைக்கவில்லை என உள்ளது');
  }

  if (donor.isVerified) {
    score += 12;
    reasonsEn.push('Verified donor profile');
    reasonsTa.push('சரிபார்க்கப்பட்ட கொடையாளர் சுயவிவரம்');
  }

  const days = computeDaysSince(donor.lastDonationDate);
  let intervalReminder: PublicDonorCandidate['intervalReminder'] = 'unknown';
  if (days !== null) {
    if (days >= 90) {
      score += 8;
      intervalReminder = 'standard_window_passed';
      reasonsEn.push('90+ days since last logged donation (medical screening still required)');
      reasonsTa.push('கடந்த கொடைக்குப் பின் 90+ நாட்கள் (மருத்துவப் பரிசோதனை அவசியம்)');
    } else {
      intervalReminder = 'recent_donation';
      score -= 10;
      reasonsEn.push(`Recent donation (${days} days ago) — confirm interval with physician`);
      reasonsTa.push(`சமீபத்திய கொடை (${days} நாட்களுக்கு முன்) — மருத்துவருடன் உறுதிப்படுத்தவும்`);
    }
  }

  const targetMeta = DISTRICT_MAP[targetDistrict];
  const distanceKm = targetMeta
    ? getDistanceKm(targetMeta.lat, targetMeta.lng, donor.approxLat, donor.approxLng)
    : undefined;

  return {
    ...donor,
    compatibilityType,
    matchScore: Math.max(0, Math.min(100, score)),
    distanceKm,
    isNearbyDistrict: !isExactDistrict,
    intervalReminder,
    daysSinceLastDonation: days,
    matchReasonsEn: reasonsEn,
    matchReasonsTa: reasonsTa,
  };
}

export const MEDICAL_DISCLAIMER_EN =
  'Compatibility indicators follow standard ABO/Rh red-cell guidelines for coordination only. They do not confirm medical eligibility or replace licensed hospital blood-bank crossmatching and physician screening.';

export const MEDICAL_DISCLAIMER_TA =
  'இரத்தப் பொருத்தக் குறிப்புகள் ஒருங்கிணைப்பிற்கான நிலையான ABO/Rh வழிகாட்டுதல்கள் மட்டுமே. இவை மருத்துவத் தகுதியை உறுதிப்படுத்தவோ அல்லது மருத்துவமனை இரத்த வங்கியின் குறுக்குப் பரிசோதனைக்கு மாற்றாகவோ அமையாது.';
