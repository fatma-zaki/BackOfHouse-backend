import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useSession } from '@/app/providers/session'
import { ConfirmDialog } from '@/components/shared/confirm-dialog'
import { ErrorState } from '@/components/shared/error-state'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  approveListing,
  closeListing,
  reviewListing,
  TAB_STATUS,
  type ListingsFilters,
} from '@/features/listings/api/get-listings-review'
import { ListingsApprovedDialog } from '@/features/listings/components/listings-approved-dialog'
import { ListingsDetail } from '@/features/listings/components/listings-detail'
import { ListingsHeader } from '@/features/listings/components/listings-header'
import { ListingsRequestChangesDialog } from '@/features/listings/components/listings-request-changes-dialog'
import { ListingsTable } from '@/features/listings/components/listings-table'
import { ListingsToolbar } from '@/features/listings/components/listings-toolbar'
import {
  useListingCounts,
  useListings,
} from '@/features/listings/hooks/use-listings-review'
import { listingsKeys } from '@/features/listings/query-keys'
import {
  REVIEW_REASONS,
  type ApiOpportunityType,
  type ListingsTabId,
  type ReviewReason,
} from '@/features/listings/types/listings.types'
import { apiErrorCode } from '@/lib/api-client'

const TYPES: readonly ApiOpportunityType[] = [
  'JOB',
  'CO_OP',
  'PROJECT',
  'VOLUNTEERING',
  'SUPPLIER_REQUEST',
]

const TYPE_LABEL: Record<ApiOpportunityType, string> = {
  JOB: 'job',
  CO_OP: 'coop',
  PROJECT: 'project',
  VOLUNTEERING: 'volunteer',
  SUPPLIER_REQUEST: 'supplier',
}

export function ListingsDashboard() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const canReview = useSession().hasPermission('opportunities.review')

  // A link from the top-bar search opens one listing: `?id=` on its status's tab.
  const [searchParams] = useSearchParams()
  const linkedId = searchParams.get('id')
  const linkedTab = searchParams.get('tab') as ListingsTabId | null
  const [filters, setFilters] = useState<ListingsFilters>({
    tab: linkedTab && linkedTab in TAB_STATUS ? linkedTab : 'pending',
    type: 'all',
    city: 'all',
    companyId: 'all',
    sort: 'oldest',
  })
  const [selectedId, setSelectedId] = useState<string | null>(linkedId)
  const [note, setNote] = useState('')
  const [rejectOpen, setRejectOpen] = useState(false)
  const [changesOpen, setChangesOpen] = useState(false)
  const [closeOpen, setCloseOpen] = useState(false)
  const [closeReason, setCloseReason] = useState('')
  const [approvedId, setApprovedId] = useState<string | null>(null)
  const [changeMessage, setChangeMessage] = useState('')
  const [selectedReasons, setSelectedReasons] = useState<Set<ReviewReason>>(
    () => new Set(),
  )
  // Cities and companies seen so far, for the filters (the API sends no lists).
  const [seenCities, setSeenCities] = useState<string[]>([])
  const [seenCompanies, setSeenCompanies] = useState<Record<string, string>>({})

  const list = useListings(filters)
  const counts = useListingCounts()
  const rows = list.data ?? []

  const newCities = rows
    .map((row) => row.city)
    .filter(
      (city): city is string =>
        Boolean(city) && !seenCities.includes(city as string),
    )
  if (newCities.length > 0) {
    setSeenCities((current) => [...new Set([...current, ...newCities])].sort())
  }
  const newCompanies = rows.filter(
    (row) => row.companyId && !(row.companyId in seenCompanies),
  )
  if (newCompanies.length > 0) {
    setSeenCompanies((current) => ({
      ...current,
      ...Object.fromEntries(
        newCompanies.map((row) => [row.companyId as string, row.companyName]),
      ),
    }))
  }

  const selected = rows.find((row) => row.id === selectedId) ?? rows[0] ?? null
  const approved = rows.find((row) => row.id === approvedId) ?? null
  const nextOpen = rows.find((row) => row.open && row.id !== approvedId) ?? null

  const update = (patch: Partial<ListingsFilters>) => {
    setFilters((current) => ({ ...current, ...patch }))
    setSelectedId(null)
    setNote('')
  }

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: listingsKeys.all })
  const onError = (error: unknown) => {
    const code = apiErrorCode(error)
    toast.error(
      code === 'INVALID_TRANSITION' || code === 'CONFLICT'
        ? t('listings.errors.alreadyDecided')
        : t('listings.errors.generic'),
    )
    void refresh()
  }

  const approve = useMutation({
    mutationFn: (id: string) => approveListing(id),
    onSuccess: async (_data, id) => {
      setApprovedId(id)
      setNote('')
      await refresh()
    },
    onError,
  })

  const review = useMutation({
    mutationFn: (args: {
      id: string
      decision: 'request-changes' | 'reject'
      reasons: ReviewReason[]
      message: string
    }) =>
      reviewListing(args.id, args.decision, {
        reasons: args.reasons,
        message: args.message,
      }),
    onSuccess: async (_data, { decision }) => {
      toast.success(
        t(
          decision === 'reject'
            ? 'listings.toasts.rejected'
            : 'listings.toasts.changesRequested',
        ),
      )
      setRejectOpen(false)
      setChangesOpen(false)
      setSelectedReasons(new Set())
      setChangeMessage('')
      setNote('')
      await refresh()
    },
    onError,
  })

  const close = useMutation({
    mutationFn: (args: { id: string; reason: string }) =>
      closeListing(args.id, args.reason),
    onSuccess: async () => {
      toast.success(t('listings.toasts.closed'))
      setCloseOpen(false)
      setCloseReason('')
      await refresh()
    },
    onError,
  })

  const pending = approve.isPending || review.isPending || close.isPending

  return (
    <div className="flex flex-col gap-4">
      <ListingsHeader />

      {!list.isPending && list.isError ? (
        <ErrorState
          title={t('listings.states.errorTitle')}
          description={t('listings.states.errorDescription')}
          onRetry={() => {
            void list.refetch()
          }}
        />
      ) : (
        <>
          <ListingsToolbar
            tab={filters.tab}
            onTabChange={(tab) => update({ tab })}
            tabCounts={counts.data}
            typeId={filters.type}
            onTypeChange={(type) =>
              update({ type: type as ApiOpportunityType | 'all' })
            }
            typeOptions={[
              { value: 'all', label: t('listings.filters.allTypes') },
              ...TYPES.map((type) => ({
                value: type,
                label: t(`listings.types.${TYPE_LABEL[type]}`),
              })),
            ]}
            cityId={filters.city}
            onCityChange={(city) => update({ city })}
            cityOptions={[
              { value: 'all', label: t('listings.filters.allCities') },
              ...seenCities.map((city) => ({ value: city, label: city })),
            ]}
            companyKey={filters.companyId}
            onCompanyChange={(companyId) => update({ companyId })}
            companyOptions={[
              { value: 'all', label: t('listings.filters.company') },
              ...Object.entries(seenCompanies)
                .sort((a, b) => a[1].localeCompare(b[1]))
                .map(([id, name]) => ({ value: id, label: name })),
            ]}
            sort={filters.sort}
            onSortChange={(sort) => update({ sort })}
          />

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(20rem,1fr)]">
            <ListingsTable
              rows={rows}
              selectedId={selected?.id ?? null}
              isLoading={list.isPending}
              onSelect={(id) => {
                setSelectedId(id)
                setNote('')
              }}
            />
            <ListingsDetail
              listing={selected}
              isLoading={list.isPending}
              note={note}
              onNoteChange={setNote}
              pending={pending}
              onReject={
                canReview
                  ? () => {
                      if (!note.trim()) {
                        toast.warning(t('listings.toasts.noteRequired'))
                        return
                      }
                      setRejectOpen(true)
                    }
                  : undefined
              }
              onRequestChanges={
                canReview
                  ? () => {
                      setChangeMessage(note)
                      setSelectedReasons(new Set())
                      setChangesOpen(true)
                    }
                  : undefined
              }
              onApprove={
                canReview && selected
                  ? () => approve.mutate(selected.id)
                  : undefined
              }
              onClose={canReview ? () => setCloseOpen(true) : undefined}
            />
          </div>
        </>
      )}

      <ConfirmDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        title={t('listings.dialogs.reject.title', {
          title: selected?.title ?? '',
        })}
        description={t('listings.dialogs.reject.description')}
        confirmLabel={t('listings.actions.reject')}
        destructive
        isLoading={review.isPending}
        onConfirm={() => {
          if (!selected) return
          review.mutate({
            id: selected.id,
            decision: 'reject',
            reasons: [],
            message: note.trim(),
          })
        }}
      />

      <ListingsRequestChangesDialog
        open={changesOpen}
        listing={selected}
        message={changeMessage}
        onMessageChange={setChangeMessage}
        reasons={REVIEW_REASONS}
        selectedReasons={selectedReasons}
        onToggleReason={(reason) => {
          setSelectedReasons((prev) => {
            const next = new Set(prev)
            const value = reason as ReviewReason
            if (next.has(value)) next.delete(value)
            else next.add(value)
            return next
          })
        }}
        onOpenChange={setChangesOpen}
        onConfirm={() => {
          if (!selected) return
          // The API needs a message the company reads; reasons alone are not enough.
          if (!changeMessage.trim()) {
            toast.warning(t('listings.toasts.changesRequired'))
            return
          }
          review.mutate({
            id: selected.id,
            decision: 'request-changes',
            reasons: [...selectedReasons],
            message: changeMessage.trim(),
          })
        }}
      />

      <Dialog
        open={closeOpen}
        onOpenChange={(open) => {
          setCloseOpen(open)
          if (!open) setCloseReason('')
        }}
      >
        <DialogContent className="sm:max-w-md">
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (selected && closeReason.trim()) {
                close.mutate({ id: selected.id, reason: closeReason.trim() })
              }
            }}
          >
            <DialogHeader>
              <DialogTitle>
                {t('listings.dialogs.closeListing.title', {
                  title: selected?.title ?? '',
                })}
              </DialogTitle>
              <DialogDescription>
                {t('listings.dialogs.closeListing.description')}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="listing-close-reason">
                {t('listings.dialogs.closeListing.reason')}
              </Label>
              <Textarea
                id="listing-close-reason"
                rows={3}
                maxLength={2000}
                value={closeReason}
                onChange={(event) => setCloseReason(event.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCloseOpen(false)}
              >
                {t('actions.cancel')}
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={!closeReason.trim() || close.isPending}
              >
                {t('listings.actions.close')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ListingsApprovedDialog
        open={approvedId !== null}
        listing={approved}
        nextListing={nextOpen}
        onOpenChange={(open) => {
          if (!open) setApprovedId(null)
        }}
        onReviewNext={() => {
          if (!nextOpen) return
          setSelectedId(nextOpen.id)
          setApprovedId(null)
        }}
      />
    </div>
  )
}
