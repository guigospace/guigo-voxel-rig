// guigo-voxel-rig — API pública.
//
// Base comum para personagens e criaturas voxel: nada aqui conhece os ossos de um esqueleto específico. Quem monta
// o personagem (o criador de personagens, o de criaturas) declara os encaixes, as regras de colisão e o contexto
// das animações; o rig faz o resto.
/** @typedef {import('./animations.js').ClipKey} ClipKey */
/** @typedef {import('./animations.js').ClipBuilder} ClipBuilder */
/** @typedef {import('./animations.js').ClipBuilderOptions} ClipBuilderOptions */
/** @typedef {import('./animations.js').BaseClipContext} BaseClipContext */
/** @typedef {import('./animations.js').ClipFactoryInfo} ClipFactoryInfo */
/**
 * @template [C=BaseClipContext]
 * @typedef {import('./animations.js').ClipFactory<C>} ClipFactory
 */
/**
 * @template [C=BaseClipContext]
 * @typedef {import('./animations.js').ClipFactoryOptions<C>} ClipFactoryOptions
 */
/**
 * @template [C=BaseClipContext]
 * @typedef {import('./animations.js').ClipRegistry<C>} ClipRegistry
 */
/**
 * @template [C=BaseClipContext]
 * @typedef {import('./animations.js').ClipRegistryOptions<C>} ClipRegistryOptions
 */
/** @typedef {import('./sockets.js').SocketDefinition} SocketDefinition */
/** @typedef {import('./archetypes.js').Archetype} Archetype */
/** @typedef {import('./archetypes.js').SocketPose} SocketPose */
/** @typedef {import('./archetypes.js').MountAxes} MountAxes */
/** @typedef {import('./weapons.js').WeaponDefinition} WeaponDefinition */
/** @typedef {import('./weapons.js').WeaponBuildOptions} WeaponBuildOptions */
/** @typedef {import('./weapons.js').SocketItem} SocketItem */
/** @typedef {import('./weapons.js').SocketWeapon} SocketWeapon */
/** @typedef {import('./weaponDepth.js').WeaponDepth} WeaponDepth */
/** @typedef {import('./validation.js').CollisionRules} CollisionRules */
/** @typedef {import('./validation.js').GroupPredicate} GroupPredicate */
/** @typedef {import('./validation.js').Measurer} Measurer */
/** @typedef {import('./validation.js').ValidationMeter} ValidationMeter */
/** @typedef {import('./validation.js').ValidationOptions} ValidationOptions */
/** @typedef {import('./validation.js').ValidationProblem} ValidationProblem */
/** @typedef {import('./validation.js').ValidationResult} ValidationResult */
/** @typedef {import('./cache.js').CharacterCache} CharacterCache */
/** @typedef {import('./cache.js').ContentHasher} ContentHasher */
/** @typedef {import('./cache.js').ClipKeyFunction} ClipKeyFunction */
/** @typedef {import('./cache.js').ClipSetKeyOptions} ClipSetKeyOptions */
/** @typedef {import('./cache.js').GeometrySource} GeometrySource */
/** @typedef {import('./lod.js').CharacterLOD} CharacterLOD */
/** @typedef {import('./lod.js').LODOptions} LODOptions */
/** @typedef {import('./lod.js').BuildLODOptions} BuildLODOptions */
/** @typedef {import('./lod.js').SourceVoxelizer} SourceVoxelizer */
/** @typedef {import('./swap.js').RestPoseState} RestPoseState */
/** @typedef {import('./swap.js').RebuildClipsOptions} RebuildClipsOptions */
/** @typedef {import('./clipsGLB.js').LoadClipsOptions} LoadClipsOptions */
/** @typedef {import('./defineRig.js').Rig} Rig */
/** @typedef {import('./defineRig.js').RigDefinition} RigDefinition */
/** @typedef {import('./defineRig.js').RigField} RigField */
/** @typedef {import('./defineRig.js').RigBone} RigBone */
/** @typedef {import('./defineRig.js').RigChain} RigChain */
/** @typedef {import('./defineRig.js').RigDraw} RigDraw */
/** @typedef {import('./defineRig.js').RigContext} RigContext */
/** @typedef {import('./defineRig.js').RigPartContext} RigPartContext */
/** @typedef {import('./defineRig.js').RigClipContext} RigClipContext */
/** @typedef {import('./defineRig.js').RigClipFactory} RigClipFactory */
/** @typedef {import('./defineRig.js').RigClipWeapon} RigClipWeapon */
/** @typedef {import('./defineRig.js').RigCollisionGroup} RigCollisionGroup */
/** @typedef {import('./defineRig.js').ResolvedRig} ResolvedRig */
/** @typedef {import('./defineRig.js').ResolvedBone} ResolvedBone */
/** @typedef {import('./buildRig.js').RigCharacter} RigCharacter */
/** @typedef {import('./buildRig.js').BuildRigOptions} BuildRigOptions */
/** @typedef {import('./buildRig.js').RigSwapOptions} RigSwapOptions */
/** @typedef {import('./buildRig.js').RigSwapResult} RigSwapResult */
export { defineRig, isRig } from './defineRig.js';
export { buildRig } from './buildRig.js';
/** @typedef {import('./lazyClips.js').LazyClip} LazyClip */
/** @typedef {import('./lazyClips.js').AddClip} AddClip */
export { lazyClip, peekClip, copyClips, closeClips, clipEdits, restSnapshot } from './lazyClips.js';
export { EASINGS, EASE_RATE, easeKeys, clipBuilder, chainPose, createClipRegistry } from './animations.js';
export { SOCKET_TYPES, defineSockets, findSocket, socketsOfType, socketNode, socketPosition, socketQuaternion, restSocketNode, socketNodes } from './sockets.js';
export { ARCHETYPES, ARCHETYPE_IDS, archetype, validateArchetype, registerArchetype, setArchetypePose, archetypeSocketTypes, canMount, mountForSide, mountOffset } from './archetypes.js';
export {
  registerWeapon, validateWeapon, listWeapons, weaponDefinition, weaponDefinitions, basicWeapon, createWeapon, weaponPoints,
  mountQuaternion, mountWeapons, normalizeSocketWeapons,
} from './weapons.js';
export { weaponVoxelMesh, bowStringAndArrow } from './weaponMesh.js';
export {
  collisionRules, boneGroup, onlyBones, findCoplanarFaces, meshesOf, pathOf, surfaceSamples, worldPoints, createMeasurer, lowestPoint, hasNaN, sweepClip,
  validateAnimation, measureClips,
} from './validation.js';
export {
  contentHasher, animationClipKey, voxelKey, voxelKeys, positionKey, characterCache, sharedCharacterCache, CLIP_CONFIG_FIELDS, clipSetKey,
} from './cache.js';
export { WEAPON_MARGIN, weaponDepthMeter, judgeWeapon } from './weaponDepth.js';
export { buildCharacterLOD } from './lod.js';
export { swapClipActions, changedClipNames, clipChanges, memoClipKey, insertChild, withRestPose, rebuildClips, checkGroupFields } from './swap.js';
export { loadClipsFromGLB } from './clipsGLB.js';
