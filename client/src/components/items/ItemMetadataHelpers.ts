import type { ItemCategory, PossessionStatus, WorkflowStatus } from '../../types/item.types';

export const CATEGORY_OPTIONS: Array<{ value: ItemCategory; label: string }> = [
  { value: 'wallet', label: 'Wallet / Purse' },
  { value: 'phone', label: 'Mobile Phone' },
  { value: 'keys', label: 'Keys / Keychain' },
  { value: 'bag', label: 'Bag / Backpack' },
  { value: 'id_card', label: 'ID / Access Card' },
  { value: 'earphones', label: 'Earphones / Headphones' },
  { value: 'water_bottle', label: 'Water Bottle / Flask' },
  { value: 'book', label: 'Book / Notebook' },
  { value: 'laptop', label: 'Laptop / Tablet' },
  { value: 'umbrella', label: 'Umbrella' },
  { value: 'watch', label: 'Watch / Wearable' },
  { value: 'glasses', label: 'Glasses / Sunglasses' },
  { value: 'other', label: 'Other Item' },
];

export function formatCategoryLabel(category: ItemCategory): string {
  return CATEGORY_OPTIONS.find((c) => c.value === category)?.label || category;
}

export const WORKFLOW_STATUS_META: Record<
  WorkflowStatus,
  { label: string; variant: 'navy' | 'violet' | 'emerald' | 'amber' | 'rose' | 'slate' }
> = {
  report_submitted: { label: 'Report Submitted', variant: 'navy' },
  searching_for_matches: { label: 'Searching for Matches', variant: 'violet' },
  potential_match_found: { label: 'Potential Match Found', variant: 'amber' },
  verification_pending: { label: 'Verification Pending', variant: 'amber' },
  verification_passed: { label: 'Verification Passed', variant: 'emerald' },
  handover_scheduled: { label: 'Handover Scheduled', variant: 'violet' },
  successfully_recovered: { label: 'Successfully Recovered', variant: 'emerald' },
  closed: { label: 'Closed', variant: 'slate' },
};

export function formatPossessionStatus(status: PossessionStatus | null): string {
  switch (status) {
    case 'with_finder':
      return 'Kept safely with finder';
    case 'submitted_to_desk':
      return 'Submitted to Lost & Found desk';
    case 'other':
      return 'Other safe custody';
    default:
      return '—';
  }
}
