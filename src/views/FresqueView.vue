
<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import IllustrationFrame from '../components/IllustrationFrame.vue'
import { setChapter } from '../stores/ui'
import { useEnquete } from '../composables/useEnquete'
import { useProgress } from '../stores/progress'

const props = defineProps<{ id: number }>()
const { enquete, error, loading, retry } = useEnquete(() => props.id)
const p = useProgress()
const router = useRouter()

const complete = computed(() =>
  !!enquete.value &&
  enquete.value.etapes.every((e) => p.isDone(e.ordre))
)

setChapter(
  'Fresque collective',
  'Les traces retrouvées',
  'Le fil rouge relie les cinq lieux'
)

function restart() {
  p.reset()
  router.push('/')
}
</script>

<template>
  <section v-if="enquete" class="stack">

    <div v-if="!complete" class="sheet stack">
      <p>
        La fresque s’ouvre une fois les
        {{ enquete.etapes.length }} pièces classées.
      </p>

      <RouterLink class="btn ghost" :to="`/enquete/${id}`">
        Retour au plan
      </RouterLink>
    </div>

    <template v-else>

      <!-- Fresque avec les photographies et les fils rouges -->
      <div class="board">
        <IllustrationFrame
          name="liens"
          caption="Les traces photographiques du Fort"
        />

        <span class="stamp ok solved in">
          Enquête classée
        </span>
      </div>

      <p class="small muted after sheet">
        Vous avez terminé votre enquête.
        Cette fresque rassemble les photographies
        et les lieux explorés au cours de votre parcours.
        Les fils rouges symbolisent les liens entre
        les différentes étapes de votre enquête.
      </p>

      <!-- Carnet d'enquête -->
      <div class="carnet sheet">

        <p class="eyebrow">Votre carnet d’enquête</p>

        <ol class="recap">
          <li v-for="e in enquete.etapes" :key="e.id">

            <span class="t">
              {{ e.ordre }}. {{ e.titre }}
            </span>

            <span class="hand">
              {{ p.notes[e.id] || '—' }}
            </span>

          </li>
        </ol>

      </div>

      <button class="btn ghost" @click="restart">
        Rouvrir un dossier vierge
      </button>

    </template>
  </section>

  <div v-else-if="loading" class="sheet" role="status">
    Chargement du dossier…
  </div>

  <div v-else-if="error" class="sheet stack" role="alert">
    <p>{{ error }}</p>

    <button class="btn red" @click="retry">
      Réessayer
    </button>
  </div>

  <div v-else class="sheet stack">
    <p>Contenu introuvable.</p>

    <RouterLink class="btn ghost" to="/">
      Retour à l’accueil
    </RouterLink>
  </div>
</template>

<style scoped>
.board {
  position: relative;
  background: #c9a777;
  padding: 10px;
  border-radius: 4px;
  box-shadow: var(--shadow);
}

.solved {
  position: absolute;
  left: 14px;
  bottom: -14px;
  font-size: 16px;
  transform: rotate(-5deg);
  background: var(--sheet);
}

.after {
  margin-top: 30px;
}

.recap {
  list-style: none;
  padding: 0;
  margin: 10px 0 0;
  display: grid;
  gap: 10px;
}

.recap li {
  display: grid;
  gap: 2px;
  padding-bottom: 10px;
  border-bottom: 1px dashed var(--line);
}

.recap li:last-child {
  border: 0;
  padding-bottom: 0;
}

.t {
  font: 13px/1.3 var(--type);
  color: var(--mute);
}

.recap .hand {
  color: #24306b;
  font-size: 22px;
}
</style>
