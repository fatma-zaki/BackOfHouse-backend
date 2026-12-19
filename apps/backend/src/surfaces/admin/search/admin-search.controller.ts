import { Controller, Get, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOkResponse, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { type Actor, staffHas } from '../../../common/context/actor';
import { ForbiddenError } from '../../../common/errors';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import { UsersAdminService } from '../../../modules/backoffice';
import { CompaniesAdminService, CompanyAdminView } from '../../../modules/companies';
import { PointsService } from '../../../modules/engagement';
import { OpportunityReviewService } from '../../../modules/opportunities';
import { presentOpportunityAdmin } from '../opportunities/admin-opportunities.controller';
import { presentUserRow } from '../users/admin-users.controller';

export class SearchQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

/** Results per kind. */
const PER_KIND = 5;

/** contracts/admin `CompanySummary`. */
function companySummary(c: CompanyAdminView) {
  return {
    id: c.id,
    slug: c.slug,
    name: c.name,
    logo_url: null,
    ...(c.category ? { category: c.category } : {}),
    industry: c.industry,
    city: c.city,
    verified: c.verified,
  };
}

const OK = { description: 'OK', schema: { type: 'object', properties: { data: {} } } };

/**
 * The admin top-bar search (contracts/admin GET /search): members, companies and listings
 * whose name or title matches, five of each, and only the kinds the caller's role can open
 * (users.view, companies.view, opportunities.view). Arabic is matched without diacritics or
 * letter variants, as in each list.
 */
@ApiTags('Admin search')
@ApiCookieAuth('adminSession')
@Controller('search')
export class AdminSearchController {
  constructor(
    private readonly users: UsersAdminService,
    private readonly points: PointsService,
    private readonly companies: CompaniesAdminService,
    private readonly opportunities: OpportunityReviewService,
  ) {}

  @Get()
  @ApiOkResponse(OK)
  async search(@CurrentActor() actor: Actor | undefined, @Query() query: SearchQueryDto) {
    if (actor?.kind !== 'staff') throw new ForbiddenError();
    const q = (query.q ?? '').trim();
    if (q.length < 2) return { users: [], companies: [], opportunities: [] };
    const page = { q, page: 1, page_size: PER_KIND };

    const [users, companies, opportunities] = await Promise.all([
      staffHas(actor, 'users.view') ? this.users.list(actor, page).then((r) => r.items) : [],
      staffHas(actor, 'companies.view') ? this.companies.list(actor, page).then((r) => r.items) : [],
      staffHas(actor, 'opportunities.view') ? this.opportunities.list(actor, page).then((r) => r.items) : [],
    ]);
    const balances = await this.points.balancesOf(users.map((u) => u.id));
    return {
      users: users.map((u) => presentUserRow(u, balances.get(u.id) ?? 0)),
      companies: companies.map(companySummary),
      opportunities: opportunities.map(presentOpportunityAdmin),
    };
  }
}
