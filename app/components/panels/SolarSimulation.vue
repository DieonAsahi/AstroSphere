<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { game, store } from '~/composables/useGame.js';

defineEmits(['close']);
const surface = ref(null);
const back = ref(null);
const ready = ref(false);
const failed = ref(false);
const playing = ref(!store.settings.reduceMotion);
const speed = ref(1);
const orbits = ref(false);
let simulation;
const previousFocus = document.activeElement;

onMounted(async () => {
  back.value.focus();
  try {
    const { createSolarSimulation } = await import('~/game/solarSimulation.js');
    if (!surface.value) return;
    simulation = game()?.openSolarSimulation(createSolarSimulation, surface.value);
    if (!simulation) {
      failed.value = true;
      return;
    }
    syncPlayback();
    ready.value = true;
  } catch (error) {
    console.error('Simulasi Tata Surya gagal dimuat', error);
    failed.value = true;
  }
});

function syncPlayback() {
  if (simulation) simulation.speed = playing.value ? speed.value : 0;
}
function togglePlayback() {
  playing.value = !playing.value;
  syncPlayback();
}
function changeSpeed(value) {
  speed.value = value;
  syncPlayback();
}
function toggleOrbits() {
  orbits.value = !orbits.value;
  simulation?.showOrbits(orbits.value);
}
onBeforeUnmount(() => {
  if (simulation) {
    game()?.closeSolarSimulation();
    simulation?.dispose?.();
  }
  previousFocus?.focus({ preventScroll: true });
});
</script>

<template>
  <section class="solar-simulation" role="dialog" aria-modal="true" aria-labelledby="solar-title">
    <div ref="surface" class="surface" aria-hidden="true" />
    <header>
      <button ref="back" class="ib" aria-label="Kembali ke menu Jeda" @click="$emit('close')">
        <UiIcon name="kembali" :size="23" />
      </button>
      <div>
        <h2 id="solar-title">Simulasi Tata Surya</h2>
        <p>Ukuran, jarak, dan waktu disesuaikan</p>
      </div>
    </header>
    <p v-if="!ready" class="status" role="status">
      {{ failed ? 'Simulasi gagal dimuat. Kembali ke Jeda dan coba lagi.' : 'Menyiapkan simulasi…' }}
    </p>
    <footer v-else>
      <p>Geser untuk memutar · Gulir atau cubit untuk zoom</p>
      <div class="controls">
        <button class="play" :aria-label="playing ? 'Jeda simulasi' : 'Putar simulasi'" @click="togglePlayback">
          <UiIcon :name="playing ? 'jeda' : 'putar'" :size="20" />
        </button>
        <button v-for="rate in [0.5, 1, 5, 20]" :key="rate" :aria-pressed="speed === rate" @click="changeSpeed(rate)">
          {{ rate === 0.5 ? '0,5' : rate }}×
        </button>
        <span class="divider" />
        <button title="Garis orbit" aria-label="Garis orbit" :aria-pressed="orbits" @click="toggleOrbits">
          <UiIcon name="orbit" :size="22" />
        </button>
        <button title="Ulangi dari awal" aria-label="Ulangi dari awal" @click="simulation?.reset()">
          <UiIcon name="ulang" :size="20" />
        </button>
      </div>
    </footer>
  </section>
</template>

<style scoped>
.solar-simulation{position:fixed;inset:0;z-index:50;background:linear-gradient(#030614b3,transparent 25% 70%,#030614cc)}
.surface{position:absolute;inset:0;cursor:grab;touch-action:none}
.surface:active{cursor:grabbing}
header{display:flex;align-items:center;gap:14px;position:absolute;top:calc(var(--safe-t) + var(--gap));left:calc(var(--safe-l) + var(--gap));pointer-events:none}
header button{pointer-events:auto}
h2{font-size:clamp(17px,2vw,23px);letter-spacing:-.02em}
p{font-size:12px;color:#d0d5e6;text-shadow:0 1px 5px #000}
.status{position:absolute;inset:45% 0 auto;text-align:center;font-size:15px}
footer{position:absolute;bottom:calc(var(--safe-b) + var(--gap));left:50%;transform:translateX(-50%);width:max-content;text-align:center}
.controls{display:flex;align-items:center;justify-content:center;gap:4px;margin-top:10px;padding:6px;border-radius:30px;background:#0c1226e6;border:1px solid var(--line-2);box-shadow:var(--shadow)}
.controls button{display:grid;place-items:center;height:42px;min-width:46px;border-radius:24px;font-size:14px;font-weight:500}
.controls button:hover{background:var(--surface-3)}
.controls [aria-pressed=true]{background:#284478;color:#e1edff}
.controls .play{background:var(--blue);min-width:42px}
.controls .play:hover{background:var(--blue-d)}
.divider{width:1px;height:22px;background:var(--line-2);margin:0 4px}
@media(max-width:420px){
  .controls{gap:1px;padding:4px}
  .controls button,.controls .play{min-width:min(12.5vw,42px);font-size:13px}
  header{gap:10px}
  p{font-size:11px}
}
@media(max-height:460px){
  header{top:calc(var(--safe-t) + 8px)}
  footer{bottom:calc(var(--safe-b) + 8px)}
  footer p{display:none}
  .controls{margin:0;padding:3px}
  .controls button{height:38px}
}
</style>
