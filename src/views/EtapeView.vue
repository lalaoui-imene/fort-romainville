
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
const showQr = ref(false)

const etape = computed(() =>
  enquete.value?.etapes.find((e) => e.ordre === props.ordre)
)

const total = computed(() => enquete.value?.etapes.length ?? 0)
const isLast = computed(() => props.ordre === total.value)
const reachable = computed(() => p.isReachable(props.ordre))
const unlocked = computed(() => p.isUnlocked(props.ordre))

// Génération du lien public du QR code
const qrLink = computed(() => {
  if (!etape.value) return ''

  return `https://fort-romainville.onrender.com/#/e/${etape.value.id}`
})

// Génération de l'image du QR code
const qrImage = computed(() => {
  if (!qrLink.value) return ''

  return `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(qrLink.value)}`
})

// Réponse sélectionnée
const chosen = computed(() =>
  etape.value ? p.answers[etape.value.question.id] : undefined
)

// Carnet d'enquête
const note = computed({
  get: () => (etape.value ? p.notes[etape.value.id] ?? '' : ''),

  set: (v: string) => {
    if (etape.value) {
      p.notes[etape.value.id] = v
    }
  },
})

// Mise à jour du chapitre
watchEffect(() => {
  if (etape.value) {
    setChapter(
      `Étape ${props.ordre} sur ${total.value}, ${etape.value.lieu?.nom ?? ''}`,
      etape.value.titre,
      unlocked.value ? '' : 'Rendez-vous au point'
    )
  }
})

// Fermer le QR code lors du changement d'étape
watchEffect(() => {
  if (unlocked.value || !reachable.value) {
    showQr.value = false
  }
})

// Déverrouillage de l'étape
function unlock() {
  showQr.value = false

  p.unlock(props.ordre)
  stage.ping(props.ordre)
  stage.nudge()

  panelOpen.value = false
}

// Simulation locale du scan
async function simulateScan() {
  if (!etape.value) return

  const etapeId = etape.value.id

  showQr.value = false

  await router.push(`/e/${etapeId}`)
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

// Enregistrement des indices consultés dans Neon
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
    // Enregistrement de la progression dans Neon
    await saveProgress(enqueteId, etapeId)

    // Enregistrement de la fin de partie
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

    <!-- Barre de progression -->
    <div class="sheet rail">
      <ProgressRail
        :total="total"
        :is-done="p.isDone"
        :current="ordre"
      />
    </div>

    <!-- Étape pas encore accessible -->
    <div v-if="!reachable" class="sheet stack">

      <p>
        Classez d’abord l’étape {{ ordre - 1 }} pour ouvrir celle-ci.
      </p>

      <RouterLink
        class="btn ghost"
        :to="`/enquete/${id}/etape/${ordre - 1}`"
      >
        Aller à l’étape {{ ordre - 1 }}
      </RouterLink>

    </div>

    <!-- Arrivée sur le lieu : QR code ou mode manuel -->
    <div v-else-if="!unlocked" class="sheet tape stack lock">

      <span class="stamp in">
        Pièce scellée
      </span>

      <p class="rdv">
        Rendez-vous au point<br />
        <strong>« {{ etape.lieu?.nom }} »</strong>
      </p>

      <p class="small muted">
        {{ etape.lieu?.description }}

        Scannez le QR code posé sur place ou confirmez votre arrivée.
      </p>

      <!-- Déverrouillage manuel -->
      <button
        class="btn red"
        @click="unlock"
      >
        Je suis arrivé·e au point
      </button>

      <!-- Affichage du véritable QR code -->
      <button
        class="btn ghost"
        @click="showQr = true"
      >
        ▦ Afficher le QR code
      </button>

      <!-- Fenêtre du QR code -->
      <Teleport to="body">

        <div
          v-if="showQr"
          class="qr-overlay"
          @click.self="showQr = false"
          @keydown.esc="showQr = false"
        >

          <div
            class="qr-modal"
            role="dialog"
            aria-modal="true"
            aria-label="QR code de l’étape"
          >

            <!-- Bouton de fermeture -->
            <button
              class="qr-close"
              aria-label="Fermer"
              @click="showQr = false"
            >
              ×
            </button>

            <p class="eyebrow">
              Les Traces de la Mémoire
            </p>

            <h2>
              Scannez pour continuer
            </h2>

            <p class="qr-stage">
              Étape {{ ordre }} : {{ etape.titre }}
            </p>

            <!-- Image du QR code -->
            <img
              v-if="qrImage"
              :src="qrImage"
              alt="QR code de cette étape"
              class="qr-image"
            />

            <p class="small muted">
              Scannez ce QR code avec l’appareil photo
              de votre téléphone pour accéder à l’étape.
            </p>

            <!-- Lien vers le site public -->
            <a
              :href="qrLink"
              class="btn red"
              target="_blank"
              rel="noopener noreferrer"
            >
              Ouvrir directement l’étape en ligne
            </a>

            <!-- Test du scan sur la version actuelle -->
            <button
              class="btn ghost"
              @click="simulateScan"
            >
              Simuler le scan sur cet appareil
            </button>

            <button
              class="btn ghost"
              @click="showQr = false"
            >
              Fermer
            </button>

          </div>

        </div>

      </Teleport>

    </div>

    <!-- Contenu de l'étape déverrouillée -->
    <template v-else>

      <!-- Consignes et indices -->
      <article class="sheet tilt-l">

        <p class="eyebrow">
          Consigne
        </p>

        <p class="consigne">
          {{ etape.consigne }}
        </p>

        <div
          v-for="i in etape.indices"
          :key="i.id"
        >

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

      <!-- Documents historiques -->
      <section
        v-if="etape.documents?.length"
        class="stack"
      >

        <h2>
          Exposé sur le lieu
        </h2>

        <p class="small muted">
          Ces tirages sont suspendus au fil rouge, devant vous dans la 3D :
          touchez-en un pour le prendre en main et le retourner.
        </p>

        <DocStrip :docs="etape.documents" />

      </section>

      <!-- Photographies du lieu -->
      <section
        v-if="etape.photos?.length"
        class="lieu sheet stack"
      >

        <h2>
          Le lieu, en images
        </h2>

        <CommonsPhoto
          v-for="ph in etape.photos"
          :key="ph.fichier"
          :photo="ph"
        />

      </section>

      <!-- Question de l'étape -->
      <article class="sheet">

        <QuestionBlock
          :question="etape.question"
          :chosen="chosen"
          @choose="choose"
        />

      </article>

      <!-- Carnet d'enquête -->
      <article class="carnet">

        <label for="note">

          <span class="eyebrow">
            Carnet d’enquête
          </span>

          <span class="small muted">
            · enregistré sur cet appareil
          </span>

        </label>

        <textarea
          id="note"
          v-model="note"
          placeholder="Mes observations, mes hypothèses…"
        />

      </article>

      <!-- Validation de l'étape -->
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

      <p
        v-if="!chosen"
        class="small center light-note"
      >
        Choisissez une réponse pour continuer :
        chaque réponse est expliquée.
      </p>

    </template>

    <!-- Retour au plan -->
    <RouterLink
      class="btn ghost"
      :to="`/enquete/${id}`"
    >
      Retour au plan
    </RouterLink>

  </section>

  <!-- Chargement -->
  <div
    v-else-if="loading"
    class="sheet"
    role="status"
  >
    Chargement du dossier…
  </div>

  <!-- Gestion des erreurs -->
  <div
    v-else-if="error"
    class="sheet stack"
    role="alert"
  >

    <p>{{ error }}</p>

    <button
      class="btn red"
      @click="retry"
    >
      Réessayer
    </button>

  </div>

  <!-- Contenu introuvable -->
  <div v-else class="sheet stack">

    <p>
      Contenu introuvable.
    </p>

    <RouterLink
      class="btn ghost"
      to="/"
    >
      Retour à l’accueil
    </RouterLink>

  </div>

</template>

<style scoped>

h1 {
  margin-top: 6px;
}

.rail {
  padding: 14px 16px;
}

.light-note {
  color: #f2cfb4;
}

.consigne {
  font: 500 20px/1.4 var(--display);
  margin: 6px 0 4px;
}

.indice {
  margin: 14px 0 0;
}

.lock {
  text-align: center;
  padding-top: 26px;
}

.lock .stamp {
  font-size: 15px;
}

.rdv {
  font: 400 20px/1.35 var(--display);
  margin: 14px 0 0;
}

.lieu h2,
h2 {
  font-size: 22px;
}

.carnet {
  background: #fffdf6;
  padding: 14px 12px 6px;
  border-radius: 3px;
  box-shadow: var(--shadow);
}

.carnet label {
  display: block;
  padding-left: 4px;
  margin-bottom: 6px;
}

.center {
  text-align: center;
  margin-top: -4px;
}

/* =====================================
   FENÊTRE DU QR CODE
===================================== */

.qr-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.75);
  backdrop-filter: blur(5px);

  display: flex;
  align-items: center;
  justify-content: center;

  z-index: 9999;
  padding: 20px;
}

.qr-modal {
  position: relative;

  background: #fbf6ec;
  color: #38291e;

  padding: 30px;

  border: 2px solid #c9a777;
  border-radius: 8px;

  width: 100%;
  max-width: 400px;
  max-height: 90vh;

  box-sizing: border-box;
  overflow-y: auto;

  text-align: center;

  box-shadow: 0 15px 50px #0006;

  display: flex;
  flex-direction: column;
  gap: 14px;
}

.qr-modal h2 {
  font-family: var(--display);
  font-size: 24px;
  margin: 0;
}

.qr-stage {
  font-weight: 500;
  color: #70543b;
}

.qr-image {
  display: block;

  width: 220px;
  max-width: 100%;

  aspect-ratio: 1;
  object-fit: contain;

  margin: 10px auto;
  padding: 12px;

  box-sizing: border-box;

  background: white;

  border: 1px solid #c9a777;
  border-radius: 4px;
}

.qr-close {
  position: absolute;

  top: 8px;
  right: 12px;

  background: transparent;
  border: none;

  color: #38291e;

  font-size: 28px;
  cursor: pointer;
}

.qr-close:hover {
  color: #a32d2d;
}

.qr-modal .btn {
  width: 100%;
  box-sizing: border-box;
}

.qr-modal .btn.ghost {
  color: #38291e;
  border-color: #c9a777;
}

.qr-modal .muted {
  color: #70543b;
}

/* Adaptation aux téléphones */
@media (max-width: 480px) {

  .qr-overlay {
    padding: 12px;
  }

  .qr-modal {
    padding: 24px 18px;
  }

  .qr-image {
    width: 190px;
  }

  .qr-modal h2 {
    font-size: 21px;
  }
}

</style>
