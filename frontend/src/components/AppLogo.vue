<script setup lang="ts">
// Marca de la app: la cabeza de una vaca sobre fondo crema. Animada, mueve las
// orejas, parpadea y sacude la cabeza (no se mueve si se pidió menos movimiento).
defineProps<{ size: number; animated?: boolean }>()
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 512 512"
    aria-hidden="true"
    class="app-logo"
    :class="{ animated }"
  >
    <rect width="512" height="512" rx="96" fill="#f4efe6" />
    <g class="head">
      <path
        d="M176 176 C 120 168 104 120 124 92"
        fill="none"
        stroke="#a1362f"
        stroke-width="22"
        stroke-linecap="round"
      />
      <path
        d="M336 176 C 392 168 408 120 388 92"
        fill="none"
        stroke="#a1362f"
        stroke-width="22"
        stroke-linecap="round"
      />
      <g class="ear-left">
        <ellipse cx="140" cy="226" rx="52" ry="26" transform="rotate(-20 140 226)" fill="#a1362f" />
      </g>
      <g class="ear-right">
        <ellipse cx="372" cy="226" rx="52" ry="26" transform="rotate(20 372 226)" fill="#a1362f" />
      </g>
      <path
        d="M176 170 C 176 140 336 140 336 170 L 330 330 C 326 380 186 380 182 330 Z"
        fill="#a1362f"
      />
      <g class="snout">
        <ellipse cx="256" cy="372" rx="78" ry="52" fill="#c9b79c" />
        <circle cx="230" cy="372" r="11" fill="#2b2b2b" />
        <circle cx="282" cy="372" r="11" fill="#2b2b2b" />
      </g>
      <g class="eyes">
        <circle cx="216" cy="250" r="13" fill="#f4efe6" />
        <circle cx="296" cy="250" r="13" fill="#f4efe6" />
      </g>
    </g>
  </svg>
</template>

<style scoped>
.app-logo {
  flex: none;
}

.animated g {
  transform-box: view-box;
  animation-duration: 3.2s;
  animation-iteration-count: infinite;
  animation-timing-function: ease-in-out;
}

.animated .head {
  animation-name: shake;
  transform-origin: 256px 300px;
}

.animated .ear-left {
  animation-name: ear-left;
  transform-origin: 186px 214px;
}

.animated .ear-right {
  animation-name: ear-right;
  transform-origin: 326px 214px;
}

.animated .eyes {
  animation-name: blink;
  animation-timing-function: linear;
  transform-origin: 256px 250px;
}

.animated .snout {
  animation-name: snout;
  transform-origin: 256px 372px;
}

@media (prefers-reduced-motion: reduce) {
  .animated g {
    animation: none;
  }
}

@keyframes shake {
  0%,
  55%,
  100% {
    transform: rotate(0deg);
  }
  60% {
    transform: rotate(-12deg);
  }
  66% {
    transform: rotate(11deg);
  }
  72% {
    transform: rotate(-8deg);
  }
  78% {
    transform: rotate(6deg);
  }
  84% {
    transform: rotate(-3deg);
  }
  90% {
    transform: rotate(1deg);
  }
}

@keyframes ear-left {
  0%,
  18%,
  32%,
  100% {
    transform: rotate(0deg);
  }
  21% {
    transform: rotate(-28deg);
  }
  25% {
    transform: rotate(8deg);
  }
  28% {
    transform: rotate(-18deg);
  }
  60% {
    transform: rotate(-20deg);
  }
  66% {
    transform: rotate(14deg);
  }
  72% {
    transform: rotate(-10deg);
  }
  80% {
    transform: rotate(0deg);
  }
}

@keyframes ear-right {
  0%,
  36%,
  50%,
  100% {
    transform: rotate(0deg);
  }
  39% {
    transform: rotate(28deg);
  }
  43% {
    transform: rotate(-8deg);
  }
  46% {
    transform: rotate(18deg);
  }
  60% {
    transform: rotate(20deg);
  }
  66% {
    transform: rotate(-14deg);
  }
  72% {
    transform: rotate(10deg);
  }
  80% {
    transform: rotate(0deg);
  }
}

@keyframes blink {
  0%,
  8%,
  12%,
  92%,
  96%,
  100% {
    transform: scaleY(1);
  }
  10%,
  94% {
    transform: scaleY(0.1);
  }
}

@keyframes snout {
  0%,
  55%,
  100% {
    transform: scale(1);
  }
  62% {
    transform: scale(1.06, 0.94);
  }
  70% {
    transform: scale(0.97, 1.03);
  }
  78% {
    transform: scale(1);
  }
}
</style>
