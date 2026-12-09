// Public API of the support module (nest-module-map.md §2.1 rule 1).
export { SupportModule } from './support.module';
export {
  SupportService,
  SUPPORT_CATEGORIES,
  SUPPORT_STATUSES,
  SUPPORT_VIEWS,
  type MacroView,
  type SupportCategory,
  type SupportStatus,
  type TicketDetailView,
  type TicketMessageView,
  type TicketView,
} from './services/support.service';
export { addWorkingHours, slaState, type SlaState } from './domain/working-hours';
