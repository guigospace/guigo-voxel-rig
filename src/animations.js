// animations.js — base das animações: construção de clipes a partir de chaves (com suavização opcional) e o
// registro de fábricas de clipes (nome, condição e prioridade).
//
// O rig não conhece nenhum esqueleto: cada criador (personagens, criaturas…) cria o SEU registro com
// createClipRegistry({ context, finish }), onde `context` monta o que as fábricas recebem (ossos, medidas, o
// construtor `clip` ligado aos ossos e ao osso raiz) e `finish` ajusta os clipes prontos (ex.: limitar pernas).
//
//   const registro = createClipRegistry({
//     context: (root, m, cfg) => {
//       const has = (n) => !!root.getObjectByName(n);
//       return { root, m, cfg, has, clip: clipBuilder({ has, tracked: ['Corpo', 'Cauda'], rootBone: 'Corpo', rootPosition: [0, 0.3, 0] }) };
//     },
//   });
//   registro.register(({ clip }) => ({ Idle: clip('Idle', 1, [{ t: 0, p: {} }, { t: 1, p: { Cauda: [0, 20, 0] } }]) }), { name: 'base' });
//   const clipes = registro.create(grupo, medidas, cfg);

import * as THREE from 'three';
import { clipCell, setClipCell, restSnapshot } from './lazyClips.js';

/**
 * Chave de animação passada a um construtor de clipes (`clipBuilder`).
 * @typedef {object} ClipKey
 * @property {number} t Tempo da chave em segundos (crescente, de 0 até a duração).
 * @property {number} [x] Deslocamento lateral do osso raiz em metros (somado à posição de repouso).
 * @property {number} [y] Deslocamento vertical do osso raiz em metros (somado à posição de repouso; negativo agacha).
 * @property {number} [z] Deslocamento do osso raiz para a frente em metros.
 * @property {Record<string, number[]>} p Pose: `{ Osso: [rx, ry, rz] }` em graus (Euler XYZ local). Ossos omitidos voltam a [0, 0, 0] nesta chave.
 * @property {'linear' | 'in' | 'out' | 'inOut'} [ease] Curva do trecho que chega a esta chave (opcional; padrão: linear). 'in' acelera, 'out' desacelera, 'inOut' as duas; o trecho ganha chaves intermediárias (30 por segundo).
 */

/**
 * `clip(nome, duração, chaves, repete = true)`: `repete = false` marca um clipe de uma vez só
 * (`clip.userData.loop === false`: o jogo deve usar `LoopOnce` + `clampWhenFinished`).
 * @callback ClipBuilder
 * @param {string} name
 * @param {number} duration segundos
 * @param {ClipKey[]} keys
 * @param {boolean} [loop]
 * @returns {THREE.AnimationClip}
 */

/** Curvas de `ClipKey.ease` (u ∈ [0, 1] → [0, 1]). */
export const EASINGS = { linear: (u) => u, in: (u) => u * u, out: (u) => 1 - (1 - u) * (1 - u), inOut: (u) => u * u * (3 - 2 * u) };
/** Quadros intermediários por segundo num trecho suavizado. */
export const EASE_RATE = 30;

/**
 * Suavização opcional por chave: o trecho que CHEGA a uma chave com `ease` ('in' | 'out' | 'inOut') ganha chaves
 * intermediárias (EASE_RATE por segundo) com os ângulos (graus, Euler) e o osso raiz seguindo a curva. Chaves sem
 * `ease` (ou 'linear') ficam como estão: o three.js interpola linearmente entre elas.
 * @param {ClipKey[]} keys
 * @returns {ClipKey[]}
 */
export function easeKeys(keys) {
  const out = [keys[0]];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i], f = EASINGS[b.ease || 'linear'] || EASINGS.linear;
    const n = b.ease && b.ease !== 'linear' ? Math.max(1, Math.ceil((b.t - a.t) * EASE_RATE)) : 1;
    for (let j = 1; j < n; j++) {
      const u = f(j / n), p = {};
      for (const name of new Set([...Object.keys(a.p), ...Object.keys(b.p)])) {
        const ra = a.p[name] || [0, 0, 0], rb = b.p[name] || [0, 0, 0];
        p[name] = ra.map((v, k) => v + (rb[k] - v) * u);
      }
      const L = (c) => (a[c] || 0) + ((b[c] || 0) - (a[c] || 0)) * u;
      out.push({ t: a.t + (b.t - a.t) * j / n, x: L('x'), y: L('y'), z: L('z'), p });
    }
    out.push(b);
  }
  return out;
}

/**
 * @typedef {object} ClipBuilderOptions
 * @property {(boneName: string) => boolean} has Diz se o osso existe no personagem (trilhas de ossos ausentes são omitidas).
 * @property {string[]} [tracked] Ossos que sempre ganham trilha de rotação (em repouso, rotação 0, quando a chave não os
 *   cita), depois dos citados nas chaves. Assim um clipe novo "zera" os ossos que o anterior deixou girados.
 * @property {string} [rootBone] Osso cuja posição é animada por `x`, `y`, `z` das chaves (trilha `<rootBone>.position`,
 *   sempre a última). Sem ele, o clipe só tem rotações.
 * @property {[number, number, number]} [rootPosition] Posição de repouso do osso raiz, em metros (padrão 0, 0, 0).
 * @property {Record<string, number[]>} [restRotation] Rotação de repouso (graus, Euler XYZ) dos ossos que têm uma: as
 *   rotações das chaves são aplicadas sobre ela (a chave [0, 0, 0] é a pose de repouso).
 */

/**
 * Cria um construtor de clipes ligado a um esqueleto: `clip(nome, duração, chaves, repete)`.
 * Cada osso citado vira uma `QuaternionKeyframeTrack` (`Osso.quaternion`); a posição do osso raiz vira uma
 * `VectorKeyframeTrack` com `rootPosition + (x, y, z)` de cada chave.
 * @param {ClipBuilderOptions} options
 * @returns {ClipBuilder}
 */
export function clipBuilder({ has, tracked = [], rootBone, rootPosition = [0, 0, 0], restRotation = {} }) {
  const q = new THREE.Quaternion(), e = new THREE.Euler(), rad = THREE.MathUtils.degToRad;
  const [rx, ry, rz] = rootPosition;
  return function clip(name, dur, keys, loop = true) {
    if (keys.some((k) => k.ease && k.ease !== 'linear')) keys = easeKeys(keys);
    const nodes = new Set(); keys.forEach(k => Object.keys(k.p).forEach(n => nodes.add(n)));
    tracked.forEach(n => nodes.add(n));
    const tracks = [];
    for (const n of nodes) {
      if (!has(n)) continue;
      const t = [], v = [], base = restRotation[n];
      const rest = base ? new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(base[0]), rad(base[1]), rad(base[2]))) : null;
      for (const k of keys) {
        const r = k.p[n] || [0, 0, 0];
        e.set(THREE.MathUtils.degToRad(r[0]), THREE.MathUtils.degToRad(r[1]), THREE.MathUtils.degToRad(r[2]));
        q.setFromEuler(e); if (rest) q.premultiply(rest);
        t.push(k.t); v.push(q.x, q.y, q.z, q.w);
      }
      tracks.push(new THREE.QuaternionKeyframeTrack(n + '.quaternion', t, v));
    }
    if (rootBone) tracks.push(new THREE.VectorKeyframeTrack(rootBone + '.position', keys.map(k => k.t), keys.flatMap(k => [rx + (k.x || 0), ry + (k.y || 0), rz + (k.z || 0)])));
    const c = new THREE.AnimationClip(name, dur, tracks);
    c.userData = { loop };
    return c;
  };
}

/**
 * Pose de uma cadeia de ossos (cauda, pescoço, tentáculo) para qualquer número de segmentos: `{ Cauda1: […], … }`,
 * para usar em `ClipKey.p` (`p: { ...chainPose(chains.Cauda, (t, i) => [0, 20 * Math.sin(fase - i), 0]) }`).
 * @param {string[]} names ossos da base à ponta
 * @param {(t: number, i: number, n: number) => number[]} rotation graus do segmento i (t: 0 na base, 1 na ponta)
 * @returns {Record<string, number[]>}
 */
export function chainPose(names, rotation) {
  const n = names.length;
  return Object.fromEntries(names.map((name, i) => [name, rotation(n > 1 ? i / (n - 1) : 0, i, n)]));
}

/**
 * Contexto mínimo que toda fábrica recebe (o `context` do registro acrescenta o que o esqueleto oferece).
 * @typedef {object} BaseClipContext
 * @property {THREE.Object3D} root Grupo do personagem (os ossos são descendentes dele).
 * @property {object} m Medidas do personagem.
 * @property {object} cfg Configuração normalizada. Só leitura.
 * @property {(boneName: string) => boolean} has Diz se o osso existe neste personagem.
 * @property {ClipBuilder} clip Monta um `THREE.AnimationClip` a partir de chaves.
 */

/**
 * @template [C=BaseClipContext]
 * @typedef {(ctx: C) => Record<string, THREE.AnimationClip | import('./lazyClips.js').LazyClip>} ClipFactory
 */

/**
 * @template [C=BaseClipContext]
 * @typedef {object} ClipFactoryOptions
 * @property {string} [name] Nome da fábrica (identifica-a em `unregister`/`list`; registrar o mesmo nome de novo a substitui). Padrão: `factory-N`.
 * @property {(ctx: C) => boolean} [when] Condição: a fábrica só vale para o personagem quando devolve verdadeiro. Padrão: sempre.
 * @property {number} [priority] Quem vence quando duas fábricas devolvem o mesmo clipe: a de maior prioridade. Padrão 0. Empate: vence a registrada por último, com aviso no console.
 */

/**
 * @typedef {object} ClipFactoryInfo
 * @property {string} name
 * @property {number} priority
 * @property {boolean} conditional Tem `when`.
 */

/**
 * @template [C=BaseClipContext]
 * @typedef {object} ClipRegistry
 * @property {(factory: ClipFactory<C>, options?: ClipFactoryOptions<C>) => void} register Registra uma fábrica de clipes.
 * @property {(name: string) => boolean} unregister Remove uma fábrica pelo nome; devolve se existia.
 * @property {() => ClipFactoryInfo[]} list Fábricas registradas, da menor para a maior prioridade (a última vence).
 * @property {(root: THREE.Object3D, m: object, cfg?: object) => Record<string, THREE.AnimationClip>} create Registro de
 *   todos os clipes de um personagem. Os que a fábrica adiou (devolveu como função) são criados no primeiro acesso, com
 *   a árvore de ossos como está agora (veja lazyClips.js).
 * @property {number} version muda a cada register/unregister (para a chave de um cache de clipes)
 */

/**
 * @template [C=BaseClipContext]
 * @typedef {object} ClipRegistryOptions
 * @property {(root: THREE.Object3D, m: object, cfg: object) => C} [context] Monta o contexto das fábricas (uma vez por
 *   `create`). Padrão: `{ root, m, cfg, has, bones, clip }`, com `clip` sem osso raiz e `bones` = nomes de todos os nós.
 * @property {(clips: Record<string, THREE.AnimationClip>, ctx: C) => void} [finish] Ajusta os clipes prontos (no lugar).
 *   Um clipe adiado passa por ele sozinho, ao ser criado.
 * @property {string} [registerName] Nome usado nas mensagens de erro de `register` (padrão 'registerClips').
 */

/**
 * Cria um registro de fábricas de clipes. Cada criador tem o seu (um esqueleto humanoide não usa as fábricas de um
 * cachorro). Sem opções em `register`, uma fábrica vale para todos e a última registrada vence um nome repetido.
 * @template [C=BaseClipContext]
 * @param {ClipRegistryOptions<C>} [options]
 * @returns {ClipRegistry<C>}
 */
export function createClipRegistry({ context = defaultClipContext, finish = null, registerName = 'registerClips' } = {}) {
  /** @type {{ name: string, factory: Function, when: Function | null, priority: number, order: number }[]} */
  const factories = [];
  const uid = ++registries;
  let registrationOrder = 0, version = 0;
  const warnedTies = new Set();
  return {
    get version() { return version; },
    register(factory, { name, when, priority = 0 } = {}) {
      if (typeof factory !== 'function') throw new TypeError(`${registerName}: a fábrica deve ser uma função`);
      const order = registrationOrder++; version++;
      name = name ?? `factory-${order}`;
      const entry = { name, factory, when: when || null, priority, order };
      const i = factories.findIndex((f) => f.name === name);
      if (i >= 0) factories.splice(i, 1);          // mesmo nome: substitui (útil em recarga a quente)
      factories.push(entry);
      factories.sort((a, b) => a.priority - b.priority || a.order - b.order);
    },
    unregister(name) {
      const i = factories.findIndex((f) => f.name === name);
      if (i < 0) return false;
      factories.splice(i, 1); version++;
      return true;
    },
    list() {
      return factories.map((f) => ({ name: f.name, priority: f.priority, conditional: !!f.when }));
    },
    create(root, m, cfg = {}) {
      const ctx = context(root, m, cfg);
      const out = {}, owner = {};
      for (const f of factories) {
        if (f.when && !f.when(ctx)) continue;
        const made = f.factory(ctx) || {};
        for (const [n, c] of Object.entries(made)) {
          const prev = owner[n];
          if (prev && prev.priority === f.priority && prev.name !== f.name) {
            const key = `${n}|${prev.name}|${f.name}`;
            if (!warnedTies.has(key)) { warnedTies.add(key); console.warn(`[clips] "${n}" registrado por "${prev.name}" e "${f.name}" com a mesma prioridade (${f.priority}); vence "${f.name}", o último. Dê prioridades diferentes.`); }
          }
          out[n] = c; owner[n] = f;
        }
      }
      // uma fábrica pode devolver `() => AnimationClip`: só roda a que venceu o nome, depois de todas as fábricas, e só
      // no primeiro acesso ao clipe
      const ready = {}, lazy = [];
      for (const [n, c] of Object.entries(out)) if (typeof c === 'function') lazy.push(n); else ready[n] = c;
      if (finish) finish(ready, ctx);
      if (!lazy.length) return ready;
      const atRest = restSnapshot(root), record = {};
      for (const n of Object.keys(out)) {
        if (n in ready) { record[n] = ready[n]; continue; }
        const make = /** @type {import('./lazyClips.js').LazyClip} */ (out[n]), from = `${uid}.${owner[n].order}:${n}:`;
        setClipCell(record, n, clipCell(
          () => atRest(() => { const one = { [n]: make() }; if (finish) finish(one, ctx); return one[n]; }),
          () => (make.key === undefined ? undefined : from + (typeof make.key === 'function' ? atRest(make.key) : make.key))));
      }
      return record;
    },
  };
}

let registries = 0;

/** Contexto padrão de um registro: ossos = todos os nós com nome; `clip` sem osso raiz. */
function defaultClipContext(root, m, cfg) {
  const has = (n) => !!root.getObjectByName(n);
  const bones = [];
  root.traverse((o) => { if (o !== root && o.name && !o.isMesh) bones.push(o.name); });
  return /** @type {any} */ ({ root, m, cfg, has, bones, clip: clipBuilder({ has }) });
}
