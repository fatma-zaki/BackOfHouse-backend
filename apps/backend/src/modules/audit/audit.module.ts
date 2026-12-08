import { Global, Module } from '@nestjs/common';
import { AuditLogger } from './audit-logger';

/**
 * L0 module (module-dependency-map.md): every mutating module depends on it.
 * The staff read endpoint (contracts/admin GET /audit-log, `audit.view`) is
 * `backoffice/services/audit-log.service.ts`: it joins staff names and target labels.
 */
@Global()
@Module({
  providers: [AuditLogger],
  exports: [AuditLogger],
})
export class AuditModule {}
