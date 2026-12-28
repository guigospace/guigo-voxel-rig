/** @typedef {import('three').AnimationClip} AnimationClip */
/**
 * Função que cria um clipe; `key` (opcional) identifica tudo o que ela lê do personagem.
 * @typedef {(() => AnimationClip) & { key?: string | (() => string) }} LazyClip
 */
/**
 * Marca um clipe adiado com uma chave de conteúdo: personagens com a mesma chave (da mesma fábrica e do mesmo nome)
 * recebem o mesmo clipe, sem criá-lo de novo, mesmo que o resto do corpo seja outro. A chave deve conter TUDO o que a
 * função lê do personagem e o que o `finish` do registro usa. Não use num clipe que mede o contorno do corpo.
 * @param {() => AnimationClip} make
 * @param {string | (() => string)} [key]
 * @returns {LazyClip}
 */
export function lazyClip(make: () => AnimationClip, key?: string | (() => string)): LazyClip;
/**
 * @param {() => AnimationClip | undefined} make
 * @param {() => string | undefined} [key]
 * @param {() => AnimationClip | undefined} [inside] o que vale se `make` ler o próprio clipe enquanto o cria
 * @returns {ClipCell}
 */
export function clipCell(make: () => AnimationClip | undefined, key?: () => string | undefined, inside?: () => AnimationClip | undefined): ClipCell;
/**
 * Põe uma célula no registro. Atribuir por cima (`clips.Walk = outro`) troca só neste registro; `delete` funciona.
 * @param {Record<string, AnimationClip>} record @param {string} name @param {ClipCell} cell
 */
export function setClipCell(record: Record<string, AnimationClip>, name: string, cell: ClipCell): void;
/** A célula de um clipe adiado, ou null (clipe comum ou nome ausente). @returns {ClipCell | null} */
export function clipCellOf(record: any, name: any): ClipCell | null;
/**
 * O clipe do registro se ele já existe, sem criá-lo (null = ainda não criado, ou nome ausente).
 * @param {Record<string, AnimationClip>} record @param {string} name @returns {AnimationClip | null}
 */
export function peekClip(record: Record<string, AnimationClip>, name: string): AnimationClip | null;
/** Cópia rasa de um registro sem criar os clipes adiados (o `{ ...clips }` criaria todos). */
export function copyClips(record: any): Record<string, import("three").AnimationClip>;
/** Fecha um registro velho: os clipes ainda não criados passam a valer undefined. */
export function closeClips(record: any): void;
/**
 * Fotografa a árvore (filhos, posições, rotações, escalas) e devolve uma função que roda outra com a árvore como na
 * foto; tudo volta ao fim. O que o jogo pendurou, girou ou prendeu depois da foto não é visto.
 * @param {import('three').Object3D} root
 * @returns {<T>(fn: () => T) => T}
 */
export function restSnapshot(root: import("three").Object3D): <T>(fn: () => T) => T;
/**
 * Clipes que o jogo acrescenta ou remove num personagem (addClip / removeClip): valem por cima dos do pacote a cada
 * vez que o registro é refeito.
 * @param {object} o
 * @param {() => Record<string, AnimationClip>} o.clips registro atual do personagem
 * @param {() => Record<string, AnimationClip>} o.base registro atual só com os clipes do pacote
 * @param {() => any} o.character personagem passado às funções de addClip
 * @param {(clip: AnimationClip) => AnimationClip} [o.fit] ajusta um clipe do jogo ao corpo (devolve o mesmo ou uma cópia)
 * @param {(a: AnimationClip, b: AnimationClip) => boolean} [o.same] dois clipes têm o mesmo conteúdo?
 */
export function clipEdits({ clips, base, character, fit, same }: {
    clips: () => Record<string, AnimationClip>;
    base: () => Record<string, AnimationClip>;
    character: () => any;
    fit?: (clip: AnimationClip) => AnimationClip;
    same?: (a: AnimationClip, b: AnimationClip) => boolean;
}): {
    /** addClip(clipe) ou addClip(nome, (personagem) => clipe). */
    add(clip: any, make: any): import("three").AnimationClip;
    remove(name: any): boolean;
    /** Aplica as mudanças a um registro novo. refit: os clipes prontos são ajustados de novo ao corpo. */
    apply(record: any, refit?: boolean): any;
};
export function contentKeyOf(clip: AnimationClip): string;
export type AnimationClip = import("three").AnimationClip;
/**
 * Função que cria um clipe; `key` (opcional) identifica tudo o que ela lê do personagem.
 */
export type LazyClip = (() => AnimationClip) & {
    key?: string | (() => string);
};
/**
 * `addClip(clipe)` devolve o clipe usado; `addClip(nome, (personagem) => clipe)` cria o clipe só quando for lido, e de
 * novo a cada vez que os clipes do pacote são refeitos (troca de arma, de roupa com outra forma…). Dentro da função,
 * `personagem.clips` são os clipes atuais (e `personagem.clips[nome]`, o do pacote com esse nome, se houver).
 */
export type AddClip = (clip: AnimationClip | string, make?: (character: any, name: string) => AnimationClip) => AnimationClip | undefined;
/**
 * Um clipe adiado dentro de um registro (as cópias do registro dividem a mesma célula).
 */
export type ClipCell = {
    /**
     * cria (uma vez) e devolve; undefined se fechado antes disso
     */
    get: () => AnimationClip | undefined;
    /**
     * o clipe, se já foi criado
     */
    peek: () => AnimationClip | null;
    /**
     * chave de conteúdo, se houver
     */
    key: () => string | undefined;
    close: () => void;
};
