import type { ItemCategoryConfig } from '../types/domain.js';

export const ITEM_CATEGORIES: readonly ItemCategoryConfig[] = [
  { id: 'phone', name: 'Mobile Phone', parentGroup: 'electronics' },
  { id: 'earbuds', name: 'Earbuds & Headphones', parentGroup: 'electronics' },
  { id: 'watch', name: 'Watch & Wearable', parentGroup: 'electronics' },
  { id: 'wallet', name: 'Wallet & Purse', parentGroup: 'personal_carry' },
  { id: 'bag', name: 'Bag & Backpack', parentGroup: 'personal_carry' },
  { id: 'id_card', name: 'Identity Card', parentGroup: 'identity_keys' },
  { id: 'keys', name: 'Keys & Keychains', parentGroup: 'identity_keys' },
  { id: 'books', name: 'Books & Notebooks', parentGroup: 'academics' },
  { id: 'other', name: 'Other Belongings', parentGroup: 'general' },
] as const;
