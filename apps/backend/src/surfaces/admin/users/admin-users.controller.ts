import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiBody,
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import type { Actor } from '../../../common/context/actor';
import { CurrentActor } from '../../../common/decorators/current-actor.decorator';
import { AdminPaginationQueryDto, Page, OffsetPageMeta } from '../../../common/pagination';
import { UserAdminDetailView, UserAdminRowView, UsersAdminService } from '../../../modules/backoffice';
import { PointsService } from '../../../modules/engagement';
import { EventsService } from '../../../modules/events';
import { AccountStatusService, MemberAuthService } from '../../../modules/identity';
import { ModerationService } from '../../../modules/moderation';
import { ApplicationsAdminService } from '../../../modules/opportunities';
import { VerificationReviewService } from '../../../modules/verification';
import { RequirePermission } from '../require-permission.decorator';

/** contracts/admin GET /users query. */
export class UsersQueryDto extends AdminPaginationQueryDto {
  @ApiPropertyOptional({ description: 'Free-text search' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ enum: ['INDIVIDUAL', 'STUDENT', 'COMPANY'] })
  @IsOptional()
  @IsIn(['INDIVIDUAL', 'STUDENT', 'COMPANY'])
  type?: string;

  @ApiPropertyOptional({ enum: ['ACTIVE', 'SUSPENDED'] })
  @IsOptional()
  @IsIn(['ACTIVE', 'SUSPENDED'])
  status?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (value === 'true' ? true : value === 'false' ? false : value))
  @IsBoolean()
  verified?: boolean;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'joined_from must be a date like 2026-11-01' })
  joined_from?: string;
}

const OK = { description: 'OK', schema: { type: 'object', properties: { data: {} } } };
const OBJECT_BODY = { schema: { type: 'object' } };

/** Activity counts on the user detail, from the modules that own them. */
interface UserStats {
  points: number;
  applications: number;
  events_attended: number;
  reports_against: number;
}

export function presentUserRow(r: UserAdminRowView, points: number | null) {
  return {
    id: r.id,
    full_name: r.fullName,
    email_masked: r.emailMasked,
    type: r.type,
    city: r.city,
    points,
    verification: r.verification,
    status: r.status,
    joined_at: r.joinedAt.toISOString(),
    last_active_at: r.lastActiveAt?.toISOString() ?? null,
  };
}

/** contracts/admin `UserAdminDetail`. */
function presentDetail(d: UserAdminDetailView, stats: UserStats) {
  return {
    user: presentUserRow(d.user, stats.points),
    email: d.email,
    phone: d.phone,
    university: null,
    verified_at: d.verifiedAt?.toISOString() ?? null,
    verified_by: d.verifiedBy,
    profile: d.profile
      ? {
          headline: d.profile.headline,
          about: d.profile.about,
          industry: d.profile.industry,
          current_company: d.profile.currentCompany,
          availability: d.profile.availability,
          availability_note: d.profile.availabilityNote,
          professional_field: d.profile.professionalField,
          interests: d.profile.interests,
          skills: d.profile.skills,
          experience: d.profile.experience.map((e) => ({
            role: e.role,
            company: e.company,
            start_date: e.startDate.toISOString().slice(0, 10),
            end_date: e.endDate?.toISOString().slice(0, 10) ?? null,
          })),
          projects: d.profile.projects,
        }
      : null,
    company: d.company,
    stats,
    allowed_actions: d.allowedActions,
  };
}

/** Members and Company Accounts in the back office (contracts/admin /users*). */
@ApiTags('Admin users')
@ApiCookieAuth('adminSession')
@Controller('users')
export class AdminUsersController {
  constructor(
    private readonly users: UsersAdminService,
    private readonly accounts: AccountStatusService,
    private readonly auth: MemberAuthService,
    private readonly verification: VerificationReviewService,
    private readonly points: PointsService,
    private readonly applications: ApplicationsAdminService,
    private readonly events: EventsService,
    private readonly moderation: ModerationService,
  ) {}

  @Get()
  @RequirePermission('users.view')
  @ApiOkResponse(OK)
  async list(@CurrentActor() actor: Actor | undefined, @Query() query: UsersQueryDto) {
    const { items, total, counts } = await this.users.list(actor, query);
    const balances = await this.points.balancesOf(items.map((r) => r.id));
    return new Page<ReturnType<typeof presentUserRow>, OffsetPageMeta>(
      items.map((r) => presentUserRow(r, balances.get(r.id) ?? 0)),
      {
        page: query.page,
        page_size: query.page_size,
        total,
        total_pages: Math.max(1, Math.ceil(total / query.page_size)),
      },
      { counts },
    );
  }

  /** Email and phone only for roles with `users.contact.view`; such views are audited. */
  @Get(':id')
  @RequirePermission('users.view')
  @ApiOkResponse(OK)
  async detail(@CurrentActor() actor: Actor | undefined, @Param('id') id: string) {
    return this.detailWithStats(actor, id);
  }

  @Post('bulk')
  @HttpCode(202)
  @RequirePermission('users.bulk')
  @ApiBody(OBJECT_BODY)
  @ApiAcceptedResponse(OK)
  async bulk(@CurrentActor() actor: Actor | undefined, @Body() body: unknown) {
    const job = await this.users.bulk(actor, body);
    return { job_id: job.jobId, status: job.status };
  }

  @Post(':id/password-reset')
  @HttpCode(204)
  @RequirePermission('users.support_actions')
  @ApiNoContentResponse({ description: 'No content' })
  async passwordReset(@CurrentActor() actor: Actor | undefined, @Param('id') id: string): Promise<void> {
    await this.auth.sendResetLinkFor(actor, id);
  }

  @Post(':id/suspend')
  @HttpCode(200)
  @RequirePermission('accounts.suspend')
  @ApiBody(OBJECT_BODY)
  @ApiOkResponse(OK)
  async suspend(@CurrentActor() actor: Actor | undefined, @Param('id') id: string, @Body() body: unknown) {
    await this.accounts.suspend(actor, id, body);
    return this.detailWithStats(actor, id);
  }

  @Post(':id/unsuspend')
  @HttpCode(200)
  @RequirePermission('accounts.suspend')
  @ApiOkResponse(OK)
  async unsuspend(@CurrentActor() actor: Actor | undefined, @Param('id') id: string) {
    await this.accounts.unsuspend(actor, id);
    return this.detailWithStats(actor, id);
  }

  @Post(':id/verification/remove')
  @HttpCode(200)
  @RequirePermission('verification.decide')
  @ApiBody(OBJECT_BODY)
  @ApiOkResponse(OK)
  async removeVerification(@CurrentActor() actor: Actor | undefined, @Param('id') id: string, @Body() body: unknown) {
    await this.verification.removeForUser(actor, id, body);
    return this.detailWithStats(actor, id);
  }

  /** The detail with activity counts. detail() checks the permission and that the user exists first. */
  private async detailWithStats(actor: Actor | undefined, id: string) {
    const detail = await this.users.detail(actor, id);
    const userId = detail.user.id;
    const [summary, applications, eventsAttended, reportsAgainst] = await Promise.all([
      this.points.summaryOf(userId),
      this.applications.countOfUser(userId),
      this.events.attendedCountOf(userId),
      this.moderation.countAgainst(userId),
    ]);
    return presentDetail(detail, {
      points: summary.balance,
      applications,
      events_attended: eventsAttended,
      reports_against: reportsAgainst,
    });
  }
}
