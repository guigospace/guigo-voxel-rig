// archetypes.js — arquétipos de arma (o "molde" que toda arma de um tipo segue) e as poses de encaixe.
//
// Sistema de encaixe de uma arma (em voxels de 2,5 cm, coordenadas inteiras):
//  - origem = centro da GRIP PRINCIPAL (onde a mão fecha). Uma pegada de 2×2 voxels ocupa
//    x ∈ [-1, 1) e z ∈ [-1, 1), com a origem no meio;
//  - +Y ao longo do cabo, rumo à ponta;
//  - +Z = para onde aponta o fio / a frente (no escudo, a face; no arco, a direção da flecha;
//    na besta, o lado de cima, porque o +Y dela já aponta para o alvo). Nas lâminas o plano da lâmina é YZ e X é a
//    espessura: para cortar, o movimento tem de ficar no plano YZ.
//
// Num encaixe (sockets.js), a origem da arma fica na posição do encaixe e os eixos da arma seguem a POSE do
// arquétipo para o TIPO do encaixe (`sockets[tipo].mount`: eixos da arma escritos no sistema do encaixe, para o
// lado `side` da pose; no outro lado, a pose é espelhada em X). Um arquétipo só vai nos tipos de encaixe que
// declara. Os 10 arquétipos básicos valem para o tipo 'hand' (o encaixe 'maoD'/'maoE' do humanoide fica no centro
// do punho, filho do antebraço):
//  - punho fechado (padrão): o cabo atravessa o punho de trás para a frente (+Z do antebraço) e o fio
//    aponta para onde os dedos apontam (-Y do antebraço). Com o braço caído, a lâmina fica para a frente.
//  - escudo: a pegada atravessa o punho, a face fica para fora do braço (+X do antebraço esquerdo).
//  - besta: a coronha segue o antebraço (+Y da arma = -Y do antebraço) e o lado de cima fica na frente.
// Para pôr uma arma num encaixe de outro tipo (ex.: espada na boca de um cachorro), acrescente a pose com
// setArchetypePose('sword1H', 'mouth', { mount: … }).
//
// O `envelope` é a caixa máxima (min incluso, max excluso) que a arma pode ocupar.
//
// Campos de mão (`hands`, `allowedHands`, `secondaryGrip`, `mount`) ficam no nível de cima por compatibilidade:
// `mount` é o mesmo objeto de `sockets.hand.mount`, e as regras de mão (duas mãos, arco) são do criador de
// personagens.

import { bowStringAndArrow } from './weaponMesh.js';
import { isVec3 } from './common.js';

/** @typedef {[number, number, number]} Vec3 */
/** @typedef {{ x: Vec3, y: Vec3, z: Vec3 }} MountAxes */

/**
 * Pose de um arquétipo num tipo de encaixe.
 * @typedef {object} SocketPose
 * @property {MountAxes} mount eixos da arma no sistema do encaixe (do lado `side`)
 * @property {'right' | 'left'} [side] lado para o qual `mount` foi escrito (no outro, espelha em X). Padrão: o lado
 *   de `hands` do arquétipo ('left' se hands = 'left', senão 'right')
 * @property {Vec3} [offset] deslocamento da arma em voxels, no sistema do encaixe (padrão 0): a pegada fica nesse ponto
 *   em vez da origem do encaixe. Ex.: nas costas, para a ponta do cabo ficar no encaixe. Espelhado em X no outro lado
 */

/**
 * @typedef {object} Archetype
 * @property {string} id
 * @property {string} name texto da interface
 * @property {'right' | 'left' | 'both'} hands mão padrão; 'both' = presa na direita, a esquerda segura a secondaryGrip
 * @property {Array<'right' | 'left'>} allowedHands em quais mãos a arma pode ir (arma de duas mãos: só 'right')
 * @property {MountAxes} mount eixos da arma no encaixe de mão (= sockets.hand.mount)
 * @property {Record<string, SocketPose>} sockets poses por tipo de encaixe (os básicos: só 'hand')
 * @property {{ min: Vec3, max: Vec3 }} grip região (voxels) onde a mão fecha: precisa ter ao menos um voxel
 * @property {Vec3 | null} secondaryGrip onde a outra mão segura (voxels, posição fixa: as poses dependem dela)
 * @property {{ min: Vec3, max: Vec3 }} envelope caixa máxima em voxels (min incluso, max excluso)
 * @property {Record<string, Vec3>} points pontos nomeados padrão (voxels): tip, bladeStart, bladeEnd, fire, effect, center…
 * @property {string[]} clips clipes que o arquétipo substitui ou acrescenta
 * @property {Record<string, Vec3>} [bowstring] só no arco: pontas da corda (voxels)
 * @property {(mesh: import('three').Mesh, info: { def: object, archetype: Archetype, points: Record<string, Vec3>, options: object }) => void} [decorate]
 *   acrescenta peças à malha criada (o arco monta a corda e a flecha)
 */

const FIST = { x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0] };
const GRIP = { min: [-1, -2, -1], max: [1, 2, 1] };
const BASIC_CLIPS = ['Idle', 'Walk', 'Run', 'Attack'];
const SHIELD_MOUNT = { x: [0, 1, 0], y: [0, 0, 1], z: [1, 0, 0] };
const CROSSBOW_MOUNT = { x: [-1, 0, 0], y: [0, -1, 0], z: [0, 0, 1] };

/** @type {Record<string, Archetype>} */
export const ARCHETYPES = {
  sword1H: {
    id: 'sword1H', name: 'Espada de uma mão', hands: 'right', allowedHands: ['right'],
    mount: FIST, sockets: { hand: { mount: FIST } }, grip: GRIP, secondaryGrip: null,
    envelope: { min: [-2, -5, -3], max: [2, 26, 3] },
    points: { tip: [0, 25, 0], bladeStart: [0, 3, 0], bladeEnd: [0, 25, 0] },
    clips: BASIC_CLIPS,
  },
  sword2H: {
    id: 'sword2H', name: 'Espada de duas mãos', hands: 'both', allowedHands: ['right'],
    mount: FIST, sockets: { hand: { mount: FIST } }, grip: GRIP, secondaryGrip: [0, -4, 0],
    envelope: { min: [-1, -7, -4], max: [1, 40, 4] },
    points: { tip: [0, 39, 0], bladeStart: [0, 3, 0], bladeEnd: [0, 39, 0] },
    clips: BASIC_CLIPS,
  },
  shield: {
    id: 'shield', name: 'Escudo', hands: 'left', allowedHands: ['left'],
    mount: SHIELD_MOUNT, sockets: { hand: { mount: SHIELD_MOUNT } }, grip: GRIP, secondaryGrip: null,
    envelope: { min: [-9, -9, -1], max: [9, 9, 7] },
    points: { center: [0, 0, 6] },
    clips: [...BASIC_CLIPS, 'Block'],
  },
  spear: {
    id: 'spear', name: 'Lança', hands: 'right', allowedHands: ['right'],
    mount: FIST, sockets: { hand: { mount: FIST } }, grip: GRIP, secondaryGrip: null,
    envelope: { min: [-2, -14, -3], max: [2, 40, 3] },
    points: { tip: [0, 39, 0], bladeStart: [0, 31, 0], bladeEnd: [0, 39, 0] },
    clips: BASIC_CLIPS,
  },
  axe2H: {
    id: 'axe2H', name: 'Machado de duas mãos', hands: 'both', allowedHands: ['right'],
    mount: FIST, sockets: { hand: { mount: FIST } }, grip: GRIP, secondaryGrip: [0, -4, 0],
    envelope: { min: [-1, -6, -4], max: [1, 24, 9] },
    points: { tip: [0, 23, 0], bladeStart: [0, 14, 8], bladeEnd: [0, 22, 8] },
    clips: BASIC_CLIPS,
  },
  bow: {
    id: 'bow', name: 'Arco', hands: 'left', allowedHands: ['left'],
    mount: FIST, sockets: { hand: { mount: FIST } }, grip: GRIP, secondaryGrip: [0, 0, -5],
    envelope: { min: [-2, -19, -6], max: [2, 19, 3] },
    points: { fire: [0, 3.5, 1], tip: [0, 18, -4] },
    bowstring: { bowstringTop: [0, 17, -5], bowstringBottom: [0, -17, -5] },
    clips: [...BASIC_CLIPS, 'Aim'],
    decorate: bowStringAndArrow,
  },
  crossbow: {
    id: 'crossbow', name: 'Besta', hands: 'both', allowedHands: ['right'],
    mount: CROSSBOW_MOUNT, sockets: { hand: { mount: CROSSBOW_MOUNT } }, grip: GRIP, secondaryGrip: [0, 4, -1],
    envelope: { min: [-6, -2, -3], max: [6, 18, 4] },
    points: { fire: [0, 17, 2] },
    clips: [...BASIC_CLIPS, 'Aim'],
  },
  staff: {
    id: 'staff', name: 'Cajado', hands: 'right', allowedHands: ['right'],
    mount: FIST, sockets: { hand: { mount: FIST } }, grip: GRIP, secondaryGrip: null,
    envelope: { min: [-3, -16, -3], max: [3, 30, 3] },
    points: { effect: [0, 27, 0], tip: [0, 29, 0] },
    clips: BASIC_CLIPS,
  },
  dagger: {
    id: 'dagger', name: 'Adaga', hands: 'right', allowedHands: ['right', 'left'],
    mount: FIST, sockets: { hand: { mount: FIST } }, grip: GRIP, secondaryGrip: null,
    envelope: { min: [-2, -4, -3], max: [2, 14, 3] },
    points: { tip: [0, 13, 0], bladeStart: [0, 3, 0], bladeEnd: [0, 13, 0] },
    clips: BASIC_CLIPS,
  },
  wand: {
    id: 'wand', name: 'Varinha', hands: 'right', allowedHands: ['right'],
    mount: FIST, sockets: { hand: { mount: FIST } }, grip: GRIP, secondaryGrip: null,
    envelope: { min: [-2, -4, -2], max: [2, 16, 2] },
    points: { effect: [0, 15, 0], tip: [0, 15, 0] },
    clips: BASIC_CLIPS,
  },
};

/** Lista dos ids de arquétipo, na ordem da interface (registerArchetype acrescenta no fim). */
export const ARCHETYPE_IDS = Object.keys(ARCHETYPES);

/**
 * Devolve o arquétipo (ou undefined).
 * @param {string} id
 * @returns {Archetype | undefined}
 */
export function archetype(id) { return ARCHETYPES[id]; }

const isBox = (b) => b && isVec3(b.min) && isVec3(b.max);
/** Eixos válidos: três vetores unitários, perpendiculares, com z = x × y (uma rotação, sem espelho). */
const isMount = (m) => {
  if (!m || !isVec3(m.x) || !isVec3(m.y) || !isVec3(m.z)) return false;
  const { x, y, z } = m, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], e = 1e-6;
  const c = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  return Math.abs(dot(x, x) - 1) < e && Math.abs(dot(y, y) - 1) < e && Math.abs(dot(x, y)) < e && Math.abs(c[0] - z[0]) < e && Math.abs(c[1] - z[1]) < e && Math.abs(c[2] - z[2]) < e;
};

/**
 * Confere um arquétipo. Devolve a lista de erros (vazia = válido).
 * @param {Partial<Archetype>} a
 * @returns {string[]}
 */
export function validateArchetype(a) {
  const errors = [];
  if (!a || typeof a !== 'object') return ['definição ausente'];
  if (!a.id || typeof a.id !== 'string') errors.push('id ausente');
  if (!a.name) errors.push('nome ausente');
  if (!a.sockets || typeof a.sockets !== 'object' || !Object.keys(a.sockets).length) errors.push('sem poses de encaixe (sockets: { tipo: { mount } })');
  else for (const [type, pose] of Object.entries(a.sockets)) {
    if (!pose || !isMount(pose.mount)) errors.push(`pose "${type}": mount inválido (eixos x, y, z unitários e perpendiculares, z = x × y)`);
    if (pose && pose.offset !== undefined && !isVec3(pose.offset)) errors.push(`pose "${type}": deslocamento (offset) inválido`);
    if (pose && pose.side !== undefined && pose.side !== 'right' && pose.side !== 'left') errors.push(`pose "${type}": lado deve ser 'right' ou 'left'`);
  }
  if (!isBox(a.grip)) errors.push('pegada (grip) inválida');
  if (!isBox(a.envelope)) errors.push('envelope inválido');
  if (a.secondaryGrip != null && !isVec3(a.secondaryGrip)) errors.push('pegada secundária inválida');
  if (a.hands !== undefined && !['right', 'left', 'both'].includes(a.hands)) errors.push(`mãos inválidas: "${a.hands}"`);
  for (const [n, p] of Object.entries(a.points || {})) if (!isVec3(p)) errors.push(`ponto "${n}" inválido`);
  return errors;
}

/**
 * Registra (ou substitui) um arquétipo. Campos que faltam: `hands` 'right', `allowedHands` [hands] (só se o arquétipo
 * tem pose de mão), `secondaryGrip` null, `points` {}, `clips` [], e `mount` = sockets.hand.mount, se houver.
 * Lança um erro com a lista de problemas se for inválido.
 * @param {Partial<Archetype> & { id: string, name: string, sockets: Record<string, SocketPose>, grip: Archetype['grip'], envelope: Archetype['envelope'] }} def
 * @returns {Archetype}
 */
export function registerArchetype(def) {
  const errors = validateArchetype(def);
  if (errors.length) throw new Error(`arquétipo "${def && def.id}" inválido:\n - ` + errors.join('\n - '));
  const hands = def.hands || 'right';
  const a = /** @type {Archetype} */ ({
    allowedHands: def.sockets.hand ? [hands === 'both' ? 'right' : hands] : [], secondaryGrip: null, points: {}, clips: [],
    ...def, hands, mount: def.sockets.hand ? def.sockets.hand.mount : def.mount,
  });
  if (!ARCHETYPES[a.id]) ARCHETYPE_IDS.push(a.id);
  ARCHETYPES[a.id] = a;
  return a;
}

/**
 * Acrescenta (ou troca) a pose de um arquétipo num tipo de encaixe. Ex.: espada na boca de um cachorro:
 * `setArchetypePose('sword1H', 'mouth', { mount: { x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0] } })`.
 * @param {string} id
 * @param {string} type tipo de encaixe
 * @param {SocketPose | null} pose null tira a pose (o arquétipo deixa de ir nesse tipo)
 */
export function setArchetypePose(id, type, pose) {
  const a = ARCHETYPES[id];
  if (!a) throw new Error(`arquétipo inexistente: "${id}"`);
  if (pose && !isMount(pose.mount)) throw new Error(`pose "${type}" de ${id}: mount inválido (eixos x, y, z unitários e perpendiculares, z = x × y)`);
  if (pose && pose.offset !== undefined && !isVec3(pose.offset)) throw new Error(`pose "${type}" de ${id}: deslocamento (offset) inválido`);
  a.sockets = { ...a.sockets };
  if (pose) a.sockets[type] = pose; else delete a.sockets[type];
  if (type === 'hand') a.mount = pose ? pose.mount : undefined;
}

/**
 * Tipos de encaixe em que o arquétipo pode ir.
 * @param {Archetype} a
 * @returns {string[]}
 */
export function archetypeSocketTypes(a) { return Object.keys(a.sockets || {}); }

/**
 * O arquétipo tem pose para esse tipo de encaixe?
 * @param {Archetype} a
 * @param {string} type
 */
export function canMount(a, type) { return !!(a && a.sockets && a.sockets[type]); }

/**
 * Eixos de encaixe para um lado: no lado oposto ao da pose, espelha em X.
 * @param {Archetype} a
 * @param {'right' | 'left'} side
 * @param {string} [type] tipo de encaixe (padrão 'hand')
 * @returns {MountAxes}
 */
export function mountForSide(a, side, type = 'hand') {
  const pose = a.sockets && a.sockets[type];
  if (!pose) throw new Error(`arquétipo ${a.id} não tem pose para o encaixe "${type}"`);
  const fallback = pose.side || (a.hands === 'left' ? 'left' : 'right');
  const { x, y, z } = pose.mount;
  if (side === fallback) return { x, y, z };
  const S = (v) => /** @type {Vec3} */ ([-v[0], v[1], v[2]]);
  const nx = S(x);
  return { x: /** @type {Vec3} */ ([-nx[0], -nx[1], -nx[2]]), y: S(y), z: S(z) };
}

/**
 * Deslocamento (voxels, no sistema do encaixe) da pegada da arma para um lado: o `offset` da pose, espelhado em X no
 * lado oposto ao dela.
 * @param {Archetype} a
 * @param {'right' | 'left'} side
 * @param {string} [type] tipo de encaixe (padrão 'hand')
 * @returns {Vec3}
 */
export function mountOffset(a, side, type = 'hand') {
  const pose = a.sockets && a.sockets[type], [x, y, z] = (pose && pose.offset) || [0, 0, 0];
  const own = (pose && pose.side) || (a.hands === 'left' ? 'left' : 'right');
  return [side === own ? x : -x, y, z];
}
