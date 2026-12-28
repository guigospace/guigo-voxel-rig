/**
 * Monta um personagem a partir de um rig e de uma configuração.
 * @param {import('./defineRig.js').Rig} rig resultado de defineRig
 * @param {object} [input] configuração (campos ausentes ficam no padrão)
 * @param {BuildRigOptions} [options]
 * @returns {RigCharacter}
 */
export function buildRig(rig: import("./defineRig.js").Rig, input?: object, { bake, cache, sources, warnings }?: BuildRigOptions): RigCharacter;
export type BuildRigOptions = {
    /**
     * grava a variação de cor nos vértices (use para exportar GLB)
     */
    bake?: number;
    /**
     * reusa geometrias e clipes iguais: true = o cache
     * compartilhado do módulo; ou um de characterCache(). Padrão: sem cache. Com cache, não chame geometry.dispose() nas
     * malhas: use dispose()
     */
    cache?: boolean | import("./cache.js").CharacterCache | null;
    /**
     * avançado: recebe a fonte
     * (voxels) de cada geometria (é o que buildCharacterLOD usa)
     */
    sources?: Map<THREE.BufferGeometry, import("./cache.js").GeometrySource> | null;
    /**
     * recebe os avisos da configuração (senão vão para console.warn)
     */
    warnings?: string[];
};
export type RigSwapOptions = {
    /**
     * troca as ações dos clipes que mudaram, mantendo o tempo (swapClipActions)
     */
    mixer?: THREE.AnimationMixer;
    warnings?: string[];
    /**
     * aceito por compatibilidade com buildCharacterLOD (todas as partes são sempre redesenhadas)
     */
    all?: boolean;
    sources?: Map<THREE.BufferGeometry, import("./cache.js").GeometrySource>;
};
/**
 * Resultado de setPart / updateConfig (o mesmo formato do humanoide).
 */
export type RigSwapResult = {
    /**
     * campos da configuração que mudaram
     */
    fields: string[];
    /**
     * ossos afetados (malha, pivô ou existência)
     */
    parts: string[];
    /**
     * caminhos das malhas que mudaram, e dos ossos que entraram (+), saíram (-) ou mudaram de lugar (~)
     */
    meshes: string[];
    clipsChanged: boolean;
    changedClips: string[];
    clips: Record<string, THREE.AnimationClip>;
    previousClips: Record<string, THREE.AnimationClip>;
    /**
     * com { mixer }: ação velha → nova
     */
    actions: Map<THREE.AnimationAction, THREE.AnimationAction | null> | null;
    ms: number;
};
export type RigCharacter = {
    /**
     * raiz (adicione à cena); os ossos são descendentes dele
     */
    group: THREE.Group;
    clips: Record<string, THREE.AnimationClip>;
    /**
     * configuração normalizada (setPart / updateConfig atualizam o mesmo objeto)
     */
    config: Record<string, any>;
    /**
     * medidas (o `measure` da definição), em voxels
     */
    measurements: Record<string, any>;
    /**
     * altura em repouso
     */
    heightMeters: number;
    /**
     * encaixes, para `mountWeapons(group, sockets, …)`
     */
    sockets: readonly import("./sockets.js").SocketDefinition[];
    /**
     * regras de colisão, para `validateAnimation(c, clip, { rules: c.collision })`
     */
    collision: import("./validation.js").CollisionRules;
    /**
     * malhas das armas da configuração (`config.weapons`), por encaixe
     */
    weapons: Record<string, THREE.Mesh>;
    rig: import("./defineRig.js").Rig;
    cache: import("./cache.js").CharacterCache | null;
    /**
     * acrescenta (ou substitui) um clipe; sobrevive às trocas. Com
     * `addClip(nome, (criatura) => clipe)`, o clipe é criado no primeiro uso e de novo a cada mudança de corpo ou de armas
     */
    addClip: import("./lazyClips.js").AddClip;
    /**
     * cria já os clipes citados (padrão: todos)
     */
    prepareClips: (names?: string[]) => void;
    removeClip: (name: string) => boolean;
    hasClip: (name: string) => boolean;
    /**
     * troca campos de um grupo (`rig.groups`)
     */
    setPart: (group: string, values: object, options?: RigSwapOptions) => RigSwapResult;
    /**
     * troca campos de qualquer grupo
     */
    updateConfig: (values: object, options?: RigSwapOptions) => RigSwapResult;
    /**
     * tira da cena e libera as geometrias (as do cache voltam a ele)
     */
    dispose: () => void;
};
import * as THREE from 'three';
