// weapons.js — registro de armas (básicas e personalizadas), validação, criação da malha e encaixe em encaixes
// nomeados de um personagem já montado.
//
//   import { registerWeapon, createWeapon, mountWeapons, defineSockets } from 'guigo-voxel-rig';
//   registerWeapon({ id: 'minhaEspada', archetype: 'sword1H', name: 'Minha espada',
//                   build: ({ color1, color2 }) => ({ voxels }) });
//   mountWeapons(grupo, ENCAIXES, { boca: { id: 'minhaEspada' } });
//
// No encaixe, a arma fica num nó próprio (o `node` do encaixe, ex.: 'ArmaD' no humanoide, filho do osso, na
// posição do encaixe). As animações giram esse nó (o "pulso"); com a rotação zero, a arma segue a pose do
// arquétipo para o tipo do encaixe. A malha da arma é filha desse nó e leva em userData:
//   { weapon, archetype, side, points: { nome: THREE.Vector3 (metros, local à malha) }, envelope }
// O arco tem ainda a corda ('CordaSup', 'CordaInf') e a flecha ('Flecha'), montadas pelo `decorate` do arquétipo.

import * as THREE from 'three';
import { S } from './common.js';
import { ARCHETYPES, mountForSide, mountOffset, canMount } from './archetypes.js';
import { weaponVoxelMesh } from './weaponMesh.js';
import { socketNode, socketPosition, socketQuaternion } from './sockets.js';

/** @typedef {import('./archetypes.js').Archetype} Archetype */
/** @typedef {import('./sockets.js').SocketDefinition} SocketDefinition */
/** @typedef {[number, number, number]} Vec3 */

/**
 * @typedef {object} WeaponBuildOptions
 * @property {string} [color1] metal / lâmina / madeira principal (hex sem #); vazio = cor padrão da arma
 * @property {string} [color2] detalhe / empunhadura
 * @property {number} [seed] para variações determinísticas
 * @property {number} [bake] variação de cor gravada nos vértices (para exportar GLB)
 */

/**
 * @typedef {object} WeaponDefinition
 * @property {string} id ex.: 'espadaFlamejante'
 * @property {string} archetype ex.: 'sword2H' (define encaixe, mãos, envelope e animações)
 * @property {string} name texto da interface
 * @property {(options: { color1: string, color2: string, seed: number }) => { voxels: import('guigo-voxel-engine').Voxels }} build voxels no sistema de encaixe
 * @property {[string, string]} [colors] cores padrão [cor1, cor2]
 * @property {Record<string, Vec3>} [points] sobrescreve/acrescenta pontos do arquétipo (voxels)
 * @property {(mesh: THREE.Mesh) => void} [onCreate] ex.: userData para efeitos do jogo
 */

const WEAPONS = new Map();
const DEFAULT_COLORS = ['B9C1CA', '6B4423'];

// ---------------------------------------------------------------------------------------
// validação e registro
// ---------------------------------------------------------------------------------------
const insideBox = (p, min, max) => p[0] >= min[0] && p[1] >= min[1] && p[2] >= min[2] && p[0] <= max[0] && p[1] <= max[1] && p[2] <= max[2];

/**
 * Pontos da arma (padrão do arquétipo + os da definição), em voxels.
 * @param {WeaponDefinition} def
 * @returns {Record<string, Vec3>}
 */
export function weaponPoints(def) {
  const a = ARCHETYPES[def.archetype];
  return { ...(a ? a.points : {}), ...(def.points || {}) };
}

/**
 * Confere se uma definição segue o arquétipo. Devolve a lista de erros (vazia = válida).
 * Erros: arquétipo inexistente, construir ausente ou sem voxels, voxels fora do envelope,
 * nenhum voxel na pegada (e na pegada secundária das armas de duas mãos), pontos fora do envelope.
 * @param {WeaponDefinition} def
 * @returns {string[]}
 */
export function validateWeapon(def) {
  const errors = [];
  if (!def || typeof def !== 'object') return ['definição ausente'];
  if (!def.id || typeof def.id !== 'string') errors.push('id ausente');
  if (!def.name) errors.push('nome ausente');
  const a = ARCHETYPES[def.archetype];
  if (!a) { errors.push(`arquétipo inexistente: "${def.archetype}" (use ${Object.keys(ARCHETYPES).join(', ')})`); return errors; }
  if (typeof def.build !== 'function') { errors.push('construir ausente'); return errors; }
  let voxels;
  try { voxels = def.build({ color1: (def.colors || DEFAULT_COLORS)[0], color2: (def.colors || DEFAULT_COLORS)[1], seed: 1 })?.voxels; }
  catch (e) { errors.push('construir falhou: ' + e.message); return errors; }
  if (!voxels || !voxels.cells || !voxels.cells.size) { errors.push('construir não devolveu voxels'); return errors; }
  const { min, max } = a.envelope;
  let outside = 0, example = null, inGrip = false, inSecondary = false;
  const sec = a.hands === 'both' && a.secondaryGrip;
  for (const { x, y, z } of voxels.cells.values()) {
    if (x < min[0] || y < min[1] || z < min[2] || x + 1 > max[0] || y + 1 > max[1] || z + 1 > max[2]) { outside++; example = example || [x, y, z]; }
    if (x >= a.grip.min[0] && x < a.grip.max[0] && y >= a.grip.min[1] && y < a.grip.max[1] && z >= a.grip.min[2] && z < a.grip.max[2]) inGrip = true;
    if (sec && Math.abs(x + 0.5 - sec[0]) <= 1 && Math.abs(y + 0.5 - sec[1]) <= 2 && Math.abs(z + 0.5 - sec[2]) <= 1) inSecondary = true;
  }
  if (outside) errors.push(`${outside} voxel(s) fora do envelope de ${a.id} (min ${min.join(',')} / max ${max.join(',')}), ex.: ${example.join(',')}`);
  if (!inGrip) errors.push(`nenhum voxel na pegada (x ${a.grip.min[0]}..${a.grip.max[0]}, y ${a.grip.min[1]}..${a.grip.max[1]}, z ${a.grip.min[2]}..${a.grip.max[2]})`);
  if (sec && !inSecondary) errors.push(`nenhum voxel na pegada secundária (${sec.join(',')})`);
  for (const [name, p] of Object.entries(weaponPoints(def))) {
    if (!Array.isArray(p) || p.length !== 3 || p.some((v) => !Number.isFinite(v))) errors.push(`ponto "${name}" inválido`);
    else if (!insideBox(p, min, max)) errors.push(`ponto "${name}" (${p.join(',')}) fora do envelope`);
  }
  return errors;
}

/**
 * Valida e registra uma arma; ela passa a aparecer em listWeapons() (e nas opções dos criadores).
 * Uma arma com o mesmo id substitui a anterior. Lança um erro com a lista de problemas se for inválida.
 * @param {WeaponDefinition} def
 * @returns {WeaponDefinition}
 */
export function registerWeapon(def) {
  const errors = validateWeapon(def);
  if (errors.length) throw new Error(`arma "${def && def.id}" inválida:\n - ` + errors.join('\n - '));
  WEAPONS.set(def.id, def);
  return def;
}

/**
 * Armas registradas (todas ou de um arquétipo), na ordem de registro.
 * @param {string} [archetypeId]
 * @returns {Array<{ id: string, name: string, archetype: string, hands: string }>}
 */
export function listWeapons(archetypeId) {
  return [...WEAPONS.values()].filter((d) => !archetypeId || d.archetype === archetypeId)
    .map((d) => ({ id: d.id, name: d.name, archetype: d.archetype, hands: ARCHETYPES[d.archetype].hands }));
}

/**
 * Definição registrada (ou undefined).
 * @param {string} id
 * @returns {WeaponDefinition | undefined}
 */
export function weaponDefinition(id) { return WEAPONS.get(id); }

/**
 * Definições registradas, na ordem de registro (as próprias definições, não cópias).
 * @returns {WeaponDefinition[]}
 */
export function weaponDefinitions() { return [...WEAPONS.values()]; }

/**
 * A arma "básica" de um arquétipo: a registrada com o id igual ao do arquétipo, senão a primeira registrada dele.
 * @param {string} archetypeId
 * @returns {WeaponDefinition | undefined}
 */
export function basicWeapon(archetypeId) {
  if (!archetypeId) return undefined;
  const same = WEAPONS.get(archetypeId);
  if (same && same.archetype === archetypeId) return same;
  return [...WEAPONS.values()].find((d) => d.archetype === archetypeId);
}

// ---------------------------------------------------------------------------------------
// malha da arma
// ---------------------------------------------------------------------------------------
/**
 * Cria a malha de uma arma registrada, sozinha (para mostrar no chão, "pegar item", ou prender num encaixe).
 * A malha está no sistema de encaixe (origem no centro da pegada, 1 voxel = 2,5 cm).
 * @param {string} id
 * @param {WeaponBuildOptions} [options]
 * @returns {{ mesh: THREE.Mesh, points: Record<string, THREE.Vector3> }} pontos em metros, locais à malha
 */
export function createWeapon(id, options = {}) {
  const def = WEAPONS.get(id);
  if (!def) throw new Error(`arma não registrada: "${id}"`);
  const a = ARCHETYPES[def.archetype];
  const colors = def.colors || DEFAULT_COLORS;
  const color1 = options.color1 || colors[0], color2 = options.color2 || colors[1];
  const { voxels } = def.build({ color1, color2, seed: options.seed ?? 1 });
  const mesh = weaponVoxelMesh(voxels, options.bake);
  mesh.name = 'Arma_' + def.id;
  const points = {};
  for (const [n, p] of Object.entries(weaponPoints(def))) points[n] = new THREE.Vector3(p[0] * S, p[1] * S, p[2] * S);
  mesh.userData = {
    weapon: def.id, archetype: a.id, points,
    envelope: { min: a.envelope.min.map((v) => v * S), max: a.envelope.max.map((v) => v * S) },
  };
  if (a.decorate) a.decorate(mesh, { def, archetype: a, points: weaponPoints(def), options });
  if (def.onCreate) def.onCreate(mesh);
  return { mesh, points };
}

// ---------------------------------------------------------------------------------------
// encaixe
// ---------------------------------------------------------------------------------------
/**
 * Rotação fixa da malha da arma dentro do nó do encaixe (eixos da pose do arquétipo para o tipo de encaixe).
 * @param {Archetype} a
 * @param {'right' | 'left'} side
 * @param {string} [type] tipo de encaixe (padrão 'hand')
 * @returns {THREE.Quaternion}
 */
export function mountQuaternion(a, side, type = 'hand') {
  const e = mountForSide(a, side, type);
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...e.x), new THREE.Vector3(...e.y), new THREE.Vector3(...e.z));
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

/** Cor RRGGBB válida (com ou sem #), em maiúsculas; senão null. */
const weaponColor = (v) => (typeof v === 'string' && /^#?[0-9a-f]{6}$/i.test(v) ? v.replace('#', '').toUpperCase() : null);

/**
 * Arma de um encaixe na configuração (JSON). `archetype` é gravado por normalizeSocketWeapons: se a arma não estiver
 * registrada ao reabrir, vale a básica do arquétipo.
 * @typedef {SocketItem & { archetype?: string }} SocketWeapon
 */

/**
 * Completa e corrige o campo `weapons` de uma configuração: `{ encaixe: { id, archetype, color1, color2, seed } | id | null }`.
 * Arma não registrada vira a básica do arquétipo salvo (ou do id, se ele for o de um arquétipo); sem ela, o encaixe fica
 * vazio. Também ficam vazios os encaixes que não existem e os que não aceitam o arquétipo. Tudo com aviso.
 * @param {Record<string, SocketWeapon | string | null | undefined> | null | undefined} weapons
 * @param {readonly SocketDefinition[]} sockets encaixes do personagem
 * @param {string[]} [warnings] se dado, recebe os avisos (senão eles vão para console.warn)
 * @returns {Record<string, SocketWeapon & { archetype: string }>} na ordem dos encaixes, só os ocupados
 */
export function normalizeSocketWeapons(weapons, sockets, warnings) {
  const warn = (m) => (warnings ? warnings.push(m) : console.warn('[armas] ' + m));
  if (!weapons) return {};
  if (typeof weapons !== 'object' || Array.isArray(weapons)) { warn('weapons deve ser { encaixe: { id } }: ignorado'); return {}; }
  const lost = Object.keys(weapons).filter((n) => weapons[n] && !sockets.some((s) => s.name === n));
  if (lost.length) warn(`encaixe inexistente: ${lost.join(', ')} (há: ${sockets.map((s) => s.name).join(', ') || 'nenhum'}); sem arma`);
  const out = {};
  for (const socket of sockets) {
    const raw = Object.prototype.hasOwnProperty.call(weapons, socket.name) ? weapons[socket.name] : null;
    if (!raw) continue;
    const it = typeof raw === 'string' ? { id: raw } : raw;
    let def = typeof it.id === 'string' ? WEAPONS.get(it.id) : undefined;
    if (!def) {
      const arch = it.archetype || it.id;
      def = basicWeapon(arch);
      if (!def) { warn(`arma "${it.id}" não registrada e arquétipo "${it.archetype || '?'}" sem arma básica: ${socket.name} sem arma`); continue; }
      warn(`arma "${it.id}" não registrada: usando a básica "${def.id}" (${def.archetype}) em ${socket.name}`);
    }
    if (!canMount(ARCHETYPES[def.archetype], socket.type)) { warn(`${def.id} (${def.archetype}) não vai no encaixe ${socket.name} (${socket.type}): sem arma`); continue; }
    const w = out[socket.name] = /** @type {any} */ ({ id: def.id, archetype: def.archetype });
    for (const k of ['color1', 'color2']) {
      if (!it[k]) continue;   // vazio = cor padrão da arma
      const c = weaponColor(it[k]);
      if (c) w[k] = c; else warn(`${socket.name}, ${k} = ${JSON.stringify(it[k])}: não é uma cor (use RRGGBB)`);
    }
    if (Number.isFinite(it.seed)) w.seed = it.seed;
  }
  return out;
}

/** @type {WeakMap<THREE.Object3D, Record<string, THREE.Object3D>>} nós de encaixe guardados, por personagem */
const SPARE_NODES = new WeakMap();

/**
 * O que prender num encaixe.
 * @typedef {object} SocketItem
 * @property {string} id arma registrada
 * @property {string} [color1]
 * @property {string} [color2]
 * @property {number} [seed]
 */

/**
 * Prende armas em encaixes nomeados de um personagem já montado (sem refazer os clipes). Só os encaixes citados em
 * `items` mudam: para cada um (na ordem da lista de encaixes), tira o que estava preso nele (o nó sai do osso e a
 * geometria é descartada) e prende a arma de `items[nome]` (`null` = só esvazia). Os encaixes não citados ficam como
 * estão. O nó que sai é guardado e volta como o MESMO objeto: as ações de um AnimationMixer guardam a ligação das
 * trilhas pelo nome, e um nó novo deixaria a ligação antiga presa ao que saiu.
 * Uma arma cujo arquétipo não tem pose para o tipo do encaixe é ignorada, com aviso.
 * @param {THREE.Object3D} group raiz do personagem
 * @param {readonly SocketDefinition[]} sockets encaixes do personagem
 * @param {Record<string, SocketItem | null>} items o que vai em cada encaixe citado (pelo nome; null = vazio)
 * @param {{ bake?: number, warnings?: string[] }} [options]
 * @returns {Record<string, THREE.Mesh | null>} malha presa em cada encaixe citado (null = vazio)
 */
export function mountWeapons(group, sockets, items = {}, { bake = 0, warnings } = {}) {
  const warn = (m) => (warnings ? warnings.push(m) : console.warn('[armas] ' + m));
  const out = {};
  const spare = SPARE_NODES.get(group) || {};
  SPARE_NODES.set(group, spare);
  const unknown = Object.keys(items).filter((n) => !sockets.some((s) => s.name === n));
  if (unknown.length) warn(`encaixe inexistente: ${unknown.join(', ')}`);
  for (const socket of sockets) {
    if (!(socket.name in items)) continue;
    const nodeName = socketNode(socket);
    out[socket.name] = null;
    const old = group.getObjectByName(nodeName);
    if (old) {
      old.parent.remove(old);
      old.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
      for (const ch of [...old.children]) old.remove(ch);
      spare[nodeName] = old;
    }
    const it = items[socket.name];
    if (!it) continue;
    const bone = group.getObjectByName(socket.bone);
    if (!bone) continue;
    const def = WEAPONS.get(it.id);
    if (!def) { warn(`arma não registrada: "${it.id}" (encaixe ${socket.name})`); continue; }
    const a = ARCHETYPES[def.archetype];
    if (!canMount(a, socket.type)) { warn(`${def.id} (${a.id}) não tem pose para o encaixe ${socket.name} (${socket.type}): ignorada`); continue; }
    const side = socket.side || 'right';
    const { mesh } = createWeapon(def.id, { color1: it.color1, color2: it.color2, seed: it.seed, bake });
    const node = spare[nodeName] || new THREE.Group(); node.name = nodeName;
    delete spare[nodeName];
    node.quaternion.copy(socketQuaternion(socket)); node.scale.set(1, 1, 1);
    node.position.copy(socketPosition(socket, bone));
    mesh.quaternion.copy(mountQuaternion(a, side, socket.type));
    mesh.position.fromArray(mountOffset(a, side, socket.type)).multiplyScalar(S);
    mesh.userData.side = side;
    node.add(mesh); bone.add(node);
    out[socket.name] = mesh;
  }
  return out;
}
