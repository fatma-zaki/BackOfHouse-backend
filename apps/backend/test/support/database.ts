import { Client } from 'pg';
import { testDatabaseUrl } from './test-db-state';

export const APP_TABLES = [
  'app.audit_logs',
  'app.outbox_events',
  'app.idempotency_records',
  'app.platform_settings',
  'app.article_comments',
  'app.article_likes',
  'app.article_saves',
  'app.articles',
  'app.event_check_ins',
  'app.event_unmatched_scans',
  'app.event_registrations',
  'app.events',
  'app.data_requests',
  'app.data_exports',
  'app.scheduled_exports',
  'app.saved_reports',
  'app.import_jobs',
  'app.import_uploads',
  'app.broadcasts',
  'app.support_attachments',
  'app.support_messages',
  'app.support_tickets',
  'app.support_macros',
  'app.redemptions',
  'app.rewards',
  'app.earning_rules',
  'app.point_ledger',
  'app.point_balances',
  'app.supplier_responses',
  'app.applications',
  'app.opportunity_reviews',
  'app.opportunities',
  'app.admin_sessions',
  'app.admin_oidc_states',
  'app.staff_accounts',
  'app.locations',
  'app.skills',
  'app.industries',
  'app.taxonomy_labels',
  'app.notification_deliveries',
  'app.notifications',
  'app.notification_preferences',
  'app.member_devices',
  'app.company_profile_views',
  'app.company_projects',
  'app.company_follows',
  'app.profile_experiences',
  'app.moderation_reports',
  'app.moderation_cases',
  'app.page_claims',
  'app.staff_notes',
  'app.verification_decisions',
  'app.staff_notifications',
  'app.verification_documents',
  'app.verification_requests',
  'app.profile_skills',
  'app.profile_projects',
  'app.profiles',
  'app.companies',
  'app.phone_sign_in_codes',
  'app.revoked_member_sessions',
  'app.user_activity_days',
  'app.users',
];

/** Superuser connection to the test database (for setup and assertions). */
export async function connectAdmin(): Promise<Client> {
  const client = new Client({ connectionString: testDatabaseUrl() });
  await client.connect();
  return client;
}

/**
 * Empties every app table between tests. audit_logs refuses TRUNCATE through a
 * trigger, so triggers are suspended for this session only (superuser only).
 */
export async function resetDatabase(client: Client): Promise<void> {
  await client.query('SET session_replication_role = replica');
  await client.query(`TRUNCATE ${APP_TABLES.join(', ')}`);
  await client.query('SET session_replication_role = origin');
  // Earning rules are seeded by their migration (BQ-77); put the seed back.
  await client.query(`INSERT INTO app.earning_rules (key, points, enabled, limit_note, locked, updated_at) VALUES
      ('EVENT_REGISTRATION', 0, true, 'Registering never earns points', true, now()),
      ('EVENT_ATTENDANCE', 150, true, 'Default; each event can set its own', false, now()),
      ('VOLUNTEER_SHIFT', 200, true, 'Per confirmed shift', false, now()),
      ('PROFILE_COMPLETED', 50, true, 'Once', false, now()),
      ('REFERRAL_ATTENDED', 50, true, 'Max 10 a month', false, now())`);
}

/** Environment for building AppConfig against the test database. */
export function testEnv(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    NODE_ENV: 'test',
    APP_ENV: 'test',
    LOG_LEVEL: 'fatal',
    DATABASE_URL: testDatabaseUrl(),
    DATABASE_POOL_SIZE: '4',
    CORS_ALLOWED_ORIGINS: 'https://app.backofhouse.test',
    RATE_LIMIT_LIMIT: '1000',
    OUTBOX_BATCH_SIZE: '10',
    ...overrides,
  };
}

/** Puts testEnv() into process.env, which ConfigModule reads when a module is compiled. */
export function applyTestEnv(overrides: Record<string, string> = {}): void {
  Object.assign(process.env, testEnv(overrides));
}
