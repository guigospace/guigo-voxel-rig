/**
 * Troca, num AnimationMixer, as ações dos clipes que mudaram (mesmo nome, outro AnimationClip) por ações dos clipes
 * novos, mantendo tempo (proporcional, se a duração mudou), peso, velocidade, laço, pausa e um fade em curso. As ações
 * velhas param e saem do cache do mixer. Clipes que sumiram têm a ação parada.
 * Só as ações que estão tocando são trocadas na hora; a de um clipe parado é criada quando o mapa é consultado
 * (`get`, `has`, percorrer), para não criar clipes que ninguém está usando.
 * @param {THREE.AnimationMixer} mixer
 * @param {Record<string, THREE.AnimationClip>} before clipes antes da troca (resultado.previousClips)
 * @param {Record<string, THREE.AnimationClip>} after clipes depois (character.clips)
 * @param {THREE.Object3D} [root] raiz das ações (padrão: a do mixer)
 * @returns {Map<THREE.AnimationAction, THREE.AnimationAction | null>} ação velha → ação nova (null = o clipe sumiu)
 */
export function swapClipActions(mixer: THREE.AnimationMixer, before: Record<string, THREE.AnimationClip>, after: Record<string, THREE.AnimationClip>, root?: THREE.Object3D): Map<THREE.AnimationAction, THREE.AnimationAction | null>;
/**
 * Nomes dos clipes que mudaram (outro objeto), entraram ou saíram, na ordem: os de antes, depois os novos. Um clipe
 * que não chegou a ser criado antes da troca conta como mudado; os que já existiam são criados em `after` para comparar.
 * @param {Record<string, THREE.AnimationClip>} before
 * @param {Record<string, THREE.AnimationClip>} after
 * @returns {string[]}
 */
export function changedClipNames(before: Record<string, THREE.AnimationClip>, after: Record<string, THREE.AnimationClip>): string[];
/**
 * Acrescenta `changedClips` e `clipsChanged` ao resultado de uma troca, calculados só se alguém os ler (comparar cria
 * os clipes novos dos que já existiam).
 * @template {{ clips: Record<string, THREE.AnimationClip>, previousClips: Record<string, THREE.AnimationClip> }} R
 * @param {R} result
 * @returns {R & { clipsChanged: boolean, changedClips: string[] }}
 */
export function clipChanges<R extends {
    clips: Record<string, THREE.AnimationClip>;
    previousClips: Record<string, THREE.AnimationClip>;
}>(result: R): R & {
    clipsChanged: boolean;
    changedClips: string[];
};
/**
 * Põe `child` em `parent` logo depois de `prev` (null = no começo), sem disparar outros eventos além de 'added'.
 * @param {THREE.Object3D} parent
 * @param {THREE.Object3D} child
 * @param {THREE.Object3D | null} prev
 */
export function insertChild(parent: THREE.Object3D, child: THREE.Object3D, prev: THREE.Object3D | null): void;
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
export function withRestPose<T>(st: RestPoseState, fn: () => T): T;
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
 * Refaz os clipes do pacote (no cache, se houver) e mantém os objetos dos que não mudaram. Os adiados só são criados
 * (e comparados com o anterior) no primeiro acesso; o registro `previous` é fechado (closeClips).
 * @param {RebuildClipsOptions} options
 * @returns {{ clips: Record<string, THREE.AnimationClip>, key: string | null }} clipes novos e a chave no cache
 */
export function rebuildClips({ root, m, cfg, create, cache, key: keyOf, previous, previousKey, atRest }: RebuildClipsOptions): {
    clips: Record<string, THREE.AnimationClip>;
    key: string | null;
};
export function memoClipKey(c: any): any;
/**
 * Valida o grupo e os campos de um setPart: lança TypeError se o grupo não existe ou se um campo não é dele.
 * @param {Record<string, string[]>} groups grupo → campos
 * @param {string} group
 * @param {object} values
 * @param {{ free?: Set<string> | string[], method?: string }} [options] free: campos aceitos em qualquer grupo;
 *   method: nome usado nas mensagens (padrão 'setPart')
 */
export function checkGroupFields(groups: Record<string, string[]>, group: string, values: object, { free, method }?: {
    free?: Set<string> | string[];
    method?: string;
}): void;
/**
 * Estado que withRestPose precisa saber do personagem.
 */
export type RestPoseState = {
    /**
     * grupo raiz
     */
    root: THREE.Object3D;
    /**
     * osso → posição de montagem
     */
    rest: Map<THREE.Object3D, THREE.Vector3>;
    /**
     * osso → rotação de montagem (padrão: sem rotação)
     */
    restRotation?: Map<THREE.Object3D, THREE.Quaternion>;
    /**
     * osso → malhas do personagem nele
     */
    owned: Map<THREE.Object3D, THREE.Object3D[]>;
    /**
     * encaixes: os nós presos neles (e o que está
     * dentro, como a arma) são do personagem e voltam à pose do encaixe
     */
    sockets?: readonly import("./sockets.js").SocketDefinition[];
    /**
     * nome → osso (para achar os nós de encaixe; padrão: procura na raiz)
     */
    bones?: Map<string, THREE.Object3D>;
};
export type RebuildClipsOptions = {
    root: THREE.Object3D;
    /**
     * medidas
     */
    m: object;
    /**
     * configuração
     */
    cfg: object;
    /**
     * cria os clipes do pacote (ex.: registro.create)
     */
    create: () => Record<string, THREE.AnimationClip>;
    /**
     * cache de clipes compartilhados
     */
    cache?: import("./cache.js").CharacterCache | null;
    /**
     * chave do conjunto no cache (padrão: clipSetKey)
     */
    key?: string | import("./cache.js").ClipKeyFunction;
    /**
     * clipes anteriores: sem cache, um clipe igual ao anterior
     * continua o MESMO objeto (as ações do mixer seguem)
     */
    previous?: Record<string, THREE.AnimationClip>;
    /**
     * conjunto anterior no cache (é devolvido)
     */
    previousKey?: string | null;
    /**
     * roda a criação com o personagem em repouso (ex.: withRestPose)
     */
    atRest?: (fn: () => void) => void;
};
import * as THREE from 'three';
