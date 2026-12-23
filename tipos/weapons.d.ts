/**
 * Pontos da arma (padrão do arquétipo + os da definição), em voxels.
 * @param {WeaponDefinition} def
 * @returns {Record<string, Vec3>}
 */
export function weaponPoints(def: WeaponDefinition): Record<string, Vec3>;
/**
 * Confere se uma definição segue o arquétipo. Devolve a lista de erros (vazia = válida).
 * Erros: arquétipo inexistente, construir ausente ou sem voxels, voxels fora do envelope,
 * nenhum voxel na pegada (e na pegada secundária das armas de duas mãos), pontos fora do envelope.
 * @param {WeaponDefinition} def
 * @returns {string[]}
 */
export function validateWeapon(def: WeaponDefinition): string[];
/**
 * Valida e registra uma arma; ela passa a aparecer em listWeapons() (e nas opções dos criadores).
 * Uma arma com o mesmo id substitui a anterior. Lança um erro com a lista de problemas se for inválida.
 * @param {WeaponDefinition} def
 * @returns {WeaponDefinition}
 */
export function registerWeapon(def: WeaponDefinition): WeaponDefinition;
/**
 * Armas registradas (todas ou de um arquétipo), na ordem de registro.
 * @param {string} [archetypeId]
 * @returns {Array<{ id: string, name: string, archetype: string, hands: string }>}
 */
export function listWeapons(archetypeId?: string): Array<{
    id: string;
    name: string;
    archetype: string;
    hands: string;
}>;
/**
 * Definição registrada (ou undefined).
 * @param {string} id
 * @returns {WeaponDefinition | undefined}
 */
export function weaponDefinition(id: string): WeaponDefinition | undefined;
/**
 * Definições registradas, na ordem de registro (as próprias definições, não cópias).
 * @returns {WeaponDefinition[]}
 */
export function weaponDefinitions(): WeaponDefinition[];
/**
 * A arma "básica" de um arquétipo: a registrada com o id igual ao do arquétipo, senão a primeira registrada dele.
 * @param {string} archetypeId
 * @returns {WeaponDefinition | undefined}
 */
export function basicWeapon(archetypeId: string): WeaponDefinition | undefined;
/**
 * Cria a malha de uma arma registrada, sozinha (para mostrar no chão, "pegar item", ou prender num encaixe).
 * A malha está no sistema de encaixe (origem no centro da pegada, 1 voxel = 2,5 cm).
 * @param {string} id
 * @param {WeaponBuildOptions} [options]
 * @returns {{ mesh: THREE.Mesh, points: Record<string, THREE.Vector3> }} pontos em metros, locais à malha
 */
export function createWeapon(id: string, options?: WeaponBuildOptions): {
    mesh: THREE.Mesh;
    points: Record<string, THREE.Vector3>;
};
/**
 * Rotação fixa da malha da arma dentro do nó do encaixe (eixos da pose do arquétipo para o tipo de encaixe).
 * @param {Archetype} a
 * @param {'right' | 'left'} side
 * @param {string} [type] tipo de encaixe (padrão 'hand')
 * @returns {THREE.Quaternion}
 */
export function mountQuaternion(a: Archetype, side: "right" | "left", type?: string): THREE.Quaternion;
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
export function normalizeSocketWeapons(weapons: Record<string, SocketWeapon | string | null | undefined> | null | undefined, sockets: readonly SocketDefinition[], warnings?: string[]): Record<string, SocketWeapon & {
    archetype: string;
}>;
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
export function mountWeapons(group: THREE.Object3D, sockets: readonly SocketDefinition[], items?: Record<string, SocketItem | null>, { bake, warnings }?: {
    bake?: number;
    warnings?: string[];
}): Record<string, THREE.Mesh | null>;
/**
 * Arma de um encaixe na configuração (JSON). `archetype` é gravado por normalizeSocketWeapons: se a arma não estiver
 * registrada ao reabrir, vale a básica do arquétipo.
 */
export type SocketWeapon = SocketItem & {
    archetype?: string;
};
/**
 * O que prender num encaixe.
 */
export type SocketItem = {
    /**
     * arma registrada
     */
    id: string;
    color1?: string;
    color2?: string;
    seed?: number;
};
export type Archetype = import("./archetypes.js").Archetype;
export type SocketDefinition = import("./sockets.js").SocketDefinition;
export type Vec3 = [number, number, number];
export type WeaponBuildOptions = {
    /**
     * metal / lâmina / madeira principal (hex sem #); vazio = cor padrão da arma
     */
    color1?: string;
    /**
     * detalhe / empunhadura
     */
    color2?: string;
    /**
     * para variações determinísticas
     */
    seed?: number;
    /**
     * variação de cor gravada nos vértices (para exportar GLB)
     */
    bake?: number;
};
export type WeaponDefinition = {
    /**
     * ex.: 'espadaFlamejante'
     */
    id: string;
    /**
     * ex.: 'sword2H' (define encaixe, mãos, envelope e animações)
     */
    archetype: string;
    /**
     * texto da interface
     */
    name: string;
    /**
     * voxels no sistema de encaixe
     */
    build: (options: {
        color1: string;
        color2: string;
        seed: number;
    }) => {
        voxels: import("guigo-voxel-engine").Voxels;
    };
    /**
     * cores padrão [cor1, cor2]
     */
    colors?: [string, string];
    /**
     * sobrescreve/acrescenta pontos do arquétipo (voxels)
     */
    points?: Record<string, Vec3>;
    /**
     * ex.: userData para efeitos do jogo
     */
    onCreate?: (mesh: THREE.Mesh) => void;
};
import * as THREE from 'three';
