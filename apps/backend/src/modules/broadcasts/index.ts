// Public API of the broadcasts module (nest-module-map.md §2.1 rule 1).
export { BroadcastsModule } from './broadcasts.module';
export { BroadcastsService, type BroadcastView } from './services/broadcasts.service';
export {
  BROADCAST_CHANNELS,
  BROADCAST_STATUSES,
  type BroadcastChannel,
  type BroadcastStatus,
} from './domain/broadcast-state';
export type { Audience, AudienceRule } from './domain/audience';
