// validation.js — medição de colisão e de contato com o chão durante uma animação, para qualquer esqueleto.
//
// Como a distância é medida: cada malha é amostrada em pontos sobre a superfície (a cada meio voxel),
// transformada para o mundo a cada quadro, e a menor distância ponto-a-ponto entre dois grupos é
// obtida com uma grade espacial. A precisão é de ~meio voxel (1,25 cm).
//
// Os GRUPOS (conjuntos de malhas, escolhidos por um predicado sobre o caminho de ossos) e os PARES de grupos medidos
// vêm de um conjunto de regras (`collisionRules()`), que cada criador monta para o seu esqueleto:
//
//   const regras = collisionRules();
//   regras.registerGroup('cabeca', boneGroup('Cabeca'));
//   regras.registerGroup('arma', boneGroup('Encaixe_boca'));
//   regras.registerPair('arma', 'cabeca');
//   const r = validateAnimation(cachorro, cachorro.clips.Attack, { rules: regras });

import * as THREE from 'three';
import { S } from './common.js';
import { weaponDepthMeter, judgeWeapon } from './weaponDepth.js';

const VOXEL = S;
const SAMPLE_STEP = VOXEL / 2;
const CELL = 0.05;

// ---------- grupos e pares ----------
/**
 * Predicado de grupo: recebe a malha, o caminho dela a partir da raiz ('Quadril/Tronco/Cabeca/Rosto') e os
 * segmentos desse caminho.
 * @typedef {(mesh: THREE.Mesh, path: string, segments: string[]) => boolean} GroupPredicate
 */

/**
 * @typedef {object} CollisionRules
 * @property {Map<string, GroupPredicate>} groups nome → predicado
 * @property {{ a: string, b: string, label: string, weapon?: boolean }[]} pairs pares medidos
 * @property {(name: string, predicate: GroupPredicate) => void} registerGroup define (ou troca) um grupo
 * @property {(a: string, b: string, label?: string, options?: { weapon?: boolean }) => void} registerPair define um par (rótulo
 *   padrão `a×b`). Com `weapon: true`, `a` é uma arma e vale a margem das armas: até 1 voxel dentro de `b`, em quadros
 *   isolados (`b` pode ser 'chao', o chão)
 */

/**
 * Cria um conjunto de regras de colisão (grupos e pares), vazio.
 * @returns {CollisionRules}
 */
export function collisionRules() {
  /** @type {Map<string, GroupPredicate>} */
  const groups = new Map();
  /** @type {{ a: string, b: string, label: string, weapon?: boolean }[]} */
  const pairs = [];
  return {
    groups, pairs,
    registerGroup(name, predicate) { groups.set(name, predicate); },
    registerPair(a, b, label = `${a}×${b}`, { weapon = false } = {}) {
      if (!pairs.some((p) => p.a === a && p.b === b)) pairs.push(weapon ? { a, b, label, weapon } : { a, b, label });
    },
  };
}

/**
 * Predicado de grupo: as malhas que estão abaixo de algum destes ossos (ou nós) no caminho.
 * @param {...string} names
 * @returns {GroupPredicate}
 */
export function boneGroup(...names) {
  return (m, c, segs) => names.some((n) => segs.includes(n));
}

/**
 * Predicado de grupo: só as malhas presas diretamente a algum destes ossos (as dos ossos filhos ficam de fora).
 * @param {...string} names
 * @returns {GroupPredicate}
 */
export function onlyBones(...names) {
  return (m, c, segs) => segs.length > 1 && names.includes(segs[segs.length - 2]);
}

// ---------- utilidades de grafo ----------
/**
 * Todas as malhas sob `root` (inclusive).
 * @param {THREE.Object3D} root
 * @returns {Generator<THREE.Mesh>}
 */
export function* meshesOf(root) {
  const stack = [root];
  while (stack.length) { const o = stack.pop(); if (o.isMesh) yield o; for (const f of o.children) stack.push(f); }
}
/**
 * Caminho de um nó a partir da raiz, com '/' ('Quadril/Tronco/Cabeca'); nós sem nome viram 'malha' ou 'no'.
 * @param {THREE.Object3D} node
 * @param {THREE.Object3D} root
 * @returns {string}
 */
export function pathOf(node, root) {
  const p = [];
  for (let o = node; o && o !== root; o = o.parent) p.unshift(o.name || (o.isMesh ? 'malha' : 'no'));
  return p.join('/');
}
const round4 = (v) => Math.round(v * 10000) / 10000;

// ---------- amostragem de superfície ----------
function sampleGeometry(geo) {
  const pos = geo.getAttribute('position').array, idx = geo.index ? geo.index.array : null, out = [];
  const count = idx ? idx.length : pos.length / 3;
  const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
  for (let t = 0; t < count; t += 3) {
    const i0 = idx ? idx[t] : t, i1 = idx ? idx[t + 1] : t + 1, i2 = idx ? idx[t + 2] : t + 2;
    for (let k = 0; k < 3; k++) { a[k] = pos[i0 * 3 + k]; b[k] = pos[i1 * 3 + k]; c[k] = pos[i2 * 3 + k]; }
    const e = Math.max(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]));
    const n = Math.max(1, Math.ceil(e / SAMPLE_STEP));
    for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) {
      const u = i / n, v = j / n, w = 1 - u - v;
      out.push(a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v, a[2] * w + b[2] * u + c[2] * v);
    }
  }
  return Float32Array.from(out);
}

/**
 * Pontos amostrados na superfície da malha (a cada meio voxel), locais à malha. Guardados na própria malha
 * (`mesh._amostras`), calculados uma vez.
 * @param {THREE.Mesh} mesh
 * @returns {Float32Array}
 */
export function surfaceSamples(mesh) {
  const m = /** @type {any} */ (mesh);
  if (!m._amostras) m._amostras = sampleGeometry(mesh.geometry);
  return m._amostras;
}

function prepareGroups(root, usedNames, GROUPS) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  for (const name of usedNames) groups.set(name, []);
  for (const m of meshesOf(root)) {
    const path = pathOf(m, root), segs = path.split('/');
    for (const name of usedNames) if (GROUPS.get(name)(m, path, segs)) {
      surfaceSamples(m);
      groups.get(name).push(m);
    }
  }
  return groups;
}

/**
 * Pontos de superfície das malhas (surfaceSamples) em coordenadas de mundo, na pose atual (matrixWorld).
 * @param {THREE.Mesh[]} meshes
 * @returns {Float32Array}
 */
export function worldPoints(meshes) {
  let n = 0; for (const m of meshes) n += surfaceSamples(m).length;
  const out = new Float32Array(n); let o = 0;
  for (const m of meshes) {
    const e = m.matrixWorld.elements, s = /** @type {any} */ (m)._amostras;
    for (let i = 0; i < s.length; i += 3, o += 3) {
      const x = s[i], y = s[i + 1], z = s[i + 2];
      out[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
      out[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      out[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
  }
  return out;
}

function buildGrid(p) {
  const g = new Map(), min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) {
    const cx = Math.floor(p[i] / CELL), cy = Math.floor(p[i + 1] / CELL), cz = Math.floor(p[i + 2] / CELL);
    const k = (cx * 4096 + cy) * 4096 + cz;
    let l = g.get(k); if (!l) g.set(k, l = []); l.push(i);
    for (let d = 0; d < 3; d++) { if (p[i + d] < min[d]) min[d] = p[i + d]; if (p[i + d] > max[d]) max[d] = p[i + d]; }
  }
  return { g, p, min, max };
}

// menor distância entre os pontos A e a grade de B, limitada a `reach`
function nearest(A, GB, reach) {
  let best = reach, pair = null;
  const { g, p: B, min, max } = GB;
  for (let i = 0; i < A.length; i += 3) {
    const x = A[i], y = A[i + 1], z = A[i + 2];
    const dx = Math.max(min[0] - x, 0, x - max[0]), dy = Math.max(min[1] - y, 0, y - max[1]), dz = Math.max(min[2] - z, 0, z - max[2]);
    if (Math.hypot(dx, dy, dz) >= best) continue;
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), cz = Math.floor(z / CELL);
    for (let r = 0; r * CELL <= best; r++) {
      for (let ax = -r; ax <= r; ax++) for (let ay = -r; ay <= r; ay++) for (let az = -r; az <= r; az++) {
        if (Math.max(Math.abs(ax), Math.abs(ay), Math.abs(az)) !== r) continue;
        const l = g.get(((cx + ax) * 4096 + cy + ay) * 4096 + cz + az);
        if (!l) continue;
        for (const j of l) {
          const d = Math.hypot(B[j] - x, B[j + 1] - y, B[j + 2] - z);
          if (d < best) { best = d; pair = [i, j]; }
        }
      }
    }
  }
  return { distancia: best, ponto: pair ? { a: [A[pair[0]], A[pair[0] + 1], A[pair[0] + 2]].map(round4), b: [B[pair[1]], B[pair[1] + 1], B[pair[1] + 2]].map(round4) } : null };
}

/**
 * @typedef {object} Measurer
 * @property {string[]} labels rótulos dos pares que puderam ser medidos (os dois grupos têm malhas)
 * @property {(cotas?: Record<string, number>, reach?: number) => Record<string, { distancia: number, ponto: { a: number[], b: number[] } | null }>} pose
 *   mede todos os pares ativos na pose atual, em metros, limitados a `reach` ou à cota do rótulo
 */

/**
 * Prepara a medição de um personagem com um conjunto de regras: devolve `pose(cotas, reach)`, que mede todos os pares
 * ativos na pose atual (`{ rótulo: { distancia, ponto } }`, em metros, limitados a `reach` ou à cota do rótulo).
 * @param {{ group: THREE.Object3D }} character
 * @param {Pick<CollisionRules, 'groups' | 'pairs'>} rules
 * @returns {Measurer}
 */
export function createMeasurer(character, rules) {
  const GROUPS = rules.groups;
  const pairs = rules.pairs.filter((x) => !x.weapon && GROUPS.has(x.a) && GROUPS.has(x.b));   // as armas: weaponDepth.js
  const used = [...new Set(pairs.flatMap((x) => [x.a, x.b]))];
  const groups = prepareGroups(character.group, used, GROUPS);
  const active = pairs.filter((x) => groups.get(x.a).length && groups.get(x.b).length);
  return {
    labels: active.map((x) => x.label),
    pose(cotas = {}, reach = 0.4) {
      character.group.updateMatrixWorld(true);
      const pts = new Map(), grids = new Map(), r = {};
      const P = (n) => pts.get(n) || (pts.set(n, worldPoints(groups.get(n))), pts.get(n));
      const G = (n) => grids.get(n) || (grids.set(n, buildGrid(P(n))), grids.get(n));
      for (const x of active) r[x.label] = nearest(P(x.a), G(x.b), cotas[x.label] ?? reach);
      return r;
    },
  };
}

/**
 * Ponto mais baixo (y de mundo, em metros) de todas as malhas do personagem, na pose atual.
 * @param {{ group: THREE.Object3D }} character
 */
export function lowestPoint(character) {
  character.group.updateMatrixWorld(true);
  let ymin = Infinity;
  for (const m of meshesOf(character.group)) {
    const pos = m.geometry.getAttribute('position').array, e = m.matrixWorld.elements;
    for (let i = 0; i < pos.length; i += 3) {
      const y = e[1] * pos[i] + e[5] * pos[i + 1] + e[9] * pos[i + 2] + e[13];
      if (y < ymin) ymin = y;
    }
  }
  return ymin;
}

/** Há NaN/Infinity em alguma posição ou rotação do personagem? */
export function hasNaN(group) {
  let bad = false;
  group.traverse((o) => { for (const v of [...o.position.toArray(), ...o.quaternion.toArray()]) if (!Number.isFinite(v)) bad = true; });
  return bad;
}

/**
 * Toca o clipe nos instantes `times` (segundos) e chama `onFrame(índice, tempo)` com a pose aplicada.
 * Ao final, o personagem volta exatamente à pose em que estava.
 * @param {{ group: THREE.Object3D }} character
 * @param {THREE.AnimationClip} clip
 * @param {number[]} times
 * @param {(frame: number, time: number) => void} onFrame
 */
export function sweepClip(character, clip, times, onFrame) {
  const saved = [];
  character.group.traverse((o) => saved.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]));
  const mixer = new THREE.AnimationMixer(character.group);
  mixer.clipAction(clip).play();
  try {
    times.forEach((t, f) => { mixer.setTime(t); onFrame(f, t); });
  } finally {
    mixer.stopAllAction(); mixer.uncacheRoot(character.group);
    for (const [o, p, q, s] of saved) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); }
    character.group.updateMatrixWorld(true);
  }
}

/**
 * Medida extra feita a cada quadro (ex.: perna × saia no humanoide). Acusa um problema de tipo `name` quando o
 * valor passa de `tolerance`; o resultado ganha o campo `name` com o maior valor e o quadro.
 * @typedef {object} ValidationMeter
 * @property {string} name nome do campo no resultado e `kind` dos problemas (ex.: 'skirt')
 * @property {string} [pair] rótulo posto nos problemas (ex.: 'perna×saia')
 * @property {string} [valueKey] nome do valor no campo do resultado (padrão 'value'; a saia usa 'protrusion')
 * @property {(character: { group: THREE.Object3D }) => ({ pose: () => number } | null)} create prepara o medidor
 *   (null = não se aplica a este personagem: o campo do resultado fica null)
 * @property {number} tolerance quanto (m) o valor pode chegar antes de acusar
 */

/**
 * @typedef {object} ValidationProblem
 * @property {string} kind `weapon`: arma fora da margem (mais de 1 voxel dentro da parte, ou em contato por mais de 0,1 s); `ground`: corpo abaixo do chão; `parts`: duas partes do corpo (ou a arma) que estavam afastadas no repouso agora se tocam; `nan`: transformação inválida; ou o `name` de um medidor extra (ex.: `skirt`).
 * @property {number} frame Índice do quadro (tempo = frame × step, exceto o último, que é a duração do clipe).
 * @property {number} time Segundos.
 * @property {number} value Metros (altura do ponto mais baixo, distância entre as partes, ou o valor do medidor); 0 para `nan`.
 * @property {string} [pair] Rótulo do par de partes (ex.: `bracoD×cabeca`, `arma×tronco`) ou do medidor.
 */

/**
 * @typedef {object} ValidationResult
 * @property {string} clip Nome do clipe.
 * @property {number} duration Segundos.
 * @property {number} step Passo usado, em segundos.
 * @property {number} frames Quadros medidos.
 * @property {number} minGroundDistance Menor altura (m) do ponto mais baixo do corpo (inclui armas e acessórios) em relação ao chão (y = 0) em todo o clipe; negativo = atravessa o chão.
 * @property {number} minGroundFrame Quadro em que isso ocorre.
 * @property {number} finalGroundDistance Altura (m) do ponto mais baixo no último quadro (0 = apoiado no chão).
 * @property {{ distance: number, pair: string, frame: number, time: number } | null} minPartDistance A menor distância (m) entre dois grupos em todo o clipe, com o par e o quadro; `null` se nenhum par pôde ser medido.
 * @property {Record<string, { distance: number, frame: number, time: number }>} pairs Menor distância (m) de cada par, limitada a `reach`.
 * @property {Record<string, import('./weaponDepth.js').WeaponDepth>} [weapons] só com pares de arma nas regras: o pior de cada par
 * @property {ValidationProblem[]} problems Quadros problemáticos, em ordem de quadro.
 * @property {boolean} ok `problems` está vazio.
 */

/**
 * @typedef {object} ValidationOptions
 * @property {Pick<CollisionRules, 'groups' | 'pairs'>} [rules] grupos e pares medidos (padrão: nenhum par; só chão e NaN)
 * @property {ValidationMeter[]} [meters] medidas extras a cada quadro
 * @property {number} [step=1/60] passo da amostragem, em segundos
 * @property {number} [groundTolerance=0.025] quanto (m) o corpo pode afundar no chão antes de acusar (padrão: 1 voxel)
 * @property {number} [partLimit=0.0025] distância (m) até a qual dois grupos contam como "se tocando" (padrão: 1/10 de voxel). Só acusa
 *   pares que estavam afastados (mais de meio voxel) no repouso: partes ligadas encostam sempre e não são problema
 * @property {number} [reach=0.4] distâncias acima disso são registradas como o próprio alcance (m)
 */

/**
 * Valida um clipe num personagem: toca o clipe quadro a quadro e mede a distância ao chão e entre os grupos.
 * Não altera o personagem (a pose original é restaurada). Precisão da distância: ~meio voxel (1,25 cm).
 * Um clipe que mexe em ossos que o personagem não tem apenas não os move.
 *
 * @param {{ group: THREE.Object3D }} character personagem (com `group`)
 * @param {THREE.AnimationClip} clip
 * @param {ValidationOptions} [options]
 * @returns {ValidationResult & Record<string, any>} com um campo a mais por medidor (`{ [valueKey], frame, time } | null`)
 */
export function validateAnimation(character, clip, { rules = EMPTY_RULES, meters = [], step = 1 / 60, groundTolerance = VOXEL, partLimit = VOXEL / 10, reach = 0.4 } = {}) {
  if (!(step > 0)) throw new RangeError('validateAnimation: step deve ser maior que 0');
  const duration = clip.duration;
  const times = [];
  for (let i = 0; i * step < duration - 1e-9; i++) times.push(i * step);
  times.push(duration);
  const measurer = createMeasurer(character, rules);
  const armed = rules.pairs.some((x) => x.weapon) ? weaponDepthMeter(character, rules) : null, depths = {};
  const extra = meters.map((d) => ({ d, meter: d.create(character), key: d.valueKey || 'value', best: null }));
  const pairs = {}, problems = [];
  const rest = measurer.pose({}, reach);          // pares já encostados no repouso (juntas) não são problema
  let minGround = Infinity, minGroundFrame = 0, finalGround = 0;
  sweepClip(character, clip, times, (f, t) => {
    if (hasNaN(character.group)) { problems.push({ kind: 'nan', frame: f, time: t, value: 0 }); return; }
    const y = lowestPoint(character);
    if (y < minGround) { minGround = y; minGroundFrame = f; }
    finalGround = y;
    if (y < -groundTolerance) problems.push({ kind: 'ground', frame: f, time: t, value: round4(y) });
    const cotas = {};
    for (const [rot, v] of Object.entries(pairs)) cotas[rot] = Math.max(partLimit, v.distance);
    const m = measurer.pose(cotas, reach);
    for (const [rot, v] of Object.entries(m)) {
      if (!pairs[rot] || (v.ponto && v.distancia < pairs[rot].distance)) pairs[rot] = { distance: round4(v.distancia), frame: f, time: round4(t) };
      if (v.ponto && v.distancia <= partLimit && rest[rot].distancia > VOXEL / 2) problems.push({ kind: 'parts', frame: f, time: t, value: round4(v.distancia), pair: rot });
    }
    if (armed) for (const [label, d] of Object.entries(armed.pose())) (depths[label] ||= []).push(d);
    for (const x of extra) {
      if (!x.meter) continue;
      const v = x.meter.pose();
      if (!x.best || v > x.best[x.key]) x.best = { [x.key]: round4(v), frame: f, time: round4(t) };
      if (v > x.d.tolerance) problems.push({ kind: x.d.name, frame: f, time: t, value: round4(v), pair: x.d.pair });
    }
  });
  if (armed) for (const [pair, list] of Object.entries(depths)) {
    const w = depths[pair] = judgeWeapon(list, { times, loop: !clip.userData || clip.userData.loop !== false });
    if (!w.ok) problems.push({ kind: 'weapon', frame: w.deep ? w.frame : w.from, time: times[w.deep ? w.frame : w.from], value: w.depth, pair });
  }
  let minPart = null;
  for (const [pair, v] of Object.entries(pairs)) if (!minPart || v.distance < minPart.distance) minPart = { distance: v.distance, pair, frame: v.frame, time: v.time };
  problems.sort((a, b) => a.frame - b.frame);
  const out = {
    clip: clip.name, duration, step, frames: times.length,
    minGroundDistance: round4(minGround), minGroundFrame, finalGroundDistance: round4(finalGround),
    minPartDistance: minPart, pairs,
  };
  if (armed) /** @type {any} */ (out).weapons = depths;
  for (const x of extra) out[x.d.name] = x.best;
  return Object.assign(out, { problems, ok: problems.length === 0 });
}
const EMPTY_RULES = { groups: new Map(), pairs: [] };

// ---------- faces coplanares ----------
/**
 * Procura faces coplanares de mesma orientação que se sobrepõem entre malhas diferentes (brigam no z-buffer e piscam),
 * na pose atual. Só malhas de voxels (quatro vértices por face) são conferidas; as escondidas ficam de fora.
 * @param {{ group: THREE.Object3D }} character
 * @returns {{ a: string, b: string, normal: number[], point: number[], count: number }[]} por par de malhas: caminhos,
 *   normal e um vértice da primeira sobreposição (metros) e quantas há; vazio = nenhuma
 */
export function findCoplanarFaces(character) {
  const EPS = 1e-4;   // 0,1 mm
  character.group.updateMatrixWorld(true);
  /** @type {Map<string, { mesh: THREE.Mesh, path: string, d: number, n: THREE.Vector3, p: THREE.Vector3[], q: number[][] }[]>} */
  const planes = new Map();
  const nm = new THREE.Matrix3(), u = new THREE.Vector3(), w = new THREE.Vector3();
  for (const mesh of meshesOf(character.group)) {
    const pos = mesh.geometry.getAttribute('position'), nor = mesh.geometry.getAttribute('normal');
    if (!mesh.visible || /** @type {any} */ (mesh).isSkinnedMesh || !pos || !nor || !mesh.geometry.index || mesh.geometry.index.count !== pos.count * 1.5) continue;
    const path = pathOf(mesh, character.group);
    nm.getNormalMatrix(mesh.matrixWorld);
    for (let i = 0; i < pos.count; i += 4) {
      const n = new THREE.Vector3().fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      const p = [0, 1, 2, 3].map((k) => new THREE.Vector3().fromBufferAttribute(pos, i + k).applyMatrix4(mesh.matrixWorld));
      u.set(Math.abs(n.x) < 0.9 ? 1 : 0, Math.abs(n.x) < 0.9 ? 0 : 1, 0).cross(n).normalize(); w.crossVectors(n, u);
      const face = { mesh, path, d: n.dot(p[0]), n, p, q: p.map((v) => [v.dot(u), v.dot(w)]) };
      const cell = Math.round(face.d / (4 * EPS)), dir = n.toArray().map((v) => Math.round(v * 1000) + 0).join();
      const k = dir + '|' + cell;
      if (!planes.has(k)) planes.set(k, []);
      planes.get(k).push(face);
    }
  }
  /** Os dois quadriláteros convexos se sobrepõem por mais que EPS? (eixos separadores) */
  const overlap = (A, B) => {
    for (const P of [A, B]) for (let i = 0; i < 4; i++) {
      const [x0, y0] = P[i], [x1, y1] = P[(i + 1) % 4], l = Math.hypot(x1 - x0, y1 - y0), ax = (y1 - y0) / l, ay = (x0 - x1) / l;
      const a = A.map((v) => v[0] * ax + v[1] * ay), b = B.map((v) => v[0] * ax + v[1] * ay);
      if (Math.min(Math.max(...a), Math.max(...b)) - Math.max(Math.min(...a), Math.min(...b)) < EPS) return false;
    }
    return true;
  };
  const found = new Map();
  for (const [k, list] of planes) {
    const [dir, cell] = k.split('|'), next = planes.get(dir + '|' + (Number(cell) + 1)) || [];   // o plano pode cair na divisa
    list.forEach((f, i) => {
      for (const g of [...list.slice(i + 1), ...next]) {
        if (f.mesh === g.mesh || Math.abs(f.d - g.d) > EPS || !overlap(f.q, g.q)) continue;
        const [a, b] = [f.path, g.path].sort(), key = a + '|' + b;
        const e = found.get(key);
        if (e) e.count++; else found.set(key, { a, b, normal: f.n.toArray().map(round4), point: f.p[0].toArray().map(round4), count: 1 });
      }
    });
  }
  return [...found.values()];
}

// ---------- medição de vários clipes ----------
/**
 * Mede todos os pares a 60 quadros/s em cada clipe do personagem (ou só em `clips`).
 * Devolve `{ repouso: { par: min }, clipes: { clipe: { par: { min, quadro, tempo, ponto } } } }` (metros).
 * @param {{ group: THREE.Object3D, clips: Record<string, THREE.AnimationClip> }} p
 * @param {{ rules?: Pick<CollisionRules, 'groups' | 'pairs'>, clips?: string[], reach?: number, fps?: number }} [options]
 */
export function measureClips(p, { rules = EMPTY_RULES, clips, reach = 0.4, fps = 60 } = {}) {
  const measurer = createMeasurer(p, rules);
  const out = { repouso: {}, clipes: {} };
  const rest = measurer.pose({}, reach);
  for (const k of Object.keys(rest)) out.repouso[k] = round4(rest[k].distancia);
  for (const name of clips || Object.keys(p.clips)) {
    const clip = p.clips[name];
    if (!clip) continue;
    const n = Math.floor(clip.duration * fps), res = {};
    const times = Array.from({ length: n + 1 }, (_, f) => Math.min(f / fps, clip.duration - 1e-6));
    sweepClip(p, clip, times, (f, t) => {
      // a cota é o menor valor já visto: só interessa uma pose que o melhore (poda bem mais rápida)
      const cotas = {}; for (const [rot, v] of Object.entries(res)) cotas[rot] = v.min;
      const m = measurer.pose(cotas, reach);
      for (const [rot, v] of Object.entries(m)) if (!res[rot] ? true : (v.ponto && v.distancia < res[rot].min)) res[rot] = { min: round4(v.distancia), quadro: f, tempo: round4(t), ponto: v.ponto };
    });
    out.clipes[name] = res;
  }
  return out;
}
