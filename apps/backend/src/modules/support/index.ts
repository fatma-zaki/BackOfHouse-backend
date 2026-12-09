// Public API of the support module (nest-module-map.md §2.1 rule 1).
export { SupportModule } from './support.module';
export {
  SupportService,
  SUPPORT_CATEGORIES,
  SUPPORT_RATINGS,
  SUPPORT_STATUSES,
  SUPPORT_VIEWS,
  type SupportCategory,
  type SupportRating,
  type SupportStatus,
  type TicketDetailView,
  type TicketMessageView,
  type TicketView,
} from './services/support.service';
export {
  SupportAttachmentsService,
  MAX_ATTACHMENTS_PER_MESSAGE,
  type AttachmentView,
  type UploadedAttachment,
} from './services/support-attachments.service';
export { SupportMacrosService, type MacroView } from './services/support-macros.service';
export { addWorkingHours, slaState, type SlaState } from './domain/working-hours';
