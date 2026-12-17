/**
 * Stable machine-readable error codes (api-map.md §1.3). Clients localise on
 * `code`; `message` is English for logs and developers only. Every value is
 * listed in docs/error-codes.md (checked by error-codes.catalog.spec.ts); where
 * the two client contracts disagreed, the Flutter code won (D3).
 *
 * Only codes the current stages can raise are listed. Domain-specific codes
 * named in api-map.md (WRONG_ACCOUNT_CONTEXT, MFA_REQUIRED, DUPLICATE_ORGANIZATION,
 * ...) are added by the module that first raises them.
 */
export enum ErrorCode {
  BAD_REQUEST = 'BAD_REQUEST',
  VALIDATION_FAILED = 'VALIDATION_FAILED',
  UNAUTHENTICATED = 'UNAUTHENTICATED',
  FORBIDDEN = 'FORBIDDEN',
  NOT_FOUND = 'NOT_FOUND',
  CONFLICT = 'CONFLICT',
  PAYLOAD_TOO_LARGE = 'PAYLOAD_TOO_LARGE',
  RATE_LIMITED = 'RATE_LIMITED',
  SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE',
  SERVER_ERROR = 'SERVER_ERROR',
  // Idempotency-Key (platform/idempotency)
  IDEMPOTENCY_KEY_REQUIRED = 'IDEMPOTENCY_KEY_REQUIRED',
  IDEMPOTENCY_KEY_REUSED = 'IDEMPOTENCY_KEY_REUSED',
  IDEMPOTENCY_KEY_IN_USE = 'IDEMPOTENCY_KEY_IN_USE',
  // Staff identity (ADR-032)
  NOT_STAFF = 'NOT_STAFF',
  CSRF_TOKEN_INVALID = 'CSRF_TOKEN_INVALID',
  EMAIL_DOMAIN_NOT_ALLOWED = 'EMAIL_DOMAIN_NOT_ALLOWED',
  STAFF_ALREADY_EXISTS = 'STAFF_ALREADY_EXISTS',
  LAST_SUPER_ADMIN = 'LAST_SUPER_ADMIN',
  INVALID_TRANSITION = 'INVALID_TRANSITION',
  // Member identity (BQ-78)
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS',
  INVALID_CODE = 'INVALID_CODE',
  EMAIL_TAKEN = 'EMAIL_TAKEN',
  PHONE_TAKEN = 'PHONE_TAKEN',
  // Company workspace (contracts/app, ADR-030)
  PERMISSION_DENIED = 'PERMISSION_DENIED',
  // Verification requests (contracts/app /me/verification)
  VERIFICATION_LOCKED = 'VERIFICATION_LOCKED',
  VERIFICATION_INCOMPLETE = 'VERIFICATION_INCOMPLETE',
  FILE_TOO_LARGE = 'FILE_TOO_LARGE',
  // News (contracts/admin /articles, contracts/app /news)
  TRANSLATION_MISSING = 'TRANSLATION_MISSING',
  PERSONAL_DATA_FORBIDDEN = 'PERSONAL_DATA_FORBIDDEN',
  EXPORT_EXPIRED = 'EXPORT_EXPIRED',
  ENGAGEMENT_NOT_ALLOWED = 'ENGAGEMENT_NOT_ALLOWED',
  // Opportunities (contracts/app /company/opportunities*, Phase 5)
  NOT_EDITABLE = 'NOT_EDITABLE',
  REVISION_EXISTS = 'REVISION_EXISTS',
  CAPABILITY_REQUIRED = 'CAPABILITY_REQUIRED',
  COMPANY_NOT_VERIFIED = 'COMPANY_NOT_VERIFIED',
  // Applications (contracts/app /me/applications, /company/applicants*, Phase 5)
  NOT_ELIGIBLE = 'NOT_ELIGIBLE',
  ALREADY_APPLIED = 'ALREADY_APPLIED',
  // Supplier responses (contracts/app /company/supplier-responses*, Phase 5C)
  ALREADY_RESPONDED = 'ALREADY_RESPONDED',
  // Points (contracts/admin /points/adjustments, /earning-rules, Phase 6)
  MONTHLY_CAP_REACHED = 'MONTHLY_CAP_REACHED',
  INSUFFICIENT_POINTS = 'INSUFFICIENT_POINTS',
  RULE_LOCKED = 'RULE_LOCKED',
  // Rewards (contracts/app /rewards/{id}/redeem, Phase 6C)
  REWARD_UNAVAILABLE = 'REWARD_UNAVAILABLE',
  OUT_OF_STOCK = 'OUT_OF_STOCK',
  LEVEL_TOO_LOW = 'LEVEL_TOO_LOW',
  // Events (contracts/app /events/{id}/registration, Phase 6B)
  EVENT_FULL = 'EVENT_FULL',
}
