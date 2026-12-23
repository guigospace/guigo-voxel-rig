// defineRig.js — esqueleto declarado por dados: campos da configuração, medidas, cores, ossos (com cadeias), partes
// voxel por osso, encaixes, grupos de colisão e clipes. A montagem é de buildRig.js.
//
//   const CACHORRO = defineRig({
//     id: 'cachorro', name: 'Cachorro',
//     fields: {
//       legs: { type: 'number', label: 'Pernas', group: 'body', default: 9, min: 6, max: 14 },
//       tail: { type: 'number', label: 'Segmentos da cauda', group: 'tail', default: 4, min: 1, max: 8 },
//       fur: { type: 'color', label: 'Pelo', group: 'body', default: 'A0703A', palette: 'fur' },
//     },
//     palettes: { fur: ['A0703A', '2B1E1A', 'E8E2D0'] },
//     measure: (cfg) => ({ leg: cfg.legs, tail: cfg.tail }),
//     colors: ({ colors }) => ({ belly: mix(colors.fur, 'FFFFFF', 0.4) }),
//     bones: [
//       { name: 'Corpo', pivot: ({ m }) => [0, m.leg, 0], draw: (v, { colors }) => v.box(-4, 0, -9, 4, 8, 9, colors.fur) },
//       { name: 'Cabeca', parent: 'Corpo', pivot: [0, 7, 9], draw: (v, { colors }) => v.box(-3, -1, -1, 3, 5, 6, colors.fur) },
//       { chain: 'Cauda', parent: 'Corpo', count: ({ m }) => m.tail, pivot: [0, 6, -9], step: [0, 0, -3],
//         draw: (v, { colors, last }) => v.box(-1, -1, -3, 1, 1, last ? 0 : 1, colors.fur) },
//     ],
//     sockets: [{ name: 'boca', type: 'mouth', bone: 'Cabeca', position: [0, 0, 7] }],
//     collision: { groups: { cabeca: ['Cabeca'], cauda: ['Cauda'] }, pairs: [['cauda', 'cabeca']] },
//     clips: [{ name: 'base', create: ({ clip, chains }) => ({ Idle: clip('Idle', 2, [{ t: 0, p: {} }, { t: 2, p: {} }]) }) }],
//   });
//
// Convenções: 1 voxel = 2,5 cm; X direita, Y cima, a criatura olha para +Z (o lado direito é -X); chão em y = 0. A
// origem local de cada parte é o pivô do osso e os voxels têm coordenadas inteiras (o ruído do shader depende disso).
// Sem faces coplanares de mesma orientação entre malhas (confira com findCoplanarFaces, de validation.js).

import { color } from 'guigo-voxel-engine';
import { S, isVec3 } from './common.js';
import { clipBuilder, createClipRegistry } from './animations.js';
import { defineSockets } from './sockets.js';
import { boneGroup, collisionRules, onlyBones } from './validation.js';
import { ARCHETYPES } from './archetypes.js';
import { normalizeSocketWeapons, weaponDefinition, weaponPoints } from './weapons.js';

/** @typedef {[number, number, number]} Vec3 */
/** @typedef {import('guigo-voxel-engine').Voxels} Voxels */

/**
 * Campo da configuração (vira o padrão, a validação de `normalize` e um controle no criador).
 * @typedef {object} RigField
 * @property {'option' | 'number' | 'color' | 'boolean'} type
 * @property {string | number | boolean} default valor padrão (precisa ser válido para o campo)
 * @property {string} [label] nome na interface (padrão: o do campo)
 * @property {string} [group] grupo do campo: é o primeiro argumento de `setPart` e a seção no criador (padrão 'body')
 * @property {[string, string][]} [options] opções de um campo 'option': [valor, nome]
 * @property {number} [min] menor valor de um campo 'number'
 * @property {number} [max] maior valor de um campo 'number'
 * @property {number} [step] passo de um campo 'number' (padrão 1 = inteiros; 0 = contínuo)
 * @property {string} [palette] paleta sugerida para um campo 'color'
 */

/**
 * O que as funções da definição recebem. `m`, `colors` e `cfg` acusam um nome que não existe (erro claro, em vez de
 * voxels que somem em silêncio); para um nome opcional, use `'nome' in m`.
 * @typedef {object} RigContext
 * @property {Record<string, any>} cfg configuração normalizada (só leitura)
 * @property {Record<string, any>} m medidas (o que `measure` devolveu)
 * @property {Record<string, number[]>} colors cores [r, g, b]: os campos 'color' e o que `colors` acrescentou
 */

/**
 * Contexto do segmento de uma cadeia: o do rig, mais a posição na cadeia.
 * @typedef {RigContext & { bone: string, i: number, n: number, t: number, last: boolean }} RigPartContext
 *   bone: nome do osso; i: índice do segmento (0 = o preso ao pai); n: quantos há; t: 0 na base, 1 na ponta; last: é a
 *   ponta. Num osso comum: i = 0, n = 1, t = 0, last = true.
 */

/**
 * @template T
 * @template [C=RigContext]
 * @typedef {T | ((ctx: C) => T)} RigValue
 */

/**
 * Desenha a parte de um osso em `v`, em coordenadas inteiras com a origem no pivô.
 * @typedef {(v: Voxels, ctx: RigPartContext) => void | Voxels} RigDraw
 */

/**
 * Um osso.
 * @typedef {object} RigBone
 * @property {string} name nome único (sem espaços nem `. : / [ ]`)
 * @property {string} [parent] osso pai, declarado antes. Só o osso raiz (um só) não tem. Numa cadeia: 'Pescoco:last'
 *   (a ponta, seja qual for o número de segmentos), 'Pescoco:first' ou 'Pescoco2'
 * @property {RigValue<number[]>} pivot posição do pivô no sistema do pai, em voxels (no osso raiz: a partir do chão)
 * @property {RigValue<number[]>} [rotation] rotação de repouso em graus (Euler XYZ). As chaves dos clipes somam a ela
 * @property {(ctx: RigContext) => any} [when] o osso (e tudo o que está abaixo dele) só existe se devolver verdadeiro
 * @property {RigDraw} [draw] a parte voxel do osso
 */

/**
 * Uma cadeia de N ossos (cauda, pescoço, tentáculo): 'Cauda1', 'Cauda2'… cada um filho do anterior.
 * @typedef {object} RigChain
 * @property {string} chain nome da cadeia (os ossos são esse nome + 1, 2, 3…)
 * @property {string} parent
 * @property {RigValue<number>} count quantos segmentos (inteiro, 1 ou mais; para não ter a cadeia, use `when`)
 * @property {RigValue<number[]>} pivot pivô do primeiro segmento, no sistema do pai
 * @property {RigValue<number[], RigPartContext>} step pivô de cada segmento seguinte, no sistema do segmento anterior
 * @property {RigValue<number[], RigPartContext>} [rotation] rotação de repouso de cada segmento (um valor fixo vale para todos)
 * @property {(ctx: RigContext) => any} [when]
 * @property {RigDraw} [draw] chamada uma vez por segmento
 */

/**
 * Grupo de colisão: lista de ossos (as malhas deles e de tudo abaixo; o nome de uma cadeia vale por todos os
 * segmentos), `{ only: [...] }` (só as malhas desses ossos, sem os filhos) ou um predicado.
 * @typedef {string[] | { only: string[] } | import('./validation.js').GroupPredicate} RigCollisionGroup
 */

/**
 * O que uma fábrica de clipes de um rig recebe.
 * @typedef {object} RigClipContext
 * @property {import('three').Object3D} root
 * @property {Record<string, any>} m medidas
 * @property {Record<string, any>} cfg configuração. Não leia cores nem `name`: não entram na chave dos clipes no cache
 * @property {(boneName: string) => boolean} has
 * @property {string[]} bones ossos existentes, na ordem da declaração
 * @property {Record<string, string[]>} chains ossos de cada cadeia, da base à ponta (cadeia ausente: lista vazia)
 * @property {import('./animations.js').ClipBuilder} clip ligado ao osso raiz (x, y, z das chaves o deslocam, em metros);
 *   todos os ossos ganham trilha, e as rotações das chaves somam à de repouso
 * @property {Record<string, RigClipWeapon>} weapons armas da configuração, por encaixe (vazio = desarmado). Os nós delas
 *   também ganham trilha em todos os clipes: gire a arma no encaixe com `p: { [weapons.boca.node]: [rx, ry, rz] }`
 */

/**
 * O que uma fábrica sabe da arma de um encaixe (nada de cores nem do id: armas do mesmo arquétipo dividem os clipes).
 * @typedef {object} RigClipWeapon
 * @property {string} archetype
 * @property {string} type tipo do encaixe
 * @property {string} node nome do nó da arma (filho do osso do encaixe)
 * @property {{ min: Vec3, max: Vec3 }} envelope caixa máxima do arquétipo, em voxels, no sistema da arma
 * @property {Record<string, Vec3>} points pontos da arma (voxels)
 */

/**
 * @typedef {object} RigClipFactory
 * @property {(ctx: RigClipContext) => Record<string, import('three').AnimationClip>} create
 * @property {string} [name]
 * @property {number} [priority]
 * @property {(ctx: RigClipContext) => boolean} [when]
 */

/**
 * @typedef {object} RigDefinition
 * @property {string} id
 * @property {string} [name] nome na interface (padrão: o id)
 * @property {Record<string, RigField>} [fields]
 * @property {Record<string, string>} [groups] nome de cada grupo de campos na interface
 * @property {Record<string, import('guigo-voxel-engine').ColorInput[]>} [palettes]
 * @property {(cfg: Record<string, any>) => Record<string, any>} [measure] medidas derivadas da configuração, em voxels
 * @property {(ctx: RigContext) => Record<string, import('guigo-voxel-engine').ColorInput>} [colors] cores derivadas
 * @property {(RigBone | RigChain)[]} bones
 * @property {RigValue<import('./sockets.js').SocketDefinition[]>} [sockets] encaixes (`bone` aceita 'Cauda:last'). Um
 *   encaixe num osso que não existe nesta configuração (`when`, cadeia curta) é omitido
 * @property {{ groups: Record<string, RigCollisionGroup>, pairs?: string[][], weapons?: string[] }} [collision] pairs: [a, b] ou
 *   [a, b, rótulo]; weapons: grupos medidos contra as armas da configuração (padrão: todos). O grupo que contém o encaixe
 *   da arma nunca é medido contra ela
 * @property {RigClipFactory[]} [clips]
 */

/**
 * Osso resolvido para uma configuração.
 * @typedef {object} ResolvedBone
 * @property {string} name
 * @property {string | null} parent
 * @property {Vec3} pivot
 * @property {Vec3 | null} rotation
 * @property {RigDraw | null} draw
 * @property {RigPartContext} ctx
 */

/**
 * Esqueleto resolvido para uma configuração (ainda sem malhas).
 * @typedef {object} ResolvedRig
 * @property {Record<string, any>} cfg
 * @property {Record<string, any>} m
 * @property {Record<string, number[]>} colors
 * @property {ResolvedBone[]} bones pais antes dos filhos
 * @property {Record<string, string[]>} chains
 * @property {readonly import('./sockets.js').SocketDefinition[]} sockets
 * @property {import('./validation.js').CollisionRules} collision
 * @property {Record<string, RigClipWeapon>} weapons armas da configuração, por encaixe
 */

/**
 * Rig pronto para montar (resultado de defineRig).
 * @typedef {object} Rig
 * @property {string} id
 * @property {string} name
 * @property {Readonly<Record<string, RigField & { label: string, group: string }>>} fields
 * @property {Readonly<Record<string, string[]>>} groups grupo → campos (os grupos de `setPart`)
 * @property {Readonly<Record<string, string>>} groupLabels
 * @property {Readonly<Record<string, string[]>>} palettes
 * @property {Readonly<Record<string, any>>} defaults configuração padrão completa
 * @property {import('./animations.js').ClipRegistry<RigClipContext>} clips registro de clipes do rig: um jogo acrescenta
 *   os seus com `rig.clips.register(fábrica, { name, priority, when })` (vale para as criaturas criadas depois)
 * @property {(cfg?: object, warnings?: string[]) => Record<string, any>} normalize completa e corrige uma configuração
 * @property {(cfg?: object) => ResolvedRig} resolve medidas, cores, ossos, encaixes e regras de colisão de uma
 *   configuração, sem desenhar nada
 * @property {(root: import('three').Object3D, cfg: object) => string} clipVersion uso interno: identifica o rig e as
 *   fábricas registradas na chave dos clipes no cache
 * @property {RigDefinition} definition
 */

const NAME = /^[^\s.:/[\]]+$/;
const FREE_FIELDS = ['type', 'name'];
const FIELD_TYPES = ['option', 'number', 'color', 'boolean'];
const RIGS = new WeakSet();
let nextUid = 1;

/** É o resultado de defineRig? */
export const isRig = (x) => typeof x === 'object' && x !== null && RIGS.has(x);

const call = (v, ctx) => (typeof v === 'function' ? v(ctx) : v);
const isObject = (x) => typeof x === 'object' && x !== null && !Array.isArray(x);
const isValueOf = (check) => (v) => typeof v === 'function' || check(v);
const isVec = isValueOf(isVec3);

/** Objeto que acusa a leitura de um nome inexistente (um erro de digitação viraria NaN ou um voxel ausente). */
function strict(object, what) {
  return new Proxy(object, {
    get(o, k) {
      if (typeof k !== 'string' || k in o || k === 'toJSON' || k === 'then') return o[k];
      throw new Error(`${what} "${k}" não existe (há: ${Object.keys(o).join(', ') || 'nada'})`);
    },
  });
}

/** Cor de entrada → 'RRGGBB' (ou null, se não for uma cor). */
function hexColor(v) {
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 0xffffff) return v.toString(16).padStart(6, '0').toUpperCase();
  if (typeof v !== 'string') return null;
  const s = v.replace(/^#/, '');
  if (/^[0-9a-f]{6}$/i.test(s)) return s.toUpperCase();
  return /^[0-9a-f]{3}$/i.test(s) ? [...s].map((c) => c + c).join('').toUpperCase() : null;
}

/** Valor corrigido de um campo: { value } ou { problem, value? } (value = o mais próximo aceitável, se houver). */
function fieldValue(f, v) {
  if (f.type === 'boolean') return typeof v === 'boolean' ? { value: v } : { problem: 'deve ser verdadeiro ou falso' };
  if (f.type === 'option') return f.options.some((o) => o[0] === v) ? { value: v } : { problem: `deve ser ${f.options.map((o) => o[0]).join(', ')}` };
  if (f.type === 'color') { const h = hexColor(v); return h ? { value: h } : { problem: 'não é uma cor (use RRGGBB)' }; }
  if (typeof v !== 'number' || !Number.isFinite(v)) return { problem: 'deve ser um número' };
  const { min = -Infinity, max = Infinity, step = 1 } = f, base = Number.isFinite(min) ? min : 0;
  let r = step > 0 ? base + Math.round((v - base) / step) * step : v;
  if (r > max) r = step > 0 && Number.isFinite(min) ? base + Math.floor((max - base) / step + 1e-9) * step : max;
  if (r < min) r = min;
  r = Number(r.toFixed(10));   // sem o resto binário de passos como 0,1
  return r === v ? { value: r } : { value: r, problem: `ajustado para ${r}` };
}

/**
 * Confere uma definição de esqueleto e devolve o rig pronto para `buildRig`. Lança um erro com a lista de todos os
 * problemas encontrados (campos, ossos, cadeias, encaixes, colisão), inclusive os que só aparecem ao resolver a
 * configuração padrão (medidas, pivôs).
 * @param {RigDefinition} def
 * @returns {Rig}
 */
export function defineRig(def) {
  if (!isObject(def)) throw new TypeError('defineRig: passe a definição do esqueleto (um objeto)');
  const errors = [];
  const label = `rig "${def.id || '(sem id)'}"`;
  const fail = () => { if (errors.length) throw new Error(`${label} inválido:\n - ` + errors.join('\n - ')); };
  if (typeof def.id !== 'string' || !def.id) errors.push('id ausente');

  // ---- campos ----
  /** @type {Record<string, any>} */ const fields = {};
  /** @type {Record<string, string[]>} */ const groups = {};
  const defaults = { type: def.id, name: def.name || def.id };
  const palettes = {};
  for (const [name, list] of Object.entries(def.palettes || {})) {
    const hex = Array.isArray(list) ? list.map(hexColor) : [null];
    if (hex.includes(null)) errors.push(`paleta "${name}": deve ser uma lista de cores RRGGBB`);
    palettes[name] = Object.freeze(hex);
  }
  for (const [name, f] of Object.entries(def.fields || {})) {
    const at = `campo "${name}"`;
    if (FREE_FIELDS.includes(name)) { errors.push(`${at}: nome reservado`); continue; }
    if (!isObject(f)) { errors.push(`${at}: definição ausente`); continue; }
    if (!FIELD_TYPES.includes(f.type)) { errors.push(`${at}: tipo "${f.type}" desconhecido (use ${FIELD_TYPES.join(', ')})`); continue; }
    if (f.type === 'option' && !(Array.isArray(f.options) && f.options.length && f.options.every((o) => Array.isArray(o) && typeof o[0] === 'string'))) {
      errors.push(`${at}: options deve ser uma lista de [valor, nome]`); continue;
    }
    if (f.min !== undefined && f.max !== undefined && f.min > f.max) errors.push(`${at}: min maior que max`);
    if (f.palette !== undefined && !(def.palettes && f.palette in def.palettes)) errors.push(`${at}: paleta "${f.palette}" não existe`);
    if (f.default === undefined) { errors.push(`${at}: falta o padrão (default)`); continue; }
    const r = fieldValue(f, f.default);
    if (r.problem) errors.push(`${at}: padrão ${JSON.stringify(f.default)} inválido: ${r.problem}`);
    defaults[name] = r.value;
    const group = f.group || 'body';
    fields[name] = Object.freeze({ ...f, default: r.value, label: f.label || name, group });
    (groups[group] ||= []).push(name);
  }
  for (const k of ['measure', 'colors']) if (def[k] !== undefined && typeof def[k] !== 'function') errors.push(`${k} deve ser uma função`);

  // ---- ossos ----
  const boneNames = new Set(), chainNames = new Set();
  const list = Array.isArray(def.bones) ? def.bones : [];
  if (!list.length) errors.push('nenhum osso (bones)');
  const everyName = new Set(list.map((b) => b && (/** @type {any} */ (b).chain || /** @type {any} */ (b).name)));
  /** Problema de uma referência a osso ('Cabeca', 'Cauda:last', 'Cauda2'), ou null. */
  const refProblem = (ref) => {
    if (typeof ref !== 'string') return `referência a osso inválida (${JSON.stringify(ref)})`;
    const [name, end, ...more] = ref.split(':');
    if (end !== undefined) {
      if (more.length || (end !== 'first' && end !== 'last')) return `"${ref}": use ":first" ou ":last"`;
      return chainNames.has(name) ? null : `"${name}" não é uma cadeia declarada`;
    }
    if (boneNames.has(name)) return null;
    if (chainNames.has(name)) return `"${ref}" é uma cadeia: use "${ref}:last" ou "${ref}:first"`;
    if ([...chainNames].some((n) => name.startsWith(n) && /^[1-9]\d*$/.test(name.slice(n.length)))) return null;
    return `osso "${ref}" não existe`;
  };
  let roots = 0;
  list.forEach((b0, i) => {
    const b = /** @type {any} */ (b0);
    if (!isObject(b)) { errors.push(`osso #${i}: definição ausente`); return; }
    const chain = b.chain !== undefined, name = chain ? b.chain : b.name;
    const at = `${chain ? 'cadeia' : 'osso'} ${name ? `"${name}"` : '#' + i}`;
    if (typeof name !== 'string' || !name) { errors.push(`${at}: nome ausente`); return; }
    if (!NAME.test(name)) errors.push(`${at}: o nome não pode ter espaços nem . : / [ ]`);
    if (chain && b.name !== undefined) errors.push(`${at}: use name (um osso) ou chain (uma cadeia), não os dois`);
    if (boneNames.has(name) || chainNames.has(name)) errors.push(`${at}: nome repetido`);
    if (b.parent === undefined) { roots++; if (chain) errors.push(`${at}: precisa de um osso pai (parent)`); }
    else {
      if (chain && b.parent === name) errors.push(`${at}: é pai de si mesma`);
      else {
        const p = refProblem(b.parent);
        const later = typeof b.parent === 'string' && everyName.has(b.parent.split(':')[0]) && !boneNames.has(b.parent) && !chainNames.has(b.parent.split(':')[0]);
        if (p) errors.push(later ? `${at}: o pai "${b.parent}" precisa ser declarado antes (ou há um ciclo)` : `${at}: pai inválido: ${p}`);
      }
    }
    if (!isVec(b.pivot)) errors.push(`${at}: pivot deve ser [x, y, z] em voxels ou uma função`);
    if (b.rotation !== undefined && !isVec(b.rotation)) errors.push(`${at}: rotation deve ser [rx, ry, rz] em graus ou uma função`);
    for (const k of ['when', 'draw']) if (b[k] !== undefined && typeof b[k] !== 'function') errors.push(`${at}: ${k} deve ser uma função`);
    if (chain) {
      if (!isValueOf((n) => Number.isInteger(n) && n >= 1)(b.count)) errors.push(`${at}: count deve ser um inteiro a partir de 1 ou uma função`);
      if (!isVec(b.step)) errors.push(`${at}: step deve ser [x, y, z] em voxels ou uma função`);
    }
    (chain ? chainNames : boneNames).add(name);
  });
  if (list.length && roots !== 1) errors.push(roots ? `há ${roots} ossos sem pai: só o osso raiz pode não ter` : 'falta o osso raiz (um osso sem pai)');
  for (const c of chainNames) for (const b of boneNames) if (b.startsWith(c) && /^[1-9]\d*$/.test(b.slice(c.length))) errors.push(`osso "${b}": nome usado pela cadeia "${c}"`);

  // ---- encaixes, colisão, clipes ----
  if (def.sockets !== undefined && typeof def.sockets !== 'function') {
    if (!Array.isArray(def.sockets)) errors.push('sockets deve ser uma lista ou uma função');
    else {
      try { defineSockets(def.sockets); } catch (e) { errors.push(e.message.replace(/\n - /g, ' ')); }
      for (const s of def.sockets) if (s && typeof s.bone === 'string') { const p = refProblem(s.bone); if (p) errors.push(`encaixe "${s.name}": ${p}`); }
    }
  }
  const collision = def.collision || { groups: {}, pairs: [] };
  for (const [name, g] of Object.entries(collision.groups || {})) {
    if (typeof g === 'function') continue;
    const refs = Array.isArray(g) ? g : isObject(g) && /** @type {any} */ (g).only;
    if (!Array.isArray(refs) || !refs.length) { errors.push(`grupo de colisão "${name}": use uma lista de ossos, { only: [...] } ou uma função`); continue; }
    for (const ref of refs) { const p = chainNames.has(ref) ? null : refProblem(ref); if (p) errors.push(`grupo de colisão "${name}": ${p}`); }
  }
  for (const g of collision.weapons || []) if (!(g in (collision.groups || {}))) errors.push(`colisão das armas: grupo "${g}" não existe`);
  for (const p of collision.pairs || []) {
    if (!Array.isArray(p) || p.length < 2) { errors.push('par de colisão: use [grupoA, grupoB]'); continue; }
    for (const g of p.slice(0, 2)) if (!(g in (collision.groups || {}))) errors.push(`par de colisão ${p[0]}×${p[1]}: grupo "${g}" não existe`);
  }
  if (def.clips !== undefined && !(Array.isArray(def.clips) && def.clips.every((c) => c && typeof c.create === 'function'))) errors.push('clips deve ser uma lista de { name, create, priority?, when? }');
  fail();

  // ======================================================================================
  // rig
  // ======================================================================================
  const uid = nextUid++;
  let revision = 0;

  /** O campo `weapons` (armas por encaixe) vale para todo rig, a não ser que ele declare um campo com esse nome. */
  const armable = !('weapons' in fields);

  function normalize(input = {}, warnings) {
    const out = normalizeFields(input, warnings), asked = armable && input && /** @type {any} */ (input).weapons;
    if (asked) {
      const w = normalizeSocketWeapons(asked, resolveFields(out).sockets, warnings);
      if (Object.keys(w).length) out.weapons = w;   // desarmado: o campo não existe
    }
    return out;
  }

  function normalizeFields(input, warnings) {
    const warn = (t) => (warnings ? warnings.push(t) : console.warn(`[${def.id}] ${t}`));
    const src = input || {}, out = { ...defaults };
    if (src.type !== undefined && src.type !== def.id) warn(`a configuração é do tipo "${src.type}"; usada como "${def.id}"`);
    if (typeof src.name === 'string' && src.name) out.name = src.name;
    for (const [k, v] of Object.entries(src)) {
      if (FREE_FIELDS.includes(k) || v === undefined || (armable && k === 'weapons')) continue;
      const f = fields[k];
      if (!f) { warn(`campo desconhecido "${k}": ignorado`); continue; }
      const r = fieldValue(f, v);
      if (r.problem) warn(`${k} = ${JSON.stringify(v)}: ${r.problem}${r.value === undefined ? `; usado o padrão (${f.default})` : ''}`);
      if (r.value !== undefined) out[k] = r.value;
    }
    return out;
  }

  /** Roda uma função da definição com o lugar do erro na mensagem. */
  const run = (at, fn) => { try { return fn(); } catch (e) { throw new Error(`${label}: ${at}: ${e.message}`, { cause: e }); } };
  const vec = (at, v, ctx) => {
    const r = run(at, () => call(v, ctx));
    if (!isVec3(r)) throw new Error(`${label}: ${at}: deveria dar [x, y, z] com números finitos (deu ${JSON.stringify(r)})`);
    return /** @type {Vec3} */ (r);
  };

  function resolve(input) {
    const cfg = normalizeFields(input, []), sk = resolveFields(cfg), asked = armable && input && input.weapons;
    if (!asked) return sk;
    const w = normalizeSocketWeapons(asked, sk.sockets, []);
    if (!Object.keys(w).length) return sk;
    cfg.weapons = w;
    const nodes = new Set();
    for (const s of sk.sockets) if (w[s.name]) {
      const a = ARCHETYPES[w[s.name].archetype];
      sk.weapons[s.name] = { archetype: a.id, type: s.type, node: s.node, envelope: a.envelope, points: weaponPoints(weaponDefinition(w[s.name].id)) };
      nodes.add(s.node);
    }
    // colisão: as armas saem dos grupos do corpo e entram em grupos próprios (arma_<encaixe>)
    const parentOf = new Map(sk.bones.map((b) => [b.name, b.parent]));
    const own = [...sk.collision.groups];
    for (const [name, g] of own) sk.collision.registerGroup(name, (mesh, path, segs) => !segs.some((x) => nodes.has(x)) && g(mesh, path, segs));
    for (const s of sk.sockets) if (w[s.name]) {
      const group = 'arma_' + s.name, chain = [];
      for (let b = s.bone; b; b = parentOf.get(b)) chain.unshift(b);
      const segs = [...chain, 'Malha_' + s.bone], path = segs.join('/');
      sk.collision.registerGroup(group, boneGroup(s.node));
      const holds = (g) => { try { return g(/** @type {any} */ ({ name: segs[segs.length - 1], isMesh: true, parent: null }), path, segs); } catch { return false; } };
      for (const [name, g] of own) if (collision.weapons ? collision.weapons.includes(name) : true) if (!holds(g)) sk.collision.registerPair(group, name, undefined, { weapon: true });
      sk.collision.registerPair(group, 'chao', undefined, { weapon: true });
    }
    return sk;
  }

  /** Resolve uma configuração já completa, sem as armas. @returns {ResolvedRig} */
  function resolveFields(cfg) {
    const m = def.measure ? run('measure', () => def.measure(strict(cfg, 'campo'))) : {};
    if (!isObject(m)) throw new Error(`${label}: measure deveria devolver um objeto`);
    for (const [k, v] of Object.entries(m)) if (v === undefined || (typeof v === 'number' && !Number.isFinite(v))) throw new Error(`${label}: medida "${k}" inválida (${v})`);
    /** @type {Record<string, number[]>} */ const colors = {};
    for (const [k, f] of Object.entries(fields)) if (f.type === 'color') colors[k] = color(cfg[k]);
    const ctx = { cfg: strict(cfg, 'campo'), m: strict(m, 'medida'), colors: strict(colors, 'cor') };
    if (def.colors) {
      const extra = run('colors', () => def.colors(ctx)) || {};
      for (const [k, v] of Object.entries(extra)) {
        const c = Array.isArray(v) ? v : hexColor(v);
        if (c === null || (Array.isArray(c) && !isVec3(c))) throw new Error(`${label}: cor "${k}" inválida (${JSON.stringify(v)})`);
        colors[k] = color(c);
      }
    }

    /** @type {ResolvedBone[]} */ const bones = [];
    /** @type {Record<string, string[]>} */ const chains = {};
    const present = new Set();
    /** Nome do osso de uma referência nesta configuração (null = não existe agora). */
    const lookup = (ref) => {
      const [name, end] = ref.split(':');
      const b = end ? (chains[name] || [])[end === 'first' ? 0 : chains[name].length - 1] : name;
      return present.has(b) ? b : null;
    };
    const add = (b) => {
      if (present.has(b.name)) throw new Error(`${label}: osso "${b.name}" repetido`);
      present.add(b.name); bones.push(b);
    };
    for (const d of /** @type {any[]} */ (def.bones)) {
      const chain = d.chain !== undefined, name = chain ? d.chain : d.name;
      if (chain) chains[name] = [];
      const at = `${chain ? 'cadeia' : 'osso'} "${name}"`;
      const parent = d.parent === undefined ? null : lookup(d.parent);
      if (d.parent !== undefined && !parent) continue;   // o pai não existe nesta configuração
      if (d.when && !run(at + ', when', () => d.when(ctx))) {
        if (d.parent === undefined) throw new Error(`${label}: ${at}: o osso raiz precisa existir sempre`);
        continue;
      }
      const n = chain ? run(at + ', count', () => call(d.count, ctx)) : 1;
      if (!Number.isInteger(n) || n < 1) throw new Error(`${label}: ${at}: count deveria dar um inteiro a partir de 1 (deu ${n}); para não ter a cadeia, use when`);
      for (let i = 0; i < n; i++) {
        const bone = chain ? name + (i + 1) : name;
        const part = { ...ctx, bone, i, n, t: n > 1 ? i / (n - 1) : 0, last: i === n - 1 };
        add({
          name: bone, parent: i ? name + i : parent, ctx: part, draw: d.draw || null,
          pivot: i ? vec(at + ', step', d.step, part) : vec(at + ', pivot', d.pivot, part),
          rotation: d.rotation === undefined ? null : vec(at + ', rotation', d.rotation, part),
        });
        if (chain) chains[name].push(bone);
      }
    }
    if (bones.length > 255) throw new Error(`${label}: ${bones.length} ossos; o limite é 255 (níveis de LOD)`);

    // encaixes: os de ossos que não existem agora são omitidos
    const declared = run('sockets', () => call(def.sockets, ctx)) || [];
    if (typeof def.sockets === 'function') for (const s of declared) { const p = s && typeof s.bone === 'string' ? refProblem(s.bone) : null; if (p) throw new Error(`${label}: encaixe "${s.name}": ${p}`); }
    const sockets = run('sockets', () => defineSockets(declared.filter((s) => !s || typeof s.bone !== 'string' || lookup(s.bone)).map((s) => (s && typeof s.bone === 'string' ? { ...s, bone: lookup(s.bone) } : s))));
    for (const s of sockets) if (present.has(s.node)) throw new Error(`${label}: encaixe "${s.name}": o nó "${s.node}" tem o nome de um osso`);

    const rules = collisionRules();
    const expand = (refs) => refs.flatMap((r) => (chainNames.has(r) ? chains[r] : [lookup(r)])).filter(Boolean);
    for (const [name, g] of Object.entries(collision.groups || {})) {
      rules.registerGroup(name, typeof g === 'function' ? g : Array.isArray(g) ? boneGroup(...expand(g)) : onlyBones(...expand(g.only)));
    }
    for (const [a, b, l] of collision.pairs || []) rules.registerPair(a, b, l);
    return { cfg, m, colors, bones, chains, sockets, collision: rules, weapons: {} };
  }

  const registry = createClipRegistry({
    registerName: `clips.register (${def.id})`,
    context: (root, m, cfg) => {
      const sk = resolve(cfg), names = new Set(sk.bones.map((b) => b.name)), base = sk.bones[0];
      const has = (n) => names.has(n) || !!root.getObjectByName(n);   // os nós dos encaixes também podem ser animados
      const restRotation = Object.fromEntries(sk.bones.filter((b) => b.rotation).map((b) => [b.name, b.rotation]));
      const armed = sk.sockets.filter((s) => sk.weapons[s.name]);
      for (const s of armed) if (s.rotation) restRotation[s.node] = s.rotation;
      const clip = clipBuilder({ has, tracked: [...names, ...armed.map((s) => s.node)], rootBone: base.name, rootPosition: /** @type {Vec3} */ (base.pivot.map((v) => v * S)), restRotation });
      return /** @type {RigClipContext} */ ({ root, m, cfg, has, bones: [...names], chains: sk.chains, clip, weapons: sk.weapons });
    },
  });
  /** @type {Rig['clips']} */
  const clips = {
    ...registry,
    register(factory, options) { registry.register(factory, options); revision++; },
    unregister(name) { revision++; return registry.unregister(name); },
  };
  for (const { create, ...options } of def.clips || []) clips.register(create, options);

  /** @type {Rig} */
  const rig = Object.freeze({
    id: def.id, name: def.name || def.id,
    fields: Object.freeze(fields), groups: Object.freeze(groups),
    groupLabels: Object.freeze(Object.fromEntries(Object.keys(groups).map((g) => [g, (def.groups || {})[g] || g]))),
    palettes: Object.freeze(palettes), defaults: Object.freeze(defaults),
    clips, normalize, resolve, clipVersion: () => uid + '.' + revision, definition: def,
  });
  resolve(defaults);   // erros que só aparecem com valores: medidas, pivôs, cadeias
  RIGS.add(rig);
  return rig;
}
