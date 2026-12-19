# guigo-voxel-rig

Base comum para personagens e criaturas voxel em Three.js (usa [guigo-voxel-engine](https://github.com/guigospace/guigo-voxel-engine)).
Nada aqui conhece os ossos de um esqueleto específico: quem monta o personagem (o
[criador de personagens](https://github.com/guigospace/guigo-voxel-character-creator), o futuro criador de criaturas)
declara os encaixes, as regras de colisão e o contexto das animações, e o rig faz o resto.

O que o rig oferece:

| módulo | o que faz |
|---|---|
| `animations` | construtor de clipes a partir de chaves (com suavização) e registro de fábricas de clipes (nome, condição, prioridade) |
| `sockets` | **encaixes nomeados**: osso + posição + orientação + tipo (`hand`, `mouth`, `tail`, `back`, `belt`…) |
| `archetypes` | arquétipos de arma (envelope, pegada, pontos) e a **pose de cada arquétipo por tipo de encaixe** |
| `weapons` | registro e validação de armas, malha da arma, encaixe de armas em encaixes nomeados |
| `validation` | colisão entre grupos de malhas e contato com o chão durante uma animação, com regras próprias de cada esqueleto |
| `cache` | cache por parte (geometrias com contagem de referências) e clipes compartilhados |
| `lod` | níveis de detalhe por personagem (uma malha reduzida por nível, presa aos mesmos ossos) |
| `swap` | infraestrutura da troca de peças: ações do mixer, clipes refeitos mantendo os objetos, pose de repouso |
| `clipsGLB` | leitura de clipes de um GLB pelos nomes dos ossos |

Convenções (as mesmas do motor e do criador): 1 voxel = 2,5 cm; X direita, Y cima, o personagem olha para +Z, o lado
direito é -X; a origem local de cada parte fica no pivô do osso e os voxels têm coordenadas inteiras. Código e JSON em
inglês; nomes de ossos, comentários e textos de interface em português.

## Instalação

O rig depende só do motor e de three, os dois como `peerDependencies` (fica uma única cópia de cada no projeto):

```json
"dependencies": {
  "three": "0.187.0",
  "guigo-voxel-engine": "github:guigospace/guigo-voxel-engine#v0.3.0",
  "guigo-voxel-rig": "github:guigospace/guigo-voxel-rig#v0.1.0"
}
```

Enquanto o repositório do GitHub não existe, use o repositório local:
`"guigo-voxel-rig": "git+file:///C:/Users/guilh/Projetos/guigo-voxel-rig#v0.1.0"`.

Cada módulo também tem um subcaminho próprio (`guigo-voxel-rig/sockets`, `guigo-voxel-rig/weapons`…); os tipos
(`.d.ts`, gerados por `tsc`) estão em `tipos/`.

## Encaixes nomeados

Um personagem declara onde coisas podem ser presas. Cada encaixe fica num osso, numa posição (voxels, no sistema do
osso, ou uma função que recebe o osso e devolve metros) e numa orientação (graus, Euler XYZ), e tem um **tipo**:

```js
import { defineSockets } from 'guigo-voxel-rig';

const ENCAIXES = defineSockets([
  { name: 'boca', type: 'mouth', bone: 'Cabeca', position: [0, 3, 6] },
  { name: 'cauda', type: 'tail', bone: 'Cauda3', position: [0, 0, -4], rotation: [90, 0, 0] },
  { name: 'sela', type: 'back', bone: 'Corpo', position: [0, 6, 0] },
]);
```

| campo | |
|---|---|
| `name` | nome único no personagem (`maoD`, `boca`…) |
| `type` | `hand`, `mouth`, `tail`, `tentacle`, `back`, `belt`, `head` ou outro: só precisa bater com a pose do arquétipo |
| `bone` | osso onde o encaixe fica |
| `position` | `[x, y, z]` em voxels (padrão 0) ou `(osso) => THREE.Vector3` em metros |
| `rotation` | `[rx, ry, rz]` em graus (padrão: a do osso) |
| `side` | `'right'` (padrão) ou `'left'`: as poses de arquétipo são escritas para um lado e espelhadas em X no outro |
| `node` | nome do nó criado no osso para o que for preso (padrão `'Encaixe_' + name`; o humanoide usa `ArmaD`/`ArmaE`) |

O humanoide do criador declara `maoD` e `maoE` (tipo `hand`, no centro do punho), `costas` (`back`) e `cintura`
(`belt`).

## Arquétipos e armas

Um arquétipo é o molde de um tipo de arma: envelope (caixa máxima), pegada, pontos nomeados e as **poses por tipo de
encaixe** (`sockets: { tipo: { mount: { x, y, z } } }`, os eixos da arma escritos no sistema do encaixe: unitários, perpendiculares e com z = x × y). Os 10
arquétipos básicos (`sword1H`, `sword2H`, `shield`, `spear`, `axe2H`, `bow`, `crossbow`, `staff`, `dagger`, `wand`)
têm só a pose `hand`. Para pôr uma arma em outro tipo de encaixe, acrescente a pose:

```js
import { setArchetypePose, registerArchetype, registerWeapon, mountWeapons } from 'guigo-voxel-rig';

setArchetypePose('sword1H', 'mouth', { mount: { x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0] } });   // cabo atravessado na boca, lâmina para a frente
registerArchetype({
  id: 'tailMace', name: 'Maça de cauda', sockets: { tail: { mount: { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] } } },
  grip: { min: [-1, -2, -1], max: [1, 2, 1] }, envelope: { min: [-4, -3, -4], max: [4, 12, 4] }, points: { tip: [0, 11, 0] },
});
registerWeapon({ id: 'macaEspinhos', archetype: 'tailMace', name: 'Maça de espinhos', build: ({ color1 }) => ({ voxels }) });

mountWeapons(cachorro.group, ENCAIXES, { boca: { id: 'sword1H' }, cauda: { id: 'macaEspinhos', color1: '777777' } });
```

`mountWeapons` cria (ou reaproveita) o nó de cada encaixe, na posição e orientação dele, e pendura a malha da arma
girada pela pose do arquétipo para o tipo do encaixe. Uma arma cujo arquétipo não tem pose para o tipo é ignorada,
com aviso. O nó que sai volta depois como o mesmo objeto (o `AnimationMixer` liga as trilhas pelo nome). As armas
básicas desenhadas (os voxels de cada arquétipo) ficam no criador de personagens.

## Animações

```js
import { createClipRegistry, clipBuilder } from 'guigo-voxel-rig';

const registro = createClipRegistry({
  context: (root, m, cfg) => {
    const has = (n) => !!root.getObjectByName(n);
    return { root, m, cfg, has, clip: clipBuilder({ has, tracked: ['Corpo', 'Cauda'], rootBone: 'Corpo', rootPosition: [0, m.leg * 0.025, 0] }) };
  },
  finish: (clipes, ctx) => {},   // ajuste final (o humanoide limita as pernas à saia)
});
registro.register(({ clip }) => ({
  Idle: clip('Idle', 2, [{ t: 0, p: {} }, { t: 1, ease: 'inOut', p: { Cauda: [0, 25, 0] } }, { t: 2, p: {} }]),
}), { name: 'base', priority: 0 });
registro.register(fabricaDeVoo, { name: 'voo', priority: 10, when: (ctx) => ctx.has('AsaD') });
const clipes = registro.create(grupo, medidas, cfg);
```

Chaves: `{ t, x?, y?, z?, p: { Osso: [rx, ry, rz] }, ease? }` (graus, Euler XYZ; `x, y, z` deslocam o osso raiz em
metros). Ossos que o personagem não tem são ignorados; os de `tracked` sem chave ficam em repouso.

## Validação de colisão

```js
import { collisionRules, boneGroup, validateAnimation } from 'guigo-voxel-rig';

const regras = collisionRules();
regras.registerGroup('cabeca', boneGroup('Cabeca'));
regras.registerGroup('arma', boneGroup('Encaixe_boca'));
regras.registerPair('arma', 'cabeca');
const r = validateAnimation(cachorro, cachorro.clips.Attack, { rules: regras, step: 1 / 60 });
// r.ok, r.problems ([{ kind: 'ground' | 'parts' | 'nan', frame, time, value, pair }]), r.pairs, r.minPartDistance…
```

Medidas extras por quadro entram por `meters` (o humanoide mede perna × saia assim).

## Cache, LOD e troca de peças

- `characterCache()` / `sharedCharacterCache()`: `cache.geometries.get(chave, criar)` divide geometrias por conteúdo
  (`voxelKey`); `cache.acquireClips(grupo, m, cfg, criar, chave?)` divide clipes entre corpos iguais (`clipSetKey`).
- `buildCharacterLOD((o) => criar(cfg, o), { distances, factors, voxelize })`: o personagem ganha `lod` (`update`,
  `setLevel`, `levelFor`); as geometrias com fonte `{ kind: 'voxels', voxels }` viram níveis reduzidos.
- `swapClipActions(mixer, antes, depois)`, `rebuildClips({...})`, `withRestPose(st, fn)`, `insertChild`,
  `checkGroupFields`, `changedClipNames`: a base de `setPart` / `updateConfig` (a tabela de quais partes refazer é de
  cada criador).
- `loadClipsFromGLB(fonte, { character | bones, fit })`.

## Desenvolvimento

```
npm install
npm run testar      # testes em Node com um esqueleto de cachorro
npm run tipos       # gera tipos/
npm run testar:ts   # consumo em TypeScript
```

Licença: ainda não definida (`UNLICENSED`).
