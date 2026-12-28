/**
 * Suavização opcional por chave: o trecho que CHEGA a uma chave com `ease` ('in' | 'out' | 'inOut') ganha chaves
 * intermediárias (EASE_RATE por segundo) com os ângulos (graus, Euler) e o osso raiz seguindo a curva. Chaves sem
 * `ease` (ou 'linear') ficam como estão: o three.js interpola linearmente entre elas.
 * @param {ClipKey[]} keys
 * @returns {ClipKey[]}
 */
export function easeKeys(keys: ClipKey[]): ClipKey[];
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
export function clipBuilder({ has, tracked, rootBone, rootPosition, restRotation }: ClipBuilderOptions): ClipBuilder;
/**
 * Pose de uma cadeia de ossos (cauda, pescoço, tentáculo) para qualquer número de segmentos: `{ Cauda1: […], … }`,
 * para usar em `ClipKey.p` (`p: { ...chainPose(chains.Cauda, (t, i) => [0, 20 * Math.sin(fase - i), 0]) }`).
 * @param {string[]} names ossos da base à ponta
 * @param {(t: number, i: number, n: number) => number[]} rotation graus do segmento i (t: 0 na base, 1 na ponta)
 * @returns {Record<string, number[]>}
 */
export function chainPose(names: string[], rotation: (t: number, i: number, n: number) => number[]): Record<string, number[]>;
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
export function createClipRegistry<C = BaseClipContext>({ context, finish, registerName }?: ClipRegistryOptions<C>): ClipRegistry<C>;
export namespace EASINGS {
    export function linear(u: any): any;
    export function _in(u: any): number;
    export { _in as in };
    export function out(u: any): number;
    export function inOut(u: any): number;
}
/** Quadros intermediários por segundo num trecho suavizado. */
export const EASE_RATE: 30;
export type ClipBuilderOptions = {
    /**
     * Diz se o osso existe no personagem (trilhas de ossos ausentes são omitidas).
     */
    has: (boneName: string) => boolean;
    /**
     * Ossos que sempre ganham trilha de rotação (em repouso, rotação 0, quando a chave não os
     * cita), depois dos citados nas chaves. Assim um clipe novo "zera" os ossos que o anterior deixou girados.
     */
    tracked?: string[];
    /**
     * Osso cuja posição é animada por `x`, `y`, `z` das chaves (trilha `<rootBone>.position`,
     * sempre a última). Sem ele, o clipe só tem rotações.
     */
    rootBone?: string;
    /**
     * Posição de repouso do osso raiz, em metros (padrão 0, 0, 0).
     */
    rootPosition?: [number, number, number];
    /**
     * Rotação de repouso (graus, Euler XYZ) dos ossos que têm uma: as
     * rotações das chaves são aplicadas sobre ela (a chave [0, 0, 0] é a pose de repouso).
     */
    restRotation?: Record<string, number[]>;
};
/**
 * Contexto mínimo que toda fábrica recebe (o `context` do registro acrescenta o que o esqueleto oferece).
 */
export type BaseClipContext = {
    /**
     * Grupo do personagem (os ossos são descendentes dele).
     */
    root: THREE.Object3D;
    /**
     * Medidas do personagem.
     */
    m: object;
    /**
     * Configuração normalizada. Só leitura.
     */
    cfg: object;
    /**
     * Diz se o osso existe neste personagem.
     */
    has: (boneName: string) => boolean;
    /**
     * Monta um `THREE.AnimationClip` a partir de chaves.
     */
    clip: ClipBuilder;
};
export type ClipFactory<C = BaseClipContext> = (ctx: C) => Record<string, THREE.AnimationClip | import("./lazyClips.js").LazyClip>;
export type ClipFactoryOptions<C = BaseClipContext> = {
    /**
     * Nome da fábrica (identifica-a em `unregister`/`list`; registrar o mesmo nome de novo a substitui). Padrão: `factory-N`.
     */
    name?: string;
    /**
     * Condição: a fábrica só vale para o personagem quando devolve verdadeiro. Padrão: sempre.
     */
    when?: (ctx: C) => boolean;
    /**
     * Quem vence quando duas fábricas devolvem o mesmo clipe: a de maior prioridade. Padrão 0. Empate: vence a registrada por último, com aviso no console.
     */
    priority?: number;
};
export type ClipFactoryInfo = {
    name: string;
    priority: number;
    /**
     * Tem `when`.
     */
    conditional: boolean;
};
export type ClipRegistry<C = BaseClipContext> = {
    /**
     * Registra uma fábrica de clipes.
     */
    register: (factory: ClipFactory<C>, options?: ClipFactoryOptions<C>) => void;
    /**
     * Remove uma fábrica pelo nome; devolve se existia.
     */
    unregister: (name: string) => boolean;
    /**
     * Fábricas registradas, da menor para a maior prioridade (a última vence).
     */
    list: () => ClipFactoryInfo[];
    /**
     * Registro de
     * todos os clipes de um personagem. Os que a fábrica adiou (devolveu como função) são criados no primeiro acesso, com
     * a árvore de ossos como está agora (veja lazyClips.js).
     */
    create: (root: THREE.Object3D, m: object, cfg?: object) => Record<string, THREE.AnimationClip>;
    /**
     * muda a cada register/unregister (para a chave de um cache de clipes)
     */
    version: number;
};
export type ClipRegistryOptions<C = BaseClipContext> = {
    /**
     * Monta o contexto das fábricas (uma vez por
     * `create`). Padrão: `{ root, m, cfg, has, bones, clip }`, com `clip` sem osso raiz e `bones` = nomes de todos os nós.
     */
    context?: (root: THREE.Object3D, m: object, cfg: object) => C;
    /**
     * Ajusta os clipes prontos (no lugar).
     * Um clipe adiado passa por ele sozinho, ao ser criado.
     */
    finish?: (clips: Record<string, THREE.AnimationClip>, ctx: C) => void;
    /**
     * Nome usado nas mensagens de erro de `register` (padrão 'registerClips').
     */
    registerName?: string;
};
/**
 * Chave de animação passada a um construtor de clipes (`clipBuilder`).
 */
export type ClipKey = {
    /**
     * Tempo da chave em segundos (crescente, de 0 até a duração).
     */
    t: number;
    /**
     * Deslocamento lateral do osso raiz em metros (somado à posição de repouso).
     */
    x?: number;
    /**
     * Deslocamento vertical do osso raiz em metros (somado à posição de repouso; negativo agacha).
     */
    y?: number;
    /**
     * Deslocamento do osso raiz para a frente em metros.
     */
    z?: number;
    /**
     * Pose: `{ Osso: [rx, ry, rz] }` em graus (Euler XYZ local). Ossos omitidos voltam a [0, 0, 0] nesta chave.
     */
    p: Record<string, number[]>;
    /**
     * Curva do trecho que chega a esta chave (opcional; padrão: linear). 'in' acelera, 'out' desacelera, 'inOut' as duas; o trecho ganha chaves intermediárias (30 por segundo).
     */
    ease?: "linear" | "in" | "out" | "inOut";
};
/**
 * `clip(nome, duração, chaves, repete = true)`: `repete = false` marca um clipe de uma vez só
 * (`clip.userData.loop === false`: o jogo deve usar `LoopOnce` + `clampWhenFinished`).
 */
export type ClipBuilder = (name: string, duration: number, keys: ClipKey[], loop?: boolean) => THREE.AnimationClip;
import * as THREE from 'three';
