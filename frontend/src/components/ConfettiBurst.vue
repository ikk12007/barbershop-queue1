<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';

const canvasEl = ref(null);
const active = ref(false);
let rafId = null;

const COLORS = ['#d0342c', '#2a5ea8', '#10b981', '#f59e0b', '#ec4899', '#38bdf8'];

function launch() {
  active.value = true;
  requestAnimationFrame(() => {
    const canvas = canvasEl.value;
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const ctx = canvas.getContext('2d');
    const particles = Array.from({ length: 110 }, () => ({
      x: canvas.width * (0.2 + Math.random() * 0.6),
      y: canvas.height * 0.35,
      vx: (Math.random() - 0.5) * 14,
      vy: -Math.random() * 14 - 4,
      size: 6 + Math.random() * 6,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25,
      alpha: 1,
    }));

    let frame = 0;
    const tick = () => {
      frame++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.38;
        p.vx *= 0.99;
        p.rot += p.vrot;
        if (frame > 70) p.alpha = Math.max(0, p.alpha - 0.025);
        if (p.alpha > 0 && p.y < canvas.height + 30) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
          ctx.restore();
        }
      }
      if (alive && frame < 140) {
        rafId = requestAnimationFrame(tick);
      } else {
        active.value = false;
      }
    };
    if (rafId) cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(tick);
  });
}

onMounted(() => window.addEventListener('barbershop:confetti', launch));
onBeforeUnmount(() => {
  window.removeEventListener('barbershop:confetti', launch);
  if (rafId) cancelAnimationFrame(rafId);
});
</script>

<template>
  <canvas
    v-if="active"
    ref="canvasEl"
    class="pointer-events-none fixed inset-0 z-[1300]"
    aria-hidden="true"
  />
</template>
