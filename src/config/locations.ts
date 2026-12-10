import type { CampusLocationConfig } from '../types/domain.js';

export const CAMPUS_LOCATIONS: readonly CampusLocationConfig[] = [
  { id: 'library', name: 'Library', zoneGroup: 'academic' },
  { id: 'cafeteria', name: 'Cafeteria', zoneGroup: 'student_life' },
  { id: 'academic_blocks', name: 'Academic Blocks', zoneGroup: 'academic' },
  { id: 'laboratories', name: 'Laboratories', zoneGroup: 'academic' },
  { id: 'auditorium', name: 'Auditorium', zoneGroup: 'student_life' },
  { id: 'sports_complex', name: 'Sports Complex', zoneGroup: 'student_life' },
  { id: 'hostel', name: 'Hostel', zoneGroup: 'residential' },
  { id: 'parking_area', name: 'Parking Area', zoneGroup: 'transit' },
  { id: 'administrative_office', name: 'Administrative Office', zoneGroup: 'admin' },
  { id: 'other', name: 'Other', zoneGroup: 'general' },
] as const;
