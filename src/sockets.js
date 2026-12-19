// sockets.js — encaixes nomeados: lugares de um esqueleto onde se prende algo (arma, carga, enfeite).
//
// Um personagem (ou criatura) declara os seus encaixes: cada um fica num osso, numa posição e orientação dentro
// dele, e tem um TIPO que diz que poses servem ali. O humanoide declara 'maoD' e 'maoE' (tipo 'hand'), 'costas'
// ('back') e 'cintura' ('belt'); um cachorro declararia 'boca' ('mouth'), um dragão 'cauda' ('tail').
//
//   const ENCAIXES = defineSockets([
//     { name: 'boca', type: 'mouth', bone: 'Cabeca', position: [0, 3, 6] },
//     { name: 'cauda', type: 'tail', bone: 'Cauda3', position: [0, 0, -4], rotation: [90, 0, 0] },
//   ]);
//
// O que é preso a um encaixe fica num nó próprio (`node`, um THREE.Group filho do osso, na posição e orientação do
// encaixe). As animações podem girar esse nó (o "pulso"); a malha da arma é filha dele, girada pela pose do
// arquétipo para o tipo do encaixe (archetypes.js).

import * as THREE from 'three';
import { S, isVec3 } from './common.js';

/** @typedef {[number, number, number]} Vec3 */

/**
 * Tipos de encaixe conhecidos (outros nomes também valem: o tipo só precisa bater com a pose do arquétipo).
 * @type {readonly string[]}
 */
export const SOCKET_TYPES = Object.freeze(['hand', 'mouth', 'tail', 'tentacle', 'back', 'belt', 'head']);

/**
 * @typedef {object} SocketDefinition
 * @property {string} name nome do encaixe (único no personagem), ex.: 'maoD', 'boca'
 * @property {string} type tipo do encaixe: 'hand', 'mouth', 'tail', 'tentacle', 'back', 'belt'… (veja SOCKET_TYPES)
 * @property {string} bone osso onde o encaixe fica, ex.: 'AntebracoD'
 * @property {Vec3 | ((bone: THREE.Object3D) => THREE.Vector3)} [position] posição no sistema do osso: em voxels
 *   (padrão 0, 0, 0), ou uma função que recebe o osso e devolve a posição em metros (para encaixes que dependem do
 *   corpo montado, como o punho do humanoide)
 * @property {Vec3} [rotation] orientação do encaixe dentro do osso, em graus (Euler XYZ). Padrão: a do osso.
 * @property {'right' | 'left'} [side] lado do corpo (as poses de arquétipo são escritas para um lado e espelhadas
 *   em X para o outro). Padrão 'right'.
 * @property {string} [node] nome do nó criado para o que for preso (padrão 'Encaixe_' + name). O humanoide usa
 *   'ArmaD' / 'ArmaE', os nomes que as animações giram.
 */

/**
 * Confere e completa uma lista de encaixes (nome, tipo e osso obrigatórios; nomes e nós únicos). Lança um erro com
 * a lista de problemas. Devolve uma cópia congelada, com `side` e `node` preenchidos.
 * @param {SocketDefinition[]} list
 * @returns {readonly Required<Pick<SocketDefinition, 'name' | 'type' | 'bone' | 'side' | 'node'>>[] & SocketDefinition[]}
 */
export function defineSockets(list) {
  const errors = [], names = new Set(), nodes = new Set();
  const out = (list || []).map((s, i) => {
    const id = s && s.name ? `"${s.name}"` : `#${i}`;
    if (!s || typeof s !== 'object') { errors.push(`encaixe ${id}: definição ausente`); return s; }
    if (!s.name || typeof s.name !== 'string') errors.push(`encaixe ${id}: nome ausente`);
    if (!s.type || typeof s.type !== 'string') errors.push(`encaixe ${id}: tipo ausente`);
    if (!s.bone || typeof s.bone !== 'string') errors.push(`encaixe ${id}: osso ausente`);
    if (s.position !== undefined && typeof s.position !== 'function' && !isVec3(s.position)) errors.push(`encaixe ${id}: posição inválida`);
    if (s.rotation !== undefined && !isVec3(s.rotation)) errors.push(`encaixe ${id}: rotação inválida`);
    if (s.side !== undefined && s.side !== 'right' && s.side !== 'left') errors.push(`encaixe ${id}: lado deve ser 'right' ou 'left'`);
    const node = s.node || 'Encaixe_' + s.name;
    if (names.has(s.name)) errors.push(`encaixe ${id}: nome repetido`);
    if (nodes.has(node)) errors.push(`encaixe ${id}: nó "${node}" repetido`);
    names.add(s.name); nodes.add(node);
    return Object.freeze({ ...s, side: s.side || 'right', node });
  });
  if (errors.length) throw new Error('encaixes inválidos:\n - ' + errors.join('\n - '));
  return /** @type {any} */ (Object.freeze(out));
}

/**
 * Encaixe pelo nome (ou undefined).
 * @param {readonly SocketDefinition[]} sockets
 * @param {string} name
 * @returns {SocketDefinition | undefined}
 */
export function findSocket(sockets, name) { return sockets.find((s) => s.name === name); }

/**
 * Encaixes de um tipo, na ordem declarada.
 * @param {readonly SocketDefinition[]} sockets
 * @param {string} type
 * @returns {SocketDefinition[]}
 */
export function socketsOfType(sockets, type) { return sockets.filter((s) => s.type === type); }

/** Nome do nó de um encaixe (o grupo criado no osso para o que for preso). */
export const socketNode = (socket) => socket.node || 'Encaixe_' + socket.name;

/**
 * Posição do encaixe no sistema do osso, em metros.
 * @param {SocketDefinition} socket
 * @param {THREE.Object3D} bone o osso do encaixe
 * @returns {THREE.Vector3}
 */
export function socketPosition(socket, bone) {
  const p = socket.position;
  if (typeof p === 'function') return p(bone);
  return p ? new THREE.Vector3(p[0] * S, p[1] * S, p[2] * S) : new THREE.Vector3();
}

/**
 * Orientação de repouso do nó do encaixe dentro do osso.
 * @param {SocketDefinition} socket
 * @returns {THREE.Quaternion}
 */
export function socketQuaternion(socket) {
  const q = new THREE.Quaternion();
  const r = socket.rotation;
  if (r && (r[0] || r[1] || r[2])) q.setFromEuler(new THREE.Euler(r[0] * Math.PI / 180, r[1] * Math.PI / 180, r[2] * Math.PI / 180));
  return q;
}

/**
 * Põe o nó de um encaixe na pose de repouso (posição e orientação do encaixe, escala 1). O nó já deve estar no osso.
 * @param {THREE.Object3D} node
 * @param {SocketDefinition} socket
 */
export function restSocketNode(node, socket) {
  node.position.copy(socketPosition(socket, node.parent));
  node.quaternion.copy(socketQuaternion(socket));
  node.scale.set(1, 1, 1);
}

/**
 * Nós de encaixe presentes num personagem (os grupos criados por `mountWeapons`, ou pelo jogo com o mesmo nome),
 * na ordem dos encaixes. Procura só entre os filhos diretos do osso de cada encaixe.
 * @param {THREE.Object3D | Map<string, THREE.Object3D>} bones raiz do personagem ou mapa nome → osso
 * @param {readonly SocketDefinition[]} sockets
 * @returns {{ socket: SocketDefinition, node: THREE.Object3D }[]}
 */
export function socketNodes(bones, sockets) {
  const get = bones instanceof Map ? (n) => bones.get(n) : (n) => bones.getObjectByName(n);
  const out = [];
  for (const socket of sockets) {
    const b = get(socket.bone), name = socketNode(socket);
    const node = b && b.children.find((c) => c.name === name);
    if (node) out.push({ socket, node });
  }
  return out;
}
