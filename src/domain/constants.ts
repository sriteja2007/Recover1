export const CAMPUS_INFO = {
  name: 'Nalanda Institute of Technology',
  shortName: 'NIT Campus',
  securityDeskLocation: 'Main Gate Security & Student Affairs Desk (Block A, Ground Floor)',
  supportEmail: 'lostandfound@nalandatech.edu.in',
} as const;

export const CAMPUS_ZONES = [
  'Central Library',
  'Main Academic Block',
  'Lecture Hall Complex (LHC)',
  'Annapurna Canteen',
  'Himgiri Hostel',
  'Kaveri Girls Hostel',
  'Kailash Mess',
  'Sports Complex & Cricket Ground',
  'Visvesvaraya Lab Block',
  'Tagore Auditorium',
  'Main Gate & Bus Bay',
  'Campus Security Desk',
] as const;

export type CampusZone = (typeof CAMPUS_ZONES)[number];

export const ITEM_CATEGORIES = [
  'Electronics',
  'ID & Cards',
  'Books & Notes',
  'Keys & Access',
  'Bags & Wallets',
  'Accessories & Eyewear',
  'Bottles & Gear',
  'Other',
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const ITEM_COLORS = [
  'Black',
  'Navy',
  'Silver',
  'White',
  'Emerald',
  'Red',
  'Brown',
  'Gold',
  'Blue',
  'Multicolor',
] as const;

export type ItemColor = (typeof ITEM_COLORS)[number];

/**
 * Adjacency graph of campus zones so proximity scoring reflects physical walkability.
 */
export const ADJACENT_ZONES: Record<CampusZone, readonly CampusZone[]> = {
  'Central Library': ['Main Academic Block', 'Lecture Hall Complex (LHC)', 'Visvesvaraya Lab Block'],
  'Main Academic Block': ['Central Library', 'Lecture Hall Complex (LHC)', 'Annapurna Canteen', 'Campus Security Desk'],
  'Lecture Hall Complex (LHC)': ['Main Academic Block', 'Central Library', 'Tagore Auditorium'],
  'Annapurna Canteen': ['Main Academic Block', 'Himgiri Hostel', 'Kailash Mess'],
  'Himgiri Hostel': ['Kailash Mess', 'Annapurna Canteen', 'Sports Complex & Cricket Ground'],
  'Kaveri Girls Hostel': ['Kailash Mess', 'Tagore Auditorium', 'Campus Security Desk'],
  'Kailash Mess': ['Himgiri Hostel', 'Kaveri Girls Hostel', 'Annapurna Canteen'],
  'Sports Complex & Cricket Ground': ['Himgiri Hostel', 'Main Gate & Bus Bay'],
  'Visvesvaraya Lab Block': ['Central Library', 'Main Academic Block'],
  'Tagore Auditorium': ['Lecture Hall Complex (LHC)', 'Kaveri Girls Hostel', 'Main Gate & Bus Bay'],
  'Main Gate & Bus Bay': ['Campus Security Desk', 'Tagore Auditorium', 'Sports Complex & Cricket Ground'],
  'Campus Security Desk': ['Main Gate & Bus Bay', 'Main Academic Block', 'Kaveri Girls Hostel'],
};

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
