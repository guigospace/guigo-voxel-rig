# Changelog

## 0.4.0

LOD:

- `lod.update(camera)` escolhe o nível pelo **tamanho na tela**: campo de visão, zoom, escala do personagem e corpos com
  mais de 1,5 m. `distances` continua em metros, para uma câmera de 50°. `lod.update(ponto)` e `screenSize: false` usam só
  os metros. Câmera ortográfica: vale a altura que ela enxerga. `lod.distanceTo(alvo)` diz a distância usada.
- Troca de nível **suave**: por `fade` segundos (padrão 0,25; 0 = na hora) os dois níveis se misturam ponto a ponto.
  `lod.update(alvo, dt)` usa o tempo do jogo em vez do relógio; `lod.fading`, `lod.finishTransition()`. `setLevel` e a
  primeira chamada de `update` continuam na hora.
- **Muda o padrão**: `distances` passa de `[12, 35]` para `[40, 90]`. Para o comportamento antigo:
  `{ distances: [12, 35], screenSize: false, fade: 0 }`.
- `keep` e `reduceAround`: malhas que ficam inteiras em todos os níveis (o rosto do humanoide) e a redução em volta delas.
- Um nível sem sombra desliga também a sombra das malhas que ficam em todos os níveis (armas).

Correção:

- Trocar arma, roupa ou corpo não muda mais `group.rotation`: `withRestPose` devolve o Euler exato, e não só o quaternion
  (com `rotation.y` além de 90°, o personagem voltava com x = z = π e passava a girar espelhado). Não é mais preciso usar a
  ordem `YXZ`.

Clipes sob demanda:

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
