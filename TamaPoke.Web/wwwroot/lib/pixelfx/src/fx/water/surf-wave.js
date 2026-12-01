// 위에서 내려다본 파도 (TamaPoke 서바이벌 파도타기용, pixelfx 원본에는 없는 효과).
// 오른쪽(+x)으로 밀려가는 초승달 모양 물결 벽: 앞은 흰 거품, 몸은 밝은 물색에서 깊은 물색으로, 뒤로 물살 줄무늬가 끌립니다.
// 끝까지 가면 거품이 부서져 흩어지고 사라집니다. 게임에서 공격 방향으로 돌려 씁니다.
// 물 색 8단계(WATER)는 pixelfx의 water/_lib.js(MIT, Copyright (c) 2026 Patch, Hugo Duprez)를 씁니다.
import { Rng, fit, clamp, smooth, ease, noise2, WHITE } from "../../core/index.js";
import { WATER } from "./_lib.js";

export const meta = {
  name: "Surf wave (top-down)",
  desc: "A crescent wall of water seen from above surges forward and spreads, foam on its lip and streaks behind, then breaks into scattered foam.",
  tags: ["water", "wave", "surf", "top-down", "one-shot"],
  size: [184, 156],
  origin: [14, 78],
  duration: 0.95,
  loop: false,
  fps: 30,
  options: { palette: WATER, seed: 5 },
};

const L = 150, T0 = 0.62, TRAIL = 30;

// 물결 앞머리의 위치, 반폭(가운데에서 옆 끝까지), 가운데가 앞서는 정도, 몸 두께
// 앞머리는 거의 일정한 속도로 나갑니다. (게임에서 물살 공격이 일정한 속도로 날아가서, 파도와 맞는 순간을 맞추려고)
const frontX = (t) => { const k = clamp(t / T0); return 6 + (L - 6) * (0.8 * k + 0.2 * ease.outQuad(k)) + 8 * smooth(T0, meta.duration, t); };
const halfW = (t) => 8 + frontX(t) * 0.42;
const bowOf = (t) => halfW(t) * 0.24;
const thick = (t) => 18 - 4 * smooth(0, T0, t);

export function create(o) {
  const C = fit(o.palette, 8), R = new Rng(o.seed), S = o.seed;
  const drops = [];
  let t = 0;

  return {
    update(dt) {
      t += dt;
      const F = frontX(t), W = halfW(t), B = bowOf(t);
      // 앞머리에서 물방울이 앞과 바깥으로 튑니다. 부서질 때 더 많이.
      const rate = t < T0 ? 0.55 : 1.4 * (1 - smooth(T0, T0 + 0.2, t));
      if (R.chance(Math.min(1, rate))) {
        const v = R.range(-0.95, 0.95), y = v * W;
        drops.push({ x: F - B * v * v + R.range(-1, 1), y, vx: R.range(40, 120) * (t < T0 ? 1 : 0.5), vy: v * R.range(20, 70), life: R.range(0.18, 0.4), max: 0.4, s: R.chance(0.3) ? 2 : 1 });
      }
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        if ((d.life -= dt) <= 0) { drops.splice(i, 1); continue; }
        d.vx -= d.vx * 3 * dt;
        d.vy -= d.vy * 3 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
      }
    },
    draw(p) {
      const F = frontX(t), W = halfW(t), B = bowOf(t), th = thick(t);
      const fade = smooth(0, 0.06, t) * (1 - smooth(T0 + 0.05, meta.duration, t));
      const brk = smooth(T0 - 0.05, meta.duration, t); // 0 → 1: 거품이 부서지는 정도
      if (fade <= 0.01) return;
      p.glow(F - th * 0.5, 0, W * 0.7, C[5], 0.16 * fade * (1 - brk));
      const x0 = Math.floor(F - B - th - TRAIL), x1 = Math.ceil(F + 4), y0 = Math.floor(-W - 2), y1 = Math.ceil(W + 2);
      for (let Y = y0; Y <= y1; Y++) {
        const y = Y + 0.5, v = y / W, av = Math.abs(v);
        if (av > 1) continue;
        const edge = 1 - smooth(0.82, 1, av);
        const fx = F - B * v * v;
        for (let X = x0; X <= x1; X++) {
          const x = X + 0.5, d = fx - x;
          const n = noise2(x * 0.32 - t * 7, y * 0.32, S);
          const a = fade * edge;
          if (d < -0.5) {
            // 앞머리 바로 앞 땅에 지는 어두운 그림자 (물결이 솟아 보이게)
            if (d > -3.5 && brk < 0.6) p.dot(X, Y, C[1], a * 0.35 * (1 + d / 3.5) * (1 - brk));
            continue;
          }
          if (d < 2.2 + n * 1.1) {
            // 앞머리 거품: 부서질수록 구멍이 뚫리며 흩어짐
            if (n > -0.6 + brk * 1.1) p.dot(X, Y, n > 0.05 ? WHITE : C[6], a * (1 - brk * 0.4));
          } else if (d < th) {
            if (brk > 0.7) continue;
            // 앞(밝은 물마루) → 뒤(깊은 물색)로, 물결 결을 따라 줄무늬
            const u = d / th, rip = noise2(x * 0.45 - t * 5, y * 0.16, S + 1);
            const k = clamp(Math.round(6 - u * 4.2 + rip * 1.2), 1, 6);
            // 옆 끝은 하얗게 말립니다
            const c = av > 0.88 && u < 0.5 ? WHITE : C[k];
            p.dot(X, Y, c, a * (1 - brk));
          } else if (d < th + TRAIL) {
            // 뒤로 끌리는 물살: 처음엔 꽉 찬 물, 점점 줄무늬로 가늘어짐
            // 줄무늬는 곧은 빗살이 아니라 물결치듯 휘고, 뒤로 갈수록 끊깁니다.
            const w = (d - th) / TRAIL, wy = y + Math.sin(x * 0.16 + y * 0.05 - t * 9) * 2.2;
            const s = noise2(x * 0.07 - t * 3, wy * 0.42, S + 2), gap = noise2(x * 0.3, wy * 0.3, S + 3);
            if (s > -0.35 + w * 1.2 && gap > -0.5 + w * 0.6) p.dot(X, Y, s > 0.45 ? C[5] : s > 0.05 ? C[4] : C[3], a * (1 - w * 0.8) * 0.85 * (1 - brk));
          }
        }
      }
      for (const d of drops) {
        const k = d.life / d.max;
        p.dot(d.x, d.y, k > 0.5 ? WHITE : C[6], fade * Math.min(1, k * 2));
        if (d.s > 1) p.dot(d.x - 1, d.y, C[5], fade * k);
      }
    },
  };
}
