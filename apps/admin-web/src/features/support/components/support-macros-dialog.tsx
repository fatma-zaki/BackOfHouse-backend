import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  createMacro,
  deleteMacro,
  updateMacro,
} from '@/features/support/api/get-support-inbox'
import { supportKeys } from '@/features/support/query-keys'
import type { SupportMacro } from '@/features/support/types/support.types'

type SupportMacrosDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  macros: readonly SupportMacro[]
}

type Draft = { id: string | null; title: string; en: string; ar: string }

const EMPTY: Draft = { id: null, title: '', en: '', ar: '' }

/** Add, edit and remove saved replies (`/support/macros`, support.reply). Every change is audited. */
export function SupportMacrosDialog({ open, onOpenChange, macros }: SupportMacrosDialogProps) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<Draft | null>(null)

  const refresh = () => queryClient.invalidateQueries({ queryKey: supportKeys.macros() })

  const save = useMutation({
    mutationFn: (d: Draft) => {
      const input = { title: d.title.trim(), body: { en: d.en.trim(), ar: d.ar.trim() } }
      return d.id ? updateMacro(d.id, input) : createMacro(input)
    },
    onSuccess: async () => {
      toast.success(t('support.macros.saved'))
      setDraft(null)
      await refresh()
    },
    onError: () => toast.error(t('support.macros.failed')),
  })

  const remove = useMutation({
    mutationFn: (id: string) => deleteMacro(id),
    onSuccess: async () => {
      toast.success(t('support.macros.removed'))
      await refresh()
    },
    onError: () => toast.error(t('support.macros.failed')),
  })

  const busy = save.isPending || remove.isPending
  const valid = Boolean(draft && draft.title.trim() && draft.en.trim())

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setDraft(null)
        onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('support.macros.title')}</DialogTitle>
          <DialogDescription>{t('support.macros.description')}</DialogDescription>
        </DialogHeader>

        {draft ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              if (valid) save.mutate(draft)
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="macro-title">{t('support.macros.fields.title')}</Label>
              <Input
                id="macro-title"
                value={draft.title}
                maxLength={80}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="macro-en">{t('support.macros.fields.bodyEn')}</Label>
              <Textarea
                id="macro-en"
                dir="ltr"
                rows={4}
                maxLength={5000}
                value={draft.en}
                onChange={(e) => setDraft({ ...draft, en: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="macro-ar">{t('support.macros.fields.bodyAr')}</Label>
              <Textarea
                id="macro-ar"
                dir="rtl"
                rows={4}
                maxLength={5000}
                value={draft.ar}
                onChange={(e) => setDraft({ ...draft, ar: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setDraft(null)}>
                {t('actions.cancel')}
              </Button>
              <Button type="submit" disabled={busy || !valid}>
                {t('support.macros.save')}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="flex flex-col gap-2">
            {macros.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">{t('support.macros.empty')}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
                {macros.map((macro) => (
                  <li key={macro.id} className="flex items-start justify-between gap-3 p-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-sm font-bold text-foreground">{macro.title}</p>
                      <p className="line-clamp-2 text-xs text-muted-foreground" dir="auto">
                        {macro.body.en}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label={t('support.macros.edit', { title: macro.title })}
                        disabled={busy}
                        onClick={() =>
                          setDraft({
                            id: macro.id,
                            title: macro.title,
                            en: macro.body.en ?? '',
                            ar: macro.body.ar ?? '',
                          })
                        }
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8 text-destructive"
                        aria-label={t('support.macros.remove', { title: macro.title })}
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(t('support.macros.confirmRemove', { title: macro.title }))) {
                            remove.mutate(macro.id)
                          }
                        }}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <DialogFooter>
              <Button type="button" onClick={() => setDraft(EMPTY)}>
                <Plus data-icon="inline-start" className="size-4" aria-hidden="true" />
                {t('support.macros.add')}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
