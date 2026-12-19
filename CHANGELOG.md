# Changelog

## 0.1.0 — 19/12/2026

Primeira versão: extraído do guigo-voxel-character-creator (tarefa 3a), sem nomes de osso fixos.

- `animations`: `clipBuilder`, `easeKeys`, `createClipRegistry` (registro com nome, condição e prioridade; contexto e
  ajuste final dados por quem cria o registro).
- `sockets`: encaixes nomeados (`defineSockets`, `socketPosition`, `socketQuaternion`, `socketNodes`…).
- `archetypes`: os 10 arquétipos de arma com a pose `hand`; `registerArchetype`, `setArchetypePose`, `canMount`,
  `mountForSide(a, lado, tipo)`.
- `weapons`: registro, validação, malha, `mountQuaternion(a, lado, tipo)` e `mountWeapons` (armas em encaixes).
- `validation`: `collisionRules`, `boneGroup`, `validateAnimation` e `measureClips` com regras e medidores próprios.
- `cache`: `characterCache`, `sharedCharacterCache`, chaves de conteúdo, `clipSetKey`, `CLIP_CONFIG_FIELDS`.
- `lod`: `buildCharacterLOD` (com `voxelize` para fontes próprias).
- `swap`: `swapClipActions`, `rebuildClips`, `withRestPose`, `insertChild`, `checkGroupFields`, `changedClipNames`.
- `clipsGLB`: `loadClipsFromGLB` (com `bones` e `fit`).
