import { Injectable } from '@nestjs/common';
import { uuidv7 } from '../../../common/ids/uuid-v7';
import { normalizeArabic } from '../../../common/text';
import type { CompanyType } from '../../../generated/prisma/client';
import { PrismaService, Tx } from '../../../platform/database';
import { AuthTokens, MemberAuthService } from '../../identity';
import { companySlug } from '../domain/slug';
import { COMPANY_PERMISSIONS, companyCapabilities } from '../policies/company-actor.policy';
import { CompanyProjectView, projectView } from './company-views';

/** contracts/app `CompanyMembership`. */
export interface CompanyMembershipView {
  company: {
    id: string;
    name: string;
    company_type: string;
    logo_url: string | null;
    is_verified: boolean;
    /** contracts/app `CompanyCapability` (BQ-83: verified companies create supplier requests). */
    capabilities: string[];
  };
  role: 'OWNER';
  permissions: string[];
}

/** A company as listings show it (contracts/app and admin `CompanySummary`). */
export interface CompanyCard {
  id: string;
  slug: string;
  name: string;
  companyType: string;
  city: string;
  isVerified: boolean;
  capabilities: string[];
  /** Null for an imported company nobody has claimed yet. */
  accountUserId: string | null;
  /** Its Company Account is active, so it is listed and its listings are visible. */
  active: boolean;
}

/** A company read from an import file (imports module), already checked row by row. */
export interface ImportedCompany {
  name: string;
  companyType: CompanyType;
  city?: string;
  specialization?: string;
  description?: string;
  website?: string;
  contactEmail?: string;
  contactPhone?: string;
  services?: string[];
}

/**
 * Companies (ADR-030: one Company Account per company). Phase 2 creates the company at
 * registration and serves its summary (the profile is in CompanyWorkspaceService).
 */
@Injectable()
export class CompaniesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly memberAuth: MemberAuthService,
  ) {}

  /** contracts/app POST /auth/register for `account_type = COMPANY`: account and company in one transaction. */
  register(input: unknown): Promise<AuthTokens> {
    return this.memberAuth.register(input, async (tx, user, data) => {
      const id = uuidv7();
      await tx.company.create({
        data: {
          id,
          slug: companySlug(data.company!.name, id),
          accountUserId: user.id,
          name: data.company!.name,
          nameNormalized: normalizeArabic(data.company!.name),
          companyType: data.company!.company_type,
        },
      });
    });
  }

  // ---- Imports (contracts/admin /imports, run by the imports module) ----

  /** Of these names, those already in the directory (compared as normalised, any case). */
  async existingNames(names: readonly string[]): Promise<Set<string>> {
    const normalized = [...new Set(names.map((name) => normalizeArabic(name).toLowerCase()))];
    if (normalized.length === 0) return new Set();
    const rows = await this.prisma.$queryRaw<{ key: string }[]>`
      SELECT DISTINCT lower(name_normalized) AS key FROM app.companies
      WHERE lower(name_normalized) = ANY(${normalized}::text[])
    `;
    return new Set(rows.map((row) => row.key));
  }

  /** The key `existingNames` compares on. */
  nameKey(name: string): string {
    return normalizeArabic(name).toLowerCase();
  }

  /**
   * A company from an import file: listed with no Company Account until someone claims it
   * (source IMPORT). Returns its id; the caller audits the import.
   */
  async createImported(tx: Tx, row: ImportedCompany): Promise<string> {
    const id = uuidv7();
    await tx.company.create({
      data: {
        id,
        slug: companySlug(row.name, id),
        accountUserId: null,
        name: row.name,
        nameNormalized: normalizeArabic(row.name),
        companyType: row.companyType,
        city: row.city ?? '',
        specialization: row.specialization ?? '',
        description: row.description ?? '',
        website: row.website ?? null,
        contactEmail: row.contactEmail ?? null,
        contactPhone: row.contactPhone ?? null,
        services: row.services ?? [],
        source: 'IMPORT',
      },
    });
    return id;
  }

  /** For news checks: the company exists and its Company Account is active (it is listed). */
  async isLive(companyId: string): Promise<boolean> {
    if (!/^[0-9a-f-]{36}$/i.test(companyId)) return false;
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { accountUser: { select: { status: true } } },
    });
    // An imported company nobody has claimed yet is listed.
    return company !== null && (company.accountUser === null || company.accountUser.status === 'ACTIVE');
  }

  /**
   * For news checks: names of listed companies that appear in the text (case-insensitive,
   * names of at least 4 characters so short words do not match), at most `limit`.
   */
  async namedIn(text: string, limit = 5): Promise<string[]> {
    if (!text.trim()) return [];
    const rows = await this.prisma.$queryRaw<{ name: string }[]>`
      SELECT c.name
      FROM app.companies c
      LEFT JOIN app.users u ON u.id = c.account_user_id
      WHERE (c.account_user_id IS NULL OR u.status = 'ACTIVE')
        AND char_length(btrim(c.name)) >= 4
        AND strpos(lower(${text}), lower(btrim(c.name))) > 0
      ORDER BY c.name
      LIMIT ${limit}
    `;
    return rows.map((r) => r.name);
  }

  /** For moderation: a company's name and the account answerable for it, or null. */
  async describe(
    companyId: string,
  ): Promise<{ title: string; ownerUserId: string | null; preview: string | null } | null> {
    if (!/^[0-9a-f-]{36}$/i.test(companyId)) return null;
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { name: true, accountUserId: true, description: true },
    });
    return company
      ? { title: company.name, ownerUserId: company.accountUserId, preview: company.description || null }
      : null;
  }

  /** For moderation: a portfolio project's title and the Company Account that owns it, or null. */
  async describeProject(
    projectId: string,
  ): Promise<{ title: string; ownerUserId: string | null; preview: string | null } | null> {
    if (!/^[0-9a-f-]{36}$/i.test(projectId)) return null;
    const project = await this.prisma.companyProject.findUnique({
      where: { id: projectId },
      select: { title: true, description: true, company: { select: { accountUserId: true } } },
    });
    return project
      ? { title: project.title, ownerUserId: project.company.accountUserId, preview: project.description.slice(0, 280) }
      : null;
  }

  /** Listing cards for these companies, by id (missing ids are left out). */
  async cards(companyIds: string[]): Promise<Map<string, CompanyCard>> {
    const ids = [...new Set(companyIds)].filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.company.findMany({
      where: { id: { in: ids } },
      select: {
        id: true,
        slug: true,
        name: true,
        companyType: true,
        city: true,
        verifiedAt: true,
        accountUserId: true,
        accountUser: { select: { status: true } },
      },
    });
    return new Map(
      rows.map((c) => [
        c.id,
        {
          id: c.id,
          slug: c.slug,
          name: c.name,
          companyType: c.companyType,
          city: c.city,
          isVerified: c.verifiedAt !== null,
          capabilities: companyCapabilities(c.verifiedAt !== null),
          accountUserId: c.accountUserId,
          active: c.accountUser === null || c.accountUser.status === 'ACTIVE',
        },
      ]),
    );
  }

  /**
   * The company's own projects among `ids`, in the order given (evidence on a supplier
   * response). Ids of another company's projects are left out; the caller compares counts.
   */
  async ownProjects(companyId: string, ids: readonly string[]): Promise<CompanyProjectView[]> {
    const valid = ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
    if (valid.length === 0) return [];
    const rows = await this.prisma.companyProject.findMany({ where: { companyId, id: { in: valid } } });
    const byId = new Map(rows.map((r) => [r.id, projectView(r)]));
    return valid.map((id) => byId.get(id)).filter((p): p is CompanyProjectView => p !== undefined);
  }

  /** Verified companies with an active Company Account (contracts/app `DiscoverCounts.companies`). */
  async verifiedCount(): Promise<number> {
    return this.prisma.company.count({ where: { verifiedAt: { not: null }, accountUser: { status: 'ACTIVE' } } });
  }

  /** Members following the company whose accounts are active (for "new listing" alerts). */
  async followerIds(companyId: string): Promise<string[]> {
    const rows = await this.prisma.companyFollow.findMany({
      where: { companyId, user: { status: 'ACTIVE' } },
      select: { userId: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => r.userId);
  }

  async card(companyId: string): Promise<CompanyCard | null> {
    return (await this.cards([companyId])).get(companyId) ?? null;
  }

  /** Whether a company with this id exists (any status). */
  async exists(companyId: string): Promise<boolean> {
    if (!/^[0-9a-f-]{36}$/i.test(companyId)) return false;
    return (await this.prisma.company.count({ where: { id: companyId } })) > 0;
  }

  async companyIdFor(accountUserId: string): Promise<string | null> {
    const company = await this.prisma.company.findUnique({ where: { accountUserId }, select: { id: true } });
    return company?.id ?? null;
  }

  async membershipFor(accountUserId: string): Promise<CompanyMembershipView | null> {
    const company = await this.prisma.company.findUnique({ where: { accountUserId } });
    if (!company) return null;
    return {
      company: {
        id: company.id,
        name: company.name,
        company_type: company.companyType,
        logo_url: null,
        is_verified: company.verifiedAt !== null,
        capabilities: companyCapabilities(company.verifiedAt !== null),
      },
      role: 'OWNER',
      permissions: [...COMPANY_PERMISSIONS],
    };
  }
}
