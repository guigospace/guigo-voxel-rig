// weaponMesh.js — malha de voxels das armas e as peças extras do arco (corda e flecha).

import * as THREE from 'three';
import { Voxels, materials } from 'guigo-voxel-engine';
import { S } from './common.js';

/**
 * Malha de um modelo de voxels no sistema de encaixe da arma (sem deslocar a origem).
 * @param {Voxels} v
 * @param {number} [bake]
 * @returns {THREE.Mesh}
 */
export function weaponVoxelMesh(v, bake) {
  const g = v.geometry({ size: S, origin: 'none', bakeNoise: bake || 0 });
  const me = new THREE.Mesh(g, materials(S, bake ? 0 : 0.04));
  me.castShadow = true; me.receiveShadow = true;
  return me;
}

/**
 * Corda do arco: duas metades, cada uma um osso na ponta do arco (girar + esticar em Y as leva até a
 * mão que puxa). A flecha é outro osso, que anda ao longo de -Z (fica escondida fora do Aim/Attack).
 * É o `decorate` do arquétipo 'bow'.
 * @param {THREE.Mesh} mesh
 * @param {{ archetype: { bowstring?: Record<string, number[]> }, points: Record<string, number[]>, options: { bake?: number } }} info
 */
export function bowStringAndArrow(mesh, { archetype: a, points: p, options }) {
  const top = p.bowstringTop || a.bowstring.bowstringTop, bottom = p.bowstringBottom || a.bowstring.bowstringBottom;
  const stringColor = 'E8E2D0';
  for (const [name, tip, sign] of [['CordaSup', top, -1], ['CordaInf', bottom, 1]]) {
    const len = Math.round(Math.abs(tip[1]));
    const v = new Voxels();
    // a metade vai da ponta (origem) até o meio do arco (y = 0 do arco); 1 voxel de espessura
    for (let i = 0; i < len; i++) v.set(0, sign < 0 ? -1 - i : i, 0, stringColor);
    const g = new THREE.Group(); g.name = name;
    g.position.set(tip[0] * S, tip[1] * S, tip[2] * S);
    const me = weaponVoxelMesh(v, options.bake); me.position.set(-0.5 * S, 0, -0.5 * S);
    g.add(me); mesh.add(g);
  }
  // flecha: deitada ao longo de +Z, com o entalhe na origem do osso
  const F = new Voxels(), shaft = '8B5A2B', feather = 'C0392B', tip = '9AA3AD';
  for (let z = 0; z < 22; z++) F.set(0, 0, z, z < 4 ? darkenHex(shaft) : shaft);
  for (const [x, y] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) for (let z = 1; z < 4; z++) F.set(x, y, z, feather);
  F.box(-1, -1, 22, 2, 2, 23, tip); F.set(0, 0, 23, tip);
  const fl = new THREE.Group(); fl.name = 'Flecha'; fl.visible = false;
  fl.position.set(0, p.fire[1] * S, top[2] * S);
  const mf = weaponVoxelMesh(F, options.bake); mf.position.set(-0.5 * S, -0.5 * S, 0);
  fl.add(mf); mesh.add(fl);
}
const darkenHex = (h) => { const n = parseInt(h, 16); const f = (c) => Math.round(((n >> c) & 255) * 0.7); return ((f(16) << 16) | (f(8) << 8) | f(0)).toString(16).padStart(6, '0'); };
