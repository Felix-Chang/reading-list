'use client'

import { useState, useRef, useEffect, useCallback } from 'react'

interface TagChipInputProps {
  selectedTags: string[]
  onChange: (tags: string[]) => void
  availableTags: string[]
}

export function TagChipInput({ selectedTags, onChange, availableTags }: TagChipInputProps) {
  const [input, setInput] = useState('')
  const [open, setOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // Filter available tags by input, excluding already-selected
  const filtered = availableTags
    .filter(
      (t) =>
        t.toLowerCase().includes(input.toLowerCase()) &&
        !selectedTags.includes(t)
    )
    .slice(0, 5)

  const trimmed = input.trim()
  const exactMatch = availableTags.some((t) => t.toLowerCase() === trimmed.toLowerCase())
  const showCreate = trimmed.length > 0 && !exactMatch && !selectedTags.includes(trimmed)
  const options = showCreate ? [...filtered, `__create__:${trimmed}`] : filtered

  // Reset highlight when options change
  useEffect(() => {
    setHighlightedIndex(0)
  }, [input])

  // Close dropdown on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  function addTag(tag: string) {
    if (!selectedTags.includes(tag)) {
      onChange([...selectedTags, tag])
    }
    setInput('')
    setOpen(false)
    inputRef.current?.focus()
  }

  function removeTag(tag: string) {
    onChange(selectedTags.filter((t) => t !== tag))
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightedIndex((i) => Math.min(i + 1, options.length - 1))
      setOpen(true)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightedIndex((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (open && options.length > 0) {
        const opt = options[highlightedIndex]
        if (opt.startsWith('__create__:')) {
          addTag(opt.replace('__create__:', ''))
        } else {
          addTag(opt)
        }
      } else if (trimmed) {
        addTag(trimmed)
      }
    } else if (e.key === 'Escape') {
      setOpen(false)
    } else if (e.key === 'Backspace' && !input && selectedTags.length > 0) {
      removeTag(selectedTags[selectedTags.length - 1])
    }
  }

  return (
    <div ref={containerRef} className="relative">
      {/* Chip container + input */}
      <div
        className="flex flex-wrap gap-1.5 min-h-[36px] w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 cursor-text focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 transition-shadow"
        onClick={() => inputRef.current?.focus()}
      >
        {selectedTags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium"
          >
            {tag}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                removeTag(tag)
              }}
              className="w-3 h-3 flex items-center justify-center rounded-full hover:bg-primary/20 transition-colors leading-none"
              aria-label={`Remove ${tag}`}
            >
              ×
            </button>
          </span>
        ))}
        <input
          ref={inputRef}
          type="text"
          value={input}
          placeholder={selectedTags.length === 0 ? 'Add tags...' : ''}
          onChange={(e) => {
            setInput(e.target.value)
            setOpen(true)
          }}
          onFocus={() => { if (input || availableTags.length > 0) setOpen(true) }}
          onKeyDown={handleKeyDown}
          className="flex-1 min-w-[80px] text-sm outline-none bg-transparent placeholder:text-muted-foreground"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-haspopup="listbox"
        />
      </div>

      {/* Dropdown */}
      {open && options.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-50 mt-1 w-full rounded-lg border border-border bg-white shadow-md py-1 text-sm"
        >
          {options.map((opt, i) => {
            const isCreate = opt.startsWith('__create__:')
            const label = isCreate ? opt.replace('__create__:', '') : opt
            return (
              <li
                key={opt}
                role="option"
                aria-selected={i === highlightedIndex}
                onMouseDown={(e) => {
                  e.preventDefault()
                  isCreate ? addTag(label) : addTag(opt)
                }}
                onMouseEnter={() => setHighlightedIndex(i)}
                className={`px-3 py-1.5 cursor-pointer flex items-center gap-2 ${
                  i === highlightedIndex ? 'bg-muted' : ''
                }`}
              >
                {isCreate ? (
                  <>
                    <span className="text-muted-foreground">+</span>
                    <span>
                      Create <span className="font-medium text-foreground">"{label}"</span>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="w-3 h-3 rounded-full bg-primary/20 inline-block" />
                    {opt}
                    {selectedTags.includes(opt) && (
                      <span className="ml-auto text-primary text-xs">✓</span>
                    )}
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
