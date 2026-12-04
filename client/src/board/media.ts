import type { MediaElement, MediaKind } from './types'

/** Height of the title bar of embedded blocks (not images), in board units. */
export const MEDIA_HEADER = 32

export interface NewMedia {
	kind: MediaKind
	src: string
	name: string
	start?: number
	assetId?: string
	duration?: number
	w: number
	h: number
}

const YOUTUBE_ID = /^[\w-]{11}$/

/** Seconds from YouTube's `t` / `start` values: "90", "90s", "1m30s", "1h2m3s". */
function youtubeStart(value: string | null): number | undefined {
	if (!value) return undefined
	if (/^\d+$/.test(value)) return Number(value)
	const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value)
	if (!m || !value) return undefined
	const seconds = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)
	return seconds || undefined
}

const videoSize = { w: 560, h: 315 + MEDIA_HEADER }
/** An audio player block. */
export const AUDIO_SIZE = { w: 360, h: 104 + MEDIA_HEADER }
/** A Photoshop or Illustrator file until its preview says its proportions. */
export const DESIGN_SIZE = { w: 400, h: 300 + MEDIA_HEADER }

const SPOTIFY_SRC = /^(playlist|album|track|episode|show|artist)\/([A-Za-z0-9]{22})$/

/** Recognizes YouTube, Google Drive, Vimeo and Spotify links, and links to images, videos, audio and PDFs; any other web link becomes a link card. */
export function parseMediaUrl(raw: string): NewMedia | null {
	let url: URL
	try {
		url = new URL(raw.trim())
	} catch {
		return null
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
	const host = url.hostname.replace(/^(www|m|music)\./, '')
	const path = url.pathname

	if (host === 'youtu.be' || host === 'youtube.com' || host === 'youtube-nocookie.com') {
		let id: string | null = null
		if (host === 'youtu.be') id = path.split('/')[1] ?? null
		else if (path === '/watch') id = url.searchParams.get('v')
		else {
			const m = /^\/(?:shorts|embed|live|v)\/([\w-]+)/.exec(path)
			id = m?.[1] ?? null
		}
		if (id && YOUTUBE_ID.test(id)) {
			const start = youtubeStart(url.searchParams.get('t') ?? url.searchParams.get('start'))
			const shorts = path.startsWith('/shorts/')
			return { kind: 'youtube', src: id, name: 'YouTube video', start, ...(shorts ? { w: 315, h: 560 + MEDIA_HEADER } : videoSize) }
		}
	}

	if (host === 'drive.google.com') {
		const m = /^\/file\/d\/([\w-]+)/.exec(path)
		const id = m?.[1] ?? (path === '/open' ? url.searchParams.get('id') : null)
		if (id && /^[\w-]+$/.test(id)) return { kind: 'drive', src: id, name: 'Google Drive file', ...videoSize }
	}

	if (host === 'vimeo.com' || host === 'player.vimeo.com') {
		const m = /^\/(?:video\/)?(\d+)/.exec(path)
		if (m) return { kind: 'vimeo', src: m[1], name: 'Vimeo video', ...videoSize }
	}

	if (host === 'open.spotify.com') {
		// open.spotify.com/playlist/ID, also with a language (/intl-es/playlist/ID) or as an embed
		const m = /^(?:\/intl-[\w-]+)?(?:\/embed)?\/(playlist|album|track|episode|show|artist)\/([A-Za-z0-9]{22})(?:\/|$)/.exec(path)
		if (m) {
			const [, type, id] = m
			const short = type === 'track' || type === 'episode'
			return { kind: 'spotify', src: `${type}/${id}`, name: `Spotify ${type}`, w: 400, h: (short ? 152 : 380) + MEDIA_HEADER }
		}
	}

	const file = decodeURIComponent(path.split('/').pop() ?? '')
	const ext = file.split('.').pop()?.toLowerCase() ?? ''
	const href = url.toString()
	if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif'].includes(ext)) return { kind: 'image', src: href, name: file, w: 400, h: 300 }
	if (['mp4', 'webm', 'ogv', 'mov', 'm4v'].includes(ext)) return { kind: 'video', src: href, name: file, ...videoSize }
	if (['mp3', 'wav', 'm4a', 'aac', 'oga', 'ogg', 'flac', 'opus'].includes(ext))
		return { kind: 'audio', src: href, name: file, ...AUDIO_SIZE }
	if (ext === 'pdf') return { kind: 'pdf', src: href, name: file, w: 420, h: 560 + MEDIA_HEADER }
	return { kind: 'link', src: href, name: url.hostname + (path === '/' ? '' : path), w: 360, h: 96 }
}

/** The address of the content itself: the uploaded file or the external URL. */
/** On a board opened with a share link, files are read with the link. */
let guestToken: string | null = null
export const setGuestToken = (token: string | null) => {
	guestToken = token
}
export const currentGuestToken = () => guestToken

/** The uploaded file as a download, with its name. */
export const downloadUrl = (el: MediaElement) =>
	el.assetId ? `/api/assets/${el.assetId}?download=1${guestToken ? `&guest=${encodeURIComponent(guestToken)}` : ''}` : null

export function mediaUrl(el: MediaElement): string {
	if (!el.assetId) return el.src
	return `/api/assets/${el.assetId}${guestToken ? `?guest=${encodeURIComponent(guestToken)}` : ''}`
}

/** Player address for YouTube, Drive and Vimeo, built from the id only. */
export function embedUrl(el: MediaElement): string | null {
	const id = encodeURIComponent(el.src)
	switch (el.kind) {
		case 'youtube':
			return `https://www.youtube-nocookie.com/embed/${id}?rel=0${el.start ? `&start=${el.start}` : ''}`
		case 'drive':
			return `https://drive.google.com/file/d/${id}/preview`
		case 'vimeo':
			return `https://player.vimeo.com/video/${id}`
		case 'spotify': {
			const m = SPOTIFY_SRC.exec(el.src)
			return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}` : null
		}
		default:
			return null
	}
}

/** Where "Open" goes: the original page or file. */
export function openUrl(el: MediaElement): string | null {
	const id = encodeURIComponent(el.src)
	switch (el.kind) {
		case 'youtube':
			return `https://www.youtube.com/watch?v=${id}${el.start ? `&t=${el.start}s` : ''}`
		case 'drive':
			return `https://drive.google.com/file/d/${id}/view`
		case 'vimeo':
			return `https://vimeo.com/${id}`
		case 'spotify': {
			const m = SPOTIFY_SRC.exec(el.src)
			return m ? `https://open.spotify.com/${m[1]}/${m[2]}` : null
		}
		case 'confluence':
		case 'kanban':
			return null
		default:
			return safeUrl(mediaUrl(el))
	}
}

/** Only web addresses and our own files are used as links or sources. */
export function safeUrl(url: string): string | null {
	if (url.startsWith('/api/assets/')) return url
	try {
		const u = new URL(url)
		return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null
	} catch {
		return null
	}
}

/** Fits a natural size inside a box of `max` units, keeping the proportions. */
export function fitSize(w: number, h: number, max: number): { w: number; h: number } {
	if (!w || !h) return { w: max, h: Math.round(max * 0.75) }
	const scale = Math.min(1, max / Math.max(w, h))
	return { w: Math.max(40, Math.round(w * scale)), h: Math.max(40, Math.round(h * scale)) }
}

const FREE_SIZE: MediaKind[] = ['link', 'confluence', 'kanban', 'audio', 'spotify']
export const keepsRatio = (el: { type: string; kind?: MediaKind }) =>
	el.type === 'sticky' || (el.type === 'media' && !FREE_SIZE.includes(el.kind!))
