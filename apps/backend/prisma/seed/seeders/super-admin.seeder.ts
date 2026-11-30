import { hashPassword } from '../../../src/common/crypto/password';
import type { PrismaClient } from '../../../src/generated/prisma/client';

/**
 * The first Super admin (hand-off doc 02, ADR-032), from SEED_SUPER_ADMIN_EMAIL and
 * SEED_SUPER_ADMIN_NAME. Created INVITED: their first sign-in activates it.
 * SEED_SUPER_ADMIN_PASSWORD (optional, 12+ characters) allows email and password
 * sign-in; it is set only while the account has no password, so a password changed
 * in the app is never overwritten. Otherwise an existing account is left as it is.
 * Skipped when the email or name is not set.
 */
export async function seedSuperAdmin(
  prisma: PrismaClient,
  env: Record<string, string | undefined> = process.env,
): Promise<'created' | 'exists' | 'password-set' | 'skipped'> {
  const email = env['SEED_SUPER_ADMIN_EMAIL']?.trim().toLowerCase();
  const name = env['SEED_SUPER_ADMIN_NAME']?.trim();
  const password = env['SEED_SUPER_ADMIN_PASSWORD'];
  if (!email || !name) {
    return 'skipped';
  }

  const domain = env['STAFF_GOOGLE_WORKSPACE_DOMAIN']?.toLowerCase();
  if (domain && email.split('@')[1] !== domain) {
    throw new Error(`SEED_SUPER_ADMIN_EMAIL must be on ${domain} (STAFF_GOOGLE_WORKSPACE_DOMAIN)`);
  }

  if (password !== undefined && (password.length < 12 || password.length > 128)) {
    throw new Error('SEED_SUPER_ADMIN_PASSWORD must be 12 to 128 characters');
  }
  const passwordData = password ? { passwordHash: await hashPassword(password), passwordChangedAt: new Date() } : {};

  const existing = await prisma.staffAccount.findUnique({ where: { email } });
  if (existing) {
    if (password && !existing.passwordHash) {
      await prisma.staffAccount.update({ where: { id: existing.id }, data: passwordData });
      return 'password-set';
    }
    return 'exists';
  }
  await prisma.staffAccount.create({ data: { email, name, role: 'SUPER_ADMIN', status: 'INVITED', ...passwordData } });
  return 'created';
}
