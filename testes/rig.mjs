// rig.mjs — testes do guigo-voxel-rig com um esqueleto que não é humanoide (um "cachorro" de caixas).
//
//   node testes/rig.mjs
//
// Cobre: construtor de clipes e registro (nome, condição, prioridade, suavização), encaixes nomeados, arquétipos e
// poses por tipo de encaixe, registro e encaixe de armas, validação de colisão com regras próprias, cache (chaves,
// geometrias e clipes compartilhados), troca de peças (ações do mixer, clipes refeitos, pose de repouso), LOD e
// leitura de clipes de GLB.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { Voxels, materials } from 'guigo-voxel-engine';
import * as R from '../src/index.js';

const S = 0.025;
let n = 0;
const ok = (nome) => { n++; console.log('  ok  ' + nome); };
const avisos = [];
const avisoOriginal = console.warn;
const capturar = () => { avisos.length = 0; console.warn = (...a) => avisos.push(a.join(' ')); };
const soltar = () => { console.warn = avisoOriginal; };

// ---------------------------------------------------------------------------------------
// um cachorro de caixas: Corpo > Cabeca, Corpo > Cauda, Corpo > PataDF / PataEF / PataDT / PataET
// ---------------------------------------------------------------------------------------
function caixa(x0, y0, z0, x1, y1, z1, cor) { return new Voxels().box(x0, y0, z0, x1, y1, z1, cor); }
function malha(v, geometries, sources) {
  const g = geometries ? geometries(v) : v.geometry({ size: S, origin: 'none' });
  if (sources) sources.set(g, { kind: 'voxels', voxels: v, key: R.voxelKey(v) });
  return new THREE.Mesh(g, materials(S, 0.04));
}
function osso(nome, pai, x, y, z) { const g = new THREE.Group(); g.name = nome; g.position.set(x * S, y * S, z * S); pai.add(g); return g; }

/** Monta o cachorro; `cfg.cor` muda a cor do corpo, `cfg.cauda` (voxels) o tamanho da cauda. */
function cachorro(cfg = {}, { cache = null, sources = null } = {}) {
  const geometries = cache ? (v) => { const k = 'v:' + R.voxelKey(v); const g = cache.geometries.get(k, () => v.geometry({ size: S, origin: 'none' })); g.userData.cacheKey = k; g.userData.shapeKey = 'v:' + R.voxelKey(v, true); return g; } : null;
  const root = new THREE.Group(); root.name = 'Cachorro';
  const corpo = osso('Corpo', root, 0, 12, 0);
  corpo.add(malha(caixa(-4, -3, -10, 4, 4, 10, cfg.cor || '8B5A2B'), geometries, sources));
  const cabeca = osso('Cabeca', corpo, 0, 4, 10);
  cabeca.add(malha(caixa(-3, -2, -1, 3, 4, 7, '7A4A20'), geometries, sources));
  const cauda = osso('Cauda', corpo, 0, 3, -10);
  cauda.add(malha(caixa(-1, -1, -(cfg.cauda || 8), 1, 1, 0, '6B3A10'), geometries, sources));
  for (const [nome, x, z] of [['PataDF', -3, 8], ['PataEF', 3, 8], ['PataDT', -3, -8], ['PataET', 3, -8]]) {
    const p = osso(nome, corpo, x, -3, z);
    p.add(malha(caixa(-1, -9, -1, 1, 0, 1, '5A3010'), geometries, sources));
  }
  const m = { leg: 12, tail: cfg.cauda || 8 };
  return { group: root, m, cfg, cache };
}
const ENCAIXES = R.defineSockets([
  { name: 'boca', type: 'mouth', bone: 'Cabeca', position: [0, 0, 8], node: 'Boca' },
  { name: 'cauda', type: 'tail', bone: 'Cauda', position: [0, 0, -8], rotation: [90, 0, 0] },
  { name: 'costas', type: 'back', bone: 'Corpo', position: (b) => new THREE.Vector3(0, 4 * S, 0) },
]);

// ---------------------------------------------------------------------------------------
console.log('animações');
{
  const has = (n) => ['Corpo', 'Cabeca', 'Cauda'].includes(n);
  const clip = R.clipBuilder({ has, tracked: ['Corpo', 'Cauda'], rootBone: 'Corpo', rootPosition: [0, 0.3, 0] });
  const c = clip('Abanar', 1, [{ t: 0, p: { Cabeca: [10, 0, 0], Pata: [5, 0, 0] } }, { t: 1, y: 0.01, p: { Cauda: [0, 30, 0] } }], false);
  assert.deepEqual(c.tracks.map((t) => t.name), ['Cabeca.quaternion', 'Cauda.quaternion', 'Corpo.quaternion', 'Corpo.position']);
  assert.equal(c.userData.loop, false);
  assert.deepEqual(Array.from(c.tracks[3].values), [0, 0.3, 0, 0, 0.31, 0].map((v) => Math.fround(v)));
  ok('clipBuilder: trilhas dos ossos citados e dos acompanhados, posição do osso raiz, laço');
  const suave = clip('Suave', 1, [{ t: 0, p: {} }, { t: 1, ease: 'inOut', p: { Cauda: [0, 90, 0] } }]);
  assert.equal(suave.tracks.find((t) => t.name === 'Cauda.quaternion').times.length, 31);
  assert.equal(R.easeKeys([{ t: 0, p: {} }, { t: 0.5, p: {} }]).length, 2);
  ok('suavização: 30 chaves por segundo no trecho com ease; sem ease, nada muda');

  const reg = R.createClipRegistry({
    context: (root, m, cfg) => { const has = (n) => !!root.getObjectByName(n); return { root, m, cfg, has, clip: R.clipBuilder({ has, tracked: ['Corpo'], rootBone: 'Corpo', rootPosition: [0, m.leg * S, 0] }) }; },
    finish: (out) => { for (const c of Object.values(out)) c.userData.acabado = true; },
  });
  reg.register(({ clip }) => ({ Idle: clip('Idle', 1, [{ t: 0, p: {} }, { t: 1, p: { Cauda: [0, 10, 0] } }]) }), { name: 'base' });
  reg.register(({ clip }) => ({ Idle: clip('Idle', 2, [{ t: 0, p: {} }, { t: 2, p: {} }]) }), { name: 'forte', priority: 10, when: (ctx) => ctx.cfg.forte });
  const d = cachorro();
  assert.equal(reg.create(d.group, d.m, {}).Idle.duration, 1);
  assert.equal(reg.create(d.group, d.m, { forte: true }).Idle.duration, 2);
  assert.equal(reg.create(d.group, d.m, {}).Idle.userData.acabado, true);
  assert.deepEqual(reg.list().map((f) => [f.name, f.priority, f.conditional]), [['base', 0, false], ['forte', 10, true]]);
  capturar();
  reg.register(({ clip }) => ({ Idle: clip('Idle', 3, [{ t: 0, p: {} }]) }), { name: 'empate', priority: 10 });
  assert.equal(reg.create(d.group, d.m, { forte: true }).Idle.duration, 3);
  soltar();
  assert.equal(avisos.length, 1);
  assert.ok(reg.unregister('empate') && !reg.unregister('empate'));
  assert.throws(() => reg.register(null), /a fábrica deve ser uma função/);
  ok('registro: prioridade, condição, aviso de empate, remoção e finish');
}

// ---------------------------------------------------------------------------------------
console.log('encaixes e arquétipos');
{
  assert.equal(ENCAIXES[0].node, 'Boca');
  assert.equal(ENCAIXES[1].node, 'Encaixe_cauda');
  assert.equal(ENCAIXES[1].side, 'right');
  assert.throws(() => R.defineSockets([{ name: 'a', type: 'hand', bone: 'X' }, { name: 'a', bone: 'Y' }]), /nome repetido[\s\S]*tipo ausente|tipo ausente[\s\S]*nome repetido/);
  assert.equal(R.findSocket(ENCAIXES, 'cauda').type, 'tail');
  assert.deepEqual(R.socketsOfType(ENCAIXES, 'mouth').map((s) => s.name), ['boca']);
  const q = R.socketQuaternion(ENCAIXES[1]);
  assert.ok(Math.abs(q.x - Math.SQRT1_2) < 1e-9 && Math.abs(q.w - Math.SQRT1_2) < 1e-9);
  ok('defineSockets: nós padrão, lado, erros; findSocket, socketsOfType, socketQuaternion');

  assert.deepEqual(R.archetypeSocketTypes(R.ARCHETYPES.sword1H), ['hand']);
  assert.equal(R.ARCHETYPES.sword1H.mount, R.ARCHETYPES.sword1H.sockets.hand.mount);
  const esp = R.mountForSide(R.ARCHETYPES.dagger, 'left');
  assert.deepEqual(JSON.parse(JSON.stringify(esp)), { x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0] });   // adaga: escrita para a direita, espelhada em X
  assert.throws(() => R.mountForSide(R.ARCHETYPES.sword1H, 'right', 'mouth'), /não tem pose/);
  R.setArchetypePose('sword1H', 'mouth', { mount: { x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0] } });
  assert.ok(R.canMount(R.ARCHETYPES.sword1H, 'mouth'));
  const mordida = R.registerArchetype({
    id: 'tailMace', name: 'Maça de cauda', sockets: { tail: { mount: { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] } } },
    grip: { min: [-1, -2, -1], max: [1, 2, 1] }, envelope: { min: [-4, -3, -4], max: [4, 12, 4] }, points: { tip: [0, 11, 0] },
  });
  assert.equal(mordida.hands, 'right');
  assert.deepEqual(mordida.allowedHands, []);
  assert.ok(R.ARCHETYPE_IDS.includes('tailMace'));
  assert.ok(R.validateArchetype({ id: 'x', name: 'X' }).length >= 3);
  assert.throws(() => R.setArchetypePose('sword1H', 'tail', { mount: { x: [1, 0, 0], y: [0, 0, 1], z: [0, 1, 0] } }), /mount inválido/);   // espelhado
  ok('arquétipos: pose de mão = mount, espelho, pose nova por tipo, arquétipo novo só de cauda');
}

// ---------------------------------------------------------------------------------------
console.log('armas');
{
  R.registerWeapon({ id: 'espadaTeste', archetype: 'sword1H', name: 'Espada de teste', build: ({ color1 }) => ({ voxels: caixa(-1, -2, -1, 1, 20, 1, color1) }) });
  R.registerWeapon({ id: 'macaTeste', archetype: 'tailMace', name: 'Maça de teste', build: ({ color1 }) => ({ voxels: caixa(-1, -2, -1, 1, 6, 1, color1).box(-3, 6, -3, 3, 11, 3, color1) }) });
  assert.throws(() => R.registerWeapon({ id: 'ruim', archetype: 'sword1H', name: 'Ruim', build: () => ({ voxels: caixa(5, 5, 5, 6, 6, 6, 'FFFFFF') }) }), /fora do envelope[\s\S]*pegada/);
  assert.deepEqual(R.listWeapons('sword1H').map((w) => w.id), ['espadaTeste']);
  assert.equal(R.basicWeapon('sword1H').id, 'espadaTeste');
  assert.equal(R.weaponDefinitions().length, 2);
  const { mesh, points } = R.createWeapon('espadaTeste', { color1: 'FF0000' });
  assert.equal(mesh.name, 'Arma_espadaTeste');
  assert.ok(Math.abs(points.tip.y - 25 * S) < 1e-12);
  ok('registro: validação, lista, básica do arquétipo, malha e pontos');

  const d = cachorro();
  capturar();
  const r1 = R.mountWeapons(d.group, ENCAIXES, { boca: { id: 'espadaTeste' }, cauda: { id: 'macaTeste' }, costas: { id: 'espadaTeste' } });
  soltar();
  assert.ok(r1.boca && r1.cauda && r1.costas === null);
  assert.equal(avisos.length, 1, 'espada nas costas: sem pose "back" deveria avisar');
  const boca = d.group.getObjectByName('Boca');
  assert.equal(boca.parent.name, 'Cabeca');
  assert.ok(boca.position.distanceTo(new THREE.Vector3(0, 0, 8 * S)) < 1e-12);
  assert.ok(r1.boca.quaternion.angleTo(R.mountQuaternion(R.ARCHETYPES.sword1H, 'right', 'mouth')) < 1e-9);
  const noCauda = d.group.getObjectByName('Encaixe_cauda');
  assert.ok(noCauda.quaternion.angleTo(R.socketQuaternion(ENCAIXES[1])) < 1e-9);
  const r2 = R.mountWeapons(d.group, ENCAIXES, { boca: null, cauda: { id: 'macaTeste' } });
  assert.ok(!d.group.getObjectByName('Boca') && r2.boca === null);
  assert.equal(d.group.getObjectByName('Encaixe_cauda'), noCauda, 'o nó do encaixe deveria voltar como o mesmo objeto');
  const r3 = R.mountWeapons(d.group, ENCAIXES, { boca: { id: 'espadaTeste' } });
  assert.deepEqual(Object.keys(r3), ['boca']);
  assert.ok(d.group.getObjectByName('Arma_macaTeste'), 'a cauda não foi citada: a maça deveria ficar');
  R.mountWeapons(d.group, ENCAIXES, { boca: null });
  capturar(); R.mountWeapons(d.group, ENCAIXES, { orelha: { id: 'espadaTeste' } }); soltar();
  assert.equal(avisos.length, 1);
  assert.deepEqual(R.socketNodes(d.group, ENCAIXES).map((x) => x.socket.name), ['cauda']);
  ok('mountWeapons: boca, cauda com rotação, aviso sem pose, nó reaproveitado, só os encaixes citados mudam, socketNodes');
}

// ---------------------------------------------------------------------------------------
console.log('validação');
{
  const d = cachorro();
  const regras = R.collisionRules();
  regras.registerGroup('cabeca', R.boneGroup('Cabeca'));
  regras.registerGroup('cauda', R.boneGroup('Cauda'));
  regras.registerGroup('patas', R.boneGroup('PataDF', 'PataEF'));
  regras.registerPair('cauda', 'cabeca');
  regras.registerPair('patas', 'cabeca');
  regras.registerPair('patas', 'cabeca');   // repetido: ignorado
  assert.equal(regras.pairs.length, 2);
  const has = (n) => !!d.group.getObjectByName(n);
  const clip = R.clipBuilder({ has, rootBone: 'Corpo', rootPosition: [0, 12 * S, 0] });
  const calmo = clip('Calmo', 1, [{ t: 0, p: {} }, { t: 1, p: { Cabeca: [10, 0, 0] } }]);
  const r = R.validateAnimation(d, calmo, { rules: regras, step: 1 / 10 });
  assert.ok(r.ok, JSON.stringify(r.problems));
  assert.equal(r.frames, 11);
  assert.deepEqual(Object.keys(r.pairs).sort(), ['cauda×cabeca', 'patas×cabeca']);
  // a cauda dobra para a frente até a cabeça, e o corpo afunda no chão
  const ruim = clip('Ruim', 1, [{ t: 0, p: {} }, { t: 1, y: -0.2, p: { Cauda: [-158, 0, 0], Cabeca: [-40, 0, 0] } }]);
  const medidor = { name: 'altura', pair: 'corpo', valueKey: 'y', tolerance: 0.32, create: (c) => ({ pose: () => c.group.getObjectByName('Corpo').position.y }) };
  const r2 = R.validateAnimation(d, ruim, { rules: regras, meters: [medidor], step: 1 / 10 });
  assert.ok(r2.problems.some((p) => p.kind === 'ground'));
  assert.deepEqual(Object.keys(r2).slice(-4), ['pairs', 'altura', 'problems', 'ok']);
  assert.equal(r2.altura.y, 0.3);
  assert.ok(d.group.getObjectByName('Cauda').quaternion.equals(new THREE.Quaternion()), 'a pose deveria ser restaurada');
  const semRegras = R.validateAnimation(d, calmo, { step: 1 / 10 });
  assert.equal(semRegras.minPartDistance, null);
  const medidas = R.measureClips({ group: d.group, clips: { Calmo: calmo } }, { rules: regras, fps: 10 });
  assert.ok(medidas.repouso['cauda×cabeca'] > 0.3 && medidas.clipes.Calmo['patas×cabeca']);
  assert.throws(() => R.validateAnimation(d, calmo, { step: 0 }), /step deve ser maior que 0/);
  ok('validateAnimation / measureClips: regras próprias, chão, medidor extra, pose restaurada');
}

// ---------------------------------------------------------------------------------------
console.log('cache');
{
  const cache = R.characterCache();
  const a = cachorro({}, { cache }), b = cachorro({ cor: 'FFFFFF' }, { cache });
  const st = cache.stats();
  assert.equal(st.geometries.misses, 4 + 1, 'as quatro patas são iguais; o segundo cachorro só tem o corpo diferente');
  assert.equal(st.geometries.hits, 3 + 6);
  assert.equal(R.voxelKey(caixa(0, 0, 0, 2, 2, 2, 'FF0000'), true), R.voxelKey(caixa(0, 0, 0, 2, 2, 2, '00FF00'), true));
  assert.notEqual(R.voxelKey(caixa(0, 0, 0, 2, 2, 2, 'FF0000')), R.voxelKey(caixa(0, 0, 0, 2, 2, 2, '00FF00')));
  let criados = 0;
  const reg = R.createClipRegistry();
  reg.register(({ clip }) => { criados++; return { Idle: clip('Idle', 1, [{ t: 0, p: {} }, { t: 1, p: { Cauda: [0, 20, 0] } }]) }; });
  const ca = cache.acquireClips(a.group, a.m, {}, () => reg.create(a.group, a.m, {}));
  const cb = cache.acquireClips(b.group, b.m, {}, () => reg.create(b.group, b.m, {}));
  assert.equal(ca.key, cb.key, 'só a cor muda: mesma chave de clipes');
  assert.equal(ca.clips.Idle, cb.clips.Idle);
  assert.equal(criados, 1);
  const c = cachorro({ cauda: 12 }, { cache });
  const cc = cache.acquireClips(c.group, c.m, {}, () => reg.create(c.group, c.m, {}));
  assert.notEqual(cc.key, ca.key);
  assert.equal(cc.clips.Idle, ca.clips.Idle, 'clipe idêntico de outro conjunto: o mesmo objeto');
  assert.equal(cache.stats().clips.unique, 1);
  R.CLIP_CONFIG_FIELDS.add('raca');
  assert.notEqual(R.clipSetKey(a.group, a.m, { raca: 'lobo' }), R.clipSetKey(a.group, a.m, { raca: 'raposa' }));
  R.CLIP_CONFIG_FIELDS.delete('raca');
  assert.equal(cache.acquireClips(a.group, a.m, {}, () => ({}), 'minha-chave').key, 'minha-chave');
  for (const k of [ca.key, cb.key, cc.key, 'minha-chave']) assert.ok(cache.releaseClips(k));
  assert.equal(cache.stats().clips.sets, 0);
  assert.equal(R.sharedCharacterCache(), R.sharedCharacterCache());
  assert.equal(R.animationClipKey(ca.clips.Idle), R.animationClipKey(ca.clips.Idle.clone()));
  ok('characterCache: geometrias por conteúdo, chave de clipes pela forma, clipes idênticos compartilhados');
}

// ---------------------------------------------------------------------------------------
console.log('troca de peças');
{
  const d = cachorro();
  const reg = R.createClipRegistry({ context: (root, m, cfg) => { const has = (n) => !!root.getObjectByName(n); return { root, m, cfg, has, clip: R.clipBuilder({ has, rootBone: 'Corpo', rootPosition: [0, m.leg * S, 0] }) }; } });
  reg.register(({ clip, cfg }) => ({
    Idle: clip('Idle', 2, [{ t: 0, p: {} }, { t: 2, p: { Cauda: [0, 20, 0] } }]),
    Walk: clip('Walk', 1, [{ t: 0, p: {} }, { t: 1, p: { PataDF: [cfg.passo || 20, 0, 0] } }]),
  }));
  let clips = reg.create(d.group, d.m, {});
  const mixer = new THREE.AnimationMixer(d.group);
  const acao = mixer.clipAction(clips.Walk); acao.play(); mixer.update(0.4);
  const r1 = R.rebuildClips({ root: d.group, m: d.m, cfg: { passo: 35 }, create: () => reg.create(d.group, d.m, { passo: 35 }), previous: clips });
  assert.equal(r1.clips.Idle, clips.Idle, 'Idle não mudou: o mesmo objeto');
  assert.notEqual(r1.clips.Walk, clips.Walk);
  assert.deepEqual(R.changedClipNames(clips, r1.clips), ['Walk']);
  const trocas = R.swapClipActions(mixer, clips, r1.clips);
  const nova = trocas.get(acao);
  assert.ok(nova && nova.isRunning() && Math.abs(nova.time - 0.4) < 1e-9 && nova.getClip() === r1.clips.Walk);
  clips = r1.clips;
  ok('rebuildClips mantém os clipes iguais; swapClipActions troca a ação mantendo o tempo');

  const owned = new Map(), rest = new Map();
  d.group.traverse((o) => { if (!o.isMesh && o !== d.group) { owned.set(o, o.children.filter((c) => c.isMesh)); rest.set(o, o.position.clone()); } });
  R.mountWeapons(d.group, ENCAIXES, { cauda: { id: 'macaTeste' } });
  const brinquedo = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1)); brinquedo.name = 'Osso de brinquedo';
  d.group.getObjectByName('Cabeca').add(brinquedo);
  d.group.getObjectByName('Cabeca').rotation.x = 0.5;
  d.group.position.set(3, 0, 0);
  const visto = R.withRestPose({ root: d.group, owned, rest, sockets: ENCAIXES }, () => ({
    brinquedo: !!d.group.getObjectByName('Osso de brinquedo'), maca: !!d.group.getObjectByName('Arma_macaTeste'),
    giro: d.group.getObjectByName('Cabeca').rotation.x + 0, x: d.group.position.x,
  }));
  assert.deepEqual(visto, { brinquedo: false, maca: true, giro: 0, x: 0 });
  assert.ok(brinquedo.parent && d.group.getObjectByName('Cabeca').rotation.x === 0.5 && d.group.position.x === 3);
  // a rotação volta exata, Euler e quaternion, qualquer que tenha sido escrito por último
  const girado = { root: d.group, owned, rest, sockets: ENCAIXES }, osso = [...rest.keys()][1];
  for (const ordem of ['XYZ', 'YXZ']) for (const y of [0.5, 2.5, -3, 7]) for (const o of [d.group, osso]) {
    o.rotation.order = ordem; o.rotation.set(0.1, y, 0); const q = o.quaternion.toArray();
    R.withRestPose(girado, () => {}); assert.deepEqual([o.rotation.toArray(), o.quaternion.toArray()], [[0.1, y, 0, ordem], q]);
    o.quaternion.set(0.1, -0.9, 0.2, -0.3).normalize(); const [e2, q2] = [o.rotation.toArray(), o.quaternion.toArray()];
    R.withRestPose(girado, () => {}); assert.deepEqual([o.rotation.toArray(), o.quaternion.toArray()], [e2, q2]);
  }
  ok('withRestPose: repouso, só as peças do personagem (encaixes incluídos), tudo volta');

  const pai = new THREE.Group(), x = new THREE.Group(), y = new THREE.Group(), z = new THREE.Group();
  pai.add(x); pai.add(y); R.insertChild(pai, z, x);
  assert.deepEqual(pai.children, [x, z, y]);
  const grupos = { cauda: ['cauda', 'corCauda'], corpo: ['altura'] };
  R.checkGroupFields(grupos, 'cauda', { cauda: 12, nome: 'Rex' }, { free: ['nome'] });
  assert.throws(() => R.checkGroupFields(grupos, 'orelhas', {}), /grupo desconhecido "orelhas"/);
  assert.throws(() => R.checkGroupFields(grupos, 'cauda', { altura: 2 }), /altura não é campo do grupo "cauda"/);
  ok('insertChild e checkGroupFields');
}

// ---------------------------------------------------------------------------------------
console.log('clipes adiados');
{
  const raiz = new THREE.Group(), osso = new THREE.Group(); osso.name = 'Corpo'; raiz.add(osso); osso.position.y = 2;
  let feitos = 0;
  const reg = R.createClipRegistry({ finish: (c) => { for (const x of Object.values(c)) x.userData.fim = true; } });
  const mede = (nome) => ({ root }) => ({ [nome]: () => { feitos++; root.updateMatrixWorld(true); return new THREE.AnimationClip(nome, 1 + root.getObjectByName('Corpo').getWorldPosition(new THREE.Vector3()).y, []); } });
  reg.register(mede('A'), { name: 'a' });
  reg.register(({ clip }) => ({ B: clip('B', 1, [{ t: 0, p: {} }, { t: 1, p: {} }]), C: R.lazyClip(() => { feitos++; return new THREE.AnimationClip('C', 3, []); }, 'igual') }), { name: 'b' });
  const v0 = reg.version; reg.register(() => ({}), { name: 'z' }); reg.unregister('z'); assert.equal(reg.version, v0 + 2);
  const c = reg.create(raiz, {}, {});
  assert.deepEqual([Object.keys(c), feitos, R.peekClip(c, 'A'), R.peekClip(c, 'B').name], [['A', 'B', 'C'], 0, null, 'B']);
  osso.position.y = 50; raiz.rotation.y = 2.5;
  const copia = R.copyClips(c);
  assert.equal(c.A.duration, 3, 'medido na pose da criação'); assert.equal(copia.A, c.A); assert.equal(feitos, 1);
  assert.deepEqual([osso.position.y, raiz.rotation.y, raiz.rotation.x, c.A.userData.fim], [50, 2.5, 0, true]);
  R.closeClips(c); assert.equal(c.C, undefined); assert.equal(c.A.name, 'A'); osso.position.y = 2;
  // cache: chave de conteúdo divide entre conjuntos; o clipe sem chave é de cada um
  const cache = R.characterCache(); feitos = 0;
  const [x, y] = ['x', 'y'].map((k) => cache.acquireClips(raiz, {}, {}, () => reg.create(raiz, {}, {}), k));
  assert.equal(x.clips.C, y.clips.C); assert.equal(feitos, 1);
  assert.ok(cache.retainClips('x') && !cache.retainClips('nada'));
  cache.releaseClips('x'); cache.releaseClips('y'); assert.equal(cache.stats().clips.unique, 2);
  cache.releaseClips('x'); assert.deepEqual([cache.stats().clips.sets, cache.stats().clips.unique], [0, 0]);
  ok('criados no primeiro acesso, na pose da criação; registro fechado; chave de conteúdo e retainClips no cache');
}

console.log('LOD');
{
  const cache = R.characterCache();
  let atual = {};
  const p = R.buildCharacterLOD((o) => {
    const d = cachorro(atual, o);
    return Object.assign(d, {
      updateConfig(values, options = {}) {   // troca simples: refaz o cachorro inteiro e copia os ossos novos
        atual = { ...atual, ...values };
        const novo = cachorro(atual, { cache: d.cache, sources: options.sources });
        for (const c of [...d.group.children]) if (!/^LOD/.test(c.name)) d.group.remove(c);
        for (const c of [...novo.group.children]) d.group.add(c);
        return { meshes: ['Corpo'] };
      },
    });
  }, { cache, distances: [10, 30] });
  assert.equal(p.lod.count, 3);
  assert.equal(p.group.children.filter((c) => c.isSkinnedMesh).length, 2);
  assert.ok(p.lod.triangles.length === 3 && p.lod.drawCalls[0] === 7 && p.lod.drawCalls[1] === 1, JSON.stringify([p.lod.triangles, p.lod.drawCalls]));
  assert.equal(p.lod.update(new THREE.Vector3(0, 0, 20)), 1);
  assert.equal(p.lod.update(new THREE.Vector3(0, 0, 40)), 2);
  assert.equal(p.lod.levelFor(5), 0);
  const antes = p.lod.triangles.slice();
  p.updateConfig({ cauda: 20 });
  assert.equal(p.group.children.filter((c) => c.isSkinnedMesh).length, 2);
  assert.ok(p.lod.triangles[0] >= antes[0] && p.lod.level === 2);
  const voxelizado = [];
  R.buildCharacterLOD((o) => { const d = cachorro({}, o); o.sources.set(d.group.children[0].children[0].geometry, { kind: 'esfera', raio: 3 }); return d; },
    { cache: false, voxelize: (src, B) => { voxelizado.push(src.kind); B.set(0, 0, 0, 'FFFFFF'); } });
  assert.deepEqual(voxelizado, ['esfera']);   // uma vez por osso (os níveis reduzem os mesmos voxels)
  // uma canela de 1 voxel presa a uma coxa grossa continua em todos os níveis, do mesmo comprimento
  const perna = new Voxels(); perna.box(0, 0, 0, 4, 8, 4, '884422'); perna.box(1, -16, 1, 2, 0, 2, '884422');
  const fina = R.buildCharacterLOD((o) => {
    const group = new THREE.Group(), osso = new THREE.Group(), g = perna.geometry({ size: 0.025, origin: 'none' });
    osso.name = 'Perna'; group.add(osso); osso.add(new THREE.Mesh(g)); o.sources.set(g, { kind: 'voxels', voxels: perna, key: 'perna' });
    return { group };
  }, { cache: false, distances: [10, 30] });
  for (const n of ['LOD1', 'LOD2']) {
    const pos = fina.group.getObjectByName(n).geometry.getAttribute('position'), alturas = new Set();
    for (let i = 0; i < pos.count; i++) alturas.add(Math.round(pos.getY(i) / 0.025));
    assert.equal(Math.min(...alturas), -16, n + ': a parte fina sumiu');
  }
  // tamanho na tela: campo de visão, zoom, escala e corpo grande
  const criar = (lado, opcoes) => R.buildCharacterLOD((o) => {
    const group = new THREE.Group(), osso = new THREE.Group(), v = new Voxels().box(0, 0, 0, 4, lado, 4, '884422'), g = v.geometry({ size: 0.025, origin: 'none' });
    osso.name = 'Corpo'; group.add(osso); osso.add(new THREE.Mesh(g, materials(0.025))); osso.children[0].castShadow = true;
    const arma = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial()); arma.castShadow = true; osso.add(arma);
    o.sources.set(g, { kind: 'voxels', voxels: v, key: 'caixa' + lado });
    return { group, arma, corpo: osso.children[0], dispose() { group.clear(); } };
  }, { cache: false, ...opcoes });
  const cam = (fov, z, zoom = 1) => { const c = new THREE.PerspectiveCamera(fov); c.position.z = z; c.zoom = zoom; return c; };
  {
    const c = criar(60, {}), perto = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);
    assert.deepEqual(c.lod.distances, [40, 90]);
    perto(c.lod.distanceTo(cam(50, 60)), 60); perto(c.lod.distanceTo(new THREE.Vector3(0, 0, 60)), 60);
    perto(c.lod.distanceTo(cam(50, 60, 3)), 20); assert.ok(c.lod.distanceTo(cam(90, 60)) > 120 && c.lod.distanceTo(cam(20, 60)) < 25);
    c.group.scale.setScalar(2); c.group.updateMatrixWorld(true); perto(c.lod.distanceTo(cam(50, 60)), 30); perto(c.lod.distanceTo(new THREE.Vector3(0, 0, 60)), 60);
    c.group.scale.setScalar(1); c.group.updateMatrixWorld(true);
    const orto = new THREE.OrthographicCamera(-10, 10, 10, -10), altura = 20 / 2 / Math.tan(25 * Math.PI / 180); orto.position.z = 500;
    perto(c.lod.distanceTo(orto), altura); orto.zoom = 2; perto(c.lod.distanceTo(orto), altura / 2);
    perto(criar(120, {}).lod.distanceTo(cam(50, 60)), 30); perto(criar(20, {}).lod.distanceTo(cam(50, 60)), 60);   // 3 m: metade; 0,5 m: igual
    perto(criar(120, { screenSize: false }).lod.distanceTo(cam(90, 60, 3)), 60);
  }
  // transição: dois níveis visíveis com materiais próprios; os do motor não mudam; termina sozinha, em setLevel, na troca e no dispose
  {
    const c = criar(60, { distances: [10, 30], fade: 0.2 }), um = criar(60, { distances: [10, 30], fade: 0.2 }), [l1, l2] = ['LOD1', 'LOD2'].map((n) => c.group.getObjectByName(n));
    const mats = materials(0.025), m1 = l1.material, longe = (z) => new THREE.Vector3(0, 0, z);
    assert.equal(c.lod.update(longe(20)), 1); assert.ok(!c.lod.fading && l1.visible && !c.corpo.visible, 'a primeira escolha é na hora');
    assert.equal(c.lod.update(longe(1), 0), 0); assert.ok(c.lod.fading && l1.visible && c.corpo.visible);
    assert.ok(c.corpo.material[0] !== mats[0] && l1.material[0] !== m1[0] && um.corpo.material === mats && c.arma.visible);
    const sh = { uniforms: {}, vertexShader: '', fragmentShader: '#include <common>\nvoid main() {\n#include <color_fragment>\n}' }, sai = { ...sh, uniforms: {} };
    c.corpo.material[0].onBeforeCompile(sh); l1.material[0].onBeforeCompile(sai);
    assert.ok(sh.fragmentShader.includes('uRuidoVoxel') && sh.fragmentShader.includes('discard'));
    assert.equal(c.corpo.material[0].customProgramCacheKey(), 'voxel-ruido|lod');
    c.lod.update(longe(1), 0.05); assert.ok(Math.abs(sh.uniforms.uLodFade.value - 0.25) < 1e-9 && sai.uniforms.uLodFade.value === -sh.uniforms.uLodFade.value);
    c.lod.update(longe(20), 0); assert.ok(c.lod.level === 1 && Math.abs(sai.uniforms.uLodFade.value) > 0.7, 'voltar atrás segue de onde estava');
    c.lod.update(longe(20), 0.3); assert.ok(!c.lod.fading && l1.material === m1 && c.corpo.material === mats && !c.corpo.visible);
    c.lod.update(longe(50), 0); assert.ok(c.arma.castShadow, 'a sombra fica até o fim'); c.lod.update(longe(50), 1);
    assert.ok(!c.arma.castShadow && l2.visible && !l1.visible); c.lod.setLevel(0); assert.ok(c.arma.castShadow && c.corpo.visible && !l2.visible);
    c.lod.update(longe(20), 0); c.lod.setLevel(2); assert.ok(!c.lod.fading && l2.visible && !l1.visible && !c.corpo.visible && c.corpo.material === mats);
    c.lod.update(longe(1)); assert.ok(c.lod.fading); while (c.lod.fading) c.lod.update(longe(1));   // relógio próprio
    assert.ok(c.corpo.visible && !l2.visible); c.lod.update(longe(20), 0); c.dispose(); assert.ok(!c.lod.fading && c.corpo.material === mats);
    const seco = criar(60, { distances: [10], fade: 0 }); seco.lod.update(longe(1)); seco.lod.update(longe(20)); assert.ok(!seco.lod.fading && !seco.corpo.visible);
    const some = criar(60, { distances: [10], hideBeyond: 30, fade: 0.2 }); some.lod.update(longe(20)); some.lod.update(longe(50), 0);
    assert.ok(some.lod.level === -1 && some.arma.visible && some.lod.fading); some.lod.update(longe(50), 1); assert.ok(!some.arma.visible);
    // malha que fica em todos os níveis
    const v = new Voxels().box(0, 0, 0, 4, 4, 4, 'FFFFFF'), chamadas = [];
    const k = R.buildCharacterLOD((o) => {
      const group = new THREE.Group(), osso = new THREE.Group(); osso.name = 'Cabeca'; group.add(osso);
      for (const kind of ['rosto', 'voxels']) { const g = v.geometry({ size: 0.025, origin: 'none' }), me = new THREE.Mesh(g, mats); me.name = kind; osso.add(me); o.sources.set(g, { kind, voxels: v, key: kind }); }
      return { group };
    }, { cache: false, keep: (s) => s.kind === 'rosto', reduceAround: (B, f) => { chamadas.push(f, B.cells.size); return B; } });
    k.lod.setLevel(2); assert.ok(k.group.getObjectByName('rosto').visible && !k.group.getObjectByName('voxels').visible);
    assert.deepEqual([chamadas, k.lod.drawCalls], [[2, 64, 4, 64], [2, 2, 2]]);
  }
  ok('LOD: tamanho na tela, transição com dither, malhas mantidas');
  ok('buildCharacterLOD: níveis, troca por distância, refeito na troca de peças, voxelize de fontes próprias');
}

// ---------------------------------------------------------------------------------------
console.log('GLB');
{
  globalThis.FileReader ??= class { readAsArrayBuffer(b) { b.arrayBuffer().then((r) => { this.result = r; this.onloadend?.(); }); } };
  const d = cachorro();
  const has = (n) => !!d.group.getObjectByName(n);
  const abanar = R.clipBuilder({ has })('Abanar', 1, [{ t: 0, p: {} }, { t: 1, p: { Cauda: [0, 40, 0], Cabeca: [5, 0, 0] } }]);
  const glb = await new GLTFExporter().parseAsync(d.group, { binary: true, animations: [abanar] });
  const lidos = await R.loadClipsFromGLB(glb, { character: d, fit: (c) => { c.userData.ajustado = true; } });
  assert.ok(lidos.Abanar && lidos.Abanar.tracks.length === 2 && lidos.Abanar.userData.ajustado && lidos.Abanar.userData.loop === true);
  const msgs = [];
  const soCauda = await R.loadClipsFromGLB(glb, { bones: ['Cauda'], onWarning: (m) => msgs.push(m), loop: false });
  assert.equal(soCauda.Abanar.tracks.length, 1);
  assert.equal(msgs.length, 1);
  ok('loadClipsFromGLB: ossos do personagem ou da lista, fit, laço padrão');
}

console.log(`\n${n} testes ok`);
