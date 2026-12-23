// lod.js — níveis de detalhe por personagem (ou criatura), trocados pela distância à câmera.
//
//   import { buildCharacterLOD } from 'guigo-voxel-rig';
//   const p = buildCharacterLOD((o) => criarCriatura(cfg, o), { distances: [12, 35] });   // 3 níveis: completo, ½, ¼
//   cena.add(p.group);
//   const mixer = new THREE.AnimationMixer(p.group);              // a animação vale para todos os níveis
//   p.lod.update(camera);                                           // devolve o nível atual (0, 1, 2… ou -1 = escondido)
//
// A função de montagem recebe `{ bake, cache, sources }` e devolve o personagem (com `group`, `cache` e, se aceitar
// troca de peças, `updateConfig(values, { all, sources })`). Cada geometria criada deve ir para `sources` com a sua
// fonte: `{ kind: 'voxels', voxels, key }` é entendida aqui; outros tipos passam por `options.voxelize`.
//
// Nível 0 = o personagem completo (as malhas de sempre, uma por parte).
// Níveis 1, 2… = uma única malha por personagem (SkinnedMesh), com cada parte reduzida por Voxels.reduce(f)
// (f = 2, 4…) e presa ao MESMO osso: os ossos são os do nível 0, então o AnimationMixer continua igual e a troca de
// nível não interrompe a animação. Uma chamada de desenho por personagem, em vez de uma por parte.
// Malhas sem fonte de voxels (armas, corda e flecha do arco) continuam como estão em todos os níveis.

import * as THREE from 'three';
import { Voxels, materials } from 'guigo-voxel-engine';
import { S } from './common.js';
import { sharedCharacterCache } from './cache.js';

/**
 * @typedef {object} LODOptions
 * @property {number[]} [distances] distância (m) em que cada nível reduzido começa; o tamanho define quantos
 *   níveis há além do completo (padrão [12, 35] → 3 níveis)
 * @property {number[]} [factors] fator de Voxels.reduce de cada nível reduzido (padrão [2, 4])
 * @property {number} [hysteresis] margem relativa da troca (padrão 0,1: entra no nível 1 a 13,2 m e volta ao 0 a 10,8 m)
 * @property {number} [hideBeyond] esconde o personagem além desta distância (padrão Infinity = nunca)
 * @property {boolean[]} [shadows] se cada nível projeta sombra (padrão [true, true, false])
 * @property {boolean | import('./cache.js').CharacterCache} [cache] padrão true (o cache compartilhado do módulo); false desliga
 * @property {number} [bake]
 * @property {number} [level] nível inicial (padrão 0)
 */

/**
 * @typedef {object} CharacterLOD
 * @property {number} level nível atual (0 = completo; -1 = escondido por hideBeyond)
 * @property {number} count quantos níveis existem (completo incluído)
 * @property {number[]} distances
 * @property {number[]} triangles triângulos de cada nível (armas incluídas)
 * @property {number[]} drawCalls malhas desenhadas em cada nível (sem sombra)
 * @property {(target: THREE.Object3D | THREE.Vector3) => number} update escolhe o nível pela distância da câmera
 *   (ou de um ponto) até o personagem, com histerese; devolve o nível
 * @property {(level: number) => void} setLevel força um nível (-1 esconde); update() volta a decidir depois
 * @property {(distance: number) => number} levelFor nível que update() escolheria para esta distância (sem trocar)
 */

/**
 * Converte uma fonte que o rig não conhece em voxels do osso (acrescenta a `B`, nas coordenadas do osso).
 * @typedef {(source: import('./cache.js').GeometrySource, B: Voxels) => void} SourceVoxelizer
 */

/**
 * @typedef {object} BuildLODOptions
 * @property {SourceVoxelizer} [voxelize] converte fontes de tipos que não são 'voxels'
 */

/**
 * @typedef {object} LODCharacterBase
 * @property {THREE.Object3D} group
 * @property {import('./cache.js').CharacterCache | null} [cache]
 * @property {(values: object, options?: object) => { meshes: string[] }} [updateConfig]
 */

const LOD_DEFAULTS = { distances: [12, 35], factors: [2, 4], hysteresis: 0.1, hideBeyond: Infinity, shadows: [true, true, false] };

/**
 * Cria um personagem com níveis de detalhe a partir de uma função de montagem.
 * Se o personagem tem `updateConfig` (troca de peças), ela é estendida: refaz todas as partes (o reduzido de cada osso
 * precisa dos voxels de todas; as malhas que não mudaram vêm do cache ou são reaproveitadas) e, se algo mudou, os
 * níveis reduzidos, no mesmo objeto `lod`.
 * @template {LODCharacterBase} P
 * @param {(options: { bake: number, cache: import('./cache.js').CharacterCache | null, sources: Map<THREE.BufferGeometry, import('./cache.js').GeometrySource> }) => P} build
 * @param {LODOptions & BuildLODOptions} [options]
 * @returns {P & { lod: CharacterLOD }}
 */
export function buildCharacterLOD(build, options = {}) {
  const o = { ...LOD_DEFAULTS, ...options };
  const cache = o.cache === undefined || o.cache === true ? sharedCharacterCache() : o.cache || null;
  /** @type {Map<THREE.BufferGeometry, import('./cache.js').GeometrySource>} */
  const sources = new Map();
  const p = build({ bake: o.bake || 0, cache, sources });
  const lod = buildLevels(p, sources, o);
  sources.clear();   // os voxels não ficam presos ao personagem
  const update = p.updateConfig;
  if (typeof update === 'function') {
    /** @type {any} */ (p).updateConfig = (values, options = {}) => {
      const src = new Map();
      const r = update(values, { ...options, all: true, sources: src });
      if (r.meshes.length) {
        const level = lod.level;
        for (const sm of p.group.children.filter((c) => /** @type {any} */ (c).isSkinnedMesh && /^LOD\d+$/.test(c.name))) {
          sm.removeFromParent();
          const k = /** @type {any} */ (sm).geometry.userData.cacheKey;
          if (cache && k) cache.geometries.release(k); else /** @type {any} */ (sm).geometry.dispose();
        }
        buildLevels(p, src, { ...o, level: level === -2 ? 0 : level }, lod);
      }
      src.clear();
      return r;
    };
  }
  return Object.assign(p, { lod });
}

// ======================================================================================
// montagem dos níveis
// ======================================================================================
/** Voxels de um osso (todas as partes dele juntas, nas coordenadas do osso). */
function boneVoxels(list, voxelize) {
  const B = new Voxels();
  for (const src of list) {
    if (src.kind === 'voxels') for (const [k, c] of src.voxels.cells) B.cells.set(k, c);   // mesma chave de célula; os Voxel só são lidos
    else if (voxelize) voxelize(src, B);
  }
  return B;
}

/** Matriz de repouso do osso no espaço da raiz do personagem. */
function restMatrix(bone, root) {
  const M = new THREE.Matrix4();
  for (let o = bone; o && o !== root; o = o.parent) { o.updateMatrix(); M.premultiply(o.matrix); }
  return M;
}

/**
 * Junta as partes reduzidas (uma por osso) numa geometria com skinIndex/skinWeight (peso 1 no osso da parte),
 * em espaço da raiz na pose de repouso. Grupos: 0 = iluminado, 1 = brilho (como no motor).
 */
function mergeSkinned(parts) {
  const P = [], N = [], C = [], SI = [], SW = [], lit = [], glow = [];
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const { geometry: g, matrix, index } of parts) {
    const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), col = g.getAttribute('color');
    if (!pos || !pos.count) continue;
    const base = P.length / 3;
    nm.getNormalMatrix(matrix);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(matrix); P.push(v.x, v.y, v.z);
      v.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z);
      C.push(col.getX(i), col.getY(i), col.getZ(i));
      SI.push(index, 0, 0, 0); SW.push(1, 0, 0, 0);
    }
    const idx = g.index.array;
    for (const gr of g.groups) {
      const out = gr.materialIndex === 1 ? glow : lit;
      for (let i = gr.start; i < gr.start + gr.count; i++) out.push(idx[i] + base);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  // 8 bits bastam (menos de 256 ossos; peso 0 ou 1): 8 bytes por vértice em vez de 24
  geo.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(SI, 4));
  geo.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(SW.map((w) => w * 255), 4, true));
  const all = lit.concat(glow);
  geo.setIndex(P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(all, 1) : new THREE.Uint16BufferAttribute(all, 1));
  geo.addGroup(0, lit.length, 0);
  if (glow.length) geo.addGroup(lit.length, glow.length, 1);
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  return geo;
}

/**
 * Reduz os voxels de um osso sem deixar sumir as partes finas (canelas, dedos, antenas): numa coluna de blocos que
 * ficaria vazia ao longo de um eixo, embora o modelo tenha voxels ali, entra o bloco mais ocupado.
 */
function reduced(B, f) {
  const R = B.reduce(f);
  /** @type {Map<string, number>} */ const count = new Map();   // voxels de cada bloco
  for (const { x, y, z } of B.cells.values()) {
    const k = Math.floor(x / f) + ',' + Math.floor(y / f) + ',' + Math.floor(z / f);
    count.set(k, (count.get(k) || 0) + 1);
  }
  const kept = [new Set(), new Set(), new Set()];   // camadas ocupadas em x, y e z
  const keep = (c) => c.forEach((v, axis) => kept[axis].add(v));
  for (const { x, y, z } of R.cells.values()) keep([x, y, z]);
  /** @type {Voxels | undefined} */ let loose;
  for (let axis = 0; axis < 3; axis++) {
    /** @type {Map<number, { c: number[], n: number }[]>} */ const missing = new Map();
    for (const [k, n] of count) {
      const c = k.split(',').map(Number);
      if (kept[axis].has(c[axis])) continue;
      if (!missing.has(c[axis])) missing.set(c[axis], []);
      missing.get(c[axis]).push({ c, n });
    }
    for (const blocks of missing.values()) {
      const most = Math.max(...blocks.map((b) => b.n));
      loose ||= B.reduce(f, 1e-9);
      for (const { c, n } of blocks) if (n === most) { const v = loose.get(c[0], c[1], c[2]); R.set(c[0], c[1], c[2], v.color, v.glow); keep(c); }
    }
  }
  return R;
}

/**
 * @param {LODCharacterBase} p
 * @param {Map<THREE.BufferGeometry, import('./cache.js').GeometrySource>} sources
 * @param {typeof LOD_DEFAULTS & LODOptions & BuildLODOptions} o
 * @param {object} [target] objeto que recebe o LOD (a troca de peças refaz os níveis no mesmo objeto)
 * @returns {CharacterLOD}
 */
function buildLevels(p, sources, o, target = {}) {
  const root = p.group, cache = p.cache;
  if (o.factors.length < o.distances.length) throw new Error('createCharacterLOD: um fator (factors) por distância');
  // partes com fonte (nível 0) agrupadas por osso; o resto (armas) fica em todos os níveis
  /** @type {THREE.Mesh[]} */ const full = [];
  /** @type {THREE.Mesh[]} */ const extras = [];
  /** @type {Map<THREE.Object3D, import('./cache.js').GeometrySource[]>} */
  const byBone = new Map();
  root.traverse((m) => {
    if (!/** @type {any} */ (m).isMesh) return;
    const mesh = /** @type {THREE.Mesh} */ (m);
    const src = sources.get(/** @type {THREE.BufferGeometry} */ (mesh.geometry));
    if (!src || mesh.position.lengthSq() || mesh.quaternion.w !== 1) { extras.push(mesh); return; }   // parte sempre na origem do osso
    full.push(mesh);
    if (!byBone.has(mesh.parent)) byBone.set(mesh.parent, []);
    byBone.get(mesh.parent).push(src);
  });
  const bones = [...byBone.keys()];
  const voxelsOf = bones.map((b) => boneVoxels(byBone.get(b), o.voxelize));
  const rest = bones.map((b) => restMatrix(b, root));
  const skeleton = new THREE.Skeleton(/** @type {THREE.Bone[]} */ (/** @type {any} */ (bones)), rest.map((M) => M.clone().invert()));
  const tris = (g) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
  const extraTris = extras.reduce((s, m) => s + tris(m.geometry), 0);

  /** @type {THREE.SkinnedMesh[]} */ const levels = [];
  o.distances.forEach((_, i) => {
    const f = o.factors[i], size = S * f;
    const build = () => mergeSkinned(voxelsOf.map((B, index) => {
      const R = reduced(B, f);
      return { geometry: R.geometry({ size, origin: 'none' }), matrix: rest[index], index };
    }));
    let g;
    if (cache) {   // personagens idênticos dividem também os níveis reduzidos
      // chave = ossos (repouso) + chaves de conteúdo das partes de cada osso (já calculadas pelo cache)
      const parts = bones.map((b, k) => k + '@' + rest[k].elements.join(',') + '=' + byBone.get(b).map((src) => src.key).join('+')).join(';');
      const key = 'lod' + f + ':' + parts.length + ':' + hashText(parts);
      g = cache.geometries.get(key, build);
      g.userData.cacheKey = key;
    } else g = build();
    g.userData.size = size;
    const sm = new THREE.SkinnedMesh(g, materials(size, o.bake ? 0 : 0.04));
    sm.name = 'LOD' + (i + 1);
    sm.bind(skeleton, new THREE.Matrix4());
    sm.boundingSphere = g.boundingSphere.clone();
    sm.boundingSphere.radius += Math.max(0.6, sm.boundingSphere.radius * 0.5);   // folga para as poses (Roll, Death; corpos grandes)
    sm.castShadow = o.shadows[i + 1] !== false; sm.receiveShadow = true;
    sm.visible = false;
    root.add(sm);
    levels.push(sm);
  });

  const count = levels.length + 1;
  const pos = new THREE.Vector3(), here = new THREE.Vector3();
  const lod = Object.assign(target, {
    level: -2,
    count,
    distances: o.distances.slice(),
    triangles: [full.reduce((s, m) => s + tris(m.geometry), 0) + extraTris, ...levels.map((l) => tris(l.geometry) + extraTris)],
    drawCalls: [full.length + extras.length, ...levels.map(() => 1 + extras.length)],
    setLevel(l) {
      if (l === lod.level) return;
      lod.level = l;
      for (const m of full) m.visible = l === 0;
      levels.forEach((m, i) => { m.visible = l === i + 1; });
      for (const m of extras) m.visible = l >= 0;
    },
    levelFor(d, from = lod.level) {
      const h = o.hysteresis, cut = [...o.distances, o.hideBeyond];   // cut[i] = começo do nível i + 1 (o último esconde)
      let l = from < 0 ? (from === -1 ? count : 0) : from;
      if (from === -2) { l = 0; while (l < count && d > cut[l]) l++; }
      else {
        while (l < count && d > cut[l] * (1 + h)) l++;
        while (l > 0 && d < cut[l - 1] * (1 - h)) l--;
      }
      return l === count ? -1 : l;
    },
    update(target) {
      if (target.isObject3D) target.getWorldPosition(pos); else pos.copy(target);
      here.setFromMatrixPosition(root.matrixWorld);
      lod.setLevel(lod.levelFor(pos.distanceTo(here)));
      return lod.level;
    },
  });
  lod.setLevel(o.level ?? 0);
  return lod;
}

/** Hash curto de um texto (FNV-1a de 32 bits, duas passadas). */
function hashText(t) {
  let a = 2166136261, b = 5381;
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
