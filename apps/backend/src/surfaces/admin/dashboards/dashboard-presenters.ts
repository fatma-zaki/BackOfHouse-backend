import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, Matches } from 'class-validator';
import type { BreakdownView, KpiView, SavedReportView, SeriesView } from '../../../modules/backoffice';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** contracts/admin `from`/`to` (Riyadh days, inclusive; the last 30 days by default). */
export class DashboardRangeQueryDto {
  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE)
  from?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @Matches(DATE)
  to?: string;
}

export const presentKpi = (k: KpiView) => ({ key: k.key, value: k.value, display: k.display, delta: k.delta });
export const presentSeries = (s: SeriesView) => ({
  key: s.key,
  granularity: s.granularity,
  points: s.points,
  summary: s.summary,
});
export const presentBreakdown = (b: BreakdownView) => ({ key: b.key, items: b.items, summary: b.summary });
/** contracts/admin `SavedReport`. */
export function presentSavedReport(r: SavedReportView) {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    export: r.export,
    schedule: r.schedule,
    last_run_at: r.lastRunAt?.toISOString() ?? null,
    formats: r.formats,
    created_at: r.createdAt.toISOString(),
  };
}

