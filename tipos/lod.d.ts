/**
 * Cria um personagem com níveis de detalhe a partir de uma função de montagem.
 * Se o personagem tem `updateConfig` (troca de peças), ela é estendida: refaz todas as partes (o reduzido de cada osso
 * precisa dos voxels de todas; as malhas que não mudaram vêm do cache ou são reaproveitadas) e, se algo mudou, os
 * níveis reduzidos, no mesmo objeto `lod`.
 * @template {LODCharacterBase} P
 * @param {(options: { bake: number, cache: import('./cache.js').CharacterCache | null, sources: Map<THREE.BufferGeometry, import('./cache.js').GeometrySource> }) => P} build
 * @param {LODOptions & BuildLODOptions} [options]
 * @returns {P & { lod: CharacterLOD }}
 */
export function buildCharacterLOD<P extends LODCharacterBase>(build: (options: {
    bake: number;
    cache: import("./cache.js").CharacterCache | null;
    sources: Map<THREE.BufferGeometry, import("./cache.js").GeometrySource>;
}) => P, options?: LODOptions & BuildLODOptions): P & {
    lod: CharacterLOD;
};
export type FadeState = {
    progress: number;
};
export type LODOptions = {
    /**
     * distância (m, na câmera de referência) em que cada nível reduzido começa; o
     * tamanho define quantos níveis há além do completo (padrão [40, 90] → 3 níveis)
     */
    distances?: number[];
    /**
     * fator de Voxels.reduce de cada nível reduzido (padrão [2, 4])
     */
    factors?: number[];
    /**
     * margem relativa da troca (padrão 0,1: entra no nível 1 a 44 m e volta ao 0 a 36 m)
     */
    hysteresis?: number;
    /**
     * esconde o personagem além desta distância (padrão Infinity = nunca)
     */
    hideBeyond?: number;
    /**
     * se cada nível projeta sombra (padrão [true, true, false]); vale também para as malhas
     * que ficam em todos os níveis (armas, rosto)
     */
    shadows?: boolean[];
    /**
     * padrão true: com uma câmera, o nível considera o tamanho na tela (campo de visão, zoom,
     * escala e tamanho do corpo); false: só os metros até a câmera
     */
    screenSize?: boolean;
    /**
     * duração (s) da transição entre níveis em update() (padrão 0,25; 0 = troca na hora)
     */
    fade?: number;
    /**
     * padrão true (o cache compartilhado do módulo); false desliga
     */
    cache?: boolean | import("./cache.js").CharacterCache;
    bake?: number;
    /**
     * nível inicial (padrão 0)
     */
    level?: number;
};
export type CharacterLOD = {
    /**
     * nível atual (0 = completo; -1 = escondido por hideBeyond)
     */
    level: number;
    /**
     * quantos níveis existem (completo incluído)
     */
    count: number;
    /**
     * maior medida do corpo (m, escala 1) ao ser criado
     */
    size: number;
    distances: number[];
    /**
     * triângulos de cada nível (armas incluídas)
     */
    triangles: number[];
    /**
     * malhas desenhadas em cada nível (sem sombra); durante uma transição, as dos dois níveis
     */
    drawCalls: number[];
    /**
     * há uma transição em curso
     */
    fading: boolean;
    /**
     * escolhe o nível pelo tamanho na tela
     * (câmera) ou pela distância (ponto) até o personagem, com histerese; devolve o nível. A troca é suave (`fade`), menos
     * na primeira chamada. `dt` (s): avança a transição por ele em vez do relógio (câmera lenta, pausa)
     */
    update: (target: THREE.Object3D | THREE.Vector3, dt?: number) => number;
    /**
     * força um nível, na hora (-1 esconde); update() volta a decidir depois
     */
    setLevel: (level: number) => void;
    /**
     * termina já a transição em curso
     */
    finishTransition: () => void;
    /**
     * distância usada na escolha (m, já corrigida)
     */
    distanceTo: (target: THREE.Object3D | THREE.Vector3) => number;
    /**
     * nível que update() escolheria para esta distância (sem trocar)
     */
    levelFor: (distance: number) => number;
};
/**
 * Converte uma fonte que o rig não conhece em voxels do osso (acrescenta a `B`, nas coordenadas do osso).
 */
export type SourceVoxelizer = (source: import("./cache.js").GeometrySource, B: Voxels) => void;
export type BuildLODOptions = {
    /**
     * converte fontes de tipos que não são 'voxels'
     */
    voxelize?: SourceVoxelizer;
    /**
     * malhas que ficam inteiras em todos os níveis,
     * fora da redução (o rosto do humanoide): continuam sendo a malha do personagem, então trocar a geometria dela vale em
     * todos os níveis
     */
    keep?: (source: import("./cache.js").GeometrySource) => boolean;
    /**
     * reduz os voxels de um osso que tem uma malha de `keep`,
     * para não a cobrir nem ficar no mesmo plano: devolve voxels do tamanho ORIGINAL (não divididos por `factor`)
     */
    reduceAround?: (B: Voxels, factor: number) => Voxels;
};
export type LODCharacterBase = {
    group: THREE.Object3D;
    cache?: import("./cache.js").CharacterCache | null;
    updateConfig?: (values: object, options?: object) => {
        meshes: string[];
    };
    dispose?: () => void;
};
import * as THREE from 'three';
import { Voxels } from 'guigo-voxel-engine';
