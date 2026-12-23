// armas.mjs — armas básicas (guigo-voxel-rig/basic-weapons), armas na configuração de um rig e a margem de colisão delas.
//
//   node testes/armas.mjs
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { Voxels } from 'guigo-voxel-engine';
import * as R from '../src/index.js';

const S = 0.025;
let n = 0;
const ok = (nome) => { n++; console.log('  ok  ' + nome); };
/** Voxels (posições e cores) das armas do criador de personagens na versão copiada (a3d2d15). */
const DO_CRIADOR = {"sword1H":"5s.12ks3z4.anyql0","sword2H":"90.194w7hj.ap7r1l","shield":"ec.nzl1o2.1jajn2o","spear":"6w.mvt0w6.qpcbn7","axe2H":"7s.36zn2c.1qg5rh1","bow":"4w.k2cwhv.15he3vb","crossbow":"4c.1wzi1yu.1a75eyt","staff":"64.1n660tw.fhzb8a","dagger":"1v.1ou9pb3.6p3agi","wand":"1b.1q3gwzz.lm28qm"};

console.log('armas básicas');
{
  assert.equal(R.listWeapons().length, 0, 'o módulo principal não registra armas');
  const minha = R.registerWeapon({ id: 'dagger', archetype: 'dagger', name: 'Adaga do jogo', build: () => ({ voxels: new Voxels().box(-1, -2, -1, 1, 9, 1, 'FFFFFF') }) });
  const { BASIC_WEAPONS, registerBasicWeapons } = await import('../src/basicWeapons.js');
  assert.deepEqual(BASIC_WEAPONS.map((d) => d.id).sort(), [...R.ARCHETYPE_IDS].sort());
  assert.equal(R.weaponDefinition('dagger'), minha, 'uma arma já registrada fica como está');
  for (const d of BASIC_WEAPONS) {
    assert.deepEqual(R.validateWeapon(d), []);
    assert.equal(R.voxelKey(d.build({ color1: d.colors[0], color2: d.colors[1], seed: 1 }).voxels), DO_CRIADOR[d.id], d.id + ': voxels diferentes dos do criador');
  }
  const copia = BASIC_WEAPONS.map((d) => ({ ...d }));   // o criador registra as dele, em qualquer ordem
  for (const d of copia) R.registerWeapon(d);
  registerBasicWeapons();
  assert.equal(R.listWeapons().length, 10);
  assert.equal(R.weaponDefinition('sword1H'), copia[0]);
  ok('mesmos voxels do criador; registradas só as que faltam; registrar duas vezes não dá erro');
}

const POSE = { mount: { x: [0, 1, 0], y: [-1, 0, 0], z: [0, 0, 1] }, offset: [2, 0, 1] };
const DEF = {
  id: 'bicho',
  fields: { tail: { type: 'number', group: 'tail', default: 3, min: 0, max: 6 }, fur: { type: 'color', default: 'A0703A' } },
  bones: [
    { name: 'Corpo', pivot: [0, 10, 0], draw: (v, { colors }) => v.box(-3, -3, -6, 3, 3, 6, colors.fur) },
    { name: 'Cabeca', parent: 'Corpo', pivot: [0, 3, 6], draw: (v, { colors }) => v.box(-2, -2, 1, 2, 2, 6, colors.fur) },
    { chain: 'Cauda', parent: 'Corpo', when: ({ cfg }) => cfg.tail > 0, count: ({ cfg }) => cfg.tail, pivot: [0, 2, -7], step: [0, 0, -4], draw: (v, { colors }) => v.box(-1, -1, -3, 1, 1, 0, colors.fur) },
  ],
  sockets: [{ name: 'boca', type: 'mouth', bone: 'Cabeca', position: [0, 0, 6], rotation: [0, 0, 10] }, { name: 'cauda', type: 'tail', bone: 'Cauda:last', position: [0, 0, -3] }],
  collision: { groups: { cabeca: ['Cabeca'], corpo: { only: ['Corpo'] }, cauda: ['Cauda'] }, pairs: [['cabeca', 'corpo']], weapons: ['cabeca', 'corpo'] },
  clips: [{ name: 'base', create: ({ clip, weapons }) => ({
    Idle: clip('Idle', 1, [{ t: 0, p: {} }, { t: 1, p: {} }]),
    Attack: clip('Attack', 1, [{ t: 0, p: {} }, { t: 0.5, p: weapons.boca ? { Cabeca: [0, 60, 0], [weapons.boca.node]: [0, 20, 0] } : { Cabeca: [30, 0, 0] } }, { t: 1, p: {} }], false),
  }) }],
};
const RIG = R.defineRig(DEF);
const NOVO = (cfg, o) => R.buildRig(RIG, cfg, { warnings: [], ...o });

console.log('armas na configuração');
{
  assert.throws(() => R.setArchetypePose('sword1H', 'mouth', { ...POSE, offset: [1, 2] }), /offset/);
  for (const id of ['sword1H', 'spear']) R.setArchetypePose(id, 'mouth', POSE);
  R.setArchetypePose('sword1H', 'tail', { mount: { x: [0, -1, 0], y: [0, 0, -1], z: [1, 0, 0] } });
  assert.deepEqual(R.mountOffset(R.ARCHETYPES.sword1H, 'left', 'mouth'), [-2, 0, 1]);

  const av = [], c = RIG.normalize({ weapons: { boca: 'sword1H', cauda: { id: 'sumiu', archetype: 'sword1H', color1: '#ff0000', color2: 'azul', x: 1 }, pata: { id: 'sword1H' } } }, av);
  assert.deepEqual(c.weapons, { boca: { id: 'sword1H', archetype: 'sword1H' }, cauda: { id: 'sword1H', archetype: 'sword1H', color1: 'FF0000' } });
  assert.equal(av.length, 3, av.join('\n'));
  assert.deepEqual(RIG.normalize(c, av), c); assert.equal(av.length, 3);
  assert.ok(!('weapons' in RIG.normalize({})) && !('weapons' in RIG.normalize({ weapons: { boca: null } })));
  const fora = [];
  assert.ok(!('weapons' in RIG.normalize({ weapons: { boca: 'bow', cauda: { id: 'nada' } } }, fora)));
  assert.match(fora.join(), /bow \(bow\) não vai no encaixe boca[\s\S]*"nada" não registrada/);
  ok('normalize: id solto, básica do arquétipo, cores, encaixe e arquétipo incompatíveis com aviso, idempotente');
}
{
  const p = NOVO({}), mixer = new THREE.AnimationMixer(p.group);
  assert.deepEqual(p.weapons, {});
  mixer.clipAction(p.clips.Attack).play(); mixer.update(0.3);
  const antes = p.clips, r = p.updateConfig({ weapons: { boca: 'sword1H' } }, { mixer });
  assert.deepEqual(r.fields, ['weapons']); assert.deepEqual(r.meshes, ['+arma:boca']);
  assert.ok(Math.abs([...r.actions.values()][0].time - 0.3) < 1e-9);
  assert.equal(p.weapons.boca.name, 'Arma_sword1H');
  assert.ok(p.weapons.boca.position.distanceTo(new THREE.Vector3(2 * S, 0, S)) < 1e-9);
  // o nó tem trilha em todos os clipes, sobre a orientação do encaixe
  const q = p.clips.Idle.tracks.find((t) => t.name === 'Encaixe_boca.quaternion').values;
  assert.ok(new THREE.Quaternion(...q.slice(0, 4)).angleTo(R.socketQuaternion(p.sockets[0])) < 1e-6);
  const no = p.group.getObjectByName('Encaixe_boca'), clipes = p.clips;
  p.updateConfig({ weapons: { boca: { id: 'sword1H', color1: 'FF0000' } } });
  assert.equal(p.clips.Attack, clipes.Attack, 'só a cor mudou: os clipes ficam');
  assert.equal(p.group.getObjectByName('Encaixe_boca'), no);
  p.updateConfig({ weapons: null });
  assert.ok(!('weapons' in p.config) && !p.group.getObjectByName('Encaixe_boca'));
  assert.equal(R.animationClipKey(p.clips.Attack), R.animationClipKey(antes.Attack));
  ok('updateConfig: prende, troca, tira; clipes refeitos com a ação no mesmo tempo; o nó volta como o mesmo objeto');

  p.updateConfig({ weapons: { cauda: 'sword1H' } });
  p.updateConfig({ tail: 5 });
  assert.equal(p.weapons.cauda.parent.parent.name, 'Cauda5', 'a arma segue a ponta da cauda');
  const w = []; p.updateConfig({ tail: 0 }, { warnings: w });
  assert.ok(!('weapons' in p.config) && w.length === 1);
  p.updateConfig({ tail: 2 });
  let malhas = 0; p.group.traverse((o) => { if (o.name.startsWith('Arma_')) malhas++; });
  assert.equal(malhas, 0);
  p.dispose();

  const cache = R.characterCache();
  const a = NOVO({ weapons: { boca: 'sword1H' } }, { cache }), b = NOVO({ fur: '222222', weapons: { boca: { id: 'sword1H', color1: '00FF00' } } }, { cache }), d = NOVO({}, { cache });
  assert.equal(a.clips.Attack, b.clips.Attack); assert.notEqual(a.clips.Attack, d.clips.Attack);
  for (const x of [a, b, d]) x.dispose();
  assert.deepEqual([cache.stats().geometries.references, cache.stats().clips.sets], [0, 0]);

  const l = R.buildCharacterLOD((o) => NOVO({ weapons: { boca: 'sword1H' } }, o), { distances: [10], cache });
  assert.equal(l.lod.drawCalls[1], 2);
  l.lod.setLevel(-1); assert.equal(l.weapons.boca.visible, false);
  l.updateConfig({ weapons: { boca: 'spear' } }); l.lod.setLevel(1);
  assert.ok(l.weapons.boca.name === 'Arma_spear' && l.weapons.boca.visible && l.lod.drawCalls[1] === 2);
  l.updateConfig({ weapons: {} }); assert.equal(l.lod.drawCalls[1], 1);
  l.dispose();
  ok('cauda que encurta, cache por arquétipo, LOD');
}

console.log('margem de colisão das armas');
{
  const p = NOVO({ weapons: { boca: 'sword1H', cauda: 'sword1H' } });
  assert.deepEqual(p.collision.pairs.filter((x) => x.weapon).map((x) => x.label), ['arma_boca×corpo', 'arma_boca×chao', 'arma_cauda×cabeca', 'arma_cauda×corpo', 'arma_cauda×chao']);
  const clip = R.clipBuilder({ has: () => true, rootBone: 'Corpo', rootPosition: [0, 10 * S, 0] });
  const medir = (c) => R.validateAnimation(p, c, { rules: p.collision });
  assert.ok(medir(p.clips.Idle).ok);
  // a arma da boca varre o corpo quando a cabeça vira 180°
  const dentro = medir(clip('Vira', 1, [{ t: 0, p: {} }, { t: 0.5, p: { Cabeca: [-15, 0, 0], Encaixe_boca: [0, -110, 0] } }, { t: 1, p: { Cabeca: [-15, 0, 0], Encaixe_boca: [0, -110, 0] } }], false));
  assert.ok(dentro.weapons['arma_boca×corpo'].deep && dentro.problems.some((x) => x.kind === 'weapon' && x.pair === 'arma_boca×corpo'));
  // afunda 0,6 voxel no chão: um instante passa; parado, não
  const baixo = R.lowestPoint({ group: p.weapons.cauda }), y = -baixo - 0.6 * S;
  const toque = medir(clip('Toque', 1, [{ t: 0, p: {} }, { t: 0.45, p: {} }, { t: 0.5, y, p: {} }, { t: 0.55, p: {} }, { t: 1, p: {} }], false)).weapons['arma_cauda×chao'];
  assert.ok(toque.ok && Math.abs(toque.depth / S - 0.6) < 0.02, JSON.stringify(toque));
  assert.ok(medir(clip('Fica', 1, [{ t: 0, p: {} }, { t: 0.5, y, p: {} }, { t: 1, y, p: {} }], false)).weapons['arma_cauda×chao'].lasting);
  // pares do jogo
  p.collision.registerPair('arma_boca', 'cauda', undefined, { weapon: true });
  assert.ok('arma_boca×cauda' in medir(p.clips.Idle).weapons);
  assert.ok(!('weapons' in R.validateAnimation(NOVO({}), NOVO({}).clips.Idle, { rules: NOVO({}).collision })), 'sem arma, o resultado é o de antes');
  ok('até 1 voxel em quadros isolados, no corpo e no chão; grupos próprios; pares do jogo');
}
console.log(`\n${n} testes ok`);
