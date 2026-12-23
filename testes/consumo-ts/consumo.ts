// Confere que um projeto em TypeScript enxerga os tipos do rig (e do motor) com um esqueleto próprio.
import * as THREE from 'three';
import {
  createClipRegistry, clipBuilder, defineSockets, mountWeapons, registerWeapon, registerArchetype, setArchetypePose, ARCHETYPES,
  collisionRules, boneGroup, validateAnimation, characterCache, buildCharacterLOD, swapClipActions, withRestPose, loadClipsFromGLB,
  type ClipRegistry, type BaseClipContext, type SocketDefinition, type Archetype, type CollisionRules, type ValidationResult,
  type CharacterCache, type CharacterLOD, type ClipFactoryInfo,
  defineRig, buildRig, chainPose, findCoplanarFaces, onlyBones, type Rig, type RigDefinition, type RigCharacter, type RigSwapResult,
} from 'guigo-voxel-rig';
import { socketPosition } from 'guigo-voxel-rig/sockets';
import { BASIC_WEAPONS, registerBasicWeapons } from 'guigo-voxel-rig/basic-weapons';
import { Voxels } from 'guigo-voxel-engine';

interface DogContext extends BaseClipContext { tailLength: number }
const registro: ClipRegistry<DogContext> = createClipRegistry<DogContext>({
  context: (root, m, cfg) => {
    const has = (n: string) => !!root.getObjectByName(n);
    return { root, m, cfg, has, tailLength: 8, clip: clipBuilder({ has, tracked: ['Cauda'], rootBone: 'Corpo', rootPosition: [0, 0.3, 0] }) };
  },
});
registro.register((ctx) => ({ Idle: ctx.clip('Idle', 1, [{ t: 0, p: {} }, { t: 1, ease: 'inOut', p: { Cauda: [0, ctx.tailLength, 0] } }]) }), { name: 'base', priority: 1, when: (ctx) => ctx.has('Cauda') });
const fabricas: ClipFactoryInfo[] = registro.list();

const encaixes: readonly SocketDefinition[] = defineSockets([{ name: 'boca', type: 'mouth', bone: 'Cabeca', position: [0, 0, 8] }]);
const espada: Archetype = ARCHETYPES.sword1H;
setArchetypePose(espada.id, 'mouth', { mount: { x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0] } });
registerArchetype({ id: 'cauda', name: 'Cauda', sockets: { tail: { mount: { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] } } }, grip: { min: [-1, -2, -1], max: [1, 2, 1] }, envelope: { min: [-2, -3, -2], max: [2, 9, 2] } });
registerWeapon({ id: 'faca', archetype: 'sword1H', name: 'Faca', build: ({ color1 }) => ({ voxels: new Voxels().box(-1, -2, -1, 1, 10, 1, color1) }) });

const grupo = new THREE.Group();
const presas: Record<string, THREE.Mesh | null> = mountWeapons(grupo, encaixes, { boca: { id: 'faca', color1: 'FF0000' } });
const onde: THREE.Vector3 = socketPosition(encaixes[0], grupo);
const clipes: Record<string, THREE.AnimationClip> = registro.create(grupo, { leg: 12 }, {});

const regras: CollisionRules = collisionRules();
regras.registerGroup('cabeca', boneGroup('Cabeca'));
regras.registerPair('cabeca', 'cabeca');
const r: ValidationResult = validateAnimation({ group: grupo }, clipes.Idle, { rules: regras, step: 1 / 30 });
const cache: CharacterCache = characterCache();
const comLod = buildCharacterLOD((o) => ({ group: new THREE.Group(), cache: o.cache }), { cache, distances: [10] });
const lod: CharacterLOD = comLod.lod;
const mixer = new THREE.AnimationMixer(grupo);
const trocas: Map<THREE.AnimationAction, THREE.AnimationAction | null> = swapClipActions(mixer, clipes, {});
const n: number = withRestPose({ root: grupo, rest: new Map(), owned: new Map(), sockets: encaixes }, () => 3);
const lidos: Promise<Record<string, THREE.AnimationClip>> = loadClipsFromGLB(new ArrayBuffer(0), { bones: ['Cauda'] });

// esqueleto declarado por dados
const definicao: RigDefinition = {
  id: 'cobra', fields: { n: { type: 'number', default: 5, min: 1 }, skin: { type: 'color', default: '5E8C4A' }, eyes: { type: 'option', default: 'a', options: [['a', 'A']] } },
  measure: (cfg) => ({ n: cfg.n }),
  colors: ({ colors }) => ({ belly: colors.skin }),
  bones: [
    { name: 'Cabeca', pivot: [0, 2, 0], draw: (v, { colors }) => v.box(-2, 0, 0, 2, 3, 4, colors.skin) },
    { chain: 'Corpo', parent: 'Cabeca', count: ({ m }) => m.n, pivot: [0, 0, 0], step: ({ i }) => [0, 0, -3 - i], draw: (v, { last, colors }) => { if (!last) v.box(-1, 0, -3, 1, 2, 0, colors.belly); } },
  ],
  sockets: ({ m }) => [{ name: 'cauda', type: 'tail', bone: 'Corpo' + m.n }],
  collision: { groups: { cabeca: { only: ['Cabeca'] }, corpo: ['Corpo'], extra: onlyBones('Corpo1') }, pairs: [['cabeca', 'corpo']] },
  clips: [{ name: 'base', create: ({ clip, chains }) => ({ Idle: clip('Idle', 1, [{ t: 0, p: chainPose(chains.Corpo, (t, i) => [0, i * t, 0]) }]) }) }],
};
const cobra: Rig = defineRig(definicao);
const c: RigCharacter = buildRig(cobra, { n: 7 }, { cache });
const troca: RigSwapResult = c.setPart('body', { n: 3 }, { mixer });
const altura: number = c.heightMeters;
validateAnimation(c, c.clips.Idle, { rules: c.collision });
const comNiveis = buildCharacterLOD((o) => buildRig(cobra, {}, o), { distances: [10] });
comNiveis.updateConfig({ n: 2 }); comNiveis.lod.update(new THREE.Vector3());
console.log(troca.changedClips, altura, findCoplanarFaces(c).length, cobra.fields.n.label);
console.log(fabricas, presas, onde, r.ok, lod.level, trocas.size, n, lidos);

// armas na configuração
registerBasicWeapons();
c.updateConfig({ weapons: { cauda: { id: BASIC_WEAPONS[0].id } } });
const malhaDaArma: THREE.Mesh | undefined = c.weapons.cauda;
c.collision.registerPair('arma_cauda', 'cabeca', undefined, { weapon: true });
const fundo: number | undefined = validateAnimation(c, c.clips.Idle, { rules: c.collision }).weapons?.['arma_cauda×cabeca'].depth;
console.log(malhaDaArma, fundo);
