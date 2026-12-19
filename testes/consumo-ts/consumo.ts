// Confere que um projeto em TypeScript enxerga os tipos do rig (e do motor) com um esqueleto próprio.
import * as THREE from 'three';
import {
  createClipRegistry, clipBuilder, defineSockets, mountWeapons, registerWeapon, registerArchetype, setArchetypePose, ARCHETYPES,
  collisionRules, boneGroup, validateAnimation, characterCache, buildCharacterLOD, swapClipActions, withRestPose, loadClipsFromGLB,
  type ClipRegistry, type BaseClipContext, type SocketDefinition, type Archetype, type CollisionRules, type ValidationResult,
  type CharacterCache, type CharacterLOD, type ClipFactoryInfo,
} from 'guigo-voxel-rig';
import { socketPosition } from 'guigo-voxel-rig/sockets';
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
console.log(fabricas, presas, onde, r.ok, lod.level, trocas.size, n, lidos);
