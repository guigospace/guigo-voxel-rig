// esqueleto.mjs — testes de defineRig e buildRig com um "lagarto": pescoço e cauda em cadeia, cabeça na ponta do
// pescoço, crista opcional, encaixes na ponta das cadeias.
//
//   node testes/esqueleto.mjs
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mix, Voxels } from 'guigo-voxel-engine';
import * as R from '../src/index.js';

const S = 0.025;
let n = 0;
const ok = (nome) => { n++; console.log('  ok  ' + nome); };
const perto = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

const definicao = () => ({
  id: 'lagarto', name: 'Lagarto',
  fields: {
    size: { type: 'option', label: 'Porte', default: 'small', options: [['small', 'Pequeno'], ['large', 'Grande']] },
    neck: { type: 'number', label: 'Pescoço', group: 'neck', default: 2, min: 1, max: 6 },
    tail: { type: 'number', label: 'Cauda', group: 'tail', default: 4, min: 0, max: 40 },
    crest: { type: 'boolean', label: 'Crista', group: 'head', default: false },
    skin: { type: 'color', label: 'Pele', default: '5E8C4A', palette: 'skin' },
  },
  groups: { body: 'Corpo', neck: 'Pescoço', tail: 'Cauda', head: 'Cabeça' },
  palettes: { skin: ['5E8C4A', 'A8282C'] },
  measure: (cfg) => ({ leg: cfg.size === 'large' ? 14 : 8, len: 10, tail: cfg.tail }),
  colors: ({ colors }) => ({ belly: mix(colors.skin, 'FFFFFF', 0.5), eye: '101010' }),
  bones: [
    { name: 'Corpo', pivot: ({ m }) => [0, m.leg, 0], draw: (v, { m, colors }) => { v.box(-4, 0, -m.len, 4, 6, m.len, colors.skin); v.box(-3, 0, -m.len, 3, 1, m.len, colors.belly); } },
    { chain: 'Pescoco', parent: 'Corpo', count: ({ cfg }) => cfg.neck, pivot: ({ m }) => [0, 4, m.len], step: [0, 0, 3], rotation: ({ i }) => (i ? [0, 0, 0] : [-30, 0, 0]),
      draw: (v, { colors }) => v.box(-2, -1, 0, 2, 2, 3, colors.skin) },
    { name: 'Cabeca', parent: 'Pescoco:last', pivot: [0, 0, 3], rotation: [30, 0, 0], draw: (v, { colors }) => { v.box(-3, -2, 0, 3, 3, 7, colors.skin); v.set(-2, 1, 6, colors.eye); v.set(1, 1, 6, colors.eye); } },
    { name: 'Crista', parent: 'Cabeca', when: ({ cfg }) => cfg.crest, pivot: [0, 3, 2], draw: (v) => v.box(0, 0, 0, 1, 3, 4, 'A8282C') },
    { chain: 'Cauda', parent: 'Corpo', when: ({ m }) => m.tail > 0, count: ({ m }) => m.tail, pivot: ({ m }) => [0, 4, -m.len], step: [0, 0, -3],
      draw: (v, { colors, last }) => (last ? v.box(-1, -1, -4, 1, 1, 0, colors.belly) : v.box(-1, -1, -3, 1, 1, 0, colors.skin)) },
    ...[['D', -1], ['E', 1]].map(([lado, s]) => ({ name: 'Pata' + lado, parent: 'Corpo', pivot: [s * 5, 2, 0], draw: (v, { m, colors }) => v.box(-1, -m.leg - 2, -1, 1, 0, 1, colors.skin) })),
  ],
  sockets: [
    { name: 'boca', type: 'mouth', bone: 'Cabeca', position: [0, 0, 8] },
    { name: 'cauda', type: 'tail', bone: 'Cauda:last', position: [0, 0, -4], rotation: [-90, 0, 0] },
  ],
  collision: { groups: { cabeca: ['Cabeca'], cauda: ['Cauda'], corpo: { only: ['Corpo'] } }, pairs: [['cauda', 'cabeca'], ['cabeca', 'corpo', 'cabeça no corpo']] },
  clips: [{ name: 'base', create: ({ clip, chains, m }) => ({
    Idle: clip('Idle', 2, [{ t: 0, p: {} }, { t: 1, p: { Cabeca: [10, 0, 0] } }, { t: 2, p: {} }]),
    Wag: clip('Wag', 1, [{ t: 0, p: {} }, { t: 1, y: 0.05, p: R.chainPose(chains.Cauda, (t, i) => [0, 10 + i, 0]) }]),
    Step: clip('Step', 1, [{ t: 0, p: {} }, { t: 1, p: { PataD: [m.leg, 0, 0] } }]),
  }) }],
});
const LAGARTO = R.defineRig(definicao());
const caminho = (o) => { const p = []; for (let x = o; x.parent; x = x.parent) p.unshift(x.name); return p.join('/'); };
const osso = (c, nome) => c.group.getObjectByName(nome);
/** Hash de tudo o que foi montado: nós, transformações, geometrias, clipes. */
function impressao(c) {
  const h = R.contentHasher();
  c.group.traverse((o) => {
    h.str(caminho(o));
    for (const v of [...o.position.toArray(), ...o.quaternion.toArray()]) h.num(v);
    if (o.isMesh) for (const k of ['position', 'normal', 'color']) for (const v of o.geometry.getAttribute(k).array) h.num(v);
  });
  for (const k of Object.keys(c.clips).sort()) h.str(R.animationClipKey(c.clips[k]));
  return h.item().key();
}

// ---------------------------------------------------------------------------------------
console.log('defineRig: definição inválida');
{
  const erro = (muda, ...padroes) => {
    const d = definicao(); muda(d);
    let e = null; try { R.defineRig(d); } catch (x) { e = x; }
    assert.ok(e, 'deveria lançar: ' + padroes[0]);
    for (const p of padroes) assert.match(e.message, p);
  };
  assert.throws(() => R.defineRig(null), /passe a definição/);
  erro((d) => { delete d.id; }, /id ausente/);
  erro((d) => { d.bones = []; }, /nenhum osso/);
  erro((d) => { d.bones[2].parent = 'Nuca'; }, /osso "Cabeca": pai inválido: osso "Nuca" não existe/);
  erro((d) => { d.bones[2].parent = 'Pescoco'; }, /"Pescoco" é uma cadeia: use "Pescoco:last"/);
  erro((d) => { d.bones[2].parent = 'Pescoco:end'; }, /use ":first" ou ":last"/);
  erro((d) => { d.bones[1].parent = 'Cabeca'; }, /o pai "Cabeca" precisa ser declarado antes \(ou há um ciclo\)/);
  erro((d) => { d.bones[5].parent = undefined; }, /há 2 ossos sem pai/);
  erro((d) => { d.bones[5].name = 'Corpo'; }, /osso "Corpo": nome repetido/);
  erro((d) => { d.bones[5].name = 'Pata D'; }, /não pode ter espaços/);
  erro((d) => { d.bones[5].name = 'Cauda2'; }, /osso "Cauda2": nome usado pela cadeia "Cauda"/);
  erro((d) => { d.bones[5].pivot = [1, 2]; d.bones[6].draw = 3; }, /osso "PataD": pivot deve ser/, /osso "PataE": draw deve ser uma função/);
  erro((d) => { d.bones[4].count = 0; }, /cadeia "Cauda": count deve ser um inteiro/);
  erro((d) => { d.bones[4].count = () => 2.5; }, /cadeia "Cauda": count deveria dar um inteiro a partir de 1 \(deu 2\.5\)/);
  erro((d) => { d.bones[0].pivot = ({ m }) => [0, m.perna, 0]; }, /osso "Corpo", pivot: medida "perna" não existe \(há: leg, len, tail\)/);
  erro((d) => { d.measure = (cfg) => ({ leg: cfg.altura }); }, /measure: campo "altura" não existe/);
  erro((d) => { d.measure = () => ({ leg: NaN, len: 1, tail: 1 }); }, /medida "leg" inválida/);
  erro((d) => { d.colors = () => ({ belly: 'verde' }); }, /cor "belly" inválida/);
  erro((d) => { d.fields.size.default = 'huge'; }, /campo "size": padrão "huge" inválido: deve ser small, large/);
  erro((d) => { d.fields.neck.default = 9; d.fields.skin.palette = 'x'; }, /campo "neck": padrão 9 inválido/, /paleta "x" não existe/);
  erro((d) => { d.fields.neck.type = 'int'; d.fields.name = { type: 'boolean', default: true }; }, /tipo "int" desconhecido/, /campo "name": nome reservado/);
  erro((d) => { d.sockets[0].bone = 'Focinho'; delete d.sockets[1].type; }, /encaixe "boca": osso "Focinho" não existe/, /tipo ausente/);
  erro((d) => { d.collision.pairs.push(['cauda', 'patas']); d.collision.groups.x = ['Asa']; }, /grupo "patas" não existe/, /grupo de colisão "x": osso "Asa" não existe/);
  erro((d) => { d.clips = [{}]; }, /clips deve ser uma lista/);
  assert.throws(() => R.buildRig(definicao()), /deve ser o resultado de defineRig/);
  // erros que só aparecem ao desenhar
  const quebrado = (draw) => { const d = definicao(); d.bones[0].draw = draw; return () => R.buildRig(R.defineRig(d)); };
  // o motor 0.4 arredonda a posição quebrada e avisa (o 0.3 a guardava, e o rig a recusa)
  {
    const avisar = console.warn; let inteiros = true; console.warn = () => {};
    try { quebrado((v) => { v.box(0.5, 0, 0, 2, 1, 1, 'FFFFFF'); for (const c of v.cells.values()) inteiros &&= [c.x, c.y, c.z].every(Number.isInteger); assert.ok(v.cells.size); })(); } finally { console.warn = avisar; }
    assert.ok(inteiros, 'voxel em posição quebrada');
  }
  assert.throws(quebrado((v, { colors }) => v.set(0, 0, 0, colors.pele)), /osso "Corpo", draw: cor "pele" não existe \(há: skin, belly, eye\)/);
  const longo = R.defineRig({ ...definicao(), measure: () => ({ leg: 8, len: 10, tail: 4 }), fields: { ...definicao().fields, neck: { type: 'number', default: 1, max: 999 } } });
  assert.throws(() => R.buildRig(longo, { neck: 300 }), /o limite é 255/);
  ok('erros com o lugar e o motivo, todos de uma vez; medidas, cores e coordenadas erradas acusadas');
}

console.log('campos e configuração');
{
  const avisos = [];
  const c = LAGARTO.normalize({ size: 'huge', neck: 9.4, tail: 2.6, skin: '#abc', crest: 1, asas: true }, avisos);
  assert.deepEqual(c, { type: 'lagarto', name: 'Lagarto', size: 'small', neck: 6, tail: 3, crest: false, skin: 'AABBCC' });
  assert.equal(avisos.length, 5, avisos.join('\n'));
  assert.deepEqual(LAGARTO.normalize({}), LAGARTO.defaults);
  assert.deepEqual(LAGARTO.normalize(JSON.parse(JSON.stringify(c)), avisos), c);
  assert.equal(avisos.length, 5, 'uma configuração normalizada não gera avisos');
  LAGARTO.normalize({ type: 'polvo' }, avisos); assert.match(avisos[5], /do tipo "polvo"/);
  assert.deepEqual(LAGARTO.groups, { body: ['size', 'skin'], neck: ['neck'], tail: ['tail'], head: ['crest'] });
  assert.equal(LAGARTO.groupLabels.neck, 'Pescoço');
  assert.deepEqual(LAGARTO.palettes.skin, ['5E8C4A', 'A8282C']);
  const passo = R.defineRig({ id: 'p', fields: { k: { type: 'number', default: 0.5, min: 0, max: 1, step: 0.1 }, l: { type: 'number', default: 1.23, step: 0 } }, bones: [{ name: 'A', pivot: [0, 0, 0] }] });
  assert.deepEqual(passo.normalize({ k: 0.33, l: 0.777 }, []), { type: 'p', name: 'p', k: 0.3, l: 0.777 });
  ok('normalize: padrões, limites, passo, cores, opção e campo desconhecidos com aviso, idempotente');
}

console.log('montagem');
{
  const c = R.buildRig(LAGARTO, { neck: 3, tail: 5 });
  assert.equal(caminho(osso(c, 'Cabeca')), 'Corpo/Pescoco1/Pescoco2/Pescoco3/Cabeca');
  assert.equal(caminho(osso(c, 'Cauda5')), 'Corpo/Cauda1/Cauda2/Cauda3/Cauda4/Cauda5');
  assert.ok(!osso(c, 'Cauda6') && !osso(c, 'Crista'));
  assert.deepEqual(osso(c, 'Corpo').position.toArray(), [0, 8 * S, 0]);
  assert.deepEqual(osso(c, 'Cauda1').position.toArray(), [0, 4 * S, -10 * S]);
  assert.deepEqual(osso(c, 'Cauda2').position.toArray(), [0, 0, -3 * S]);
  perto(osso(c, 'Pescoco1').rotation.x, -Math.PI / 6); perto(osso(c, 'Pescoco2').rotation.x, 0); perto(osso(c, 'Cabeca').rotation.x, Math.PI / 6);
  c.group.updateMatrixWorld(true);
  const p = osso(c, 'Cabeca').getWorldPosition(new THREE.Vector3());   // 3 segmentos de 3 voxels a 30° para cima
  perto(p.y, (8 + 4 + 9 * 0.5) * S); perto(p.z, (10 + 9 * Math.cos(Math.PI / 6)) * S);
  perto(R.lowestPoint(c), 0, 1e-7);
  assert.deepEqual(Object.keys(c.clips), ['Idle', 'Wag', 'Step']);
  assert.deepEqual(c.measurements, { leg: 8, len: 10, tail: 5 });
  assert.ok(c.heightMeters > 0.4 && c.heightMeters < 0.6);
  assert.deepEqual(c.sockets.map((s) => s.bone), ['Cabeca', 'Cauda5']);
  for (const k of ['group', 'clips', 'config', 'measurements', 'sockets', 'dispose', 'addClip', 'removeClip', 'hasClip', 'setPart', 'updateConfig', 'cache', 'heightMeters']) assert.ok(k in c, k);
  const sem = R.buildRig(LAGARTO, { tail: 0, crest: true });
  assert.ok(!osso(sem, 'Cauda1') && osso(sem, 'Crista').parent.name === 'Cabeca');
  assert.deepEqual(sem.sockets.map((s) => s.name), ['boca'], 'sem cauda, sem o encaixe dela');
  assert.equal(impressao(R.buildRig(LAGARTO, { neck: 3, tail: 5 })), impressao(c));
  assert.equal(impressao(R.buildRig(LAGARTO, { neck: 3, tail: 5 }, { cache: R.characterCache() })), impressao(c), 'com cache: idêntico');
  assert.notEqual(impressao(R.buildRig(LAGARTO, { neck: 3, tail: 6 })), impressao(c));
  ok('hierarquia, pivôs, rotação de repouso, cadeias, osso condicional, encaixes; determinística');

  const w = c.clips.Wag, q = (t) => w.tracks.find((x) => x.name === t).values;
  assert.equal(w.tracks.length, 12 + 1, 'todos os ossos, mais a posição da raiz');
  perto(w.tracks.at(-1).values[4], 8 * S + 0.05, 1e-7);
  perto(q('Pescoco1.quaternion')[0], Math.sin(-Math.PI / 12), 1e-6);   // chave vazia = repouso, não rotação zero
  perto(q('Cauda3.quaternion')[5], Math.sin(12 * Math.PI / 360), 1e-6);
  const cabeca = c.clips.Idle.tracks.find((x) => x.name === 'Cabeca.quaternion').values;
  perto(cabeca[4], Math.sin(40 * Math.PI / 360), 1e-6);   // 30° de repouso + 10° da chave
  ok('clipes: chainPose, trilhas de todos os ossos, chaves somadas à rotação de repouso');

  assert.deepEqual(c.collision.pairs.map((x) => x.label), ['cauda×cabeca', 'cabeça no corpo']);
  const v = R.validateAnimation(c, c.clips.Wag, { rules: c.collision, step: 0.25 });
  assert.ok(v.pairs['cauda×cabeca'] && v.pairs['cabeça no corpo'] && v.ok, JSON.stringify(v.problems));
  assert.deepEqual(R.createMeasurer(sem, sem.collision).labels, ['cabeça no corpo']);
  ok('regras de colisão da definição (cadeia inteira, only) em validateAnimation');

  assert.deepEqual(R.findCoplanarFaces({ group: R.buildRig(LAGARTO, { neck: 1 }).group }).map((f) => [f.a.split('/').pop(), f.b.split('/').pop()]).filter(([a, b]) => !/Cauda/.test(a + b)), []);
  const cauda = R.findCoplanarFaces(c);
  assert.equal(cauda.length, 0, 'os segmentos encostam, mas não se sobrepõem: ' + JSON.stringify(cauda));
  osso(c, 'Cauda2').position.z += S;   // agora entra um voxel no anterior: as quatro laterais coincidem
  const f = R.findCoplanarFaces(c);
  assert.equal(f.length, 1); assert.equal(f[0].count, 4); assert.match(f[0].a, /Cauda2\/Malha_Cauda2$/);
  const girado = R.buildRig(LAGARTO); girado.group.rotation.set(0.3, 0.7, 0.2); osso(girado, 'Cauda2').position.z += S;
  assert.equal(R.findCoplanarFaces(girado).length, 1, 'também com o personagem girado');
  ok('findCoplanarFaces');
}

console.log('troca de peças');
{
  for (const cache of [null, R.characterCache()]) {
    const c = R.buildRig(LAGARTO, { neck: 2, tail: 4 }, { cache });
    const mixer = new THREE.AnimationMixer(c.group);
    const acao = mixer.clipAction(c.clips.Wag); acao.play(); mixer.update(0.5);
    const cauda4 = osso(c, 'Cauda4'), cabeca = osso(c, 'Cabeca'), corpo = osso(c, 'Corpo').children[0].geometry, passo = c.clips.Step;
    R.registerWeapon({ id: 'espada' + !!cache, archetype: 'sword1H', name: 'Espada', build: ({ color1 }) => ({ voxels: new Voxels().box(-1, -2, -1, 1, 20, 1, color1) }) });
    R.setArchetypePose('sword1H', 'tail', { mount: { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] } });
    const arma = R.mountWeapons(c.group, c.sockets, { cauda: { id: 'espada' + !!cache } }).cauda;
    let r = c.setPart('tail', { tail: 2 }, { mixer });
    assert.ok(!osso(c, 'Cauda3') && c.sockets[1].bone === 'Cauda2' && c.measurements.tail === 2 && c.config.tail === 2);
    assert.equal(caminho(arma), 'Corpo/Cauda1/Cauda2/Encaixe_cauda/Arma_espada' + !!cache, 'a arma segue a ponta da cauda');
    assert.deepEqual(r.fields, ['tail']); assert.ok(r.parts.includes('Cauda2') && r.parts.includes('Cauda4') && !r.parts.includes('Corpo'));
    assert.ok(r.clipsChanged && r.actions.get(acao).time === 0.5 && r.actions.get(acao).isRunning());
    assert.equal(osso(c, 'Corpo').children[0].geometry, corpo, 'o corpo não mudou: a mesma geometria');
    r = c.setPart('tail', { tail: 0 }); assert.ok(!arma.parent.parent, 'sem cauda, a arma sai');
    r = c.setPart('tail', { tail: 5 }, { mixer });
    assert.equal(osso(c, 'Cauda4'), cauda4, 'o osso volta como o mesmo objeto');
    assert.equal(arma.parent.parent.name, 'Cauda5', 'e a arma volta com ela');
    c.setPart('neck', { neck: 4 });
    assert.equal(osso(c, 'Cabeca'), cabeca); assert.equal(caminho(cabeca), 'Corpo/Pescoco1/Pescoco2/Pescoco3/Pescoco4/Cabeca');
    const antes = c.clips.Idle;
    r = c.updateConfig({ skin: 'A8282C', name: 'Rex' });
    assert.ok(!r.clipsChanged && c.clips.Idle === antes && c.group.name === 'Rex' && r.meshes.length > 5);
    assert.throws(() => c.setPart('tail', { skin: 'FFFFFF' }), /skin não é campo do grupo "tail"/);
    // depois das trocas, o personagem é o mesmo que um criado direto (sem a arma e com as ações paradas)
    R.mountWeapons(c.group, c.sockets, { cauda: null }); mixer.stopAllAction();
    assert.equal(impressao(c), impressao(R.buildRig(LAGARTO, { neck: 4, tail: 5, skin: 'A8282C', name: 'Rex' })));
    assert.ok(passo.name === 'Step');
    c.dispose();
    if (cache) { const s = cache.stats(); assert.deepEqual([s.geometries.entries, s.geometries.references, s.clips.sets, s.clips.unique], [0, 0, 0, 0]); }
  }
  {   // pernas mais altas com a animação tocando: ao parar, a criatura fica na altura nova
    const c = R.buildRig(LAGARTO), mixer = new THREE.AnimationMixer(c.group), alto = 14 * S;
    mixer.clipAction(c.clips.Wag).play(); mixer.update(0.5);
    c.setPart('body', { size: 'large' }, { mixer });
    mixer.update(0); perto(osso(c, 'Corpo').position.y, alto + 0.025, 1e-6);
    mixer.stopAllAction(); perto(osso(c, 'Corpo').position.y, alto, 1e-9);
    assert.equal(impressao(c), impressao(R.buildRig(LAGARTO, { size: 'large' })));
  }
  const c = R.buildRig(LAGARTO), h = impressao(c);
  const d = definicao(); d.bones[0].draw = (v, { cfg, colors }) => { if (cfg.crest) throw new Error('falhou'); v.box(0, 0, 0, 1, 1, 1, colors.skin); };
  const f = R.buildRig(R.defineRig(d)), hf = impressao(f);
  assert.throws(() => f.updateConfig({ crest: true, tail: 1 }), /osso "Corpo", draw: falhou/);
  assert.equal(impressao(f), hf); assert.equal(f.config.crest, false);
  const novo = new THREE.AnimationClip('Novo', 1, []); c.addClip(novo); assert.ok(c.removeClip('Wag') && !c.removeClip('Wag'));
  c.setPart('tail', { tail: 6 }); assert.ok(c.hasClip('Novo') && !c.hasClip('Wag') && c.clips.Novo === novo);
  c.dispose(); assert.throws(() => c.updateConfig({}), /já descartado/);
  assert.ok(h);
  ok('setPart / updateConfig: ossos e malhas reaproveitados, encaixe segue a cadeia, ações trocadas, igual ao criado direto');
}

console.log('cache e LOD');
{
  const cache = R.characterCache();
  const a = R.buildRig(LAGARTO, { tail: 4 }, { cache }), b = R.buildRig(LAGARTO, { tail: 7 }, { cache }), g = R.buildRig(LAGARTO, { tail: 4, skin: 'A8282C' }, { cache });
  assert.equal(osso(a, 'Corpo').children[0].geometry, osso(b, 'Corpo').children[0].geometry);
  assert.equal(osso(a, 'Cauda1').children[0].geometry, osso(b, 'Cauda5').children[0].geometry, 'segmentos iguais: uma geometria');
  assert.equal(a.clips.Wag, g.clips.Wag, 'só a cor muda: os mesmos clipes');
  assert.notEqual(a.clips.Wag, b.clips.Wag);
  const outro = R.buildRig(R.defineRig({ ...definicao(), clips: [{ create: ({ clip }) => ({ Idle: clip('Idle', 9, [{ t: 0, p: {} }, { t: 9, p: {} }]) }) }] }), { tail: 4 }, { cache });
  assert.equal(outro.clips.Idle.duration, 9, 'outro rig com o mesmo id e as mesmas medidas não recebe os clipes deste');
  LAGARTO.clips.register(({ clip }) => ({ Extra: clip('Extra', 1, [{ t: 0, p: {} }, { t: 1, p: {} }]) }), { name: 'extra' });
  const e = R.buildRig(LAGARTO, { tail: 4 }, { cache }); assert.ok(e.hasClip('Extra') && !a.hasClip('Extra'));
  LAGARTO.clips.unregister('extra');
  const lod = R.buildCharacterLOD((o) => R.buildRig(LAGARTO, { tail: 4 }, o), { cache, distances: [10, 30] });
  assert.equal(lod.lod.count, 3); assert.equal(lod.lod.update(new THREE.Vector3(0, 0, 20)), 1);
  const nivel = lod.group.getObjectByName('LOD1'); assert.equal(nivel.skeleton.bones.length, 1 + 2 + 1 + 4 + 2);
  lod.setPart('neck', { neck: 5 }); assert.equal(lod.group.getObjectByName('LOD1').skeleton.bones.length, 13); assert.equal(lod.lod.level, 1);
  for (const c of [a, b, g, outro, e, lod]) c.dispose();
  const s = cache.stats(); assert.deepEqual([s.geometries.entries, s.geometries.references, s.clips.sets, s.clips.unique], [0, 0, 0, 0]);
  ok('cache: segmentos e corpos iguais dividem geometria, clipes por rig, tudo liberado; LOD refeito na troca');
}
console.log(`\n${n} testes ok`);
