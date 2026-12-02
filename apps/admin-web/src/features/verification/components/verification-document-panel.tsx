import { ExternalLink, FileText } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { VerificationDocument } from '@/features/verification/types/verification.types'
import { cn } from '@/lib/utils'

function sizeLabel(bytes: number, language: string): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toLocaleString(language, { maximumFractionDigits: 1 })} MB`
  }
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString(language)} KB`
}

type VerificationDocumentPanelProps = {
  documents: readonly VerificationDocument[]
}

/**
 * The request's documents. URLs are signed and expire after 5 minutes; images show
 * inline, other files open in a new tab. Opening the request already audited the view.
 */
export function VerificationDocumentPanel({
  documents,
}: VerificationDocumentPanelProps) {
  const { t, i18n } = useTranslation()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected =
    documents.find((doc) => doc.id === selectedId) ?? documents[0] ?? null

  if (!selected) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
          {t('verification.documents.sectionTitle')}
        </p>
        <p className="text-sm text-muted-foreground">
          {t('verification.documents.none')}
        </p>
      </div>
    )
  }

  const isImage = selected.mime.startsWith('image/')

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">
        {t('verification.documents.sectionTitle')}
      </p>

      {isImage ? (
        <a href={selected.url} target="_blank" rel="noopener noreferrer">
          <img
            src={selected.url}
            alt={t('verification.documents.previewAlt', {
              kind: selected.kind,
            })}
            className="max-h-[18rem] w-full rounded-xl border border-border bg-muted/50 object-contain"
            referrerPolicy="no-referrer"
          />
        </a>
      ) : (
        <div className="flex min-h-[10rem] flex-col items-center justify-center gap-2 rounded-xl border border-border bg-muted/50 p-4 text-center">
          <FileText
            className="size-8 text-muted-foreground"
            aria-hidden="true"
          />
          <a
            href={selected.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-sm font-bold text-primary hover:underline"
          >
            {t('verification.documents.open')}
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        </div>
      )}
      <p className="text-center text-[11px] text-muted-foreground">
        {t('verification.documents.expiryNote')}
      </p>

      <ul className="flex flex-col gap-2">
        {documents.map((doc) => {
          const active = doc.id === selected.id
          return (
            <li key={doc.id}>
              <button
                type="button"
                onClick={() => setSelectedId(doc.id)}
                className={cn(
                  'flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-start text-[13px] transition-colors',
                  active
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/20'
                    : 'border-border bg-card hover:bg-muted/40',
                )}
              >
                <span className="min-w-0 truncate font-bold text-foreground">
                  {t(`verification.documents.kinds.${doc.kind}`, {
                    defaultValue: doc.kind,
                  })}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {sizeLabel(doc.size, i18n.resolvedLanguage ?? 'en')}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
