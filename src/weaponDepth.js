// weaponDepth.js — quanto uma arma entra no corpo ou no chão, com a margem das armas: até 1 voxel de profundidade, em
// quadros isolados. É a mesma regra do criador de personagens, para qualquer esqueleto de voxels.
//
//  - Profundidade: distância de um ponto da superfície da arma, dentro de uma parte, até a superfície mais próxima dela.
//    No chão, quanto o ponto mais baixo da arma está abaixo de y = 0.
//  - Contato: mais de 1/20 de voxel de profundidade (menos que isso é encostar).
//  - Fora da margem: mais de 1 voxel em qualquer quadro; ou contato por mais de 0,1 s seguido, ou na pose em que um clipe
//    sem laço para.
//
// Os pares vêm das regras de colisão: `regras.registerPair('arma_boca', 'corpo', undefined, { weapon: true })`. É
// validateAnimation que toca o clipe e aplica a regra (resultado em `weapons`; problemas do tipo 'weapon').

import * as THREE from 'three';
import { S } from './common.js';
import { meshesOf, pathOf, surfaceSamples } from './validation.js';

/** Margem das armas: profundidade máxima e de contato (metros) e duração máxima do contato (segundos). */
export const WEAPON_MARGIN = Object.freeze({ depth: S, contact: S / 20, time: 0.1 });

/**
 * Resultado de um par de arma num clipe.
 * @typedef {object} WeaponDepth
 * @property {number} depth maior profundidade (metros)
 * @property {number} frame quadro dela
 * @property {number} time segundos
 * @property {number} longest maior contato seguido (segundos)
 * @property {number} from quadro em que ele começa
 * @property {boolean} deep passou de 1 voxel
 * @property {boolean} lasting contato que não é isolado
 * @property {boolean} ok dentro da margem
 */

const SOLIDS = new WeakMap();
/** Células ocupadas de uma malha de voxels: em cada coluna ao longo de z, as faces de normal ±z abrem e fecham o sólido. */
function voxelSolid(geometry) {
  let r = SOLIDS.get(geometry);
  if (r) return r;
  const p = geometry.getAttribute('position').array, nor = geometry.getAttribute('normal').array, columns = new Map();
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) { const v = Math.round(p[i] / S); if (v < lo[i % 3]) lo[i % 3] = v; if (v > hi[i % 3]) hi[i % 3] = v; }
  for (let i = 0; i < p.length; i += 12) {   // quatro vértices por face
    if (Math.abs(nor[i + 2]) < 0.5) continue;
    const xs = [0, 3, 6, 9].map((k) => Math.round(p[i + k] / S)), ys = [1, 4, 7, 10].map((k) => Math.round(p[i + k] / S)), z = Math.round(p[i + 2] / S);
    for (let x = Math.min(...xs); x < Math.max(...xs); x++) for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
      const k = x + ',' + y; if (!columns.has(k)) columns.set(k, []); columns.get(k).push(z);
    }
  }
  const o = lo.map((v) => v - 1), dim = hi.map((v, k) => v + 1 - o[k]), cells = new Uint8Array(dim[0] * dim[1] * dim[2]);
  for (const [k, zs] of columns) {
    const [x, y] = k.split(',').map(Number); zs.sort((a, b) => a - b);
    for (let n = 0; n + 1 < zs.length; n += 2) for (let z = zs[n]; z < zs[n + 1]; z++) cells[((x - o[0]) * dim[1] + y - o[1]) * dim[2] + z - o[2]] = 1;
  }
  SOLIDS.set(geometry, r = { o, dim, cells, min: lo, max: hi });
  return r;
}
/** Distância (voxels) de um ponto dentro do sólido até a célula vazia mais próxima; 0 fora dele. */
function depthIn({ o, dim, cells }, x, y, z) {
  const px = x - o[0], py = y - o[1], pz = z - o[2], i = Math.floor(px), j = Math.floor(py), k = Math.floor(pz);
  const full = (a, b, c) => a >= 0 && b >= 0 && c >= 0 && a < dim[0] && b < dim[1] && c < dim[2] && cells[(a * dim[1] + b) * dim[2] + c] === 1;
  if (!full(i, j, k)) return 0;
  let best = Infinity;
  for (let r = 1; (r - 1) ** 2 < best; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let c = -r; c <= r; c++) {
    if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) !== r || full(i + a, j + b, k + c)) continue;
    const dx = Math.max(i + a - px, 0, px - i - a - 1), dy = Math.max(j + b - py, 0, py - j - b - 1), dz = Math.max(k + c - pz, 0, pz - k - c - 1);
    best = Math.min(best, dx * dx + dy * dy + dz * dz);
  }
  return Math.sqrt(best);
}

/**
 * Prepara a medição das armas de um personagem. `pose()` devolve a profundidade (metros; 0 = fora) de cada par com
 * `weapon: true` das regras na pose atual, com as matrizes em dia.
 * @param {{ group: THREE.Object3D }} character
 * @param {Pick<import('./validation.js').CollisionRules, 'groups' | 'pairs'>} rules
 * @returns {{ labels: string[], pose: () => Record<string, number> }}
 */
export function weaponDepthMeter(character, rules) {
  const root = character.group, all = [...meshesOf(root)].filter((m) => !(/** @type {any} */ (m).isSkinnedMesh));
  const meshes = (name) => { const g = rules.groups.get(name); return g ? all.filter((m) => { const p = pathOf(m, root); return g(m, p, p.split('/')); }) : []; };
  const pairs = rules.pairs.filter((x) => x.weapon).map((x) => ({ label: x.label, ground: x.b === 'chao' && !rules.groups.has('chao'), weapons: meshes(x.a), body: meshes(x.b) }))
    .filter((x) => x.weapons.length && (x.ground || x.body.length));
  const inv = new THREE.Matrix4(), M = new THREE.Matrix4(), box = new THREE.Box3();
  return {
    labels: pairs.map((x) => x.label),
    pose() {
      const out = {};
      for (const { label, ground, weapons, body } of pairs) {
        let best = 0;
        for (const w of weapons) {
          if (!shown(w, root)) continue;
          const p = surfaceSamples(w);
          if (ground) {
            const e = w.matrixWorld.elements;
            for (let i = 0; i < p.length; i += 3) best = Math.max(best, -(e[1] * p[i] + e[5] * p[i + 1] + e[9] * p[i + 2] + e[13]));
            continue;
          }
          if (!w.geometry.boundingBox) w.geometry.computeBoundingBox();
          for (const b of body) {
            const s = voxelSolid(b.geometry), e = M.multiplyMatrices(inv.copy(b.matrixWorld).invert(), w.matrixWorld).elements;
            box.copy(w.geometry.boundingBox).applyMatrix4(M);
            if (box.min.x >= s.max[0] * S || box.max.x <= s.min[0] * S || box.min.y >= s.max[1] * S || box.max.y <= s.min[1] * S || box.min.z >= s.max[2] * S || box.max.z <= s.min[2] * S) continue;
            for (let i = 0; i < p.length; i += 3) {
              const x = (e[0] * p[i] + e[4] * p[i + 1] + e[8] * p[i + 2] + e[12]) / S, y = (e[1] * p[i] + e[5] * p[i + 1] + e[9] * p[i + 2] + e[13]) / S, z = (e[2] * p[i] + e[6] * p[i + 1] + e[10] * p[i + 2] + e[14]) / S;
              if (x <= s.min[0] || x >= s.max[0] || y <= s.min[1] || y >= s.max[1] || z <= s.min[2] || z >= s.max[2]) continue;
              best = Math.max(best, depthIn(s, x, y, z) * S);
            }
          }
        }
        out[label] = best;
      }
      return out;
    },
  };
}
const shown = (o, root) => { for (let x = o; x && x !== root; x = x.parent) if (!x.visible) return false; return true; };

/**
 * Aplica a margem às profundidades de um clipe (uma por quadro, em metros).
 * @param {number[]} depths
 * @param {{ times: number[], loop: boolean }} options instante de cada quadro; num laço, o último emenda com o primeiro
 * @returns {WeaponDepth}
 */
export function judgeWeapon(depths, { times, loop }) {
  const n = loop && depths.length > 1 ? depths.length - 1 : depths.length, on = (f) => depths[f] > WEAPON_MARGIN.contact;
  let depth = 0, frame = 0, longest = 0, from = 0;
  for (let f = 0; f < depths.length; f++) if (depths[f] > depth) { depth = depths[f]; frame = f; }
  const step = depths.length > 1 ? times[depths.length - 1] / (depths.length - 1) : 0;
  for (let f = 0; f < n; f++) {
    if (!on(f)) continue;
    let k = 1; while (k < n && (loop || f + k < n) && on((f + k) % n)) k++;
    if (k > longest) { longest = k; from = f; }
  }
  const deep = depth > WEAPON_MARGIN.depth * 1.001, held = !loop && n > 0 && on(n - 1), time = longest * step;
  const lasting = held || time > WEAPON_MARGIN.time + step / 2 + 1e-9;
  return { depth: Math.round(depth * 1e4) / 1e4, frame, time: times[frame] || 0, longest: Math.round(time * 1e4) / 1e4, from, deep, lasting, ok: !deep && !lasting };
}
