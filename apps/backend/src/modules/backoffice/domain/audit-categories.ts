/**
 * The audit log screen's tabs (contracts/admin GET /audit-log `category`). Each category is a
 * set of action prefixes; a prefix ending in "." matches that family, any other must match
 * the action exactly. An action can sit in one category at most.
 */
export const AUDIT_CATEGORIES = ['DECISIONS', 'POINTS', 'EXPORTS', 'ACCESS'] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

export const AUDIT_CATEGORY_ACTIONS: Record<AuditCategory, readonly string[]> = {
  // Reviews and trust decisions on members, companies and content.
  DECISIONS: [
    'opportunity.',
    'verification.',
    'claim.',
    'moderation.',
    'article.',
    'company.verification.remove',
    'company.feature',
    'company.suspend',
    'company.unsuspend',
    'user.suspend',
    'user.unsuspend',
    'users.bulk.',
    'event.create',
    'event.update',
  ],
  POINTS: ['points.', 'event.award_points', 'event.check_in', 'earning_rule.', 'reward.', 'redemption.'],
  // Personal data leaving the system or shown to staff.
  EXPORTS: ['export.', 'scheduled_export.', 'user.contact.view', 'verification.view_document'],
  ACCESS: ['admin.', 'team.', 'staff.', 'settings.', 'taxonomy.', 'user.password_reset.'],
};

const matches = (action: string, rule: string) => (rule.endsWith('.') ? action.startsWith(rule) : action === rule);

/** The category of an action, or null for one that no tab lists (still shown under "All"). */
export function auditCategoryOf(action: string): AuditCategory | null {
  // EXPORTS first: `verification.view_document` is a data access, not a decision.
  for (const category of ['EXPORTS', 'POINTS', 'ACCESS', 'DECISIONS'] as const) {
    if (AUDIT_CATEGORY_ACTIONS[category].some((rule) => matches(action, rule))) return category;
  }
  return null;
}
