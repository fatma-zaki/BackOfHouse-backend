import { Module } from '@nestjs/common';
import { AdminAuditController } from './audit/admin-audit.controller';
import { AdminDashboardsController } from './dashboards/admin-dashboards.controller';
import { AdminSupportController } from './support/admin-support.controller';
import { SupportModule } from '../../modules/support';
import { BroadcastsModule } from '../../modules/broadcasts';
import { ImportsModule } from '../../modules/imports';
import { AdminImportsController } from './imports/admin-imports.controller';
import { AdminAnalyticsController } from './analytics/admin-analytics.controller';
import { AdminReportsController } from './analytics/admin-reports.controller';
import { AdminExportsController } from './analytics/admin-exports.controller';
import { AdminDataRequestsController } from './users/admin-data-requests.controller';
import { AdminSearchController } from './search/admin-search.controller';
import { AdminBroadcastsController } from './broadcasts/admin-broadcasts.controller';
import { AccessModule } from '../../modules/access';
import { BackofficeModule } from '../../modules/backoffice';
import { CompaniesModule } from '../../modules/companies';
import { ContentModule } from '../../modules/content';
import { ModerationModule } from '../../modules/moderation';
import { EngagementModule } from '../../modules/engagement';
import { EventsModule } from '../../modules/events';
import { OpportunitiesModule } from '../../modules/opportunities';
import { IdentityModule } from '../../modules/identity';
import { VerificationModule } from '../../modules/verification';
import { NotificationsModule } from '../../modules/notifications';
import { SettingsModule } from '../../modules/settings';
import { TaxonomyModule } from '../../modules/taxonomy';
import { AdminTaxonomyController } from './settings/admin-taxonomy.controller';
import { AdminAuthController } from './auth/admin-auth.controller';
import { AdminTeamController } from './team/admin-team.controller';
import { AdminMetaController } from './meta/admin-meta.controller';
import { AdminSettingsController } from './settings/admin-settings.controller';
import { AdminNotificationsController } from './notifications/admin-notifications.controller';
import { AdminClaimsController } from './companies/admin-claims.controller';
import { AdminCompaniesController } from './companies/admin-companies.controller';
import { AdminModerationController } from './moderation/admin-moderation.controller';
import { AdminArticlesController } from './news/admin-articles.controller';
import {
  AdminCompanyOpportunitiesController,
  AdminOpportunitiesController,
} from './opportunities/admin-opportunities.controller';
import {
  AdminApplicationsController,
  AdminUserApplicationsController,
} from './opportunities/admin-applications.controller';
import { AdminSupplierRequestsController } from './opportunities/admin-suppliers.controller';
import {
  AdminEarningRulesController,
  AdminPointsController,
  AdminUserPointsController,
} from './points/admin-points.controller';
import { AdminEventsController, AdminUserEventsController } from './events/admin-events.controller';
import { AdminRedemptionsController, AdminRewardsController } from './rewards/admin-rewards.controller';
import { AdminNotesController } from './users/admin-notes.controller';
import { AdminUsersController } from './users/admin-users.controller';
import { AdminVerificationController } from './verification/admin-verification.controller';

/**
 * Admin surface (ADR-031): the back-office API under /api/admin/v1. Staff sign in
 * with Google Workspace and an httpOnly session cookie (ADR-032, Phase 2). Business
 * rules live in src/modules. Feature modules are added as RouterModule children in
 * surfaces.module.ts.
 */
@Module({
  imports: [
    SettingsModule,
    AccessModule,
    TaxonomyModule,
    NotificationsModule,
    IdentityModule,
    VerificationModule,
    BackofficeModule,
    CompaniesModule,
    ModerationModule,
    ContentModule,
    OpportunitiesModule,
    EngagementModule,
    EventsModule,
    SupportModule,
    BroadcastsModule,
    ImportsModule,
  ],
  controllers: [
    AdminMetaController,
    AdminSettingsController,
    AdminAuthController,
    AdminTeamController,
    AdminTaxonomyController,
    AdminNotificationsController,
    AdminAuditController,
    AdminDashboardsController,
    AdminSupportController,
    AdminBroadcastsController,
    AdminImportsController,
    AdminAnalyticsController,
    AdminReportsController,
    AdminExportsController,
    AdminDataRequestsController,
    AdminSearchController,
    AdminVerificationController,
    AdminUsersController,
    AdminNotesController,
    AdminCompaniesController,
    AdminClaimsController,
    AdminModerationController,
    AdminArticlesController,
    AdminOpportunitiesController,
    AdminCompanyOpportunitiesController,
    AdminApplicationsController,
    AdminUserApplicationsController,
    AdminSupplierRequestsController,
    AdminPointsController,
    AdminEarningRulesController,
    AdminUserPointsController,
    AdminEventsController,
    AdminUserEventsController,
    AdminRewardsController,
    AdminRedemptionsController,
  ],
})
export class AdminSurfaceModule {}
