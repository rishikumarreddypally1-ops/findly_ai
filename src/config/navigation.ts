export interface NavItem {
  id: string;
  label: string;
  path: string;
  description: string;
  stageTag: string;
}

export const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    path: '/',
    description: 'Overview & active recovery summary',
    stageTag: 'Live',
  },
  {
    id: 'report-lost',
    label: 'Report Lost',
    path: '/report-lost',
    description: 'Submit lost item & private clues',
    stageTag: 'Live',
  },
  {
    id: 'report-found',
    label: 'Report Found',
    path: '/report-found',
    description: 'Submit found item & photo',
    stageTag: 'Live',
  },
  {
    id: 'my-reports',
    label: 'My Reports',
    path: '/my-reports',
    description: 'Manage your submitted items',
    stageTag: 'Live',
  },
  {
    id: 'profile',
    label: 'Profile',
    path: '/profile',
    description: 'Account & campus identity',
    stageTag: 'Live',
  },
  {
    id: 'match-radar',
    label: 'Match Radar',
    path: '/match-radar',
    description: 'Proactive AI matches & explanations',
    stageTag: 'Stage 5',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    path: '/notifications',
    description: 'Real-time match & handover alerts',
    stageTag: 'Stage 5',
  },
  {
    id: 'recovery',
    label: 'Recovery',
    path: '/recovery',
    description: 'Verification, OTP/QR & Recovery Passport',
    stageTag: 'Stage 6',
  },
] as const;
