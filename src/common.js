// common.js — constantes compartilhadas pelos módulos do rig.
import { PIXEL } from 'guigo-voxel-engine';

/** Tamanho de 1 voxel em metros (0,025 = 2,5 cm; o PIXEL do motor). */
export const S = PIXEL;

/** É um vetor [x, y, z] de números finitos? */
export const isVec3 = (v) => Array.isArray(v) && v.length === 3 && v.every((x) => Number.isFinite(x));
