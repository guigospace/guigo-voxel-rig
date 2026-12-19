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
export function defineSockets(list: SocketDefinition[]): readonly Required<Pick<SocketDefinition, "name" | "type" | "bone" | "side" | "node">>[] & SocketDefinition[];
/**
 * Encaixe pelo nome (ou undefined).
 * @param {readonly SocketDefinition[]} sockets
 * @param {string} name
 * @returns {SocketDefinition | undefined}
 */
export function findSocket(sockets: readonly SocketDefinition[], name: string): SocketDefinition | undefined;
/**
 * Encaixes de um tipo, na ordem declarada.
 * @param {readonly SocketDefinition[]} sockets
 * @param {string} type
 * @returns {SocketDefinition[]}
 */
export function socketsOfType(sockets: readonly SocketDefinition[], type: string): SocketDefinition[];
/**
 * Posição do encaixe no sistema do osso, em metros.
 * @param {SocketDefinition} socket
 * @param {THREE.Object3D} bone o osso do encaixe
 * @returns {THREE.Vector3}
 */
export function socketPosition(socket: SocketDefinition, bone: THREE.Object3D): THREE.Vector3;
/**
 * Orientação de repouso do nó do encaixe dentro do osso.
 * @param {SocketDefinition} socket
 * @returns {THREE.Quaternion}
 */
export function socketQuaternion(socket: SocketDefinition): THREE.Quaternion;
/**
 * Põe o nó de um encaixe na pose de repouso (posição e orientação do encaixe, escala 1). O nó já deve estar no osso.
 * @param {THREE.Object3D} node
 * @param {SocketDefinition} socket
 */
export function restSocketNode(node: THREE.Object3D, socket: SocketDefinition): void;
/**
 * Nós de encaixe presentes num personagem (os grupos criados por `mountWeapons`, ou pelo jogo com o mesmo nome),
 * na ordem dos encaixes. Procura só entre os filhos diretos do osso de cada encaixe.
 * @param {THREE.Object3D | Map<string, THREE.Object3D>} bones raiz do personagem ou mapa nome → osso
 * @param {readonly SocketDefinition[]} sockets
 * @returns {{ socket: SocketDefinition, node: THREE.Object3D }[]}
 */
export function socketNodes(bones: THREE.Object3D | Map<string, THREE.Object3D>, sockets: readonly SocketDefinition[]): {
    socket: SocketDefinition;
    node: THREE.Object3D;
}[];
/** @typedef {[number, number, number]} Vec3 */
/**
 * Tipos de encaixe conhecidos (outros nomes também valem: o tipo só precisa bater com a pose do arquétipo).
 * @type {readonly string[]}
 */
export const SOCKET_TYPES: readonly string[];
export function socketNode(socket: any): any;
export type SocketDefinition = {
    /**
     * nome do encaixe (único no personagem), ex.: 'maoD', 'boca'
     */
    name: string;
    /**
     * tipo do encaixe: 'hand', 'mouth', 'tail', 'tentacle', 'back', 'belt'… (veja SOCKET_TYPES)
     */
    type: string;
    /**
     * osso onde o encaixe fica, ex.: 'AntebracoD'
     */
    bone: string;
    /**
     * posição no sistema do osso: em voxels
     * (padrão 0, 0, 0), ou uma função que recebe o osso e devolve a posição em metros (para encaixes que dependem do
     * corpo montado, como o punho do humanoide)
     */
    position?: Vec3 | ((bone: THREE.Object3D) => THREE.Vector3);
    /**
     * orientação do encaixe dentro do osso, em graus (Euler XYZ). Padrão: a do osso.
     */
    rotation?: Vec3;
    /**
     * lado do corpo (as poses de arquétipo são escritas para um lado e espelhadas
     * em X para o outro). Padrão 'right'.
     */
    side?: "right" | "left";
    /**
     * nome do nó criado para o que for preso (padrão 'Encaixe_' + name). O humanoide usa
     * 'ArmaD' / 'ArmaE', os nomes que as animações giram.
     */
    node?: string;
};
export type Vec3 = [number, number, number];
import * as THREE from 'three';
