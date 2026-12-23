/**
 * Prepara a medição das armas de um personagem. `pose()` devolve a profundidade (metros; 0 = fora) de cada par com
 * `weapon: true` das regras na pose atual, com as matrizes em dia.
 * @param {{ group: THREE.Object3D }} character
 * @param {Pick<import('./validation.js').CollisionRules, 'groups' | 'pairs'>} rules
 * @returns {{ labels: string[], pose: () => Record<string, number> }}
 */
export function weaponDepthMeter(character: {
    group: THREE.Object3D;
}, rules: Pick<import("./validation.js").CollisionRules, "groups" | "pairs">): {
    labels: string[];
    pose: () => Record<string, number>;
};
/**
 * Aplica a margem às profundidades de um clipe (uma por quadro, em metros).
 * @param {number[]} depths
 * @param {{ times: number[], loop: boolean }} options instante de cada quadro; num laço, o último emenda com o primeiro
 * @returns {WeaponDepth}
 */
export function judgeWeapon(depths: number[], { times, loop }: {
    times: number[];
    loop: boolean;
}): WeaponDepth;
/** Margem das armas: profundidade máxima e de contato (metros) e duração máxima do contato (segundos). */
export const WEAPON_MARGIN: Readonly<{
    depth: 0.025;
    contact: number;
    time: 0.1;
}>;
/**
 * Resultado de um par de arma num clipe.
 */
export type WeaponDepth = {
    /**
     * maior profundidade (metros)
     */
    depth: number;
    /**
     * quadro dela
     */
    frame: number;
    /**
     * segundos
     */
    time: number;
    /**
     * maior contato seguido (segundos)
     */
    longest: number;
    /**
     * quadro em que ele começa
     */
    from: number;
    /**
     * passou de 1 voxel
     */
    deep: boolean;
    /**
     * contato que não é isolado
     */
    lasting: boolean;
    /**
     * dentro da margem
     */
    ok: boolean;
};
import * as THREE from 'three';
