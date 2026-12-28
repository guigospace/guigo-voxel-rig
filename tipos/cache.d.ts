/**
 * Acumulador de hash de conteúdo.
 * @typedef {object} ContentHasher
 * @property {(w: number) => ContentHasher} int acrescenta um inteiro de 32 bits ao item atual
 * @property {(v: number) => ContentHasher} num acrescenta um número (os 64 bits do double; -0 = 0)
 * @property {(s: any) => ContentHasher} str acrescenta um texto
 * @property {() => ContentHasher} item fecha o item atual e o soma ao total
 * @property {() => string} key chave final (texto curto)
 */
/**
 * Acumulador de hash: palavras viram um item (ordem importa dentro do item); itens somam (ordem não importa).
 * @returns {ContentHasher}
 */
export function contentHasher(): ContentHasher;
/** Chave do conteúdo de um AnimationClip (nome, duração, userData, faixas com tempos e valores). */
export function animationClipKey(clip: any): string;
/**
 * Chave do conteúdo de um modelo de voxels (posições, cores e brilho; independe da ordem dos voxels).
 * @param {import('guigo-voxel-engine').Voxels} v
 * @param {boolean} [shapeOnly] só a ocupação e o brilho (sem cores): a "forma"
 */
export function voxelKey(v: import("guigo-voxel-engine").Voxels, shapeOnly?: boolean): string;
/**
 * [conteúdo, forma] de um modelo de voxels numa passada só (a de conteúdo é pulada com content = false: fica '').
 * @param {import('guigo-voxel-engine').Voxels} v
 * @param {boolean} [content]
 * @returns {[string, string]}
 */
export function voxelKeys(v: import("guigo-voxel-engine").Voxels, content?: boolean): [string, string];
/** Chave das posições (e grupos) de uma geometria qualquer: a forma de malhas que não passam pelo cache. */
export function positionKey(geometry: any): string;
/**
 * Função que dá a chave do conjunto de clipes de um personagem (personagens com a mesma chave recebem clipes idênticos).
 * @typedef {(root: import('three').Object3D, m: object, cfg: object) => string} ClipKeyFunction
 */
/**
 * @typedef {object} CharacterCache
 * @property {import('guigo-voxel-engine').GeometryCache} geometries geometrias por parte (contagem de referências)
 * @property {(root: import('three').Object3D, m: object, cfg: object, create: () => Record<string, import('three').AnimationClip>, key?: string | ClipKeyFunction) => { key: string, clips: Record<string, import('three').AnimationClip> }} acquireClips
 *   clipes compartilhados (chame com o personagem em repouso; os adiados são criados no primeiro acesso); devolva com releaseClips(key). `key`: a chave do
 *   conjunto, ou a função que a calcula (padrão: clipSetKey)
 * @property {(key: string) => boolean} releaseClips
 * @property {(key: string) => boolean} retainClips segura um conjunto existente (mais uma referência): os clipes já
 *   criados continuam prontos mesmo sem personagem que os use; devolva com releaseClips. false se o conjunto não existe
 * @property {() => { geometries: { entries: number, references: number, hits: number, misses: number, disposed: number }, clips: { sets: number, references: number, hits: number, misses: number, unique: number, created: number } }} stats
 *   clips.sets/hits/misses: conjuntos (chave do corpo); clips.unique: AnimationClip distintos guardados; clips.created: clipes criados antes da troca por um idêntico
 */
/**
 * Cria um cache de partes e clipes. Passe o mesmo cache para vários personagens.
 * Cada personagem segura uma referência por malha e por conjunto de clipes; o dispose do personagem as devolve.
 * @returns {CharacterCache}
 */
export function characterCache(): CharacterCache;
/** O cache compartilhado do módulo (o que `{ cache: true }` usa nos criadores: personagens e criaturas dividem as geometrias). */
export function sharedCharacterCache(): CharacterCache;
/**
 * @typedef {object} ClipSetKeyOptions
 * @property {Iterable<string>} [fields] campos da configuração que entram na chave (padrão: CLIP_CONFIG_FIELDS)
 * @property {(h: ContentHasher, root: import('three').Object3D, cfg: object) => void} [before] acrescenta algo à chave
 *   logo depois das medidas (o humanoide: as armas nas mãos)
 * @property {(h: ContentHasher, root: import('three').Object3D, cfg: object) => void} [after] acrescenta algo depois
 *   dos campos e antes dos nós (o humanoide: a forma da saia)
 * @property {string[]} [userData] campos de `userData` dos nós que entram na chave (o humanoide: 'hand')
 */
/**
 * Chave de tudo o que as fábricas de clipes leem do personagem: medidas, campos da configuração, nós (nome, filhos e
 * transformação de repouso, campos de userData pedidos) e a forma das malhas (`geometry.userData.shapeKey`, ou as
 * posições). Personagens com a mesma chave recebem clipes idênticos.
 * @param {import('three').Object3D} root
 * @param {object} m medidas
 * @param {object} cfg configuração normalizada
 * @param {ClipSetKeyOptions} [options]
 */
export function clipSetKey(root: import("three").Object3D, m: object, cfg: object, { fields, before, after, userData }?: ClipSetKeyOptions): string;
/**
 * Fonte de uma geometria, guardada para gerar os níveis de LOD (veja lod.js). `kind: 'voxels'` é entendida pelo rig;
 * outros tipos (a cabeça do humanoide, por exemplo) são convertidos em voxels pelo `voxelize` do criador.
 * @typedef {{ kind: 'voxels', voxels: import('guigo-voxel-engine').Voxels, key?: string }
 *   | { kind: string, key?: string, [field: string]: any }} GeometrySource
 */
/**
 * Campos da configuração que as fábricas de clipes leem (entram na chave do conjunto de clipes).
 * Acrescente aqui o campo que uma fábrica nova passar a ler.
 * @type {Set<string>}
 */
export const CLIP_CONFIG_FIELDS: Set<string>;
/**
 * Acumulador de hash de conteúdo.
 */
export type ContentHasher = {
    /**
     * acrescenta um inteiro de 32 bits ao item atual
     */
    int: (w: number) => ContentHasher;
    /**
     * acrescenta um número (os 64 bits do double; -0 = 0)
     */
    num: (v: number) => ContentHasher;
    /**
     * acrescenta um texto
     */
    str: (s: any) => ContentHasher;
    /**
     * fecha o item atual e o soma ao total
     */
    item: () => ContentHasher;
    /**
     * chave final (texto curto)
     */
    key: () => string;
};
/**
 * Função que dá a chave do conjunto de clipes de um personagem (personagens com a mesma chave recebem clipes idênticos).
 */
export type ClipKeyFunction = (root: import("three").Object3D, m: object, cfg: object) => string;
export type CharacterCache = {
    /**
     * geometrias por parte (contagem de referências)
     */
    geometries: import("guigo-voxel-engine").GeometryCache;
    /**
     *   clipes compartilhados (chame com o personagem em repouso; os adiados são criados no primeiro acesso); devolva com releaseClips(key). `key`: a chave do
     *   conjunto, ou a função que a calcula (padrão: clipSetKey)
     */
    acquireClips: (root: import("three").Object3D, m: object, cfg: object, create: () => Record<string, import("three").AnimationClip>, key?: string | ClipKeyFunction) => {
        key: string;
        clips: Record<string, import("three").AnimationClip>;
    };
    releaseClips: (key: string) => boolean;
    /**
     * segura um conjunto existente (mais uma referência): os clipes já
     * criados continuam prontos mesmo sem personagem que os use; devolva com releaseClips. false se o conjunto não existe
     */
    retainClips: (key: string) => boolean;
    /**
     *   clips.sets/hits/misses: conjuntos (chave do corpo); clips.unique: AnimationClip distintos guardados; clips.created: clipes criados antes da troca por um idêntico
     */
    stats: () => {
        geometries: {
            entries: number;
            references: number;
            hits: number;
            misses: number;
            disposed: number;
        };
        clips: {
            sets: number;
            references: number;
            hits: number;
            misses: number;
            unique: number;
            created: number;
        };
    };
};
export type ClipSetKeyOptions = {
    /**
     * campos da configuração que entram na chave (padrão: CLIP_CONFIG_FIELDS)
     */
    fields?: Iterable<string>;
    /**
     * acrescenta algo à chave
     * logo depois das medidas (o humanoide: as armas nas mãos)
     */
    before?: (h: ContentHasher, root: import("three").Object3D, cfg: object) => void;
    /**
     * acrescenta algo depois
     * dos campos e antes dos nós (o humanoide: a forma da saia)
     */
    after?: (h: ContentHasher, root: import("three").Object3D, cfg: object) => void;
    /**
     * campos de `userData` dos nós que entram na chave (o humanoide: 'hand')
     */
    userData?: string[];
};
/**
 * Fonte de uma geometria, guardada para gerar os níveis de LOD (veja lod.js). `kind: 'voxels'` é entendida pelo rig;
 * outros tipos (a cabeça do humanoide, por exemplo) são convertidos em voxels pelo `voxelize` do criador.
 */
export type GeometrySource = {
    kind: "voxels";
    voxels: import("guigo-voxel-engine").Voxels;
    key?: string;
} | {
    kind: string;
    key?: string;
    [field: string]: any;
};
