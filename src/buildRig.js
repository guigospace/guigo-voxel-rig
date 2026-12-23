// buildRig.js — monta um rig de defineRig: grupo com a hierarquia de ossos, malhas, encaixes, medidas e clipes, no mesmo
// formato do personagem humanoide.
//
//   const p = buildRig(CACHORRO, { tail: 6 }, { cache: true });
//   cena.add(p.group);
//   const mixer = new THREE.AnimationMixer(p.group);
//   mixer.clipAction(p.clips.Idle).play();
//   p.setPart('tail', { tail: 3 }, { mixer });   // troca sem recriar: só as malhas que mudaram são geradas
//   p.updateConfig({ weapons: { boca: { id: 'sword1H' } } }, { mixer });   // armas na configuração, por encaixe
//   p.dispose();
//
// Troca de peças: não há tabela de dependências. Os voxels de todas as partes são desenhados de novo (é barato) e só
// as malhas cujo conteúdo mudou são geradas. Os ossos que ficam são os MESMOS objetos; os que saem (cauda mais curta)
// são guardados e voltam como os mesmos objetos (o AnimationMixer liga as trilhas pelo nome).

import * as THREE from 'three';
import { Voxels, materials } from 'guigo-voxel-engine';
import { S } from './common.js';
import { sharedCharacterCache, voxelKeys, clipSetKey } from './cache.js';
import { restSocketNode, socketNode, socketNodes } from './sockets.js';
import { mountWeapons } from './weapons.js';
import { swapClipActions, changedClipNames, insertChild, withRestPose, rebuildClips, checkGroupFields } from './swap.js';
import { isRig } from './defineRig.js';

/** Campos aceitos em qualquer grupo de `setPart`. */
const RIG_FREE_FIELDS = ['name'];

/**
 * @typedef {object} BuildRigOptions
 * @property {number} [bake] grava a variação de cor nos vértices (use para exportar GLB)
 * @property {boolean | import('./cache.js').CharacterCache | null} [cache] reusa geometrias e clipes iguais: true = o cache
 *   compartilhado do módulo; ou um de characterCache(). Padrão: sem cache. Com cache, não chame geometry.dispose() nas
 *   malhas: use dispose()
 * @property {Map<THREE.BufferGeometry, import('./cache.js').GeometrySource> | null} [sources] avançado: recebe a fonte
 *   (voxels) de cada geometria (é o que buildCharacterLOD usa)
 * @property {string[]} [warnings] recebe os avisos da configuração (senão vão para console.warn)
 */

/**
 * @typedef {object} RigSwapOptions
 * @property {THREE.AnimationMixer} [mixer] troca as ações dos clipes que mudaram, mantendo o tempo (swapClipActions)
 * @property {string[]} [warnings]
 * @property {boolean} [all] aceito por compatibilidade com buildCharacterLOD (todas as partes são sempre redesenhadas)
 * @property {Map<THREE.BufferGeometry, import('./cache.js').GeometrySource>} [sources]
 */

/**
 * Resultado de setPart / updateConfig (o mesmo formato do humanoide).
 * @typedef {object} RigSwapResult
 * @property {string[]} fields campos da configuração que mudaram
 * @property {string[]} parts ossos afetados (malha, pivô ou existência)
 * @property {string[]} meshes caminhos das malhas que mudaram, e dos ossos que entraram (+), saíram (-) ou mudaram de lugar (~)
 * @property {boolean} clipsChanged
 * @property {string[]} changedClips
 * @property {Record<string, THREE.AnimationClip>} clips
 * @property {Record<string, THREE.AnimationClip>} previousClips
 * @property {Map<THREE.AnimationAction, THREE.AnimationAction | null> | null} actions com { mixer }: ação velha → nova
 * @property {number} ms
 */

/**
 * @typedef {object} RigCharacter
 * @property {THREE.Group} group raiz (adicione à cena); os ossos são descendentes dele
 * @property {Record<string, THREE.AnimationClip>} clips
 * @property {Record<string, any>} config configuração normalizada (setPart / updateConfig atualizam o mesmo objeto)
 * @property {Record<string, any>} measurements medidas (o `measure` da definição), em voxels
 * @property {number} heightMeters altura em repouso
 * @property {readonly import('./sockets.js').SocketDefinition[]} sockets encaixes, para `mountWeapons(group, sockets, …)`
 * @property {import('./validation.js').CollisionRules} collision regras de colisão, para `validateAnimation(c, clip, { rules: c.collision })`
 * @property {Record<string, THREE.Mesh>} weapons malhas das armas da configuração (`config.weapons`), por encaixe
 * @property {import('./defineRig.js').Rig} rig
 * @property {import('./cache.js').CharacterCache | null} cache
 * @property {(clip: THREE.AnimationClip) => THREE.AnimationClip} addClip acrescenta (ou substitui) um clipe; sobrevive às trocas
 * @property {(name: string) => boolean} removeClip
 * @property {(name: string) => boolean} hasClip
 * @property {(group: string, values: object, options?: RigSwapOptions) => RigSwapResult} setPart troca campos de um grupo (`rig.groups`)
 * @property {(values: object, options?: RigSwapOptions) => RigSwapResult} updateConfig troca campos de qualquer grupo
 * @property {() => void} dispose tira da cena e libera as geometrias (as do cache voltam a ele)
 */

/**
 * Partes desenhadas de um esqueleto resolvido: osso → voxels e chaves de conteúdo (null = osso sem voxels).
 * @returns {Map<string, { voxels: Voxels, key: string, shape: string } | null>}
 */
function drawParts(rig, sk, bake) {
  const out = new Map();
  for (const b of sk.bones) {
    const v = new Voxels();
    if (b.draw) {
      try { b.draw(v, b.ctx); } catch (e) { throw new Error(`rig "${rig.id}": osso "${b.name}", draw: ${e.message}`, { cause: e }); }
      for (const c of v.cells.values()) if (!Number.isInteger(c.x) || !Number.isInteger(c.y) || !Number.isInteger(c.z)) {
        throw new Error(`rig "${rig.id}": osso "${b.name}": voxel com coordenada não inteira (${c.x}, ${c.y}, ${c.z}); arredonde as medidas`);
      }
    }
    if (!v.cells.size) { out.set(b.name, null); continue; }
    const [content, shape] = voxelKeys(v);
    out.set(b.name, { voxels: v, key: 'v' + bake + ':' + content, shape: 'v:' + shape });   // a mesma chave do humanoide
  }
  return out;
}

const eulerQuaternion = (r) => new THREE.Quaternion().setFromEuler(new THREE.Euler(...r.map((v) => THREE.MathUtils.degToRad(v))));
const sameJSON = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** Deixa `target` igual a `source`, no mesmo objeto. */
function replaceValues(target, source) {
  for (const k of Object.keys(target)) if (!(k in source)) delete target[k];
  return Object.assign(target, source);
}

/**
 * Monta um personagem a partir de um rig e de uma configuração.
 * @param {import('./defineRig.js').Rig} rig resultado de defineRig
 * @param {object} [input] configuração (campos ausentes ficam no padrão)
 * @param {BuildRigOptions} [options]
 * @returns {RigCharacter}
 */
export function buildRig(rig, input = {}, { bake = 0, cache = null, sources = null, warnings } = {}) {
  if (!isRig(rig)) throw new TypeError('buildRig: o primeiro argumento deve ser o resultado de defineRig');
  const cc = cache === true ? sharedCharacterCache() : cache || null;
  const mats = materials(S, bake ? 0 : 0.04);
  const clipFields = Object.keys(rig.fields).filter((k) => rig.fields[k].type !== 'color');
  const clipKey = (root, m, cfg) => clipSetKey(root, m, cfg, { fields: clipFields, before: (h) => {
    h.str('rig').str(rig.clipVersion(root, cfg));
    if (cfg.weapons) h.str(JSON.stringify(rig.resolve(cfg).weapons));
  } });

  const root = new THREE.Group();
  /** @type {Record<string, any>} */ const cfg = {};
  /** @type {Record<string, any>} */ const m = {};
  /** @type {Map<string, THREE.Object3D>} */ const bones = new Map();
  /** @type {Map<string, THREE.Object3D>} */ const spareBones = new Map();
  /** @type {Map<string, THREE.Object3D>} */ const spareNodes = new Map();   // nós de encaixes que deixaram de existir
  /** @type {Map<THREE.Object3D, THREE.Mesh[]>} */ const owned = new Map();
  /** @type {Map<THREE.Object3D, THREE.Vector3>} */ const rest = new Map();
  /** @type {Map<THREE.Object3D, THREE.Quaternion>} */ const restRotation = new Map();
  /** @type {readonly import('./sockets.js').SocketDefinition[]} */ let sockets = [];
  /** @type {import('./validation.js').CollisionRules} */ let collision;
  let heightMeters = 0, disposed = false;
  /** @type {Record<string, THREE.AnimationClip>} */ let baseClips = {};
  /** @type {Record<string, THREE.AnimationClip>} */ let clips = {};
  let clipsKey = null;
  /** @type {Map<string, THREE.AnimationClip | null>} */ const edits = new Map();   // addClip (clipe) / removeClip (null)

  const atRest = (fn) => withRestPose({ root, owned, rest, restRotation, sockets, bones }, fn);
  const applyEdits = (c) => { for (const [n, v] of edits) { if (v) c[n] = v; else delete c[n]; } return c; };
  const pathTo = (o) => { const p = []; for (let x = o; x && x !== root; x = x.parent) p.unshift(x.name); return p.join('/'); };
  const drop = (g) => { if (cc && g.userData.cacheKey) cc.geometries.release(g.userData.cacheKey); else g.dispose(); };
  const geometryOf = (part) => {
    const make = () => part.voxels.geometry({ size: S, origin: 'none', bakeNoise: bake });
    const g = cc ? cc.geometries.get(part.key, make) : make();
    g.userData[cc ? 'cacheKey' : 'contentKey'] = part.key;
    g.userData.shapeKey = part.shape;
    return g;
  };

  /**
   * Põe o personagem no estado de um esqueleto resolvido (na criação, a partir do nada). Nada é alterado antes de
   * tudo estar resolvido e desenhado: um erro na definição deixa o personagem como estava.
   */
  function sync(sk, parts, src) {
    const meshes = [], touched = new Set(), moves = new Set();
    let shapeChanged = false;
    /** @type {Map<THREE.Object3D, THREE.Object3D | null>} último filho já posto em cada pai */ const last = new Map();
    const alive = new Set();
    for (const d of sk.bones) {
      alive.add(d.name);
      const parent = d.parent ? bones.get(d.parent) : root;
      let b = bones.get(d.name);
      const entered = !b;
      if (!b) { b = spareBones.get(d.name) || new THREE.Group(); spareBones.delete(d.name); b.name = d.name; bones.set(d.name, b); owned.set(b, []); }
      if (b.parent !== parent) insertChild(parent, b, last.get(parent) || (owned.get(parent) || [])[0] || null);
      last.set(parent, b);
      const pos = new THREE.Vector3(d.pivot[0] * S, d.pivot[1] * S, d.pivot[2] * S);
      const q = d.rotation ? eulerQuaternion(d.rotation) : new THREE.Quaternion();
      const oldPos = rest.get(b), oldQ = restRotation.get(b);
      const moved = !entered && !(oldPos.equals(pos) && oldQ.equals(q));
      if (entered) { b.position.copy(pos); b.quaternion.copy(q); b.scale.set(1, 1, 1); }
      else {   // um osso animado agora só é mexido no que mudou
        if (!oldPos.equals(pos)) b.position.copy(pos);
        if (!oldQ.equals(q)) b.quaternion.copy(q);
      }
      rest.set(b, pos); restRotation.set(b, q);
      if (entered || moved) { moves.add(b); meshes.push((entered ? '+' : '~') + pathTo(b)); touched.add(d.name); shapeChanged = true; }

      // malha: só muda se o conteúdo (voxels e cores) mudou
      const part = parts.get(d.name);
      let mesh = owned.get(b)[0];
      const old = mesh ? mesh.geometry : null;
      const same = old && part && (old.userData.cacheKey || old.userData.contentKey) === part.key;
      if (!same && (old || part)) {
        touched.add(d.name);
        if (!old || !part || old.userData.shapeKey !== part.shape) shapeChanged = true;
        if (part) {
          const g = geometryOf(part);
          if (mesh) mesh.geometry = g;
          else {
            mesh = new THREE.Mesh(g, mats); mesh.name = 'Malha_' + d.name;
            mesh.castShadow = true; mesh.receiveShadow = true;
            insertChild(b, mesh, null); owned.set(b, [mesh]);
          }
          meshes.push(pathTo(mesh));
        } else { meshes.push('-' + pathTo(mesh)); b.remove(mesh); owned.set(b, []); }
        if (old) drop(old);
      }
      if (src && part) src.set(owned.get(b)[0].geometry, { kind: 'voxels', voxels: part.voxels, key: part.key });
    }

    // nós de encaixe já criados: seguem o encaixe (que pode ter mudado de osso ou de lugar) ou são guardados
    const nodes = new Map(spareNodes);
    for (const { socket, node } of socketNodes(bones, sockets)) nodes.set(socketNode(socket), node);
    const before = new Map(sockets.map((s) => [socketNode(s), s]));
    for (const s of sk.sockets) {
      const name = socketNode(s), node = nodes.get(name), was = before.get(name);
      if (!node) continue;
      nodes.delete(name); spareNodes.delete(name);
      const bone = bones.get(s.bone);
      const stays = node.parent === bone && was && typeof s.position !== 'function' && sameJSON([was.position, was.rotation], [s.position, s.rotation]);
      if (!stays) { bone.add(node); restSocketNode(node, s); }
    }
    for (const [name, node] of nodes) { node.removeFromParent(); spareNodes.set(name, node); }

    for (const [name, b] of [...bones]) {
      if (alive.has(name)) continue;
      meshes.push('-' + pathTo(b)); touched.add(name); shapeChanged = true;
    }
    for (const [name, b] of [...bones]) {
      if (alive.has(name)) continue;
      for (const me of owned.get(b)) { b.remove(me); drop(me.geometry); }
      b.removeFromParent();
      bones.delete(name); owned.delete(b); rest.delete(b); restRotation.delete(b); spareBones.set(name, b);
    }
    sockets = sk.sockets; collision = sk.collision;
    return { meshes, parts: [...touched], shapeChanged, moves };
  }

  /**
   * Prende, troca e tira as armas da configuração (só os encaixes que mudaram; o que o jogo prendeu com mountWeapons em
   * outros fica). Devolve os nós dos encaixes que mudaram e se algum clipe pode mudar.
   */
  function arm(before = {}, after = {}) {
    const names = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((n) => !sameJSON(before[n], after[n]));
    const items = {}, meshes = [];
    for (const n of names) {
      if (sockets.some((s) => s.name === n)) { items[n] = after[n] || null; continue; }
      const node = spareNodes.get(socketNode({ name: n, type: '', bone: '', node: weaponNodes.get(n) }));   // o encaixe sumiu (cauda mais curta): a arma some com ele
      if (node) { for (const c of [...node.children]) { node.remove(c); c.traverse((o) => { if (/** @type {any} */ (o).isMesh) /** @type {any} */ (o).geometry.dispose(); }); } }
    }
    if (Object.keys(items).length) mountWeapons(root, sockets, items, { bake });
    for (const s of sockets) if (after[s.name]) weaponNodes.set(s.name, socketNode(s));
    for (const n of names) meshes.push((after[n] ? (before[n] ? '~' : '+') : '-') + 'arma:' + n);
    return { meshes, clips: names.some((n) => !before[n] || !after[n] || before[n].id !== after[n].id) };
  }
  /** @type {Map<string, string>} encaixe → nó, dos que já tiveram arma da configuração */ const weaponNodes = new Map();

  /** Aplica uma configuração normalizada. */
  function apply(next, src) {
    const sk = rig.resolve(next), parts = drawParts(rig, sk, bake);
    const fields = [...new Set([...Object.keys(cfg), ...Object.keys(next)])].filter((k) => !sameJSON(cfg[k], next[k]));
    const measuresChanged = !sameJSON(m, sk.m);
    const r = sync(sk, parts, src), armed = arm(cfg.weapons, next.weapons);
    r.meshes.push(...armed.meshes);
    replaceValues(cfg, next); replaceValues(m, sk.m);
    root.name = cfg.name;
    if (r.shapeChanged) {
      const box = new THREE.Box3(), one = new THREE.Box3();
      atRest(() => { for (const list of owned.values()) for (const me of list) box.union(one.copy(me.geometry.boundingBox).applyMatrix4(me.matrixWorld)); });
      heightMeters = box.isEmpty() ? 0 : box.max.y;
    }
    if (armed.clips || r.shapeChanged || measuresChanged || fields.some((f) => clipFields.includes(f))) {
      const made = rebuildClips({ root, m, cfg, create: () => rig.clips.create(root, m, cfg), cache: cc, key: clipKey, previous: baseClips, previousKey: clipsKey, atRest });
      baseClips = made.clips; clipsKey = made.key;
      clips = applyEdits({ ...baseClips });
    }
    root.updateMatrixWorld(true);
    return { fields, ...r };
  }

  /**
   * O AnimationMixer guarda a pose que cada osso tinha ao começar a tocar (volta a ela ao parar, e mistura com ela num
   * fade). Nos ossos que mudaram de lugar, essa pose passa a ser a de repouso nova.
   */
  function refreshMixer(mixer, moved) {
    const active = (/** @type {any} */ (mixer)._bindings || []).filter((b) => moved.has(b.binding.node));
    if (active.length) atRest(() => active.forEach((b) => b.saveOriginalState()));
  }

  apply(rig.normalize(input, warnings), sources);

  /** @type {RigCharacter} */
  const character = {
    group: root, config: cfg, measurements: m, rig, cache: cc,
    get clips() { return clips; },
    get sockets() { return sockets; },
    get collision() { return collision; },
    get weapons() {
      const out = {};
      for (const { socket, node } of socketNodes(bones, sockets)) {
        const mesh = cfg.weapons && cfg.weapons[socket.name] && node.children.find((c) => /** @type {any} */ (c).isMesh);
        if (mesh) out[socket.name] = /** @type {THREE.Mesh} */ (mesh);
      }
      return out;
    },
    get heightMeters() { return heightMeters; },
    addClip(clip) {
      if (!clip || !clip.name) throw new TypeError('addClip: o clipe precisa de um nome');
      edits.set(clip.name, clip); clips[clip.name] = clip; return clip;
    },
    removeClip(name) {
      const had = character.hasClip(name);
      edits.set(name, null); delete clips[name]; return had;
    },
    hasClip: (name) => Object.prototype.hasOwnProperty.call(clips, name),
    setPart(group, values, options) {
      checkGroupFields(rig.groups, group, values, { free: RIG_FREE_FIELDS });
      return character.updateConfig(values, options);   // pela propriedade: buildCharacterLOD a estende
    },
    updateConfig(values, options = {}) {
      if (disposed) throw new Error('updateConfig: personagem já descartado (dispose)');
      const t0 = performance.now(), previousClips = clips;
      const r = apply(rig.normalize({ ...cfg, ...values }, options.warnings), options.sources);
      const changedClips = changedClipNames(previousClips, clips);
      const actions = options.mixer && changedClips.length ? swapClipActions(options.mixer, previousClips, clips, root) : null;
      if (options.mixer) refreshMixer(options.mixer, r.moves);
      return { fields: r.fields, parts: r.parts, meshes: r.meshes, clipsChanged: changedClips.length > 0, changedClips, clips, previousClips, actions, ms: performance.now() - t0 };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      const seen = new Set();
      const release = (o) => {
        if (!o.isMesh || !o.geometry) return;
        if (cc && o.geometry.userData.cacheKey) cc.geometries.release(o.geometry.userData.cacheKey);   // uma referência por malha
        else if (!seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); }
      };
      for (const o of [root, ...spareBones.values(), ...spareNodes.values()]) o.traverse(release);
      if (clipsKey) { cc.releaseClips(clipsKey); clipsKey = null; }
    },
  };
  return character;
}
