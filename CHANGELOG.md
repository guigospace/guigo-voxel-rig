# Changelog

## 0.4.0 — em preparação

- **Clipes adiados** (`guigo-voxel-rig/lazyClips`): uma fábrica pode devolver `Nome: () => clip(…)`; o clipe só é criado
  ao ser lido, igual ao que seria na montagem. `lazyClip(fn, chave)` o divide entre corpos com a mesma chave de conteúdo.
- `cache.acquireClips` devolve um registro por personagem e completa o conjunto conforme o uso; `cache.retainClips`.
- `addClip(nome, (personagem) => clipe)`, refeito a cada mudança dos clipes; `prepareClips(nomes?)`.
- `swapClipActions` só cria na hora os clipes das ações que estão tocando; as outras, ao consultar o mapa devolvido.
- **Atenção:** `changedClips` e `clipsChanged` são calculados ao serem lidos, e um clipe que não chegou a ser usado antes
  da troca conta como mudado; em `previousClips`, os clipes nunca usados passam a valer `undefined`.
- `ClipRegistry.version`.

## 0.3.1 — 23/12/2026

- Licença MIT; primeira versão publicada no GitHub. O código é o da 0.3.0.

## 0.3.0 — 23/12/2026

Só acrescenta (tarefa 3d): o que usa a 0.2.0 continua igual, menos os níveis reduzidos do LOD (abaixo).

- `guigo-voxel-rig/basic-weapons`: as 10 armas básicas, com os mesmos voxels do criador de personagens. Só registra as que
  ainda não existem; o módulo principal não as importa.
- `defineRig` / `buildRig`: campo `weapons` na configuração (uma arma por encaixe), `character.weapons`, `weapons` no
  contexto das fábricas de clipes, grupos de colisão `arma_<encaixe>` e `collision.weapons` na definição.
- `normalizeSocketWeapons`; `offset` nas poses de arquétipo e `mountOffset`.
- LOD: partes finas (canelas, dedos, antenas) não somem mais nos níveis reduzidos.
- Margem de colisão das armas: `registerPair(…, { weapon: true })`, `weaponDepthMeter`, `judgeWeapon`, `WEAPON_MARGIN`.

## 0.2.0 — 23/12/2026

Só acrescenta (tarefa 3b): o que usa a 0.1.0 continua igual.

- `defineRig`: esqueleto declarado por dados (campos, paletas, medidas, cores, ossos, cadeias de N segmentos, partes voxel,
  encaixes, grupos de colisão, clipes), com validação. `isRig`.
- `buildRig`: montagem genérica no formato do personagem humanoide, com cache, `setPart` / `updateConfig` e `collision`.
- `animations`: `clipBuilder({ restRotation })` (chaves somadas à rotação de repouso) e `chainPose`.
- `validation`: `onlyBones` (malhas de um osso, sem as dos filhos) e `findCoplanarFaces`.
- `swap`: `withRestPose` aceita `restRotation`.
- `lod`: a folga da esfera de recorte dos níveis reduzidos cresce com o corpo (personagens de raio até 1,2 m: a mesma de antes).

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
