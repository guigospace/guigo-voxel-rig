// lazyClips.js — registros de clipes que só criam cada AnimationClip no primeiro uso.
//
//   const clipes = registro.create(grupo, medidas, cfg);   // { Idle, Walk, … }: nada foi criado ainda
//   Object.keys(clipes); 'Walk' in clipes;                 // não criam nada
//   clipes.Walk;                                            // cria agora (e guarda)
//   Object.values(clipes);  ({ ...clipes });                // leem todos: criam todos
//
// Uma fábrica adia um clipe devolvendo uma função no lugar dele: `{ Attack: () => clip(…) }`, ou
// `lazyClip(() => clip(…), chave)` para também dividi-lo entre corpos diferentes (veja lazyClip).
//
// O clipe criado tarde é igual ao criado cedo: a árvore de ossos volta, enquanto a fábrica roda, ao estado que tinha
// quando o registro foi feito (restSnapshot). Quando o personagem muda de peças ou de armas, o registro velho é
// fechado (closeClips): os clipes que ele já criou continuam nele e os que faltavam passam a valer `undefined` (o
// corpo que eles mediriam não existe mais).

/** @typedef {import('three').AnimationClip} AnimationClip */
/**
 * Função que cria um clipe; `key` (opcional) identifica tudo o que ela lê do personagem.
 * @typedef {(() => AnimationClip) & { key?: string | (() => string) }} LazyClip
 */

/**
 * Marca um clipe adiado com uma chave de conteúdo: personagens com a mesma chave (da mesma fábrica e do mesmo nome)
 * recebem o mesmo clipe, sem criá-lo de novo, mesmo que o resto do corpo seja outro. A chave deve conter TUDO o que a
 * função lê do personagem e o que o `finish` do registro usa. Não use num clipe que mede o contorno do corpo.
 * @param {() => AnimationClip} make
 * @param {string | (() => string)} [key]
 * @returns {LazyClip}
 */
export function lazyClip(make, key) { return key === undefined ? make : Object.assign(() => make(), { key }); }

/**
 * `addClip(clipe)` devolve o clipe usado; `addClip(nome, (personagem) => clipe)` cria o clipe só quando for lido, e de
 * novo a cada vez que os clipes do pacote são refeitos (troca de arma, de roupa com outra forma…). Dentro da função,
 * `personagem.clips` são os clipes atuais (e `personagem.clips[nome]`, o do pacote com esse nome, se houver).
 * @callback AddClip
 * @param {AnimationClip | string} clip
 * @param {(character: any, name: string) => AnimationClip} [make]
 * @returns {AnimationClip | undefined}
 */

/**
 * Um clipe adiado dentro de um registro (as cópias do registro dividem a mesma célula).
 * @typedef {object} ClipCell
 * @property {() => AnimationClip | undefined} get cria (uma vez) e devolve; undefined se fechado antes disso
 * @property {() => AnimationClip | null} peek o clipe, se já foi criado
 * @property {() => string | undefined} key chave de conteúdo, se houver
 * @property {() => void} close
 */

/** @type {WeakMap<Function, ClipCell>} */ const CELLS = new WeakMap();        // getter → célula
/** @type {WeakMap<AnimationClip, string>} */ const CLIP_KEY = new WeakMap();  // clipe → chave de conteúdo dele

/**
 * @param {() => AnimationClip | undefined} make
 * @param {() => string | undefined} [key]
 * @param {() => AnimationClip | undefined} [inside] o que vale se `make` ler o próprio clipe enquanto o cria
 * @returns {ClipCell}
 */
export function clipCell(make, key = () => undefined, inside = () => undefined) {
  /** @type {AnimationClip | undefined} */ let clip;
  let done = false, busy = false, k, keyed = false;
  const cell = {
    get() {
      if (done) return clip;
      if (busy) return inside();
      let made;
      busy = true;
      try { made = make(); } finally { busy = false; }
      if (done) return clip;   // fechado enquanto criava
      const own = cell.key();
      if (made && own !== undefined) CLIP_KEY.set(made, own);
      clip = made; done = true; make = key = inside = null;
      return clip;
    },
    peek: () => clip || null,
    key() { if (!keyed && key) { k = key(); keyed = true; } return k; },
    close() { if (!done) { done = true; make = key = inside = null; } },
  };
  return cell;
}

/**
 * Põe uma célula no registro. Atribuir por cima (`clips.Walk = outro`) troca só neste registro; `delete` funciona.
 * @param {Record<string, AnimationClip>} record @param {string} name @param {ClipCell} cell
 */
export function setClipCell(record, name, cell) {
  const get = () => cell.get();
  CELLS.set(get, cell);
  Object.defineProperty(record, name, { get, set(v) { Object.defineProperty(record, name, { value: v, writable: true, enumerable: true, configurable: true }); }, enumerable: true, configurable: true });
}

/** A célula de um clipe adiado, ou null (clipe comum ou nome ausente). @returns {ClipCell | null} */
export function clipCellOf(record, name) {
  const d = Object.getOwnPropertyDescriptor(record, name);
  return (d && d.get && CELLS.get(d.get)) || null;
}

/**
 * O clipe do registro se ele já existe, sem criá-lo (null = ainda não criado, ou nome ausente).
 * @param {Record<string, AnimationClip>} record @param {string} name @returns {AnimationClip | null}
 */
export function peekClip(record, name) {
  const cell = clipCellOf(record, name);
  return cell ? cell.peek() : record[name] || null;
}

/** Cópia rasa de um registro sem criar os clipes adiados (o `{ ...clips }` criaria todos). */
export function copyClips(record) {
  /** @type {Record<string, AnimationClip>} */ const out = {};
  for (const n of Object.keys(record)) { const c = clipCellOf(record, n); if (c) setClipCell(out, n, c); else out[n] = record[n]; }
  return out;
}

/** Fecha um registro velho: os clipes ainda não criados passam a valer undefined. */
export function closeClips(record) { for (const n of Object.keys(record)) clipCellOf(record, n)?.close(); }

/** Chave de conteúdo com que um clipe foi criado (undefined se não tinha). @param {AnimationClip} clip */
export const contentKeyOf = (clip) => CLIP_KEY.get(clip);

/**
 * Fotografa a árvore (filhos, posições, rotações, escalas) e devolve uma função que roda outra com a árvore como na
 * foto; tudo volta ao fim. O que o jogo pendurou, girou ou prendeu depois da foto não é visto.
 * @param {import('three').Object3D} root
 * @returns {<T>(fn: () => T) => T}
 */
export function restSnapshot(root) {
  /** @type {any[]} */ const shot = [];
  root.traverse((o) => shot.push(treeState(o)));
  return (fn) => {
    const now = shot.map((s) => treeState(s.o));
    shot.forEach(restoreTreeState); root.updateMatrixWorld(true);
    try { return fn(); } finally { now.forEach(restoreTreeState); root.updateMatrixWorld(true); }
  };
}
/**
 * Clipes que o jogo acrescenta ou remove num personagem (addClip / removeClip): valem por cima dos do pacote a cada
 * vez que o registro é refeito.
 * @param {object} o
 * @param {() => Record<string, AnimationClip>} o.clips registro atual do personagem
 * @param {() => Record<string, AnimationClip>} o.base registro atual só com os clipes do pacote
 * @param {() => any} o.character personagem passado às funções de addClip
 * @param {(clip: AnimationClip) => AnimationClip} [o.fit] ajusta um clipe do jogo ao corpo (devolve o mesmo ou uma cópia)
 * @param {(a: AnimationClip, b: AnimationClip) => boolean} [o.same] dois clipes têm o mesmo conteúdo?
 */
export function clipEdits({ clips, base, character, fit = (c) => c, same = (a, b) => a === b }) {
  /** @type {Map<string, { original?: AnimationClip, clip?: AnimationClip, make?: Function, last?: AnimationClip } | null>} */
  const edits = new Map();   // nome → clipe pronto | função que o cria | null (removido)
  const put = (record, name, e) => {
    if (!e) { delete record[name]; return; }
    delete record[name];
    if (!e.make) { record[name] = e.clip; return; }
    setClipCell(record, name, clipCell(() => {
      const made = e.make(character(), name);
      if (!made) throw new TypeError(`addClip: a função de "${name}" não devolveu um clipe`);
      let c = made;
      if (c.name !== name) { c = made.clone(); c.name = name; c.userData = { ...made.userData }; }
      c = fit(c);
      if (e.last && same(e.last, c)) c = e.last;   // igual ao de antes da troca: o mesmo objeto (a ação do mixer segue)
      return (e.last = c);
    }, undefined, () => base()[name]));
  };
  return {
    /** addClip(clipe) ou addClip(nome, (personagem) => clipe). */
    add(clip, make) {
      if (typeof clip === 'string' && clip) {
        if (typeof make !== 'function') throw new TypeError('addClip(nome, função): falta a função que cria o clipe');
        edits.set(clip, { make }); put(clips(), clip, edits.get(clip));
        return undefined;
      }
      if (!clip || !clip.name) throw new TypeError('addClip: o clipe precisa de um nome');
      const e = { original: clip, clip: fit(clip) };
      edits.set(clip.name, e); put(clips(), clip.name, e);
      return e.clip;
    },
    remove(name) { const had = name in clips(); edits.set(name, null); delete clips()[name]; return had; },
    /** Aplica as mudanças a um registro novo. refit: os clipes prontos são ajustados de novo ao corpo. */
    apply(record, refit = false) {
      for (const [n, e] of edits) { if (refit && e && e.original) e.clip = fit(e.original); put(record, n, e); }
      return record;
    },
  };
}

// a rotação é copiada nos dois formatos sem passar pelos avisos de um para o outro: assim os ângulos de Euler do jogo
// voltam exatamente os mesmos (recalculados do quaternion, um giro de 143° em Y viraria [180°, 37°, 180°])
function treeState(o) {
  const { _x: x, _y: y, _z: z, _w: w } = o.quaternion, r = o.rotation;
  return { o, parent: o.parent, children: o.children.slice(), p: o.position.clone(), s: o.scale.clone(), q: [x, y, z, w], e: [r._x, r._y, r._z, r._order] };
}
function restoreTreeState({ o, parent, children, p, s, q, e }) {
  o.parent = parent; o.children = children.slice(); o.position.copy(p); o.scale.copy(s);
  [o.quaternion._x, o.quaternion._y, o.quaternion._z, o.quaternion._w] = q;
  [o.rotation._x, o.rotation._y, o.rotation._z, o.rotation._order] = e;
}
