import type { BloodGroup } from '../shared/districts';

export type AppView =
  | 'home'
  | 'donors'
  | 'emergency'
  | 'dashboard'
  | 'messages'
  | 'hospitals'
  | 'admin'
  | 'auth';

export interface AuthUser {
  id: string;
  fullName: string;
  displayName: string;
  email: string;
  role: 'donor' | 'requester' | 'admin';
  phone: string | null;
  district: string;
  city: string;
  town?: string | null;
  village?: string | null;
  pincode: string | null;
  preferredLanguage: 'en' | 'ta';
  emailVerified: boolean;
  themePreference: 'light' | 'dark';
}

export interface DonorProfile {
  user_id: string;
  blood_group: BloodGroup;
  date_of_birth: string;
  district: string;
  city: string;
  town?: string | null;
  village?: string | null;
  pincode: string | null;
  approximate_location: string;
  approx_lat: number;
  approx_lng: number;
  is_available: number;
  is_verified: number;
  consent_given: number;
  hide_from_directory: number;
  last_donation_date: string | null;
  donation_count: number;
}

export interface LocationSuggestion {
  type: 'district' | 'city' | 'town' | 'village' | 'pincode';
  label: string;
  tamilLabel: string;
  district: string;
  city?: string;
  pincode?: string;
  approxLat: number;
  approxLng: number;
  donorCount: number;
}

export interface FocusCenter {
  lat: number;
  lng: number;
  label: string;
}

export interface DonorCandidate {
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

export interface EmergencyRequestRecord {
  id: string;
  requester_id?: string;
  requester_name?: string;
  patient_name?: string;
  contact_name?: string;
  contact_phone?: string;
  blood_group: BloodGroup;
  units_required: number;
  hospital_name: string;
  hospital_location?: string;
  district: string;
  city: string;
  urgency_level: 'critical' | 'urgent' | 'planned';
  required_date: string;
  notes?: string | null;
  status: 'pending' | 'notified' | 'accepted' | 'fulfilled' | 'completed' | 'cancelled';
  expanded_nearby?: number;
  my_response?: 'notified' | 'accepted' | 'declined' | 'completed';
  created_at: string;
  responses?: Array<{
    id: string;
    donor_id: string;
    response: string;
    note: string | null;
    responded_at: string;
    display_name: string;
    blood_group: BloodGroup;
    district: string;
    city: string;
    is_verified: number;
  }>;
}

export interface NotificationRecord {
  id: string;
  type: string;
  title_en: string;
  title_ta: string;
  body_en: string;
  body_ta: string;
  link_view: string | null;
  related_id: string | null;
  is_read: number;
  created_at: string;
}

export interface PublicStats {
  totalDonors: number;
  availableDonors: number;
  verifiedDonors: number;
  districtsCovered: number;
  totalDistricts: number;
  totalRequests: number;
  fulfilledRequests: number;
  activeEmergencyRequests: number;
  totalDonations: number;
  districtCounts: Array<{ district: string; total: number; available: number; verified: number }>;
  bloodGroupCounts: Array<{ bloodGroup: string; total: number; available: number }>;
  adminSetupRequired: boolean;
  aiConfigured: boolean;
}

export interface HospitalRecord {
  id: string;
  name: string;
  district: string;
  city: string;
  type: string;
  blood_bank: number;
  emergency_line: string;
  lat: number;
  lng: number;
}

export interface ConversationSummary {
  id: string;
  other_id: string;
  other_name: string;
  other_district: string;
  other_role: string;
  last_message: string | null;
  last_message_at: string | null;
  unread_count: number;
  request_id: string | null;
}

export interface MessageRecord {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender_name: string;
  body: string;
  message_type: 'text' | 'request_card';
  request_id: string | null;
  is_read: number;
  created_at: string;
}
