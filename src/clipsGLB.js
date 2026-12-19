// clipsGLB.js — lê animações de um arquivo GLB cujos ossos têm os mesmos nomes do personagem (ou criatura).
//
// Serve para clipes feitos em Blender ou outra ferramenta: exporte um personagem em GLB (GLTFExporter), anime os
// ossos mantendo os nomes e leia os clipes de volta.

import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * @typedef {object} LoadClipsOptions
 * @property {{ group: import('three').Object3D }} [character] Personagem de destino: as trilhas de ossos que ele não tem são descartadas (com aviso).
 * @property {string[]} [bones] Sem `character`: nomes dos ossos aceitos (padrão: todos; nada é descartado).
 * @property {(clip: import('three').AnimationClip, character: { group: import('three').Object3D }) => void} [fit]
 *   Com `character`: ajusta cada clipe lido ao personagem, no lugar (o humanoide limita as pernas à saia).
 * @property {(message: string) => void} [onWarning] Recebe cada aviso (padrão: `console.warn`).
 * @property {boolean} [loop=true] Valor de `clip.userData.loop` dos clipes lidos que não o definem (`false` = toca uma vez).
 */

/**
 * Lê os clipes de um GLB. Cada trilha é ligada a um osso pelo nome (`Osso.quaternion`, `Osso.position`…);
 * trilhas de ossos inexistentes são descartadas com aviso, e clipes que ficam sem trilhas são omitidos.
 * Os valores do GLB são usados como estão (posição em metros absolutos): o GLB deve ter sido feito para um corpo
 * das mesmas medidas.
 *
 * @param {ArrayBuffer | ArrayBufferView | string} source conteúdo do GLB ou URL
 * @param {LoadClipsOptions} [options]
 * @returns {Promise<Record<string, import('three').AnimationClip>>} clipes por nome (use `character.addClip` para cada um)
 */
export async function loadClipsFromGLB(source, { character, bones, fit, onWarning = (m) => console.warn(m), loop = true } = {}) {
  const loader = new GLTFLoader();
  let gltf;
  if (typeof source === 'string') gltf = await loader.loadAsync(source);
  else {
    const buf = ArrayBuffer.isView(source) ? source.buffer.slice(source.byteOffset, source.byteOffset + source.byteLength) : source;
    gltf = await loader.parseAsync(/** @type {ArrayBuffer} */ (buf), '');
  }
  const exists = character
    ? (n) => !!character.group.getObjectByName(n)
    : bones ? (n) => bones.includes(n) : () => true;
  const out = {};
  for (const clip of gltf.animations) {
    const kept = [], dropped = new Set();
    for (const track of clip.tracks) {
      const dot = track.name.lastIndexOf('.');
      const bone = dot < 0 ? track.name : track.name.slice(0, dot);
      if (exists(bone)) kept.push(track); else dropped.add(bone);
    }
    if (dropped.size) onWarning(`[clips] "${clip.name}": trilhas descartadas, osso inexistente: ${[...dropped].join(', ')}`);
    if (!kept.length) { onWarning(`[clips] "${clip.name}": nenhuma trilha restou; clipe ignorado`); continue; }
    clip.tracks = kept;
    clip.userData = { ...clip.userData, loop: clip.userData?.loop ?? loop };
    clip.resetDuration();
    if (character && fit) fit(clip, character);
    if (out[clip.name]) onWarning(`[clips] "${clip.name}" aparece mais de uma vez no GLB; vale o último`);
    out[clip.name] = clip;
  }
  return out;
}
