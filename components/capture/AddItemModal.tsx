'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { Plus, Loader2, Link2 } from 'lucide-react'
import type { Item } from '@/lib/types'
import { TagChipInput } from './TagChipInput'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

// ─── Types ────────────────────────────────────────────────────────────────────

interface MetadataResult {
  title: string
  description: string | null
  thumbnail_url: string | null
  favicon_url: string | null
  content_type: 'link' | 'video' | 'document' | 'note'
  source: string
  estimated_minutes: number | null
}

type ModalPhase =
  | { phase: 'idle' }
  | { phase: 'fetching' }
  | { phase: 'preview'; meta: MetadataResult; title: string }
  | { phase: 'fallback'; domain: string }
  | { phase: 'note' }

const CONTENT_TYPE_ICON: Record<string, string> = {
  video: '🎬',
  document: '📄',
  note: '📝',
  link: '🔗',
}

const CONTENT_TYPES = ['link', 'video', 'document', 'note'] as const

// ─── Props ────────────────────────────────────────────────────────────────────

interface AddItemModalProps {
  onItemAdded?: (item: Item) => void
  editItem?: Item
  onItemUpdated?: (item: Item) => void
  forceOpen?: boolean
  onClose?: () => void
  availableTags?: string[]
}

// ─── Component ────────────────────────────────────────────────────────────────

export function AddItemModal({
  onItemAdded,
  editItem,
  onItemUpdated,
  forceOpen = false,
  onClose,
  availableTags = [],
}: AddItemModalProps = {}) {
  const isEditMode = !!editItem

  const [open, setOpen] = useState(forceOpen)
  useEffect(() => { setOpen(forceOpen) }, [forceOpen])

  // ─── Shared form state ──────────────────────────────────────────────────────
  const [url, setUrl] = useState(editItem?.url ?? '')
  const [tags, setTags] = useState<string[]>(editItem?.tags ?? [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // ─── Progressive disclosure state (add mode only) ───────────────────────────
  const [phase, setPhase] = useState<ModalPhase>({ phase: 'idle' })

  // Fallback / note title input
  const [manualTitle, setManualTitle] = useState('')
  const manualTitleRef = useRef<HTMLInputElement>(null)

  // "More details" expander
  const [showDetails, setShowDetails] = useState(false)
  const [contentType, setContentType] = useState<typeof CONTENT_TYPES[number]>('link')
  const [estimatedMinutes, setEstimatedMinutes] = useState('')
  const [notes, setNotes] = useState('')

  // Debounce timer
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const lastFetchedUrl = useRef('')

  // ─── Reset ──────────────────────────────────────────────────────────────────
  function resetForm() {
    if (isEditMode) {
      setUrl(editItem?.url ?? '')
      setTags(editItem?.tags ?? [])
      setContentType(editItem?.content_type ?? 'link')
      setEstimatedMinutes(editItem?.estimated_minutes ? String(editItem.estimated_minutes) : '')
      setNotes(editItem?.notes ?? '')
    } else {
      setUrl('')
      setTags([])
      setPhase({ phase: 'idle' })
      setManualTitle('')
      setShowDetails(false)
      setContentType('link')
      setEstimatedMinutes('')
      setNotes('')
    }
    setError(null)
    lastFetchedUrl.current = ''
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (abortRef.current) abortRef.current.abort()
  }

  // ─── Metadata fetch ─────────────────────────────────────────────────────────
  const fetchMetadata = useCallback(async (rawUrl: string) => {
    const trimmed = rawUrl.trim()
    if (!trimmed || trimmed === lastFetchedUrl.current) return

    // Validate URL
    try { new URL(trimmed) } catch { return }

    lastFetchedUrl.current = trimmed

    // Cancel previous in-flight request
    if (abortRef.current) abortRef.current.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setPhase({ phase: 'fetching' })

    try {
      const res = await fetch('/api/metadata', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
        signal: controller.signal,
      })
      if (!res.ok) throw new Error('fetch failed')
      const data: MetadataResult = await res.json()

      if (data.title) {
        setPhase({ phase: 'preview', meta: data, title: data.title })
        setContentType(data.content_type)
        if (data.estimated_minutes) setEstimatedMinutes(String(data.estimated_minutes))
      } else {
        // No title returned — fallback
        const domain = new URL(trimmed).hostname.replace(/^www\./, '')
        setPhase({ phase: 'fallback', domain })
        setTimeout(() => manualTitleRef.current?.focus(), 50)
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') return
      const domain = (() => {
        try { return new URL(rawUrl).hostname.replace(/^www\./, '') } catch { return rawUrl }
      })()
      setPhase({ phase: 'fallback', domain })
      setTimeout(() => manualTitleRef.current?.focus(), 50)
    }
  }, [])

  // ─── URL change handler with debounce ───────────────────────────────────────
  function handleUrlChange(value: string) {
    setUrl(value)
    setError(null)

    // Reset phase when URL cleared
    if (!value.trim()) {
      setPhase({ phase: 'idle' })
      lastFetchedUrl.current = ''
      if (debounceRef.current) clearTimeout(debounceRef.current)
      if (abortRef.current) { abortRef.current.abort(); abortRef.current = null }
      return
    }

    // Validate before triggering fetch
    try { new URL(value.trim()) } catch { setPhase({ phase: 'idle' }); return }

    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => fetchMetadata(value), 400)
  }

  // ─── URL keydown: Enter skips debounce ──────────────────────────────────────
  function handleUrlKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (debounceRef.current) clearTimeout(debounceRef.current)
      fetchMetadata(url)
    }
  }

  // ─── Effective title (used for save button enable) ──────────────────────────
  function getEffectiveTitle(): string {
    if (isEditMode) return manualTitle || editItem?.title || ''
    if (phase.phase === 'preview') return phase.title
    if (phase.phase === 'fallback' || phase.phase === 'note') return manualTitle
    return ''
  }

  // ─── Submit ─────────────────────────────────────────────────────────────────
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const title = getEffectiveTitle().trim()
    if (!title) { setError('Title is required'); return }

    setSaving(true)
    setError(null)

    try {
      if (isEditMode && editItem) {
        const res = await fetch('/api/items', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: editItem.id,
            url: url.trim() || null,
            title,
            content_type: contentType,
            estimated_minutes: estimatedMinutes ? parseInt(estimatedMinutes, 10) : null,
            tags,
            notes: notes.trim() || null,
          }),
        })
        const data = await res.json()
        if (!res.ok) { setError(data.error ?? 'Failed to update'); return }
        onItemUpdated?.(data as Item)
        setOpen(false)
        onClose?.()
      } else {
        const meta = phase.phase === 'preview' ? phase.meta : null
        const res = await fetch('/api/items', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: url.trim() || null,
            title,
            description: meta?.description ?? null,
            thumbnail_url: meta?.thumbnail_url ?? null,
            favicon_url: meta?.favicon_url ?? null,
            content_type: contentType,
            source: meta?.source ?? (phase.phase === 'note' ? 'manual' : 'web'),
            estimated_minutes: estimatedMinutes ? parseInt(estimatedMinutes, 10) : null,
            tags,
            notes: notes.trim() || null,
          }),
        })
        const data = await res.json()
        if (!res.ok) { setError(data.error ?? 'Failed to save'); return }
        onItemAdded?.(data as Item)
        setOpen(false)
        resetForm()
      }
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  function handleOpenChange(isOpen: boolean) {
    setOpen(isOpen)
    if (!isOpen) { resetForm(); onClose?.() }
  }

  // ─── Derived URL state ───────────────────────────────────────────────────────
  const isValidUrl = (() => { try { new URL(url); return true } catch { return false } })()
  const effectiveTitle = getEffectiveTitle()
  const canSave = effectiveTitle.trim().length > 0

  // ─── Render helpers ──────────────────────────────────────────────────────────

  function renderUrlField() {
    const icon = phase.phase === 'fallback'
      ? <span className="text-amber-500 text-sm">⚠</span>
      : phase.phase === 'fetching' || (phase.phase !== 'idle' && isValidUrl)
        ? <span className="text-green-500 text-sm">✓</span>
        : <Link2 className="w-3.5 h-3.5 text-muted-foreground" />

    const labelClass = phase.phase === 'fallback'
      ? 'text-amber-600'
      : 'text-muted-foreground'

    const domain = (() => {
      if (!isValidUrl) return null
      try { return new URL(url).hostname.replace(/^www\./, '') } catch { return null }
    })()

    return (
      <div className="flex flex-col gap-1">
        {domain && (
          <p className={`text-xs font-medium ${labelClass}`}>
            {icon} {phase.phase === 'fallback' ? domain : domain}
          </p>
        )}
        <div className="relative">
          <Input
            type="url"
            placeholder="Paste a link..."
            value={url}
            onChange={(e) => handleUrlChange(e.target.value)}
            onKeyDown={handleUrlKeyDown}
            aria-label="Paste a URL"
            className="pr-8 font-mono text-xs"
            autoFocus={!isEditMode}
          />
          <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
            {phase.phase === 'fetching'
              ? <Loader2 className="w-3.5 h-3.5 text-muted-foreground animate-spin" />
              : isValidUrl
                ? <span className="text-green-500 text-xs">✓</span>
                : <Link2 className="w-3.5 h-3.5 text-muted-foreground opacity-40" />
            }
          </div>
        </div>
      </div>
    )
  }

  function renderSkeletonCard() {
    return (
      <div
        aria-live="polite"
        aria-busy="true"
        className="rounded-lg border border-border p-3 animate-pulse"
      >
        <div className="flex items-start gap-3">
          <div className="w-8 h-8 rounded bg-muted shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 bg-muted rounded w-3/4" />
            <div className="h-3 bg-muted rounded w-1/2" />
          </div>
        </div>
      </div>
    )
  }

  function renderPreviewCard(meta: MetadataResult, title: string, setTitle: (t: string) => void) {
    const icon = CONTENT_TYPE_ICON[meta.content_type] ?? '🔗'
    const domain = (() => {
      try { return new URL(url).hostname.replace(/^www\./, '') } catch { return null }
    })()

    return (
      <div className="rounded-lg border border-border bg-muted/20 p-3 flex items-start gap-3">
        <div className="w-8 h-8 rounded bg-muted/50 flex items-center justify-center text-base shrink-0">
          {icon}
        </div>
        <div className="flex-1 min-w-0">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full text-sm font-medium text-foreground bg-transparent outline-none focus:bg-white focus:border-b focus:border-ring rounded px-0.5 -mx-0.5"
            aria-label="Edit title"
          />
          <p className="text-xs text-muted-foreground mt-0.5">
            {domain}{meta.estimated_minutes ? ` · ${meta.estimated_minutes} min` : ''}
          </p>
        </div>
      </div>
    )
  }

  function renderDetailsExpander() {
    return (
      <div>
        <button
          type="button"
          onClick={() => setShowDetails((v) => !v)}
          aria-expanded={showDetails}
          className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
        >
          <span className="text-[10px]">{showDetails ? '▾' : '▸'}</span>
          {showDetails ? 'Hide details' : '+ more details'}
        </button>

        {showDetails && (
          <div className="mt-3 space-y-3">
            {/* Type radio group */}
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">Type</Label>
              <div className="flex gap-3">
                {CONTENT_TYPES.map((t) => (
                  <label key={t} className="flex items-center gap-1 text-xs cursor-pointer capitalize">
                    <input
                      type="radio"
                      name="content_type"
                      value={t}
                      checked={contentType === t}
                      onChange={() => setContentType(t)}
                      className="accent-primary"
                    />
                    {CONTENT_TYPE_ICON[t]} {t}
                  </label>
                ))}
              </div>
            </div>

            {/* Minutes */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="minutes" className="text-xs">Est. minutes</Label>
              <Input
                id="minutes"
                type="number"
                min="1"
                max="600"
                placeholder="—"
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                className="h-8 text-sm"
              />
            </div>

            {/* Notes */}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="notes" className="text-xs">Notes</Label>
              <textarea
                id="notes"
                placeholder="Why are you saving this?"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                className="w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none resize-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 placeholder:text-muted-foreground"
              />
            </div>
          </div>
        )}
      </div>
    )
  }

  // ─── Edit mode render ────────────────────────────────────────────────────────
  function renderEditForm() {
    return (
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-1">
        {/* URL */}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="edit-url" className="text-xs text-muted-foreground">URL</Label>
          <div className="relative">
            <Input
              id="edit-url"
              type="url"
              placeholder="https://..."
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="pr-8 font-mono text-xs"
              autoFocus
            />
          </div>
        </div>

        {/* Title */}
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="edit-title" className="text-xs text-muted-foreground">Title <span className="text-destructive">*</span></Label>
          <Input
            id="edit-title"
            value={manualTitle || editItem?.title || ''}
            onChange={(e) => setManualTitle(e.target.value)}
            placeholder="Title"
            required
          />
        </div>

        {/* Tags */}
        <div className="flex flex-col gap-1.5">
          <Label className="text-xs text-muted-foreground">Tags</Label>
          <TagChipInput selectedTags={tags} onChange={setTags} availableTags={availableTags} />
        </div>

        {/* More details (always visible in edit mode) */}
        <div className="space-y-3">
          <div className="flex gap-3 flex-wrap">
            {CONTENT_TYPES.map((t) => (
              <label key={t} className="flex items-center gap-1 text-xs cursor-pointer capitalize">
                <input
                  type="radio"
                  name="edit_content_type"
                  value={t}
                  checked={contentType === t}
                  onChange={() => setContentType(t)}
                  className="accent-primary"
                />
                {CONTENT_TYPE_ICON[t]} {t}
              </label>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="edit-minutes" className="text-xs text-muted-foreground">Est. minutes</Label>
              <Input
                id="edit-minutes"
                type="number"
                min="1"
                max="600"
                placeholder="—"
                value={estimatedMinutes}
                onChange={(e) => setEstimatedMinutes(e.target.value)}
                className="h-8 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="edit-notes" className="text-xs text-muted-foreground">Notes</Label>
            <textarea
              id="edit-notes"
              placeholder="Your notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none resize-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 placeholder:text-muted-foreground"
            />
          </div>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DialogFooter className="-mx-4 -mb-4 px-4 py-3 border-t bg-muted/30 flex flex-row justify-end gap-2 rounded-b-xl">
          <button type="button" onClick={() => { setOpen(false); resetForm(); onClose?.() }}
            className="h-8 px-3 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
            Cancel
          </button>
          <Button type="submit" disabled={saving || !(manualTitle || editItem?.title)}>
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
            {saving ? 'Saving…' : 'Save Changes'}
          </Button>
        </DialogFooter>
      </form>
    )
  }

  // ─── Add mode: note phase render ─────────────────────────────────────────────
  function renderNoteForm() {
    return (
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-1">
        <div className="flex flex-col gap-1.5">
          <p className="text-xs text-muted-foreground">📝 What's on your mind?</p>
          <Input
            ref={manualTitleRef as React.Ref<HTMLInputElement>}
            value={manualTitle}
            onChange={(e) => setManualTitle(e.target.value)}
            placeholder="Give it a title..."
            required
            autoFocus
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label className="text-xs text-muted-foreground">Tags</Label>
          <TagChipInput selectedTags={tags} onChange={setTags} availableTags={availableTags} />
        </div>

        <div>
          <button type="button" onClick={() => setShowDetails((v) => !v)} aria-expanded={showDetails}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1">
            <span className="text-[10px]">{showDetails ? '▾' : '▸'}</span>
            {showDetails ? 'Hide notes' : '+ add notes'}
          </button>
          {showDetails && (
            <textarea
              placeholder="Your notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="mt-2 w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm outline-none resize-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 placeholder:text-muted-foreground"
            />
          )}
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DialogFooter className="-mx-4 -mb-4 px-4 py-3 border-t bg-muted/30 flex flex-row justify-end gap-2 rounded-b-xl">
          <button type="button" onClick={() => setPhase({ phase: 'idle' })}
            className="h-8 px-3 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
            ← URL instead
          </button>
          <Button type="submit" disabled={saving || !manualTitle.trim()}>
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
            {saving ? 'Saving…' : 'Save →'}
          </Button>
        </DialogFooter>
      </form>
    )
  }

  // ─── Add mode: main progressive form ─────────────────────────────────────────
  function renderAddForm() {
    return (
      <form onSubmit={handleSubmit} className="flex flex-col gap-4 pt-1">
        {/* URL field — always visible */}
        {renderUrlField()}

        {/* Quick note link — only when idle */}
        {phase.phase === 'idle' && (
          <button
            type="button"
            onClick={() => { setPhase({ phase: 'note' }); setUrl('') }}
            className="text-xs text-muted-foreground hover:text-primary transition-colors text-left"
          >
            or write a quick note →
          </button>
        )}

        {/* Skeleton */}
        {phase.phase === 'fetching' && renderSkeletonCard()}

        {/* Preview card */}
        {phase.phase === 'preview' && renderPreviewCard(
          phase.meta,
          phase.title,
          (t) => setPhase({ ...phase, title: t })
        )}

        {/* Fallback: title input */}
        {phase.phase === 'fallback' && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="fallback-title" className="text-xs text-muted-foreground">Give it a title:</Label>
            <Input
              id="fallback-title"
              ref={manualTitleRef as React.Ref<HTMLInputElement>}
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              placeholder="Enter a title..."
              autoFocus
            />
          </div>
        )}

        {/* Tags — show after any non-idle, non-fetching phase */}
        {(phase.phase === 'preview' || phase.phase === 'fallback') && (
          <div className="flex flex-col gap-1.5">
            <Label className="text-xs text-muted-foreground">Tags</Label>
            <TagChipInput selectedTags={tags} onChange={setTags} availableTags={availableTags} />
          </div>
        )}

        {/* More details expander — only after preview/fallback */}
        {(phase.phase === 'preview' || phase.phase === 'fallback') && renderDetailsExpander()}

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DialogFooter className="-mx-4 -mb-4 px-4 py-3 border-t bg-muted/30 flex flex-row justify-end gap-2 rounded-b-xl">
          {phase.phase !== 'idle' && phase.phase !== 'fetching' && (
            <button
              type="button"
              onClick={() => {
                setPhase({ phase: 'idle' })
                setUrl('')
                setManualTitle('')
                setTags([])
                lastFetchedUrl.current = ''
              }}
              className="h-8 px-3 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              ← Back
            </button>
          )}
          {phase.phase === 'idle' && (
            <button
              type="button"
              onClick={() => { setOpen(false); resetForm(); onClose?.() }}
              className="h-8 px-3 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              Cancel
            </button>
          )}
          <Button type="submit" disabled={saving || !canSave || phase.phase === 'fetching'}>
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
            {saving ? 'Saving…' : phase.phase === 'idle' ? 'Save' : 'Save →'}
          </Button>
        </DialogFooter>
      </form>
    )
  }

  // ─── Main render ──────────────────────────────────────────────────────────────
  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {!isEditMode && (
        <DialogTrigger
          render={
            <button className="w-full flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg px-4 py-3 font-semibold transition-colors text-sm" />
          }
        >
          <Plus className="w-4 h-4" />
          Add Item
        </DialogTrigger>
      )}

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEditMode ? 'Edit Item' : phase.phase === 'note' ? 'Quick Note' : 'Add to Reading List'}
          </DialogTitle>
        </DialogHeader>

        {isEditMode
          ? renderEditForm()
          : phase.phase === 'note'
            ? renderNoteForm()
            : renderAddForm()}
      </DialogContent>
    </Dialog>
  )
}
