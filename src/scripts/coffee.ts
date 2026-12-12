// El café del vaso 3D: ondas simuladas (ecuación de onda en una grilla) que mueven la malla
// y los reflejos, y un material que dibuja la crema arremolinándose y el logo de espuma flotando.
import { Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, MeshPhysicalMaterial, RGBAFormat, type Texture } from 'three';

const N = 72; // celdas por lado
const SPAN = 1.1; // la grilla cubre de -1.1 a 1.1 radios (un poco más que el vaso)
const CELL = (SPAN * 2) / (N - 1);
const STEP = 1 / 120;
const C2 = ((1.35 * STEP) / CELL) ** 2; // velocidad de las ondas: 1.35 radios por segundo

/** Superficie del agua en coordenadas de radio: x, y entre -1 y 1 */
export function createRipples() {
  const h = new Float32Array(N * N);
  const v = new Float32Array(N * N);
  const data = new Uint16Array(N * N * 4);
  const texture = new DataTexture(data, N, N, RGBAFormat, HalfFloatType);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;

  // Celdas dentro del vaso y sus vecinas; en la pared la vecina es ella misma y la onda rebota
  const at = (i: number) => i * CELL - SPAN;
  const inside = (i: number, j: number) => i > 0 && j > 0 && i < N - 1 && j < N - 1 && Math.hypot(at(i), at(j)) < 1.05;
  const cells: number[] = [];
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      if (!inside(i, j)) continue;
      const k = j * N + i;
      cells.push(k, inside(i - 1, j) ? k - 1 : k, inside(i + 1, j) ? k + 1 : k, inside(i, j - 1) ? k - N : k, inside(i, j + 1) ? k + N : k);
    }
  }
  const net = new Int32Array(cells);
  let rest = 0;

  return {
    texture,
    /** Hunde (o levanta) la superficie en un punto */
    poke(x: number, y: number, amount: number, radius: number) {
      for (let c = 0; c < net.length; c += 5) {
        const k = net[c];
        const d = ((at(k % N) - x) ** 2 + (at((k / N) | 0) - y) ** 2) / (radius * radius);
        if (d < 6) h[k] -= amount * Math.exp(-d);
      }
    },
    /** Empuja todo el líquido hacia un lado (al mover el vaso) */
    push(ax: number, ay: number) {
      for (let c = 0; c < net.length; c += 5) v[net[c]] += ax * at(net[c] % N) + ay * at((net[c] / N) | 0);
    },
    heightAt(x: number, y: number) {
      const u = Math.min(N - 1.001, Math.max(0, (x + SPAN) / CELL));
      const w = Math.min(N - 1.001, Math.max(0, (y + SPAN) / CELL));
      const i = u | 0;
      const j = w | 0;
      const k = j * N + i;
      const fx = u - i;
      const fy = w - j;
      return (h[k] * (1 - fx) + h[k + 1] * fx) * (1 - fy) + (h[k + N] * (1 - fx) + h[k + N + 1] * fx) * fy;
    },
    update(dt: number) {
      rest = Math.min(rest + dt, 0.05);
      while (rest >= STEP) {
        rest -= STEP;
        for (let c = 0; c < net.length; c += 5) {
          const k = net[c];
          v[k] = (v[k] + C2 * (h[net[c + 1]] + h[net[c + 2]] + h[net[c + 3]] + h[net[c + 4]] - 4 * h[k])) * 0.992;
        }
        for (let c = 0; c < net.length; c += 5) h[net[c]] = (h[net[c]] + v[net[c]]) * 0.9995;
      }
      for (let c = 0; c < net.length; c += 5) {
        const k = net[c];
        data[k * 4] = DataUtils.toHalfFloat(h[k]);
        data[k * 4 + 1] = DataUtils.toHalfFloat((h[net[c + 2]] - h[net[c + 1]]) / (2 * CELL));
        data[k * 4 + 2] = DataUtils.toHalfFloat((h[net[c + 4]] - h[net[c + 3]]) / (2 * CELL));
      }
      texture.needsUpdate = true;
    },
  };
}

/** Café brillante: `logo` es el logotipo en blanco sobre transparente (se usa solo su alfa) */
export function coffeeMaterial(logo: Texture, waves: Texture, env: Texture) {
  const uniforms = {
    uWaves: { value: waves },
    uTime: { value: 0 },
    uYaw: { value: 0 }, // giro del líquido: el reflejo de la ventana no gira con él
    uDark: { value: new Color('#2e1408') },
    uMid: { value: new Color('#5c3218') },
    uCrema: { value: new Color('#a9794d') },
    uFoam: { value: new Color('#f1dfc4') },
  };
  const material = new MeshPhysicalMaterial({ map: logo, roughness: 0.07, ior: 1.33, envMap: env, envMapIntensity: 0.6 });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform sampler2D uWaves;
        uniform mat3 normalMatrix;
        uniform float uTime, uYaw;
        uniform vec3 uDark, uMid, uCrema, uFoam;
        float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vnoise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
          return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + 1.0), f.x), f.y);
        }
        float fbm(vec2 p) {
          float a = 0.5, n = 0.0;
          for (int i = 0; i < 4; i++) { n += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; a *= 0.5; }
          return n;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec2 cp = vMapUv * 2.0 - 1.0;
        float cr = length(cp);
        vec2 slope = texture2D(uWaves, cp / ${(SPAN * 2).toFixed(1)} + 0.5).yz;

        // Crema: vetas que giran más rápido al centro y se doblan sobre sí mismas
        float turn = uTime * 0.14 + 0.9 * sin(uTime * 0.17) * (1.0 - cr);
        vec2 sp = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * (cp + slope * 0.2);
        vec2 bend = vec2(fbm(sp * 1.7 + uTime * 0.06), fbm(sp * 1.7 + 5.2 - uTime * 0.05));
        float veins = fbm(sp * 1.5 + bend * 2.6);
        vec3 brew = mix(uDark, uMid, smoothstep(0.3, 0.62, veins));
        brew = mix(brew, uCrema, smoothstep(0.5, 0.72, veins) * 0.8);
        // Aro de crema pegado a la pared, irregular, y la línea oscura donde el líquido trepa
        float ring = smoothstep(0.86 + 0.1 * bend.x, 0.99, cr);
        brew = mix(brew, uCrema, ring * 0.55);
        brew *= 1.0 - 0.45 * smoothstep(0.965, 1.0, cr);

        // Oleaje suave y continuo: quiebra los reflejos aunque nadie toque el vaso
        vec2 ph = cp + 0.35 * (bend - 0.5);
        slope += 0.075 * vec2(0.9, 0.45) * cos(dot(ph, vec2(6.0, 3.0)) + uTime * 1.9)
               + 0.065 * vec2(-0.5, 0.85) * cos(dot(ph, vec2(-4.5, 8.0)) + uTime * 2.4)
               + 0.04 * vec2(0.8, -0.6) * cos(dot(ph, vec2(13.0, -9.0)) - uTime * 3.1);

        // Logo de espuma: flota, así que ondula con la superficie
        vec2 lp = cp + slope * 0.16 + 0.016 * vec2(sin(cp.y * 7.0 + uTime * 1.5), cos(cp.x * 6.0 - uTime * 1.2));
        float foam = texture2D(map, lp * 0.5 + 0.5).a;
        diffuseColor.rgb = mix(brew, uFoam, foam * 0.94);

        // Reflejo de ventana: dos arcos de luz quietos que las ondas deforman y parten
        vec2 wp = mat2(cos(uYaw), sin(uYaw), -sin(uYaw), cos(uYaw)) * cp + slope * 0.75;
        float wr = length(wp), wa = atan(wp.y, wp.x);
        float glint = smoothstep(0.7, 0.75, wr) * smoothstep(0.87, 0.82, wr) * smoothstep(0.55, 0.4, abs(wa - 2.15))
                    + 0.6 * smoothstep(0.76, 0.79, wr) * smoothstep(0.86, 0.83, wr) * smoothstep(0.22, 0.14, abs(wa - 0.85));
        glint *= 1.0 - 0.75 * foam;
        `,
      )
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vec3(1.0, 0.95, 0.88) * glint * 0.55;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.5, foam);')
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        // Los reflejos siguen a las ondas
        vec3 swell = normalMatrix * vec3(-slope, 0.0);
        normal = normalize(normal + swell * mix(1.5, 0.8, foam));
        `,
      );
  };
  return { material, uniforms };
}
