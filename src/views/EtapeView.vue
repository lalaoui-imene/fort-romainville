
<script setup lang="ts">
import { computed, ref, watchEffect } from 'vue'
import { useRouter } from 'vue-router'
import ArchiveSlot from '../components/ArchiveSlot.vue'
import CommonsPhoto from '../components/CommonsPhoto.vue'
import DocStrip from '../components/DocStrip.vue'
import { stage } from '../three/stage'
import { panelOpen, setChapter } from '../stores/ui'
import ProgressRail from '../components/ProgressRail.vue'
import QuestionBlock from '../components/QuestionBlock.vue'
import { useEnquete } from '../composables/useEnquete'
import { useProgress } from '../stores/progress'
import {
  saveAnswer,
  saveProgress,
  finishSession,
  saveIndice
} from '../composables/useTracking'

const props = defineProps<{ id: number; ordre: number }>()
const { enquete, error, loading, retry } = useEnquete(() => props.id)
const p = useProgress()
const router = useRouter()

const saving = ref(false)
const validating = ref(false)

const etape = computed(() =>
  enquete.value?.etapes.find((e) => e.ordre === props.ordre)
)

const total = computed(() => enquete.value?.etapes.length ?? 0)
const isLast = computed(() => props.ordre === total.value)
const reachable = computed(() => p.isReachable(props.ordre))
const unlocked = computed(() => p.isUnlocked(props.ordre))

const chosen = computed(() =>
  etape.value ? p.answers[etape.value.question.id] : undefined
)

const note = computed({
  get: () => (etape.value ? p.notes[etape.value.id] ?? '' : ''),
  set: (v: string) => {
    if (etape.value) {
      p.notes[etape.value.id] = v
    }
  },
})

watchEffect(() => {
  if (etape.value) {
    setChapter(
      `Étape ${props.ordre} sur ${total.value}, ${etape.value.lieu?.nom ?? ''}`,
      etape.value.titre,
      unlocked.value ? '' : 'Rendez-vous au point'
    )
  }
})

// Déverrouillage de l'étape
function unlock() {
  p.unlock(props.ordre)
  stage.ping(props.ordre)
  stage.nudge()
  panelOpen.value = false
}

// Enregistrement de la réponse dans Neon
async function choose(o: string) {
  if (!etape.value || saving.value || validating.value) return

  const current = etape.value
  saving.value = true

  try {
    await saveAnswer(
      props.id,
      current.id,
      current.question.id,
      o
    )

    p.answer(current.question.id, o)
    stage.ping(props.ordre)
    stage.nudge()

  } catch (error) {
    console.error('Erreur enregistrement réponse :', error)
    alert("La réponse n'a pas été enregistrée. Veuillez réessayer.")
  } finally {
    saving.value = false
  }
}

// Enregistrement des indices consultés
async function consulterIndice(indiceId: number) {
  if (!etape.value) return

  try {
    await saveIndice(
      props.id,
      etape.value.id,
      indiceId
    )
  } catch (error) {
    console.error('Erreur enregistrement indice :', error)
  }
}

// Validation de l'étape et fin de l'enquête
async function next() {
  if (!etape.value || !chosen.value || saving.value || validating.value) {
    return
  }

  validating.value = true

  const enqueteId = props.id
  const ordre = props.ordre
  const etapeId = etape.value.id
  const derniereEtape = isLast.value

  try {
    await saveProgress(enqueteId, etapeId)

    if (derniereEtape) {
      await finishSession(enqueteId)
    }

    p.complete(ordre)

    await router.push(
      derniereEtape
        ? `/enquete/${enqueteId}/fresque`
        : `/enquete/${enqueteId}/etape/${ordre + 1}`
    )

  } catch (error) {
    console.error('Erreur enregistrement progression :', error)
    alert("Impossible de valider l'étape. Veuillez réessayer.")
  } finally {
    validating.value = false
  }
}
</script>

<template>
  <section v-if="etape" class="stack">
    <div class="sheet rail">
      <ProgressRail
        :total="total"
        :is-done="p.isDone"
        :current="ordre"
      />
    </div>

    <!-- Étape pas encore accessible -->
    <div v-if="!reachable" class="sheet stack">
      <p>Classez d’abord l’étape {{ ordre - 1 }} pour ouvrir celle-ci.</p>

      <RouterLink
        class="btn ghost"
        :to="`/enquete/${id}/etape/${ordre - 1}`"
      >
        Aller à l’étape {{ ordre - 1 }}
      </RouterLink>
    </div>

    <!-- Arrivée sur le lieu : QR code ou mode manuel -->
    <div v-else-if="!unlocked" class="sheet tape stack lock">
      <span class="stamp in">Pièce scellée</span>

      <p class="rdv">
        Rendez-vous au point<br />
        <strong>« {{ etape.lieu?.nom }} »</strong>
      </p>

      <p class="small muted">
        {{ etape.lieu?.description }}
        Scannez le QR code posé sur place ou confirmez votre arrivée.
      </p>

      <button class="btn red" @click="unlock">
        Je suis arrivé·e au point
      </button>

      <RouterLink
        class="btn ghost"
        :to="`/e/${etape.id}`"
      >
        Simuler le scan du QR code
      </RouterLink>
    </div>

    <template v-else>
      <article class="sheet tilt-l">
        <p class="eyebrow">Consigne</p>
        <p class="consigne">{{ etape.consigne }}</p>

        <div v-for="i in etape.indices" :key="i.id">
          <p class="hand indice">
            Indice {{ i.ordre }} : {{ i.consigne }}
          </p>

          <ArchiveSlot
            v-if="i.archive"
            :archive="i.archive"
            :numero="etape.ordre"
            @consult="consulterIndice(i.id)"
          />
        </div>
      </article>

      <section v-if="etape.documents?.length" class="stack">
        <h2>Exposé sur le lieu</h2>

        <p class="small muted">
          Ces tirages sont suspendus au fil rouge, devant vous dans la 3D :
          touchez-en un pour le prendre en main et le retourner.
        </p>

        <DocStrip :docs="etape.documents" />
      </section>

      <section v-if="etape.photos?.length" class="lieu sheet stack">
        <h2>Le lieu, en images</h2>

        <CommonsPhoto
          v-for="ph in etape.photos"
          :key="ph.fichier"
          :photo="ph"
        />
      </section>

      <article class="sheet">
        <QuestionBlock
          :question="etape.question"
          :chosen="chosen"
          @choose="choose"
        />
      </article>

      <article class="carnet">
        <label for="note">
          <span class="eyebrow">Carnet d’enquête</span>
          <span class="small muted">· enregistré sur cet appareil</span>
        </label>

        <textarea
          id="note"
          v-model="note"
          placeholder="Mes observations, mes hypothèses…"
        />
      </article>

      <button
        class="btn red"
        :disabled="!chosen || saving || validating"
        @click="next"
      >
        {{
          validating
            ? 'Enregistrement…'
            : isLast
              ? 'Classer la pièce et voir la fresque'
              : 'Classer la pièce et continuer'
        }}
      </button>

      <p v-if="!chosen" class="small center light-note">
        Choisissez une réponse pour continuer : chaque réponse est expliquée.
      </p>
    </template>

    <RouterLink class="btn ghost" :to="`/enquete/${id}`">
      Retour au plan
    </RouterLink>
  </section>

  <div v-else-if="loading" class="sheet" role="status">
    Chargement du dossier…
  </div>

  <div v-else-if="error" class="sheet stack" role="alert">
    <p>{{ error }}</p>
    <button class="btn red" @click="retry">Réessayer</button>
  </div>

  <div v-else class="sheet stack">
    <p>Contenu introuvable.</p>
    <RouterLink class="btn ghost" to="/">
      Retour à l’accueil
    </RouterLink>
  </div>
</template>

<style scoped>
h1 { margin-top: 6px; }
.rail { padding: 14px 16px; }
.light-note { color: #f2cfb4; }
.consigne { font: 500 20px/1.4 var(--display); margin: 6px 0 4px; }
.indice { margin: 14px 0 0; }
.lock { text-align: center; padding-top: 26px; }
.lock .stamp { font-size: 15px; }
.rdv { font: 400 20px/1.35 var(--display); margin: 14px 0 0; }
.lieu h2, h2 { font-size: 22px; }
.carnet { background: #fffdf6; padding: 14px 12px 6px; border-radius: 3px; box-shadow: var(--shadow); }
.carnet label { display: block; padding-left: 4px; margin-bottom: 6px; }
.center { text-align: center; margin-top: -4px; }
</style>
