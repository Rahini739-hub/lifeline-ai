export interface DistrictInfo {
  name: string;
  tamilName: string;
  lat: number;
  lng: number;
  region: 'North' | 'Central' | 'West' | 'South' | 'Delta';
  cities: string[];
  nearby: string[];
  aliases?: string[];
}

export interface LocalityInfo {
  name: string;
  tamilName: string;
  type: 'city' | 'town' | 'village';
  district: string;
  pincode: string;
  lat: number;
  lng: number;
  aliases?: string[];
}

export const BLOOD_GROUPS = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

/**
 * Clinically standard red-blood-cell (RBC) compatibility matrix.
 * Key = recipient blood group, Value = compatible donor blood groups.
 * NOTE: Always verify with laboratory crossmatching and medical screening prior to transfusion.
 */
export const COMPATIBLE_DONOR_GROUPS: Record<BloodGroup, BloodGroup[]> = {
  'O-': ['O-'],
  'O+': ['O-', 'O+'],
  'A-': ['O-', 'A-'],
  'A+': ['O-', 'O+', 'A-', 'A+'],
  'B-': ['O-', 'B-'],
  'B+': ['O-', 'O+', 'B-', 'B+'],
  'AB-': ['O-', 'A-', 'B-', 'AB-'],
  'AB+': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
};

export const COMPATIBLE_RECIPIENT_GROUPS: Record<BloodGroup, BloodGroup[]> = {
  'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
  'O+': ['O+', 'A+', 'B+', 'AB+'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'A+': ['A+', 'AB+'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'B+': ['B+', 'AB+'],
  'AB-': ['AB-', 'AB+'],
  'AB+': ['AB+'],
};

export const BLOOD_GROUP_NOTES: Record<
  BloodGroup,
  { en: string; ta: string; summaryEn: string; summaryTa: string }
> = {
  'O-': {
    en: 'Universal Red Cell Donor',
    ta: 'உலகளாவிய இரத்தக் கொடையாளர்',
    summaryEn: 'Red cells can be crossmatched for any blood group in urgent trauma care; recipients may only receive O-.',
    summaryTa: 'அவசர சிகிச்சைகளில் அனைத்து இரத்தப் பிரிவுகளுக்கும் பொருந்தக்கூடிய சிவப்பணுக்கள்; ஆனால் O- மட்டுமே பெற முடியும்.',
  },
  'O+': {
    en: 'Most Requested Group',
    ta: 'அதிகம் தேவைப்படும் பிரிவு',
    summaryEn: 'Compatible with all Rh-positive recipients (O+, A+, B+, AB+); recipients can receive O- or O+.',
    summaryTa: 'அனைத்து Rh-பாசிட்டிவ் பிரிவினருக்கும் (O+, A+, B+, AB+) வழங்கலாம்; O- அல்லது O+ பெறலாம்.',
  },
  'A-': {
    en: 'Rare Rh-Negative Group',
    ta: 'அரிய Rh-நெகட்டிவ் பிரிவு',
    summaryEn: 'Red cells compatible with A-, A+, AB-, and AB+ recipients; receives O- or A-.',
    summaryTa: 'A-, A+, AB-, AB+ பிரிவினருக்கு வழங்கலாம்; O- அல்லது A- பெறலாம்.',
  },
  'A+': {
    en: 'High Demand Group',
    ta: 'அதிக பயன்பாட்டுப் பிரிவு',
    summaryEn: 'Compatible with A+ and AB+ recipients; receives O-, O+, A-, or A+.',
    summaryTa: 'A+ மற்றும் AB+ பிரிவினருக்கு வழங்கலாம்; O-, O+, A-, A+ பெறலாம்.',
  },
  'B-': {
    en: 'Rare Rh-Negative Group',
    ta: 'அரிய Rh-நெகட்டிவ் பிரிவு',
    summaryEn: 'Red cells compatible with B-, B+, AB-, and AB+ recipients; receives O- or B-.',
    summaryTa: 'B-, B+, AB-, AB+ பிரிவினருக்கு வழங்கலாம்; O- அல்லது B- பெறலாம்.',
  },
  'B+': {
    en: 'Widely Needed in Tamil Nadu',
    ta: 'தமிழ்நாட்டில் பரவலாகத் தேவை',
    summaryEn: 'Compatible with B+ and AB+ recipients; receives O-, O+, B-, or B+.',
    summaryTa: 'B+ மற்றும் AB+ பிரிவினருக்கு வழங்கலாம்; O-, O+, B-, B+ பெறலாம்.',
  },
  'AB-': {
    en: 'Rarest Universal Plasma Donor',
    ta: 'அரிய பிளாஸ்மா கொடையாளர்',
    summaryEn: 'Red cells compatible with AB- and AB+ recipients; receives O-, A-, B-, or AB-.',
    summaryTa: 'AB- மற்றும் AB+ பிரிவினருக்கு வழங்கலாம்; O-, A-, B-, AB- பெறலாம்.',
  },
  'AB+': {
    en: 'Universal Red Cell Recipient',
    ta: 'உலகளாவிய இரத்தம் பெறுபவர்',
    summaryEn: 'May receive red cells from all eight groups after lab crossmatching; donates red cells to AB+.',
    summaryTa: 'ஆய்வக பரிசோதனைக்குப் பிறகு அனைத்து எட்டு பிரிவுகளில் இருந்தும் பெறலாம்; AB+ பிரிவினருக்கு வழங்கலாம்.',
  },
};

export const TAMIL_NADU_DISTRICTS: DistrictInfo[] = [
  { name: 'Ariyalur', tamilName: 'அரியலூர்', lat: 11.1401, lng: 79.0786, region: 'Central', cities: ['Ariyalur', 'Jayankondam', 'Sendurai'], nearby: ['Perambalur', 'Tiruchirappalli', 'Thanjavur', 'Cuddalore'] },
  { name: 'Chengalpattu', tamilName: 'செங்கல்பட்டு', lat: 12.6819, lng: 79.9888, region: 'North', cities: ['Chengalpattu', 'Tambaram', 'Mahabalipuram', 'Madurantakam'], nearby: ['Chennai', 'Kanchipuram', 'Tiruvannamalai', 'Viluppuram'], aliases: ['chingleput'] },
  { name: 'Chennai', tamilName: 'சென்னை', lat: 13.0827, lng: 80.2707, region: 'North', cities: ['Adyar', 'Anna Nagar', 'T. Nagar', 'Velachery', 'Ambattur'], nearby: ['Chengalpattu', 'Tiruvallur', 'Kanchipuram'], aliases: ['madras'] },
  { name: 'Coimbatore', tamilName: 'கோயம்புத்தூர்', lat: 11.0168, lng: 76.9558, region: 'West', cities: ['Gandhipuram', 'Peelamedu', 'Pollachi', 'Mettupalayam', 'RS Puram'], nearby: ['Tiruppur', 'Nilgiris', 'Erode'], aliases: ['kovai', 'cbe'] },
  { name: 'Cuddalore', tamilName: 'கடலூர்', lat: 11.7480, lng: 79.7714, region: 'North', cities: ['Cuddalore', 'Neyveli', 'Chidambaram', 'Panruti'], nearby: ['Viluppuram', 'Mayiladuthurai', 'Ariyalur', 'Kallakurichi'] },
  { name: 'Dharmapuri', tamilName: 'தருமபுரி', lat: 12.1211, lng: 78.1582, region: 'West', cities: ['Dharmapuri', 'Harur', 'Pennagaram', 'Palacode'], nearby: ['Krishnagiri', 'Salem', 'Tiruvannamalai'] },
  { name: 'Dindigul', tamilName: 'திண்டுக்கல்', lat: 10.3673, lng: 77.9803, region: 'South', cities: ['Dindigul', 'Palani', 'Kodaikanal', 'Oddanchatram'], nearby: ['Madurai', 'Theni', 'Karur', 'Tiruppur', 'Tiruchirappalli'], aliases: ['dindugal'] },
  { name: 'Erode', tamilName: 'ஈரோடு', lat: 11.3410, lng: 77.7172, region: 'West', cities: ['Erode', 'Gobichettipalayam', 'Bhavani', 'Perundurai'], nearby: ['Tiruppur', 'Coimbatore', 'Salem', 'Namakkal', 'Karur'] },
  { name: 'Kallakurichi', tamilName: 'கள்ளக்குறிச்சி', lat: 11.7384, lng: 78.9639, region: 'North', cities: ['Kallakurichi', 'Ulundurpet', 'Sankarapuram', 'Tirukoilur'], nearby: ['Viluppuram', 'Cuddalore', 'Salem', 'Perambalur'] },
  { name: 'Kanchipuram', tamilName: 'காஞ்சிபுரம்', lat: 12.8342, lng: 79.7036, region: 'North', cities: ['Kanchipuram', 'Sriperumbudur', 'Walajabad', 'Uthiramerur'], nearby: ['Chennai', 'Chengalpattu', 'Tiruvallur', 'Ranipet', 'Tiruvannamalai'], aliases: ['kanjeevaram', 'kanchi'] },
  { name: 'Kanyakumari', tamilName: 'கன்னியாகுமரி', lat: 8.0883, lng: 77.5385, region: 'South', cities: ['Nagercoil', 'Marthandam', 'Colachel', 'Kanyakumari'], nearby: ['Tirunelveli', 'Tenkasi'], aliases: ['kanniyakumari', 'cape comorin'] },
  { name: 'Karur', tamilName: 'கரூர்', lat: 10.9601, lng: 78.0766, region: 'Central', cities: ['Karur', 'Kulithalai', 'Aravakurichi'], nearby: ['Tiruchirappalli', 'Namakkal', 'Erode', 'Dindigul', 'Tiruppur'] },
  { name: 'Krishnagiri', tamilName: 'கிருஷ்ணகிரி', lat: 12.5186, lng: 78.2137, region: 'West', cities: ['Hosur', 'Krishnagiri', 'Denkanikottai', 'Uthangarai'], nearby: ['Dharmapuri', 'Tirupattur'] },
  { name: 'Madurai', tamilName: 'மதுரை', lat: 9.9252, lng: 78.1198, region: 'South', cities: ['Anna Nagar', 'KK Nagar', 'Thirumangalam', 'Melur', 'Usilampatti'], nearby: ['Dindigul', 'Sivaganga', 'Virudhunagar', 'Theni'], aliases: ['madura'] },
  { name: 'Mayiladuthurai', tamilName: 'மயிலாடுதுறை', lat: 11.1018, lng: 79.6520, region: 'Delta', cities: ['Mayiladuthurai', 'Sirkazhi', 'Tharangambadi'], nearby: ['Nagapattinam', 'Thanjavur', 'Tiruvarur', 'Cuddalore'], aliases: ['mayavaram'] },
  { name: 'Nagapattinam', tamilName: 'நாகப்பட்டினம்', lat: 10.7672, lng: 79.8449, region: 'Delta', cities: ['Nagapattinam', 'Vedaranyam', 'Velankanni'], nearby: ['Tiruvarur', 'Mayiladuthurai'] },
  { name: 'Namakkal', tamilName: 'நாமக்கல்', lat: 11.2189, lng: 78.1674, region: 'West', cities: ['Namakkal', 'Rasipuram', 'Tiruchengode', 'Paramathi Velur'], nearby: ['Salem', 'Erode', 'Karur', 'Tiruchirappalli'] },
  { name: 'Nilgiris', tamilName: 'நீலகிரி', lat: 11.4102, lng: 76.6950, region: 'West', cities: ['Ooty', 'Coonoor', 'Gudalur', 'Kotagiri'], nearby: ['Coimbatore', 'Erode'], aliases: ['ooty', 'udhagamandalam', 'nilgiri'] },
  { name: 'Perambalur', tamilName: 'பெரம்பலூர்', lat: 11.2342, lng: 78.8807, region: 'Central', cities: ['Perambalur', 'Veppanthattai', 'Kunnam'], nearby: ['Ariyalur', 'Tiruchirappalli', 'Salem', 'Kallakurichi'] },
  { name: 'Pudukkottai', tamilName: 'புதுக்கோட்டை', lat: 10.3833, lng: 78.8001, region: 'Central', cities: ['Pudukkottai', 'Aranthangi', 'Alangudi', 'Keeranur'], nearby: ['Thanjavur', 'Tiruchirappalli', 'Sivaganga', 'Ramanathapuram'], aliases: ['pudukkota'] },
  { name: 'Ramanathapuram', tamilName: 'ராமநாதபுரம்', lat: 9.3639, lng: 78.8395, region: 'South', cities: ['Ramanathapuram', 'Rameswaram', 'Paramakudi', 'Kilakarai'], nearby: ['Sivaganga', 'Virudhunagar', 'Thoothukudi', 'Pudukkottai'], aliases: ['ramnad'] },
  { name: 'Ranipet', tamilName: 'ராணிப்பேட்டை', lat: 12.9275, lng: 79.3330, region: 'North', cities: ['Ranipet', 'Walajapet', 'Arcot', 'Arakkonam'], nearby: ['Vellore', 'Tiruvallur', 'Kanchipuram', 'Tiruvannamalai'], aliases: ['ranipettai'] },
  { name: 'Salem', tamilName: 'சேலம்', lat: 11.6643, lng: 78.1460, region: 'West', cities: ['Fairlands', 'Hasthampatti', 'Attur', 'Mettur', 'Omalur'], nearby: ['Namakkal', 'Dharmapuri', 'Erode', 'Kallakurichi', 'Perambalur'] },
  { name: 'Sivaganga', tamilName: 'சிவகங்கை', lat: 9.8433, lng: 78.4809, region: 'South', cities: ['Sivaganga', 'Karaikudi', 'Devakottai', 'Manamadurai'], nearby: ['Madurai', 'Pudukkottai', 'Ramanathapuram', 'Virudhunagar'], aliases: ['sivagangai'] },
  { name: 'Tenkasi', tamilName: 'தென்காசி', lat: 8.9594, lng: 77.3161, region: 'South', cities: ['Tenkasi', 'Sankarankovil', 'Courtallam', 'Shenkottai', 'Alangulam'], nearby: ['Tirunelveli', 'Virudhunagar', 'Thoothukudi', 'Kanyakumari'], aliases: ['thenkasi'] },
  { name: 'Thanjavur', tamilName: 'தஞ்சாவூர்', lat: 10.7870, lng: 79.1378, region: 'Delta', cities: ['Thanjavur', 'Kumbakonam', 'Pattukkottai', 'Orathanadu'], nearby: ['Tiruvarur', 'Pudukkottai', 'Tiruchirappalli', 'Ariyalur', 'Mayiladuthurai'], aliases: ['tanjore'] },
  { name: 'Theni', tamilName: 'தேனி', lat: 10.0104, lng: 77.4768, region: 'South', cities: ['Theni', 'Periyakulam', 'Bodinayakanur', 'Cumbum'], nearby: ['Madurai', 'Dindigul', 'Virudhunagar'] },
  { name: 'Thoothukudi', tamilName: 'தூத்துக்குடி', lat: 8.7642, lng: 78.1348, region: 'South', cities: ['Thoothukudi', 'Kovilpatti', 'Tiruchendur', 'Srivaikuntam'], nearby: ['Tirunelveli', 'Virudhunagar', 'Ramanathapuram', 'Tenkasi'], aliases: ['tuticorin', 'thuthukudi'] },
  { name: 'Tiruchirappalli', tamilName: 'திருச்சிராப்பள்ளி', lat: 10.7905, lng: 78.7047, region: 'Central', cities: ['Thillai Nagar', 'Srirangam', 'KK Nagar', 'Manapparai', 'Lalgudi'], nearby: ['Thanjavur', 'Karur', 'Perambalur', 'Ariyalur', 'Pudukkottai', 'Namakkal'], aliases: ['trichy', 'tiruchy', 'trichinopoly'] },
  { name: 'Tirunelveli', tamilName: 'திருநெல்வேலி', lat: 8.7139, lng: 77.7567, region: 'South', cities: ['Palayamkottai', 'Melapalayam', 'Tirunelveli Junction', 'Ambasamudram', 'Valliyur', 'Nanguneri'], nearby: ['Thoothukudi', 'Tenkasi', 'Kanyakumari', 'Virudhunagar'], aliases: ['nellai', 'tvl', 'tinnevelly', 'thirunelveli'] },
  { name: 'Tirupattur', tamilName: 'திருப்பத்தூர்', lat: 12.4950, lng: 78.5678, region: 'North', cities: ['Tirupattur', 'Vaniyambadi', 'Ambur', 'Jolarpettai'], nearby: ['Vellore', 'Krishnagiri', 'Tiruvannamalai', 'Dharmapuri'], aliases: ['thirupathur'] },
  { name: 'Tiruppur', tamilName: 'திருப்பூர்', lat: 11.1085, lng: 77.3411, region: 'West', cities: ['Tiruppur', 'Avinashi', 'Dharapuram', 'Palladam', 'Udumalaipettai'], nearby: ['Coimbatore', 'Erode', 'Karur', 'Dindigul'], aliases: ['tirupur'] },
  { name: 'Tiruvallur', tamilName: 'திருவள்ளூர்', lat: 13.1438, lng: 79.9089, region: 'North', cities: ['Tiruvallur', 'Avadi', 'Poonamallee', 'Gummidipoondi'], nearby: ['Chennai', 'Kanchipuram', 'Ranipet'], aliases: ['thiruvallur'] },
  { name: 'Tiruvannamalai', tamilName: 'திருவண்ணாமலை', lat: 12.2253, lng: 79.0747, region: 'North', cities: ['Tiruvannamalai', 'Arni', 'Polur', 'Cheyyar'], nearby: ['Vellore', 'Ranipet', 'Viluppuram', 'Kanchipuram', 'Dharmapuri', 'Tirupattur'], aliases: ['thiruvannamalai', 'tvmalai'] },
  { name: 'Tiruvarur', tamilName: 'திருவாரூர்', lat: 10.7727, lng: 79.6368, region: 'Delta', cities: ['Tiruvarur', 'Mannargudi', 'Thiruthuraipoondi', 'Nannilam'], nearby: ['Nagapattinam', 'Thanjavur', 'Mayiladuthurai'], aliases: ['thiruvarur'] },
  { name: 'Vellore', tamilName: 'வேலூர்', lat: 12.9165, lng: 79.1325, region: 'North', cities: ['Katpadi', 'Vellore Fort', 'Gudiyatham', 'Sathuvachari'], nearby: ['Ranipet', 'Tirupattur', 'Tiruvannamalai'] },
  { name: 'Viluppuram', tamilName: 'விழுப்புரம்', lat: 11.9401, lng: 79.4861, region: 'North', cities: ['Viluppuram', 'Tindivanam', 'Gingee', 'Vikravandi'], nearby: ['Cuddalore', 'Kallakurichi', 'Chengalpattu', 'Tiruvannamalai'], aliases: ['villupuram'] },
  { name: 'Virudhunagar', tamilName: 'விருதுநகர்', lat: 9.5680, lng: 77.9624, region: 'South', cities: ['Virudhunagar', 'Sivakasi', 'Rajapalayam', 'Aruppukkottai', 'Sattur'], nearby: ['Madurai', 'Thoothukudi', 'Tenkasi', 'Tirunelveli', 'Ramanathapuram', 'Sivaganga'] },
];

/**
 * Rich Tamil Nadu locality directory covering key cities, towns, villages & pincodes
 * for accurate backend autocomplete and spelling-variant resolution.
 */
export const TAMIL_NADU_LOCALITIES: LocalityInfo[] = [
  // Tirunelveli District
  { name: 'Palayamkottai', tamilName: 'பாளையங்கோட்டை', type: 'town', district: 'Tirunelveli', pincode: '627002', lat: 8.7166, lng: 77.7340, aliases: ['palai', 'palayamkotai', 'palayankottai'] },
  { name: 'Melapalayam', tamilName: 'மேலப்பாளையம்', type: 'town', district: 'Tirunelveli', pincode: '627005', lat: 8.7052, lng: 77.7126, aliases: ['melapalaiyam'] },
  { name: 'Tirunelveli Junction', tamilName: 'திருநெல்வேலி சந்திப்பு', type: 'city', district: 'Tirunelveli', pincode: '627001', lat: 8.7279, lng: 77.7077, aliases: ['tvl junction', 'nellai junction', 'junction'] },
  { name: 'Ambasamudram', tamilName: 'அம்பாசமுத்திரம்', type: 'town', district: 'Tirunelveli', pincode: '627401', lat: 8.7069, lng: 77.4547, aliases: ['ambai'] },
  { name: 'Valliyur', tamilName: 'வள்ளியூர்', type: 'town', district: 'Tirunelveli', pincode: '627117', lat: 8.3822, lng: 77.6147, aliases: ['vallioor'] },
  { name: 'Nanguneri', tamilName: 'நாங்குநேரி', type: 'village', district: 'Tirunelveli', pincode: '627108', lat: 8.4876, lng: 77.6546, aliases: ['naanguneri'] },
  { name: 'KTC Nagar', tamilName: 'கேடிசி நகர்', type: 'village', district: 'Tirunelveli', pincode: '627011', lat: 8.7262, lng: 77.7720, aliases: ['ktc'] },
  { name: 'Cheranmahadevi', tamilName: 'சேரன்மகாதேவி', type: 'town', district: 'Tirunelveli', pincode: '627414', lat: 8.6860, lng: 77.5618 },
  { name: 'Radhapuram', tamilName: 'ராதாபுரம்', type: 'village', district: 'Tirunelveli', pincode: '627111', lat: 8.2683, lng: 77.6743 },

  // Tenkasi District
  { name: 'Tenkasi', tamilName: 'தென்காசி', type: 'city', district: 'Tenkasi', pincode: '627811', lat: 8.9594, lng: 77.3161, aliases: ['thenkasi'] },
  { name: 'Sankarankovil', tamilName: 'சங்கரன்கோவில்', type: 'town', district: 'Tenkasi', pincode: '627756', lat: 9.1707, lng: 77.5422 },
  { name: 'Courtallam', tamilName: 'குற்றாலம்', type: 'village', district: 'Tenkasi', pincode: '627802', lat: 8.9341, lng: 77.2740, aliases: ['kutralam', 'coutrallam'] },
  { name: 'Shenkottai', tamilName: 'செங்கோட்டை', type: 'town', district: 'Tenkasi', pincode: '627809', lat: 8.9756, lng: 77.2481, aliases: ['sengottai'] },
  { name: 'Alangulam', tamilName: 'ஆலங்குளம்', type: 'town', district: 'Tenkasi', pincode: '627851', lat: 8.8673, lng: 77.4980 },

  // Thoothukudi & Kanyakumari
  { name: 'Thoothukudi', tamilName: 'தூத்துக்குடி', type: 'city', district: 'Thoothukudi', pincode: '628001', lat: 8.7642, lng: 78.1348, aliases: ['tuticorin'] },
  { name: 'Kovilpatti', tamilName: 'கோவில்பட்டி', type: 'town', district: 'Thoothukudi', pincode: '628501', lat: 9.1731, lng: 77.8685 },
  { name: 'Tiruchendur', tamilName: 'திருச்செந்தூர்', type: 'town', district: 'Thoothukudi', pincode: '628215', lat: 8.4974, lng: 78.1201, aliases: ['thiruchendur'] },
  { name: 'Srivaikuntam', tamilName: 'ஸ்ரீவைகுண்டம்', type: 'town', district: 'Thoothukudi', pincode: '628601', lat: 8.6305, lng: 77.9102 },
  { name: 'Nagercoil', tamilName: 'நாகர்கோவில்', type: 'city', district: 'Kanyakumari', pincode: '629001', lat: 8.1833, lng: 77.4119, aliases: ['nagarkovil'] },
  { name: 'Marthandam', tamilName: 'மார்த்தாண்டம்', type: 'town', district: 'Kanyakumari', pincode: '629165', lat: 8.3081, lng: 77.2244 },
  { name: 'Colachel', tamilName: 'குளச்சல்', type: 'town', district: 'Kanyakumari', pincode: '629251', lat: 8.1743, lng: 77.2564 },
  { name: 'Kanyakumari', tamilName: 'கன்னியாகுமரி', type: 'town', district: 'Kanyakumari', pincode: '629702', lat: 8.0883, lng: 77.5385 },

  // Chennai
  { name: 'Adyar', tamilName: 'அடையாறு', type: 'city', district: 'Chennai', pincode: '600020', lat: 13.0012, lng: 80.2565 },
  { name: 'Anna Nagar', tamilName: 'அண்ணா நகர்', type: 'city', district: 'Chennai', pincode: '600040', lat: 13.0850, lng: 80.2101 },
  { name: 'T. Nagar', tamilName: 'தியாகராய நகர்', type: 'city', district: 'Chennai', pincode: '600017', lat: 13.0418, lng: 80.2341, aliases: ['tnagar', 'thyagaraya nagar'] },
  { name: 'Velachery', tamilName: 'வேளச்சேரி', type: 'city', district: 'Chennai', pincode: '600042', lat: 12.9815, lng: 80.2180 },
  { name: 'Ambattur', tamilName: 'அம்பத்தூர்', type: 'town', district: 'Chennai', pincode: '600053', lat: 13.1143, lng: 80.1548 },

  // Madurai
  { name: 'Anna Nagar', tamilName: 'அண்ணா நகர்', type: 'city', district: 'Madurai', pincode: '625020', lat: 9.9195, lng: 78.1489 },
  { name: 'KK Nagar', tamilName: 'கே.கே. நகர்', type: 'city', district: 'Madurai', pincode: '625020', lat: 9.9293, lng: 78.1419 },
  { name: 'Thirumangalam', tamilName: 'திருமங்கலம்', type: 'town', district: 'Madurai', pincode: '625706', lat: 9.8213, lng: 77.9885, aliases: ['tirumangalam'] },
  { name: 'Melur', tamilName: 'மேலூர்', type: 'town', district: 'Madurai', pincode: '625106', lat: 10.0315, lng: 78.3389 },
  { name: 'Usilampatti', tamilName: 'உசிலம்பட்டி', type: 'town', district: 'Madurai', pincode: '625532', lat: 9.9647, lng: 77.7885 },

  // Coimbatore
  { name: 'Gandhipuram', tamilName: 'காந்திபுரம்', type: 'city', district: 'Coimbatore', pincode: '641012', lat: 11.0183, lng: 76.9725 },
  { name: 'Peelamedu', tamilName: 'பீளமேடு', type: 'city', district: 'Coimbatore', pincode: '641004', lat: 11.0285, lng: 77.0020 },
  { name: 'Pollachi', tamilName: 'பொள்ளாச்சி', type: 'town', district: 'Coimbatore', pincode: '642001', lat: 10.6609, lng: 77.0048 },
  { name: 'Mettupalayam', tamilName: 'மேட்டுப்பாளையம்', type: 'town', district: 'Coimbatore', pincode: '641301', lat: 11.2994, lng: 76.9351 },
  { name: 'RS Puram', tamilName: 'ஆர்.எஸ். புரம்', type: 'city', district: 'Coimbatore', pincode: '641002', lat: 11.0082, lng: 76.9499 },

  // Trichy, Salem, Vellore, Erode
  { name: 'Thillai Nagar', tamilName: 'தில்லை நகர்', type: 'city', district: 'Tiruchirappalli', pincode: '620018', lat: 10.8241, lng: 78.6852 },
  { name: 'Srirangam', tamilName: 'ஸ்ரீரங்கம்', type: 'town', district: 'Tiruchirappalli', pincode: '620006', lat: 10.8624, lng: 78.6901 },
  { name: 'KK Nagar', tamilName: 'கே.கே. நகர்', type: 'city', district: 'Tiruchirappalli', pincode: '620021', lat: 10.7702, lng: 78.6941 },
  { name: 'Manapparai', tamilName: 'மணப்பாறை', type: 'town', district: 'Tiruchirappalli', pincode: '621306', lat: 10.6064, lng: 78.4231 },
  { name: 'Fairlands', tamilName: 'ஃபேர்லேண்ட்ஸ்', type: 'city', district: 'Salem', pincode: '636016', lat: 11.6749, lng: 78.1419 },
  { name: 'Hasthampatti', tamilName: 'அஸ்தம்பட்டி', type: 'city', district: 'Salem', pincode: '636007', lat: 11.6754, lng: 78.1631 },
  { name: 'Attur', tamilName: 'ஆத்தூர்', type: 'town', district: 'Salem', pincode: '636102', lat: 11.5945, lng: 78.6003 },
  { name: 'Mettur', tamilName: 'மேட்டூர்', type: 'town', district: 'Salem', pincode: '636401', lat: 11.7863, lng: 77.8008 },
  { name: 'Katpadi', tamilName: 'காட்பாடி', type: 'town', district: 'Vellore', pincode: '632007', lat: 12.9698, lng: 79.1459 },
  { name: 'Gudiyatham', tamilName: 'குடியாத்தம்', type: 'town', district: 'Vellore', pincode: '632602', lat: 12.9437, lng: 78.8730 },
  { name: 'Erode', tamilName: 'ஈரோடு', type: 'city', district: 'Erode', pincode: '638001', lat: 11.3410, lng: 77.7172 },
  { name: 'Gobichettipalayam', tamilName: 'கோபிசெட்டிபாளையம்', type: 'town', district: 'Erode', pincode: '638452', lat: 11.4547, lng: 77.4422, aliases: ['gobi'] },
  { name: 'Bhavani', tamilName: 'பவானி', type: 'town', district: 'Erode', pincode: '638301', lat: 11.4454, lng: 77.6844 },
  { name: 'Perundurai', tamilName: 'பெருந்துறை', type: 'town', district: 'Erode', pincode: '638052', lat: 11.2756, lng: 77.5877 },
  { name: 'Kumbakonam', tamilName: 'கும்பகோணம்', type: 'town', district: 'Thanjavur', pincode: '612001', lat: 10.9617, lng: 79.3881 },
  { name: 'Hosur', tamilName: 'ஓசூர்', type: 'city', district: 'Krishnagiri', pincode: '635109', lat: 12.7409, lng: 77.8253 },
  { name: 'Sivakasi', tamilName: 'சிவகாசி', type: 'town', district: 'Virudhunagar', pincode: '626123', lat: 9.4533, lng: 77.8024 },
  { name: 'Rajapalayam', tamilName: 'ராஜபாளையம்', type: 'town', district: 'Virudhunagar', pincode: '626117', lat: 9.4519, lng: 77.5540 },
  { name: 'Ooty', tamilName: 'ஊட்டி', type: 'town', district: 'Nilgiris', pincode: '643001', lat: 11.4102, lng: 76.6950, aliases: ['udhagamandalam'] },
  { name: 'Tambaram', tamilName: 'தாம்பரம்', type: 'town', district: 'Chengalpattu', pincode: '600045', lat: 12.9249, lng: 80.1000 },
  { name: 'Avadi', tamilName: 'ஆவடி', type: 'town', district: 'Tiruvallur', pincode: '600054', lat: 13.1067, lng: 80.0970 },
];

export const DISTRICT_MAP: Record<string, DistrictInfo> = Object.fromEntries(
  TAMIL_NADU_DISTRICTS.map((d) => [d.name, d]),
);

export function getDistrictLabel(name: string, lang: 'en' | 'ta'): string {
  const info = DISTRICT_MAP[name];
  if (!info) return name;
  return lang === 'ta' ? info.tamilName : info.name;
}

export function normalizeLocationQuery(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\u0B80-\u0BFF\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolvePincodeForCity(district: string, city: string): string {
  const lower = city.toLowerCase();
  const match = TAMIL_NADU_LOCALITIES.find(
    (l) => l.district === district && l.name.toLowerCase() === lower
  );
  if (match) return match.pincode;
  const distIdx = TAMIL_NADU_DISTRICTS.findIndex((d) => d.name === district);
  return `6${String(Math.max(0, distIdx % 4) + 1)}${String((distIdx * 7) % 10)}${String(100 + ((distIdx * 13) % 800))}`.slice(0, 6);
}

export function resolveLocalityMeta(district: string, city: string): LocalityInfo | undefined {
  const lower = city.toLowerCase();
  return TAMIL_NADU_LOCALITIES.find(
    (l) => l.district === district && (l.name.toLowerCase() === lower || (l.aliases || []).some((a) => a.toLowerCase() === lower))
  );
}

export function getDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}
