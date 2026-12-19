/**
 * Malha de um modelo de voxels no sistema de encaixe da arma (sem deslocar a origem).
 * @param {Voxels} v
 * @param {number} [bake]
 * @returns {THREE.Mesh}
 */
export function weaponVoxelMesh(v: Voxels, bake?: number): THREE.Mesh;
/**
 * Corda do arco: duas metades, cada uma um osso na ponta do arco (girar + esticar em Y as leva até a
 * mão que puxa). A flecha é outro osso, que anda ao longo de -Z (fica escondida fora do Aim/Attack).
 * É o `decorate` do arquétipo 'bow'.
 * @param {THREE.Mesh} mesh
 * @param {{ archetype: { bowstring?: Record<string, number[]> }, points: Record<string, number[]>, options: { bake?: number } }} info
 */
export function bowStringAndArrow(mesh: THREE.Mesh, { archetype: a, points: p, options }: {
    archetype: {
        bowstring?: Record<string, number[]>;
    };
    points: Record<string, number[]>;
    options: {
        bake?: number;
    };
}): void;
import { Voxels } from 'guigo-voxel-engine';
import * as THREE from 'three';
