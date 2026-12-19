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
export function loadClipsFromGLB(source: ArrayBuffer | ArrayBufferView | string, { character, bones, fit, onWarning, loop }?: LoadClipsOptions): Promise<Record<string, import("three").AnimationClip>>;
export type LoadClipsOptions = {
    /**
     * Personagem de destino: as trilhas de ossos que ele não tem são descartadas (com aviso).
     */
    character?: {
        group: import("three").Object3D;
    };
    /**
     * Sem `character`: nomes dos ossos aceitos (padrão: todos; nada é descartado).
     */
    bones?: string[];
    /**
     * Com `character`: ajusta cada clipe lido ao personagem, no lugar (o humanoide limita as pernas à saia).
     */
    fit?: (clip: import("three").AnimationClip, character: {
        group: import("three").Object3D;
    }) => void;
    /**
     * Recebe cada aviso (padrão: `console.warn`).
     */
    onWarning?: (message: string) => void;
    /**
     * Valor de `clip.userData.loop` dos clipes lidos que não o definem (`false` = toca uma vez).
     */
    loop?: boolean;
};
