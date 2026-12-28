// swap.js — infraestrutura da troca de peças num personagem já criado (sem recriá-lo).
//
// O criador decide QUAIS partes refazer quando um campo da configuração muda (a tabela de dependências é dele); o
// rig dá as peças genéricas:
//  - swapClipActions: troca, num AnimationMixer, as ações dos clipes que mudaram mantendo tempo, peso e laço;
//  - rebuildClips: refaz os clipes (no cache, se houver) mantendo os MESMOS objetos dos que não mudaram;
//  - withRestPose: roda uma função com o personagem como recém-criado (ossos em repouso, só as peças dele);
//  - insertChild: põe um nó numa posição exata entre os irmãos (a ordem dos filhos é a da montagem);
//  - checkGroupFields: valida o grupo e os campos de um setPart;
//  - changedClipNames: nomes dos clipes que mudaram, entraram ou saíram.
//
// Os ossos e a hierarquia ficam: o criador troca só a geometria das malhas afetadas nos mesmos objetos Mesh. Um
// osso que deixa de existir deve ser guardado e voltar como o MESMO objeto (o AnimationMixer guarda as ligações das
// trilhas pelo nome; um osso novo com o mesmo nome deixaria a ligação antiga apontando para o objeto que saiu).

import * as THREE from 'three';
import { animationClipKey } from './cache.js';
import { socketNodes, socketPosition, socketQuaternion } from './sockets.js';

// ======================================================================================
// troca das ações do AnimationMixer
// ======================================================================================
/**
 * Troca, num AnimationMixer, as ações dos clipes que mudaram (mesmo nome, outro AnimationClip) por ações dos clipes
 * novos, mantendo tempo (proporcional, se a duração mudou), peso, velocidade, laço, pausa e um fade em curso. As ações
 * velhas param e saem do cache do mixer. Clipes que sumiram têm a ação parada.
 * @param {THREE.AnimationMixer} mixer
 * @param {Record<string, THREE.AnimationClip>} before clipes antes da troca (resultado.previousClips)
 * @param {Record<string, THREE.AnimationClip>} after clipes depois (character.clips)
 * @param {THREE.Object3D} [root] raiz das ações (padrão: a do mixer)
 * @returns {Map<THREE.AnimationAction, THREE.AnimationAction | null>} ação velha → ação nova (null = o clipe sumiu)
 */
export function swapClipActions(mixer, before, after, root = /** @type {THREE.Object3D} */ (mixer.getRoot())) {
  const out = new Map();
  for (const [name, oldClip] of Object.entries(before || {})) {
    const newClip = after && after[name];
    if (newClip === oldClip) continue;
    const a = mixer.existingAction(oldClip, root);
    if (!a) continue;
    let b = null;
    if (newClip) {
      b = mixer.clipAction(newClip, root, a.blendMode);
      b.loop = a.loop; b.repetitions = a.repetitions; b.clampWhenFinished = a.clampWhenFinished;
      b.zeroSlopeAtStart = a.zeroSlopeAtStart; b.zeroSlopeAtEnd = a.zeroSlopeAtEnd;
      b.timeScale = a.timeScale; b.weight = a.weight; b.enabled = a.enabled;
      b.time = oldClip.duration > 0 && newClip.duration !== oldClip.duration ? a.time * newClip.duration / oldClip.duration : a.time;
      const ia = /** @type {any} */ (a), ib = /** @type {any} */ (b);
      ib._loopCount = ia._loopCount;
      // fade / warp em curso: o interpolador (do mixer) passa para a ação nova
      ib._weightInterpolant = ia._weightInterpolant; ia._weightInterpolant = null;
      ib._timeScaleInterpolant = ia._timeScaleInterpolant; ia._timeScaleInterpolant = null;
      if (a.isScheduled()) { b.play(); b.paused = a.paused; }
      else b.paused = a.paused;
    }
    a.stop();
    mixer.uncacheAction(oldClip, root);
    out.set(a, b);
  }
  return out;
}

/**
 * Nomes dos clipes que mudaram (outro objeto), entraram ou saíram, na ordem: os de antes, depois os novos.
 * @param {Record<string, THREE.AnimationClip>} before
 * @param {Record<string, THREE.AnimationClip>} after
 * @returns {string[]}
 */
export function changedClipNames(before, after) {
  const out = [];
  for (const n of new Set([...Object.keys(before), ...Object.keys(after)])) if (before[n] !== after[n]) out.push(n);
  return out;
}

// ======================================================================================
// nós
// ======================================================================================
/**
 * Põe `child` em `parent` logo depois de `prev` (null = no começo), sem disparar outros eventos além de 'added'.
 * @param {THREE.Object3D} parent
 * @param {THREE.Object3D} child
 * @param {THREE.Object3D | null} prev
 */
export function insertChild(parent, child, prev) {
  parent.add(child);   // vai para o fim
  const list = parent.children;
  list.splice(list.indexOf(child), 1);
  list.splice(prev ? list.indexOf(prev) + 1 : 0, 0, child);
}

/**
 * Estado que withRestPose precisa saber do personagem.
 * @typedef {object} RestPoseState
 * @property {THREE.Object3D} root grupo raiz
 * @property {Map<THREE.Object3D, THREE.Vector3>} rest osso → posição de montagem
 * @property {Map<THREE.Object3D, THREE.Quaternion>} [restRotation] osso → rotação de montagem (padrão: sem rotação)
 * @property {Map<THREE.Object3D, THREE.Object3D[]>} owned osso → malhas do personagem nele
 * @property {readonly import('./sockets.js').SocketDefinition[]} [sockets] encaixes: os nós presos neles (e o que está
 *   dentro, como a arma) são do personagem e voltam à pose do encaixe
 * @property {Map<string, THREE.Object3D>} [bones] nome → osso (para achar os nós de encaixe; padrão: procura na raiz)
 */

/** Rotação de um nó: quaternion e Euler (os dois são guardados; veja restoreRotation). */
function saveRotation(o) { return { q: o.quaternion.clone(), e: o.rotation.clone() }; }
/**
 * Devolve a rotação exata, quaternion e Euler. Escrever só o quaternion faz o three recalcular o Euler, que pode voltar
 * como outra combinação de ângulos (y = 2,5 vira x = z = π, y = 0,64): o jogo que gira por `rotation.y` passaria a
 * olhar para o lado errado. Quem foi escrito por último (o quaternion ou o Euler) reproduz o outro sem erro.
 */
function restoreRotation(o, { q, e }) {
  o.quaternion.copy(q);
  if (!o.rotation.equals(e)) o.rotation.copy(e);
}

/**
 * Roda `fn` com o personagem como recém-criado: ossos em repouso (posição e rotação de montagem), nós de encaixe na
 * pose do encaixe, grupo raiz na origem e sem pai, e só as peças do personagem (o que o jogo pendurou nos ossos e os
 * níveis de LOD saem por um instante). É assim que as fábricas de clipes, medições de repouso e a chave dos clipes
 * no cache devem ver o personagem. Tudo volta como estava ao fim (a pose do mixer inclusive).
 * @template T
 * @param {RestPoseState} st
 * @param {() => T} fn
 * @returns {T}
 */
export function withRestPose(st, fn) {
  const { root, owned, rest, restRotation } = st;
  const saved = [];
  const pose = (o, pos, q) => { saved.push([o, o.position.clone(), saveRotation(o), o.scale.clone()]); o.position.copy(pos); if (q) o.quaternion.copy(q); else o.quaternion.identity(); o.scale.set(1, 1, 1); };
  for (const [o, pos] of rest) pose(o, pos, restRotation && restRotation.get(o));
  const attached = st.sockets ? socketNodes(st.bones || root, st.sockets) : [];
  for (const { socket, node } of attached) {
    const r = socket.rotation;
    pose(node, socketPosition(socket, node.parent), r && (r[0] || r[1] || r[2]) ? socketQuaternion(socket) : null);
  }
  // só as peças do personagem: ossos, malhas deles e os nós de encaixe (com o que estiver dentro deles)
  const ours = new Set([root]);
  for (const [b, list] of owned) { ours.add(b); list.forEach((me) => ours.add(me)); }
  for (const { node } of attached) node.traverse((o) => ours.add(o));
  const detached = [];
  root.traverse((o) => {
    if (!ours.has(o)) return;
    for (let i = o.children.length - 1; i >= 0; i--) if (!ours.has(o.children[i])) detached.push([o, i, o.children.splice(i, 1)[0]]);
  });
  const parent = root.parent;
  const rootT = /** @type {const} */ ([root.position.clone(), saveRotation(root), root.scale.clone()]);
  root.parent = null; root.position.set(0, 0, 0); root.quaternion.identity(); root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);
  try { return fn(); } finally {
    root.parent = parent; root.position.copy(rootT[0]); restoreRotation(root, rootT[1]); root.scale.copy(rootT[2]);
    for (let i = detached.length - 1; i >= 0; i--) { const [o, k, c] = detached[i]; o.children.splice(k, 0, c); }
    for (const [o, p, q, s] of saved) { o.position.copy(p); restoreRotation(o, q); o.scale.copy(s); }
    root.updateMatrixWorld(true);
  }
}

// ======================================================================================
// clipes
// ======================================================================================
/**
 * @typedef {object} RebuildClipsOptions
 * @property {THREE.Object3D} root
 * @property {object} m medidas
 * @property {object} cfg configuração
 * @property {() => Record<string, THREE.AnimationClip>} create cria os clipes do pacote (ex.: registro.create)
 * @property {import('./cache.js').CharacterCache | null} [cache] cache de clipes compartilhados
 * @property {string | import('./cache.js').ClipKeyFunction} [key] chave do conjunto no cache (padrão: clipSetKey)
 * @property {Record<string, THREE.AnimationClip>} [previous] clipes anteriores: sem cache, um clipe igual ao anterior
 *   continua o MESMO objeto (as ações do mixer seguem)
 * @property {string | null} [previousKey] conjunto anterior no cache (é devolvido)
 * @property {(fn: () => void) => void} [atRest] roda a criação com o personagem em repouso (ex.: withRestPose)
 */

/**
 * Refaz os clipes do pacote (no cache, se houver) e mantém os objetos dos que não mudaram.
 * @param {RebuildClipsOptions} options
 * @returns {{ clips: Record<string, THREE.AnimationClip>, key: string | null }} clipes novos e a chave no cache
 */
export function rebuildClips({ root, m, cfg, create, cache = null, key: keyOf, previous = {}, previousKey = null, atRest = (fn) => fn() }) {
  let base, key = null;
  atRest(() => {
    if (cache) { const sh = cache.acquireClips(root, m, cfg, create, keyOf); base = { ...sh.clips }; key = sh.key; }
    else base = create();
  });
  if (!cache) {   // sem cache: o clipe igual ao anterior continua o mesmo objeto (as ações do mixer seguem)
    const old = previous || {};
    for (const [n, c] of Object.entries(base)) if (old[n] && old[n] !== c && memoClipKey(old[n]) === memoClipKey(c)) base[n] = old[n];
  }
  if (previousKey) cache.releaseClips(previousKey);
  return { clips: base, key };
}
const CLIP_KEYS = new WeakMap();
function memoClipKey(c) { let k = CLIP_KEYS.get(c); if (!k) CLIP_KEYS.set(c, k = animationClipKey(c)); return k; }

// ======================================================================================
// grupos de campos
// ======================================================================================
/**
 * Valida o grupo e os campos de um setPart: lança TypeError se o grupo não existe ou se um campo não é dele.
 * @param {Record<string, string[]>} groups grupo → campos
 * @param {string} group
 * @param {object} values
 * @param {{ free?: Set<string> | string[], method?: string }} [options] free: campos aceitos em qualquer grupo;
 *   method: nome usado nas mensagens (padrão 'setPart')
 */
export function checkGroupFields(groups, group, values, { free = [], method = 'setPart' } = {}) {
  const freeSet = free instanceof Set ? free : new Set(free);
  const list = groups[group];
  if (!list) throw new TypeError(`${method}: grupo desconhecido "${group}" (use ${Object.keys(groups).join(', ')})`);
  const bad = Object.keys(values || {}).filter((k) => !list.includes(k) && !freeSet.has(k));
  if (bad.length) throw new TypeError(`${method}: ${bad.join(', ')} não ${bad.length > 1 ? 'são campos' : 'é campo'} do grupo "${group}" (${list.join(', ')}); use updateConfig para campos de vários grupos`);
}
