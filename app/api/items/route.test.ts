import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock Clerk auth
vi.mock('@clerk/nextjs/server', () => ({
  auth: vi.fn(),
}))

// Mock supabaseAdmin
vi.mock('@/lib/supabase/service', () => ({
  supabaseAdmin: {
    from: vi.fn(),
  },
}))

import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/service'
import { GET, POST, PATCH, DELETE } from './route'
import { NextRequest } from 'next/server'

function makeRequest(method: string, body?: unknown, url = 'http://localhost/api/items'): NextRequest {
  return new NextRequest(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
}

const mockAuth = auth as ReturnType<typeof vi.fn>
const mockFrom = supabaseAdmin.from as ReturnType<typeof vi.fn>

beforeEach(() => {
  vi.clearAllMocks()
})

describe('GET /api/items', () => {
  it('returns 401 when not authenticated', async () => {
    mockAuth.mockResolvedValue({ userId: null })
    const res = await GET(makeRequest('GET'))
    expect(res.status).toBe(401)
  })

  it('returns items for authenticated user', async () => {
    mockAuth.mockResolvedValue({ userId: 'user_123' })
    const mockItems = [{ id: '1', title: 'Test', user_id: 'user_123' }]
    const resolvedValue = { data: mockItems, error: null }
    // The route awaits the query builder directly (no cursor → limit() is last call).
    // Make every chainable method return a thenable that also has all chain methods.
    const mockQuery: Record<string, ReturnType<typeof vi.fn>> = {}
    const chainable = () => {
      const p = Promise.resolve(resolvedValue) as Promise<typeof resolvedValue> & Record<string, ReturnType<typeof vi.fn>>
      for (const key of ['select', 'eq', 'order', 'limit', 'lt', 'single']) {
        p[key] = vi.fn().mockReturnValue(p)
      }
      return p
    }
    mockQuery.select = vi.fn().mockReturnValue(chainable())
    mockFrom.mockReturnValue(mockQuery)

    const res = await GET(makeRequest('GET'))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body).toEqual(mockItems)
  })
})

describe('POST /api/items', () => {
  it('returns 401 when not authenticated', async () => {
    mockAuth.mockResolvedValue({ userId: null })
    const res = await POST(makeRequest('POST', { title: 'Test' }))
    expect(res.status).toBe(401)
  })

  it('returns 400 when title is missing', async () => {
    mockAuth.mockResolvedValue({ userId: 'user_123' })
    const res = await POST(makeRequest('POST', { url: 'https://example.com' }))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toMatch(/title/i)
  })

  it('returns 201 and the created item on success', async () => {
    mockAuth.mockResolvedValue({ userId: 'user_123' })
    const mockItem = { id: 'abc', title: 'My Article', user_id: 'user_123' }
    const mockQuery = {
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: mockItem, error: null }),
    }
    mockFrom.mockReturnValue(mockQuery)

    const res = await POST(makeRequest('POST', { title: 'My Article', url: 'https://example.com' }))
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.title).toBe('My Article')
  })
})

describe('PATCH /api/items', () => {
  it('returns 401 when not authenticated', async () => {
    mockAuth.mockResolvedValue({ userId: null })
    const res = await PATCH(makeRequest('PATCH', { id: '1', status: 'done' }))
    expect(res.status).toBe(401)
  })

  it('returns 400 when id is missing', async () => {
    mockAuth.mockResolvedValue({ userId: 'user_123' })
    const res = await PATCH(makeRequest('PATCH', { status: 'done' }))
    expect(res.status).toBe(400)
  })

  it('returns 400 for invalid status value', async () => {
    mockAuth.mockResolvedValue({ userId: 'user_123' })
    const res = await PATCH(makeRequest('PATCH', { id: '1', status: 'archived' }))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toMatch(/invalid status/i)
  })

  it('returns 200 on valid status update', async () => {
    mockAuth.mockResolvedValue({ userId: 'user_123' })
    const mockItem = { id: '1', status: 'done', user_id: 'user_123' }
    const mockQuery = {
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: mockItem, error: null }),
    }
    mockFrom.mockReturnValue(mockQuery)

    const res = await PATCH(makeRequest('PATCH', { id: '1', status: 'done' }))
    expect(res.status).toBe(200)
  })
})

describe('DELETE /api/items', () => {
  it('returns 401 when not authenticated', async () => {
    mockAuth.mockResolvedValue({ userId: null })
    const res = await DELETE(makeRequest('DELETE', undefined, 'http://localhost/api/items?id=1'))
    expect(res.status).toBe(401)
  })

  it('returns 400 when id is missing', async () => {
    mockAuth.mockResolvedValue({ userId: 'user_123' })
    const res = await DELETE(makeRequest('DELETE', undefined, 'http://localhost/api/items'))
    expect(res.status).toBe(400)
  })

  it('returns 200 on successful delete', async () => {
    mockAuth.mockResolvedValue({ userId: 'user_123' })
    const mockQuery = {
      delete: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
    }
    // Last .eq() resolves the promise
    let callCount = 0
    mockQuery.eq = vi.fn().mockImplementation(() => {
      callCount++
      if (callCount >= 2) return Promise.resolve({ error: null })
      return mockQuery
    })
    mockFrom.mockReturnValue(mockQuery)

    const res = await DELETE(makeRequest('DELETE', undefined, 'http://localhost/api/items?id=abc'))
    expect(res.status).toBe(200)
  })
})
