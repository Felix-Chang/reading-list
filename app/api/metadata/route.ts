import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import ogs from 'open-graph-scraper'

interface MetadataResult {
  title: string
  description: string | null
  thumbnail_url: string | null
  favicon_url: string | null
  content_type: 'link' | 'video' | 'document' | 'note'
  source: 'youtube' | 'github' | 'web' | 'manual'
  estimated_minutes: number | null
}

function isPrivateUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    const hostname = parsed.hostname
    return /^(localhost$|127\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.|169\.254\.|::1$|0\.0\.0\.0)/.test(hostname)
  } catch {
    return true // if we can't parse it, block it
  }
}

function isYouTube(url: string): boolean {
  return /(?:youtube\.com\/watch|youtu\.be\/|youtube\.com\/shorts\/|youtube\.com\/embed\/)/.test(url)
}

function isGitHub(url: string): boolean {
  return /github\.com\/[\w-]+\/[\w.-]+/.test(url)
}

function extractYouTubeId(url: string): string | null {
  // youtube.com/watch?v=ID
  const watchMatch = url.match(/[?&]v=([\w-]{11})/)
  if (watchMatch) return watchMatch[1]
  // youtu.be/ID
  const shortMatch = url.match(/youtu\.be\/([\w-]{11})/)
  if (shortMatch) return shortMatch[1]
  // youtube.com/shorts/ID or youtube.com/embed/ID
  const pathMatch = url.match(/youtube\.com\/(?:shorts|embed)\/([\w-]{11})/)
  if (pathMatch) return pathMatch[1]
  return null
}

function parseDuration(iso: string): number {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/)
  const h = parseInt(match?.[1] ?? '0')
  const m = parseInt(match?.[2] ?? '0')
  const s = parseInt(match?.[3] ?? '0')
  return Math.max(1, Math.round(h * 60 + m + s / 60))
}

async function fetchYouTubeDuration(videoId: string): Promise<number | null> {
  const apiKey = process.env.YOUTUBE_API_KEY
  if (!apiKey) return null

  try {
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?id=${videoId}&part=contentDetails&key=${apiKey}`
    )
    if (!res.ok) return null
    const data = await res.json()
    const duration = data?.items?.[0]?.contentDetails?.duration
    if (!duration) return null
    return parseDuration(duration)
  } catch {
    return null
  }
}

async function fetchYouTubeMeta(url: string): Promise<MetadataResult> {
  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`
  const res = await fetch(oembedUrl)
  if (!res.ok) throw new Error('YouTube oEmbed failed')
  const data = await res.json()

  // Fetch real duration from YouTube Data API v3 if key is available
  const videoId = extractYouTubeId(url)
  const estimated_minutes = videoId ? await fetchYouTubeDuration(videoId) : null

  return {
    title: data.title ?? 'YouTube Video',
    description: null,
    thumbnail_url: data.thumbnail_url ?? null,
    favicon_url: 'https://www.youtube.com/favicon.ico',
    content_type: 'video',
    source: 'youtube',
    estimated_minutes,
  }
}

async function fetchGitHubMeta(url: string): Promise<MetadataResult> {
  const match = url.match(/github\.com\/([\w-]+)\/([\w.-]+)/)
  if (!match) throw new Error('Not a valid GitHub repo URL')
  const [, owner, repo] = match
  const apiUrl = `https://api.github.com/repos/${owner}/${repo.replace(/\.git$/, '')}`
  const res = await fetch(apiUrl, {
    headers: { Accept: 'application/vnd.github.v3+json' },
  })
  if (!res.ok) throw new Error('GitHub API failed')
  const data = await res.json()
  return {
    title: data.full_name ?? `${owner}/${repo}`,
    description: data.description ?? null,
    thumbnail_url: data.owner?.avatar_url ?? null,
    favicon_url: 'https://github.com/favicon.ico',
    content_type: 'link',
    source: 'github',
    estimated_minutes: null,
  }
}

async function fetchOGMeta(url: string): Promise<MetadataResult> {
  const { result, error } = await ogs({ url, timeout: 5000 })
  if (error) throw new Error('OG scrape failed')

  const title = result.ogTitle ?? result.twitterTitle ?? new URL(url).hostname
  const description = result.ogDescription ?? result.twitterDescription ?? null
  const thumbnail_url =
    result.ogImage?.[0]?.url ?? result.twitterImage?.[0]?.url ?? null

  // Rough read time estimate: description word count ÷ 200 wpm
  const wordCount = description ? description.split(/\s+/).length : 0
  const estimated_minutes = wordCount > 50 ? Math.max(1, Math.round(wordCount / 200)) : null

  let favicon_url: string | null = null
  try {
    const parsed = new URL(url)
    favicon_url = `${parsed.origin}/favicon.ico`
  } catch {}

  return {
    title,
    description,
    thumbnail_url,
    favicon_url,
    content_type: 'link',
    source: 'web',
    estimated_minutes,
  }
}

export async function POST(req: NextRequest) {
  // Auth check — prevents unauthenticated abuse of YouTube API key
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const { url } = await req.json()

    if (!url || typeof url !== 'string') {
      return NextResponse.json({ error: 'url is required' }, { status: 400 })
    }

    // Validate URL format
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch {
      return NextResponse.json({ error: 'Invalid URL' }, { status: 400 })
    }

    // SSRF protection — block requests to private/internal network ranges
    if (isPrivateUrl(url)) {
      return NextResponse.json({ error: 'URL not allowed' }, { status: 400 })
    }

    let result: MetadataResult

    try {
      if (isYouTube(url)) {
        result = await fetchYouTubeMeta(url)
      } else if (isGitHub(url)) {
        result = await fetchGitHubMeta(url)
      } else {
        result = await fetchOGMeta(url)
      }
    } catch {
      // Graceful fallback: just use the domain name
      result = {
        title: parsed.hostname.replace(/^www\./, ''),
        description: null,
        thumbnail_url: null,
        favicon_url: `${parsed.origin}/favicon.ico`,
        content_type: 'link',
        source: 'web',
        estimated_minutes: null,
      }
    }

    return NextResponse.json(result)
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
