// cache.js — cache por parte (geometrias com contagem de referências) e clipes compartilhados.
//
//   import { characterCache } from 'guigo-voxel-rig';
//   const cache = characterCache();
//   // partes iguais (mesmos voxels) usam a mesma BufferGeometry; corpos iguais usam os mesmos AnimationClip
//   const g = cache.geometries.get(chave, () => criarGeometria());
//   const { key, clips } = cache.acquireClips(grupo, medidas, cfg, () => registro.create(grupo, medidas, cfg));
//   cache.releaseClips(key);
//   cache.stats();   // { geometries: { entries, references, hits, misses, disposed }, clips: {…} }
//
// Chave de cada parte = hash do conteúdo (voxels, cores, brilho, bake) e não dos parâmetros da configuração:
// duas configurações que geram os mesmos voxels compartilham a malha, e a geometria de cada personagem é a mesma
// de sempre (o cache só evita gerar de novo).
//
// Clipes, em dois níveis:
//  1. conjunto: a chave é tudo o que as fábricas de clipes leem do personagem (veja clipSetKey: medidas, nós e
//     posição de repouso, a FORMA de cada malha, os campos de CLIP_CONFIG_FIELDS). Mesma chave → as fábricas nem
//     rodam. Um criador pode passar a sua própria chave em acquireClips.
//  2. clipe a clipe: cada AnimationClip criado é trocado por um idêntico já existente (mesmo nome, duração,
//     faixas e valores).
// Clipes adiados (lazyClips.js) entram no conjunto quando alguém os lê: quem pede cria com o PRÓPRIO esqueleto (o
// personagem que abriu o conjunto pode já ter trocado de arma ou saído). Com chave de conteúdo (lazyClip), um clipe
// feito para outro conjunto é reaproveitado sem ser criado.

import { geometryCache } from 'guigo-voxel-engine';
import { clipCell, clipCellOf, setClipCell, restSnapshot } from './lazyClips.js';

// ======================================================================================
// Hash de 64 bits (duas faixas de 32) — por item, com soma dos itens (independe da ordem)
// ======================================================================================
const CC_F64 = new Float64Array(1), CC_U32 = new Uint32Array(CC_F64.buffer);
const ccFinal = (h) => {
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
};

/**
 * Acumulador de hash de conteúdo.
 * @typedef {object} ContentHasher
 * @property {(w: number) => ContentHasher} int acrescenta um inteiro de 32 bits ao item atual
 * @property {(v: number) => ContentHasher} num acrescenta um número (os 64 bits do double; -0 = 0)
 * @property {(s: any) => ContentHasher} str acrescenta um texto
 * @property {() => ContentHasher} item fecha o item atual e o soma ao total
 * @property {() => string} key chave final (texto curto)
 */

/**
 * Acumulador de hash: palavras viram um item (ordem importa dentro do item); itens somam (ordem não importa).
 * @returns {ContentHasher}
 */
export function contentHasher() {
  let a = 0x811c9dc5, b = 0x27d4eb2f, sa = 0, sb = 0, items = 0;
  const h = {
    int(w) {
      a = Math.imul((a ^ w) >>> 0, 0x9e3779b1); a = (a << 13) | (a >>> 19);
      b = Math.imul((b ^ w) >>> 0, 0x85ebca77); b = (b << 17) | (b >>> 15);
      return h;
    },
    num(v) { CC_F64[0] = v === 0 ? 0 : v; return h.int(CC_U32[0]).int(CC_U32[1]); },
    str(s) { s = String(s); h.int(s.length); for (let i = 0; i < s.length; i++) h.int(s.charCodeAt(i)); return h; },
    /** Fecha o item atual e o soma ao total. */
    item() {
      sa = (sa + ccFinal(a)) >>> 0; sb = (sb + ccFinal(b ^ 0x5bd1e995)) >>> 0; items++;
      a = 0x811c9dc5; b = 0x27d4eb2f;
      return h;
    },
    /** Chave final (texto curto). */
    key() { return items.toString(36) + '.' + sa.toString(36) + '.' + sb.toString(36); },
  };
  return h;
}

/** Chave do conteúdo de um AnimationClip (nome, duração, userData, faixas com tempos e valores). */
export function animationClipKey(clip) {
  const h = contentHasher().str(clip.name).num(clip.duration).str(JSON.stringify(clip.userData || {})).int(clip.tracks.length);
  for (const t of clip.tracks) {
    h.str(t.name).str(t.ValueTypeName).int(t.getInterpolation()).int(t.times.length).int(t.values.length);
    for (let i = 0; i < t.times.length; i++) h.num(t.times[i]);
    for (let i = 0; i < t.values.length; i++) h.num(t.values[i]);
  }
  return h.item().key();
}

/**
 * Chave do conteúdo de um modelo de voxels (posições, cores e brilho; independe da ordem dos voxels).
 * @param {import('guigo-voxel-engine').Voxels} v
 * @param {boolean} [shapeOnly] só a ocupação e o brilho (sem cores): a "forma"
 */
export function voxelKey(v, shapeOnly = false) {
  return voxelKeys(v, !shapeOnly)[shapeOnly ? 1 : 0];
}

/**
 * [conteúdo, forma] de um modelo de voxels numa passada só (a de conteúdo é pulada com content = false: fica '').
 * @param {import('guigo-voxel-engine').Voxels} v
 * @param {boolean} [content]
 * @returns {[string, string]}
 */
export function voxelKeys(v, content = true) {
  const h = contentHasher(), f = contentHasher();
  for (const { x, y, z, color: c, glow } of v.cells.values()) {
    const g = glow ? 1 : 0;
    f.int(x).int(y).int(z).int(g).item();
    if (content) h.int(x).int(y).int(z).int(g).num(c[0]).num(c[1]).num(c[2]).item();
  }
  return [content ? h.key() : '', f.key()];
}

/** Chave das posições (e grupos) de uma geometria qualquer: a forma de malhas que não passam pelo cache. */
export function positionKey(geometry) {
  const h = contentHasher(), p = geometry.getAttribute('position');
  h.int(geometry.groups.length);
  if (p) { const a = p.array; h.int(a.length); for (let i = 0; i < a.length; i++) h.num(a[i]); }
  if (geometry.index) { const a = geometry.index.array; for (let i = 0; i < a.length; i++) h.int(a[i]); }
  return h.item().key();
}

// ======================================================================================
// Cache
// ======================================================================================
/**
 * Função que dá a chave do conjunto de clipes de um personagem (personagens com a mesma chave recebem clipes idênticos).
 * @typedef {(root: import('three').Object3D, m: object, cfg: object) => string} ClipKeyFunction
 */

/**
 * @typedef {object} CharacterCache
 * @property {import('guigo-voxel-engine').GeometryCache} geometries geometrias por parte (contagem de referências)
 * @property {(root: import('three').Object3D, m: object, cfg: object, create: () => Record<string, import('three').AnimationClip>, key?: string | ClipKeyFunction) => { key: string, clips: Record<string, import('three').AnimationClip> }} acquireClips
 *   clipes compartilhados (chame com o personagem em repouso; os adiados são criados no primeiro acesso); devolva com releaseClips(key). `key`: a chave do
 *   conjunto, ou a função que a calcula (padrão: clipSetKey)
 * @property {(key: string) => boolean} releaseClips
 * @property {(key: string) => boolean} retainClips segura um conjunto existente (mais uma referência): os clipes já
 *   criados continuam prontos mesmo sem personagem que os use; devolva com releaseClips. false se o conjunto não existe
 * @property {() => { geometries: { entries: number, references: number, hits: number, misses: number, disposed: number }, clips: { sets: number, references: number, hits: number, misses: number, unique: number, created: number } }} stats
 *   clips.sets/hits/misses: conjuntos (chave do corpo); clips.unique: AnimationClip distintos guardados; clips.created: clipes criados antes da troca por um idêntico
 */

/**
 * Cria um cache de partes e clipes. Passe o mesmo cache para vários personagens.
 * Cada personagem segura uma referência por malha e por conjunto de clipes; o dispose do personagem as devolve.
 * @returns {CharacterCache}
 */
export function characterCache() {
  const geometries = geometryCache();
  /** @type {Map<string, { names: string[], clips: Map<string, import('three').AnimationClip>, keys: string[], refs: number }>} */
  const sets = new Map();
  /** @type {Map<string, { clip: import('three').AnimationClip, refs: number, aliases: string[] }>} */
  const pool = new Map();
  /** @type {Map<string, string>} chave de conteúdo de um clipe adiado → chave dele em pool */
  const known = new Map();
  /** Guarda um clipe no conjunto (o idêntico já existente, se houver). */
  const store = (e, name, ck, clip) => {
    let p = pool.get(ck);
    if (!p) pool.set(ck, p = { clip, refs: 0, aliases: [] });
    p.refs++; e.keys.push(ck); e.clips.set(name, p.clip);
    return p.clip;
  };
  /** Cria o clipe adiado `name` do conjunto a partir do registro `own` (o do personagem que o pediu). */
  const fill = (key, e, name, own) => {
    if (e.clips.has(name)) return e.clips.get(name);
    const cell = clipCellOf(own, name);
    if (sets.get(key) !== e) return own[name];   // conjunto já devolvido por todos (personagem descartado)
    const content = cell ? cell.key() : undefined;
    const ck = content !== undefined ? known.get(content) : undefined;
    if (ck !== undefined) return store(e, name, ck, null);
    const clip = own[name];
    if (!clip) return undefined;
    created++;
    const k = animationClipKey(clip), out = store(e, name, k, clip);
    if (content !== undefined) { known.set(content, k); pool.get(k).aliases.push(content); }
    return out;
  };
  let hits = 0, misses = 0, created = 0;
  return {
    geometries,
    acquireClips(root, m, cfg, create, keyOf = clipSetKey) {
      const key = typeof keyOf === 'function' ? keyOf(root, m, cfg) : keyOf;
      let e = sets.get(key), own = null;
      if (e) hits++;
      else {
        misses++;
        own = create();
        sets.set(key, e = { names: Object.keys(own), clips: new Map(), keys: [], refs: 0 });
        for (const name of e.names) if (!clipCellOf(own, name)) { created++; store(e, name, animationClipKey(own[name]), own[name]); }
      }
      e.refs++;
      // registro deste personagem: o que falta é criado com o esqueleto dele, no repouso de agora
      /** @type {Record<string, import('three').AnimationClip>} */ const clips = {};
      const set = e;
      let atRest = null;
      const mine = () => (own ??= atRest(create));
      for (const name of set.names) {
        const ready = set.clips.get(name);
        if (ready) { clips[name] = ready; continue; }
        if (!own) atRest ??= restSnapshot(root);
        setClipCell(clips, name, clipCell(() => fill(key, set, name, set.clips.has(name) ? {} : mine())));
      }
      return { key, clips };
    },
    retainClips(key) { const e = sets.get(key); if (e) e.refs++; return !!e; },
    releaseClips(key) {
      const e = sets.get(key);
      if (!e) return false;
      if (--e.refs <= 0) {
        sets.delete(key);
        for (const ck of e.keys) { const p = pool.get(ck); if (p && --p.refs <= 0) { pool.delete(ck); for (const a of p.aliases) known.delete(a); } }
      }
      return true;
    },
    stats() {
      let references = 0;
      for (const e of sets.values()) references += e.refs;
      return { geometries: geometries.stats(), clips: { sets: sets.size, references, hits, misses, unique: pool.size, created } };
    },
  };
}

/** @type {CharacterCache | null} */
let ccShared = null;
/** O cache compartilhado do módulo (o que `{ cache: true }` usa nos criadores: personagens e criaturas dividem as geometrias). */
export function sharedCharacterCache() { return (ccShared ??= characterCache()); }

/**
 * Fonte de uma geometria, guardada para gerar os níveis de LOD (veja lod.js). `kind: 'voxels'` é entendida pelo rig;
 * outros tipos (a cabeça do humanoide, por exemplo) são convertidos em voxels pelo `voxelize` do criador.
 * @typedef {{ kind: 'voxels', voxels: import('guigo-voxel-engine').Voxels, key?: string }
 *   | { kind: string, key?: string, [field: string]: any }} GeometrySource
 */

// ======================================================================================
// Chave dos clipes
// ======================================================================================
/**
 * Campos da configuração que as fábricas de clipes leem (entram na chave do conjunto de clipes).
 * Acrescente aqui o campo que uma fábrica nova passar a ler.
 * @type {Set<string>}
 */
export const CLIP_CONFIG_FIELDS = new Set();

/**
 * @typedef {object} ClipSetKeyOptions
 * @property {Iterable<string>} [fields] campos da configuração que entram na chave (padrão: CLIP_CONFIG_FIELDS)
 * @property {(h: ContentHasher, root: import('three').Object3D, cfg: object) => void} [before] acrescenta algo à chave
 *   logo depois das medidas (o humanoide: as armas nas mãos)
 * @property {(h: ContentHasher, root: import('three').Object3D, cfg: object) => void} [after] acrescenta algo depois
 *   dos campos e antes dos nós (o humanoide: a forma da saia)
 * @property {string[]} [userData] campos de `userData` dos nós que entram na chave (o humanoide: 'hand')
 */

/**
 * Chave de tudo o que as fábricas de clipes leem do personagem: medidas, campos da configuração, nós (nome, filhos e
 * transformação de repouso, campos de userData pedidos) e a forma das malhas (`geometry.userData.shapeKey`, ou as
 * posições). Personagens com a mesma chave recebem clipes idênticos.
 * @param {import('three').Object3D} root
 * @param {object} m medidas
 * @param {object} cfg configuração normalizada
 * @param {ClipSetKeyOptions} [options]
 */
export function clipSetKey(root, m, cfg, { fields = CLIP_CONFIG_FIELDS, before, after, userData = [] } = {}) {
  const h = contentHasher().str(JSON.stringify(m));
  if (before) before(h, root, cfg);
  for (const f of fields) h.str(f).str(JSON.stringify(cfg[f] ?? null));
  if (after) after(h, root, cfg);
  root.traverse((o) => {
    h.str(o.name).int(o.isMesh ? 1 : 0).int(o.children.length);
    for (const v of [o.position, o.scale]) h.num(v.x).num(v.y).num(v.z);
    const q = o.quaternion; h.num(q.x).num(q.y).num(q.z).num(q.w);
    for (const k of userData) if (o.userData[k]) h.str(JSON.stringify(o.userData[k]));
    if (/** @type {any} */ (o).isMesh && /** @type {any} */ (o).geometry) {
      const g = /** @type {any} */ (o).geometry;
      h.str(g.userData.shapeKey || positionKey(g)).int(g.groups.length);
    }
  });
  return 'c:' + h.item().key();
}
