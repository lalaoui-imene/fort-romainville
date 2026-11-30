import { ref, watch } from 'vue'
import type { Enquete } from '../types'
import { fetchEnquete } from '../services/api'

export function useEnquete(id: () => number) {
  const enquete = ref<Enquete | null>(null)
  const error = ref<string | null>(null)
  const loading = ref(true)
  const attempt = ref(0)
  watch([id, attempt], async ([value], _, onCleanup) => {
    let active = true
    onCleanup(() => { active = false })
    loading.value = true; error.value = null; enquete.value = null
    try { const result = await fetchEnquete(value); if (active) enquete.value = result }
    catch (e) { if (active) error.value = (e as Error).message }
    finally { if (active) loading.value = false }
  }, { immediate: true })
  return { enquete, error, loading, retry: () => { attempt.value++ } }
}
