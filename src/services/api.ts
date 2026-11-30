import type { Enquete, Etape } from '../types'

const API = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    signal: AbortSignal.timeout(60000),
    cache: 'no-store'
  })

  if (!res.ok) {
    throw new Error(`Erreur API ${res.status} sur ${path}`)
  }

  return res.json() as Promise<T>
}

export async function fetchEnquete(id: number): Promise<Enquete> {
  return get<Enquete>(`/api/enquetes/${id}`)
}

export async function fetchEtape(
  id: number
): Promise<{ enqueteId: number; etape: Etape } | null> {
  const res = await fetch(`${API}/api/etapes/${id}`, {
    signal: AbortSignal.timeout(60000),
    cache: 'no-store'
  })

  if (res.status === 404) return null

  if (!res.ok) {
    throw new Error(`Erreur API ${res.status}`)
  }

  return res.json()
}