/**
 * Predicado de grupo: recebe a malha, o caminho dela a partir da raiz ('Quadril/Tronco/Cabeca/Rosto') e os
 * segmentos desse caminho.
 * @typedef {(mesh: THREE.Mesh, path: string, segments: string[]) => boolean} GroupPredicate
 */
/**
 * @typedef {object} CollisionRules
 * @property {Map<string, GroupPredicate>} groups nome → predicado
 * @property {{ a: string, b: string, label: string, weapon?: boolean }[]} pairs pares medidos
 * @property {(name: string, predicate: GroupPredicate) => void} registerGroup define (ou troca) um grupo
 * @property {(a: string, b: string, label?: string, options?: { weapon?: boolean }) => void} registerPair define um par (rótulo
 *   padrão `a×b`). Com `weapon: true`, `a` é uma arma e vale a margem das armas: até 1 voxel dentro de `b`, em quadros
 *   isolados (`b` pode ser 'chao', o chão)
 */
/**
 * Cria um conjunto de regras de colisão (grupos e pares), vazio.
 * @returns {CollisionRules}
 */
export function collisionRules(): CollisionRules;
/**
 * Predicado de grupo: as malhas que estão abaixo de algum destes ossos (ou nós) no caminho.
 * @param {...string} names
 * @returns {GroupPredicate}
 */
export function boneGroup(...names: string[]): GroupPredicate;
/**
 * Predicado de grupo: só as malhas presas diretamente a algum destes ossos (as dos ossos filhos ficam de fora).
 * @param {...string} names
 * @returns {GroupPredicate}
 */
export function onlyBones(...names: string[]): GroupPredicate;
/**
 * Todas as malhas sob `root` (inclusive).
 * @param {THREE.Object3D} root
 * @returns {Generator<THREE.Mesh>}
 */
export function meshesOf(root: THREE.Object3D): Generator<THREE.Mesh>;
/**
 * Caminho de um nó a partir da raiz, com '/' ('Quadril/Tronco/Cabeca'); nós sem nome viram 'malha' ou 'no'.
 * @param {THREE.Object3D} node
 * @param {THREE.Object3D} root
 * @returns {string}
 */
export function pathOf(node: THREE.Object3D, root: THREE.Object3D): string;
/**
 * Pontos amostrados na superfície da malha (a cada meio voxel), locais à malha. Guardados na própria malha
 * (`mesh._amostras`), calculados uma vez.
 * @param {THREE.Mesh} mesh
 * @returns {Float32Array}
 */
export function surfaceSamples(mesh: THREE.Mesh): Float32Array;
/**
 * Pontos de superfície das malhas (surfaceSamples) em coordenadas de mundo, na pose atual (matrixWorld).
 * @param {THREE.Mesh[]} meshes
 * @returns {Float32Array}
 */
export function worldPoints(meshes: THREE.Mesh[]): Float32Array;
/**
 * @typedef {object} Measurer
 * @property {string[]} labels rótulos dos pares que puderam ser medidos (os dois grupos têm malhas)
 * @property {(cotas?: Record<string, number>, reach?: number) => Record<string, { distancia: number, ponto: { a: number[], b: number[] } | null }>} pose
 *   mede todos os pares ativos na pose atual, em metros, limitados a `reach` ou à cota do rótulo
 */
/**
 * Prepara a medição de um personagem com um conjunto de regras: devolve `pose(cotas, reach)`, que mede todos os pares
 * ativos na pose atual (`{ rótulo: { distancia, ponto } }`, em metros, limitados a `reach` ou à cota do rótulo).
 * @param {{ group: THREE.Object3D }} character
 * @param {Pick<CollisionRules, 'groups' | 'pairs'>} rules
 * @returns {Measurer}
 */
export function createMeasurer(character: {
    group: THREE.Object3D;
}, rules: Pick<CollisionRules, "groups" | "pairs">): Measurer;
/**
 * Ponto mais baixo (y de mundo, em metros) de todas as malhas do personagem, na pose atual.
 * @param {{ group: THREE.Object3D }} character
 */
export function lowestPoint(character: {
    group: THREE.Object3D;
}): number;
/** Há NaN/Infinity em alguma posição ou rotação do personagem? */
export function hasNaN(group: any): boolean;
/**
 * Toca o clipe nos instantes `times` (segundos) e chama `onFrame(índice, tempo)` com a pose aplicada.
 * Ao final, o personagem volta exatamente à pose em que estava.
 * @param {{ group: THREE.Object3D }} character
 * @param {THREE.AnimationClip} clip
 * @param {number[]} times
 * @param {(frame: number, time: number) => void} onFrame
 */
export function sweepClip(character: {
    group: THREE.Object3D;
}, clip: THREE.AnimationClip, times: number[], onFrame: (frame: number, time: number) => void): void;
/**
 * Medida extra feita a cada quadro (ex.: perna × saia no humanoide). Acusa um problema de tipo `name` quando o
 * valor passa de `tolerance`; o resultado ganha o campo `name` com o maior valor e o quadro.
 * @typedef {object} ValidationMeter
 * @property {string} name nome do campo no resultado e `kind` dos problemas (ex.: 'skirt')
 * @property {string} [pair] rótulo posto nos problemas (ex.: 'perna×saia')
 * @property {string} [valueKey] nome do valor no campo do resultado (padrão 'value'; a saia usa 'protrusion')
 * @property {(character: { group: THREE.Object3D }) => ({ pose: () => number } | null)} create prepara o medidor
 *   (null = não se aplica a este personagem: o campo do resultado fica null)
 * @property {number} tolerance quanto (m) o valor pode chegar antes de acusar
 */
/**
 * @typedef {object} ValidationProblem
 * @property {string} kind `weapon`: arma fora da margem (mais de 1 voxel dentro da parte, ou em contato por mais de 0,1 s); `ground`: corpo abaixo do chão; `parts`: duas partes do corpo (ou a arma) que estavam afastadas no repouso agora se tocam; `nan`: transformação inválida; ou o `name` de um medidor extra (ex.: `skirt`).
 * @property {number} frame Índice do quadro (tempo = frame × step, exceto o último, que é a duração do clipe).
 * @property {number} time Segundos.
 * @property {number} value Metros (altura do ponto mais baixo, distância entre as partes, ou o valor do medidor); 0 para `nan`.
 * @property {string} [pair] Rótulo do par de partes (ex.: `bracoD×cabeca`, `arma×tronco`) ou do medidor.
 */
/**
 * @typedef {object} ValidationResult
 * @property {string} clip Nome do clipe.
 * @property {number} duration Segundos.
 * @property {number} step Passo usado, em segundos.
 * @property {number} frames Quadros medidos.
 * @property {number} minGroundDistance Menor altura (m) do ponto mais baixo do corpo (inclui armas e acessórios) em relação ao chão (y = 0) em todo o clipe; negativo = atravessa o chão.
 * @property {number} minGroundFrame Quadro em que isso ocorre.
 * @property {number} finalGroundDistance Altura (m) do ponto mais baixo no último quadro (0 = apoiado no chão).
 * @property {{ distance: number, pair: string, frame: number, time: number } | null} minPartDistance A menor distância (m) entre dois grupos em todo o clipe, com o par e o quadro; `null` se nenhum par pôde ser medido.
 * @property {Record<string, { distance: number, frame: number, time: number }>} pairs Menor distância (m) de cada par, limitada a `reach`.
 * @property {Record<string, import('./weaponDepth.js').WeaponDepth>} [weapons] só com pares de arma nas regras: o pior de cada par
 * @property {ValidationProblem[]} problems Quadros problemáticos, em ordem de quadro.
 * @property {boolean} ok `problems` está vazio.
 */
/**
 * @typedef {object} ValidationOptions
 * @property {Pick<CollisionRules, 'groups' | 'pairs'>} [rules] grupos e pares medidos (padrão: nenhum par; só chão e NaN)
 * @property {ValidationMeter[]} [meters] medidas extras a cada quadro
 * @property {number} [step=1/60] passo da amostragem, em segundos
 * @property {number} [groundTolerance=0.025] quanto (m) o corpo pode afundar no chão antes de acusar (padrão: 1 voxel)
 * @property {number} [partLimit=0.0025] distância (m) até a qual dois grupos contam como "se tocando" (padrão: 1/10 de voxel). Só acusa
 *   pares que estavam afastados (mais de meio voxel) no repouso: partes ligadas encostam sempre e não são problema
 * @property {number} [reach=0.4] distâncias acima disso são registradas como o próprio alcance (m)
 */
/**
 * Valida um clipe num personagem: toca o clipe quadro a quadro e mede a distância ao chão e entre os grupos.
 * Não altera o personagem (a pose original é restaurada). Precisão da distância: ~meio voxel (1,25 cm).
 * Um clipe que mexe em ossos que o personagem não tem apenas não os move.
 *
 * @param {{ group: THREE.Object3D }} character personagem (com `group`)
 * @param {THREE.AnimationClip} clip
 * @param {ValidationOptions} [options]
 * @returns {ValidationResult & Record<string, any>} com um campo a mais por medidor (`{ [valueKey], frame, time } | null`)
 */
export function validateAnimation(character: {
    group: THREE.Object3D;
}, clip: THREE.AnimationClip, { rules, meters, step, groundTolerance, partLimit, reach }?: ValidationOptions): ValidationResult & Record<string, any>;
/**
 * Procura faces coplanares de mesma orientação que se sobrepõem entre malhas diferentes (brigam no z-buffer e piscam),
 * na pose atual. Só malhas de voxels (quatro vértices por face) são conferidas; as escondidas ficam de fora.
 * @param {{ group: THREE.Object3D }} character
 * @returns {{ a: string, b: string, normal: number[], point: number[], count: number }[]} por par de malhas: caminhos,
 *   normal e um vértice da primeira sobreposição (metros) e quantas há; vazio = nenhuma
 */
export function findCoplanarFaces(character: {
    group: THREE.Object3D;
}): {
    a: string;
    b: string;
    normal: number[];
    point: number[];
    count: number;
}[];
/**
 * Mede todos os pares a 60 quadros/s em cada clipe do personagem (ou só em `clips`).
 * Devolve `{ repouso: { par: min }, clipes: { clipe: { par: { min, quadro, tempo, ponto } } } }` (metros).
 * @param {{ group: THREE.Object3D, clips: Record<string, THREE.AnimationClip> }} p
 * @param {{ rules?: Pick<CollisionRules, 'groups' | 'pairs'>, clips?: string[], reach?: number, fps?: number }} [options]
 */
export function measureClips(p: {
    group: THREE.Object3D;
    clips: Record<string, THREE.AnimationClip>;
}, { rules, clips, reach, fps }?: {
    rules?: Pick<CollisionRules, "groups" | "pairs">;
    clips?: string[];
    reach?: number;
    fps?: number;
}): {
    repouso: {};
    clipes: {};
};
/**
 * Predicado de grupo: recebe a malha, o caminho dela a partir da raiz ('Quadril/Tronco/Cabeca/Rosto') e os
 * segmentos desse caminho.
 */
export type GroupPredicate = (mesh: THREE.Mesh, path: string, segments: string[]) => boolean;
export type CollisionRules = {
    /**
     * nome → predicado
     */
    groups: Map<string, GroupPredicate>;
    /**
     * pares medidos
     */
    pairs: {
        a: string;
        b: string;
        label: string;
        weapon?: boolean;
    }[];
    /**
     * define (ou troca) um grupo
     */
    registerGroup: (name: string, predicate: GroupPredicate) => void;
    /**
     * define um par (rótulo
     * padrão `a×b`). Com `weapon: true`, `a` é uma arma e vale a margem das armas: até 1 voxel dentro de `b`, em quadros
     * isolados (`b` pode ser 'chao', o chão)
     */
    registerPair: (a: string, b: string, label?: string, options?: {
        weapon?: boolean;
    }) => void;
};
export type Measurer = {
    /**
     * rótulos dos pares que puderam ser medidos (os dois grupos têm malhas)
     */
    labels: string[];
    /**
     *   mede todos os pares ativos na pose atual, em metros, limitados a `reach` ou à cota do rótulo
     */
    pose: (cotas?: Record<string, number>, reach?: number) => Record<string, {
        distancia: number;
        ponto: {
            a: number[];
            b: number[];
        } | null;
    }>;
};
/**
 * Medida extra feita a cada quadro (ex.: perna × saia no humanoide). Acusa um problema de tipo `name` quando o
 * valor passa de `tolerance`; o resultado ganha o campo `name` com o maior valor e o quadro.
 */
export type ValidationMeter = {
    /**
     * nome do campo no resultado e `kind` dos problemas (ex.: 'skirt')
     */
    name: string;
    /**
     * rótulo posto nos problemas (ex.: 'perna×saia')
     */
    pair?: string;
    /**
     * nome do valor no campo do resultado (padrão 'value'; a saia usa 'protrusion')
     */
    valueKey?: string;
    /**
     * prepara o medidor
     * (null = não se aplica a este personagem: o campo do resultado fica null)
     */
    create: (character: {
        group: THREE.Object3D;
    }) => ({
        pose: () => number;
    } | null);
    /**
     * quanto (m) o valor pode chegar antes de acusar
     */
    tolerance: number;
};
export type ValidationProblem = {
    /**
     * `weapon`: arma fora da margem (mais de 1 voxel dentro da parte, ou em contato por mais de 0,1 s); `ground`: corpo abaixo do chão; `parts`: duas partes do corpo (ou a arma) que estavam afastadas no repouso agora se tocam; `nan`: transformação inválida; ou o `name` de um medidor extra (ex.: `skirt`).
     */
    kind: string;
    /**
     * Índice do quadro (tempo = frame × step, exceto o último, que é a duração do clipe).
     */
    frame: number;
    /**
     * Segundos.
     */
    time: number;
    /**
     * Metros (altura do ponto mais baixo, distância entre as partes, ou o valor do medidor); 0 para `nan`.
     */
    value: number;
    /**
     * Rótulo do par de partes (ex.: `bracoD×cabeca`, `arma×tronco`) ou do medidor.
     */
    pair?: string;
};
export type ValidationResult = {
    /**
     * Nome do clipe.
     */
    clip: string;
    /**
     * Segundos.
     */
    duration: number;
    /**
     * Passo usado, em segundos.
     */
    step: number;
    /**
     * Quadros medidos.
     */
    frames: number;
    /**
     * Menor altura (m) do ponto mais baixo do corpo (inclui armas e acessórios) em relação ao chão (y = 0) em todo o clipe; negativo = atravessa o chão.
     */
    minGroundDistance: number;
    /**
     * Quadro em que isso ocorre.
     */
    minGroundFrame: number;
    /**
     * Altura (m) do ponto mais baixo no último quadro (0 = apoiado no chão).
     */
    finalGroundDistance: number;
    /**
     * A menor distância (m) entre dois grupos em todo o clipe, com o par e o quadro; `null` se nenhum par pôde ser medido.
     */
    minPartDistance: {
        distance: number;
        pair: string;
        frame: number;
        time: number;
    } | null;
    /**
     * Menor distância (m) de cada par, limitada a `reach`.
     */
    pairs: Record<string, {
        distance: number;
        frame: number;
        time: number;
    }>;
    /**
     * só com pares de arma nas regras: o pior de cada par
     */
    weapons?: Record<string, import("./weaponDepth.js").WeaponDepth>;
    /**
     * Quadros problemáticos, em ordem de quadro.
     */
    problems: ValidationProblem[];
    /**
     * `problems` está vazio.
     */
    ok: boolean;
};
export type ValidationOptions = {
    /**
     * grupos e pares medidos (padrão: nenhum par; só chão e NaN)
     */
    rules?: Pick<CollisionRules, "groups" | "pairs">;
    /**
     * medidas extras a cada quadro
     */
    meters?: ValidationMeter[];
    /**
     * passo da amostragem, em segundos
     */
    step?: number;
    /**
     * quanto (m) o corpo pode afundar no chão antes de acusar (padrão: 1 voxel)
     */
    groundTolerance?: number;
    /**
     * distância (m) até a qual dois grupos contam como "se tocando" (padrão: 1/10 de voxel). Só acusa
     * pares que estavam afastados (mais de meio voxel) no repouso: partes ligadas encostam sempre e não são problema
     */
    partLimit?: number;
    /**
     * distâncias acima disso são registradas como o próprio alcance (m)
     */
    reach?: number;
};
import * as THREE from 'three';
