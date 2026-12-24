import { Module } from '@nestjs/common';
import { SupportModule } from '../../modules/support';
import { AppSupportController } from './support/app-support.controller';
import { CompaniesModule } from '../../modules/companies';
import { ContentModule } from '../../modules/content';
import { IdentityModule } from '../../modules/identity';
import { NotificationsModule } from '../../modules/notifications';
import { EngagementModule } from '../../modules/engagement';
import { EventsModule } from '../../modules/events';
import { OpportunitiesModule } from '../../modules/opportunities';
import { VerificationModule } from '../../modules/verification';
import { ProfilesModule } from '../../modules/profiles';
import { SettingsModule } from '../../modules/settings';
import { TaxonomyModule } from '../../modules/taxonomy';
import { AppAuthController } from './auth/app-auth.controller';
import { AppUserAssembler } from './auth/app-user.assembler';
import { AppMetaController } from './meta/app-meta.controller';
import { AppCompanyController } from './directory/app-company.controller';
import { AppDiscoverController } from './directory/app-discover.controller';
import { AppMeController } from './me/app-me.controller';
import { AppNewsController } from './news/app-news.controller';
import {
  AppCompanyOpportunitiesController,
  AppOpportunitiesController,
} from './opportunities/app-opportunities.controller';
import {
  AppCompanyApplicantsController,
  AppMyApplicationsController,
} from './opportunities/app-applications.controller';
import { AppSuppliersController } from './opportunities/app-suppliers.controller';
import { AppPointsController } from './rewards/app-points.controller';
import { AppRewardsController } from './rewards/app-rewards.controller';
import { AppEventsController } from './events/app-events.controller';

/**
 * App surface (ADR-031): the Flutter app's API under /api/app/v1. Controllers,
 * DTOs and mappers for members and Company Accounts live here; business rules
 * live in src/modules. Feature modules are added as RouterModule children in
 * surfaces.module.ts.
 */
import { BackofficeModule } from '../../modules/backoffice';
import { AppDataRequestsController } from './me/app-data-requests.controller';
import { AppDevicesController } from './me/app-devices.controller';

@Module({
  imports: [
    SettingsModule,
    TaxonomyModule,
    IdentityModule,
    CompaniesModule,
    ProfilesModule,
    VerificationModule,
    NotificationsModule,
    ContentModule,
    OpportunitiesModule,
    EngagementModule,
    EventsModule,
    SupportModule,
    // PDPL data requests (the back office answers them).
    BackofficeModule,
  ],
  controllers: [
    AppMetaController,
    AppAuthController,
    AppDiscoverController,
    AppCompanyController,
    AppMeController,
    AppSupportController,
    AppNewsController,
    AppOpportunitiesController,
    AppCompanyOpportunitiesController,
    AppMyApplicationsController,
    AppCompanyApplicantsController,
    AppSuppliersController,
    AppPointsController,
    AppRewardsController,
    AppEventsController,
    AppDataRequestsController,
    AppDevicesController,
  ],
  providers: [AppUserAssembler],
})
export class AppSurfaceModule {}
