# guigo-voxel-rig

Base comum para personagens e criaturas voxel em Three.js (usa [guigo-voxel-engine](https://github.com/guigospace/guigo-voxel-engine)).
Nada aqui conhece os ossos de um esqueleto específico: quem monta o personagem (o
[criador de personagens](https://github.com/guigospace/guigo-voxel-character-creator), o criador de criaturas)
declara o esqueleto, os encaixes, as regras de colisão e as animações, e o rig faz o resto.

O que o rig oferece:

| módulo | o que faz |
|---|---|
| `defineRig` | **esqueleto declarado por dados**: campos da configuração, medidas, cores, ossos e cadeias, partes voxel, encaixes, colisão e clipes |
| `buildRig` | monta um rig: grupo, malhas, encaixes, medidas, clipes e troca de peças, no formato do personagem humanoide |
| `animations` | construtor de clipes a partir de chaves (com suavização) e registro de fábricas de clipes (nome, condição, prioridade) |
| `sockets` | **encaixes nomeados**: osso + posição + orientação + tipo (`hand`, `mouth`, `tail`, `back`, `belt`…) |
| `archetypes` | arquétipos de arma (envelope, pegada, pontos) e a **pose de cada arquétipo por tipo de encaixe** |
| `weapons` | registro e validação de armas, malha da arma, encaixe de armas em encaixes nomeados |
| `basic-weapons` | **as 10 armas básicas desenhadas**, uma por arquétipo (só no subcaminho: quem quer importa) |
| `validation` | colisão entre grupos de malhas e contato com o chão durante uma animação, com regras próprias de cada esqueleto |
| `lazyClips` | clipes adiados: cada `AnimationClip` só é criado no primeiro uso |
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
  "guigo-voxel-engine": "github:guigospace/guigo-voxel-engine#v0.4.0",
  "guigo-voxel-rig": "github:guigospace/guigo-voxel-rig#v0.4.0"
}
```

Cada módulo também tem um subcaminho próprio (`guigo-voxel-rig/sockets`, `guigo-voxel-rig/weapons`…); os tipos
(`.d.ts`, gerados por `tsc`) estão em `tipos/`.

## Esqueleto declarado por dados

`defineRig(def)` confere a definição (todos os problemas de uma vez, com o osso ou campo de cada um) e devolve um rig;
`buildRig(rig, cfg, { bake, cache })` o monta.

```js
import { mix } from 'guigo-voxel-engine';
import { defineRig, buildRig, chainPose } from 'guigo-voxel-rig';

const LAGARTO = defineRig({
  id: 'lagarto', name: 'Lagarto',
  // campos da configuração: padrões, validação e controles do criador; `group` é o grupo de setPart
  fields: {
    size: { type: 'option', label: 'Porte', group: 'body', default: 'small', options: [['small', 'Pequeno'], ['large', 'Grande']] },
    neck: { type: 'number', label: 'Pescoço', group: 'body', default: 2, min: 1, max: 6 },
    tail: { type: 'number', label: 'Cauda', group: 'tail', default: 4, min: 0, max: 12 },
    skin: { type: 'color', label: 'Pele', group: 'body', default: '5E8C4A', palette: 'skin' },
  },
  groups: { body: 'Corpo', tail: 'Cauda' },
  palettes: { skin: ['5E8C4A', 'A8282C'] },
  measure: (cfg) => ({ leg: cfg.size === 'large' ? 14 : 8, len: 10 }),          // voxels
  colors: ({ colors }) => ({ belly: mix(colors.skin, 'FFFFFF', 0.5) }),          // além dos campos 'color'
  bones: [
    { name: 'Corpo', pivot: ({ m }) => [0, m.leg, 0], draw: (v, { m, colors }) => v.box(-4, 0, -m.len, 4, 6, m.len, colors.skin) },
    // cadeia: Pescoco1, Pescoco2… cada um filho do anterior
    { chain: 'Pescoco', parent: 'Corpo', count: ({ cfg }) => cfg.neck, pivot: ({ m }) => [0, 4, m.len], step: [0, 0, 3],
      rotation: ({ i }) => (i ? [0, 0, 0] : [-30, 0, 0]), draw: (v, { colors }) => v.box(-2, -1, 0, 2, 2, 3, colors.skin) },
    { name: 'Cabeca', parent: 'Pescoco:last', pivot: [0, 0, 3], rotation: [30, 0, 0], draw: (v, { colors }) => v.box(-3, -2, 0, 3, 3, 7, colors.skin) },
    { chain: 'Cauda', parent: 'Corpo', when: ({ cfg }) => cfg.tail > 0, count: ({ cfg }) => cfg.tail, pivot: ({ m }) => [0, 4, -m.len], step: [0, 0, -3],
      draw: (v, { colors, last }) => v.box(-1, -1, -3, 1, 1, 0, last ? colors.belly : colors.skin) },
    ...[['D', -1], ['E', 1]].map(([lado, s]) => ({ name: 'Pata' + lado, parent: 'Corpo', pivot: [s * 5, 2, 0],
      draw: (v, { m, colors }) => v.box(-1, -m.leg - 2, -1, 1, 0, 1, colors.skin) })),
  ],
  sockets: [
    { name: 'boca', type: 'mouth', bone: 'Cabeca', position: [0, 0, 8] },
    { name: 'cauda', type: 'tail', bone: 'Cauda:last', position: [0, 0, -4] },
  ],
  collision: { groups: { cabeca: ['Cabeca'], cauda: ['Cauda'], corpo: { only: ['Corpo'] } }, pairs: [['cauda', 'cabeca']] },
  clips: [{ name: 'base', create: ({ clip, chains }) => ({
    Idle: clip('Idle', 2, [{ t: 0, p: {} }, { t: 1, ease: 'inOut', p: chainPose(chains.Cauda, (t, i) => [0, 8 + 2 * i, 0]) }, { t: 2, ease: 'inOut', p: {} }]),
  }) }],
});

const p = buildRig(LAGARTO, { tail: 6 }, { cache: true });
p.setPart('tail', { tail: 3 }, { mixer });                                    // ou updateConfig, com campos de vários grupos
validateAnimation(p, p.clips.Idle, { rules: p.collision });
findCoplanarFaces(p);                                                         // [] = nenhuma face brigando no z-buffer
```

- `pivot`, `rotation`, `count`, `step` e `sockets` são valores ou funções de `{ cfg, m, colors }`; `draw` recebe também
  `{ bone, i, n, t, last }` (a posição na cadeia). Ler um nome que não existe em `m`, `colors` ou `cfg` é um erro.
- Coordenadas dos voxels são inteiras e locais ao pivô; o pivô do osso raiz (um só, sem `parent`) é medido do chão.
- `when` tira o osso e tudo o que está abaixo dele. Um encaixe num osso que não existe na configuração é omitido.
- Referências a cadeias: `'Cauda:last'`, `'Cauda:first'`, `'Cauda2'`; num grupo de colisão, `'Cauda'` são todos os segmentos.
- A rotação de repouso soma às chaves dos clipes: `[0, 0, 0]` é a pose de repouso.
- `rig.clips.register(fábrica, opções)` acrescenta clipes a um rig pronto. As fábricas não devem ler cores nem o nome:
  com cache, criaturas que só diferem nisso dividem os clipes.
- O personagem tem `group`, `clips`, `config`, `measurements`, `heightMeters`, `sockets`, `collision`, `cache`,
  `setPart`, `updateConfig`, `addClip`, `removeClip`, `hasClip` e `dispose`. LOD: `buildCharacterLOD((o) => buildRig(LAGARTO, cfg, o))`.
- Na troca, um nó de encaixe acompanha o encaixe (a arma na ponta da cauda segue a ponta).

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
com aviso. O nó que sai volta depois como o mesmo objeto (o `AnimationMixer` liga as trilhas pelo nome). `offset`
(voxels, no sistema do encaixe) numa pose desloca a pegada em relação ao encaixe.

As armas básicas desenhadas ficam num subcaminho à parte, que o módulo principal não importa:

```js
import 'guigo-voxel-rig/basic-weapons';                         // registra as 10 (só as que ainda não existem)
import { BASIC_WEAPONS } from 'guigo-voxel-rig/basic-weapons';   // as definições
```

### Armas na configuração

Todo rig de `defineRig` aceita o campo `weapons` na configuração, uma arma por encaixe:

```js
const p = buildRig(LAGARTO, { weapons: { boca: { id: 'sword1H', color1: 'C8CED6' }, cauda: 'macaEspinhos' } });
p.updateConfig({ weapons: { boca: { id: 'dagger' } } }, { mixer });   // troca a lista toda; os clipes são refeitos
p.weapons.boca;                                                       // a malha
```

`normalize` grava o arquétipo junto (`{ id, archetype, color1, color2, seed }`): se a arma não estiver registrada ao
reabrir o JSON, vale a básica do arquétipo; sem ela, ou num encaixe que não a aceita, o encaixe fica vazio, com aviso.
Desarmado, o campo não existe. As fábricas de clipes recebem `weapons` (encaixe → `{ archetype, type, node, envelope,
points }`, sem cores nem id) e podem girar o nó da arma: `p: { [weapons.boca.node]: [0, 20, 0] }`.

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
// adiado: `Idle: () => clip('Idle', …)` só é criado quando alguém ler clipes.Idle (Object.keys e `in` não criam nada)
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

**Armas da configuração**: cada uma vira o grupo `arma_<encaixe>` (e sai dos grupos do corpo) e é medida contra os
grupos de `collision.weapons` da definição (padrão: todos, menos o que segura a arma) e contra o chão (`chao`). Nesses
pares (`weapon: true`) vale a margem das armas (`WEAPON_MARGIN`): até 1 voxel de profundidade, em quadros isolados (0,1
s). Fora dela, `validateAnimation` acusa um problema `weapon`; o pior de cada par fica em `r.weapons`. O jogo acrescenta
os seus: `p.collision.registerPair('arma_boca', 'patas', undefined, { weapon: true })` (as regras são refeitas em
`updateConfig`: registre de novo depois de uma troca).

## Cache, LOD e troca de peças

- `characterCache()` / `sharedCharacterCache()`: `cache.geometries.get(chave, criar)` divide geometrias por conteúdo
  (`voxelKey`); `cache.acquireClips(grupo, m, cfg, criar, chave?)` divide clipes entre corpos iguais (`clipSetKey`).
- `buildCharacterLOD((o) => criar(cfg, o), { distances, factors, fade, screenSize, voxelize, keep })`: o personagem ganha `lod`
  (`update`, `setLevel`, `levelFor`); as geometrias com fonte `{ kind: 'voxels', voxels }` viram níveis reduzidos. `distances`
  (padrão `[40, 90]`) são metros numa câmera de 50°: `lod.update(camera)` corrige por campo de visão, zoom e escala, e a troca
  é suave (`fade`, 0,25 s).
- `swapClipActions(mixer, antes, depois)`, `rebuildClips({...})`, `withRestPose(st, fn)`, `insertChild`,
  `checkGroupFields`, `changedClipNames`: a base de `setPart` / `updateConfig` (a tabela de quais partes refazer é de
  cada criador).
- `loadClipsFromGLB(fonte, { character | bones, fit })`.
- Clipes adiados: `lazyClip(() => clip(…), chave?)` numa fábrica. A `chave` (texto ou função) deve conter tudo o que o
  clipe lê do personagem: com cache, corpos diferentes com a mesma chave recebem o mesmo clipe sem criá-lo de novo. Não
  use chave num clipe que mede o contorno do corpo. O clipe criado tarde sai igual ao criado na montagem: a árvore volta
  ao repouso enquanto a fábrica roda. Na troca de peças, o registro velho guarda só os clipes que já tinha criado.
- `peekClip(clipes, nome)` (o clipe, se já existe) e `copyClips(clipes)` não criam nada; `{ ...clipes }` cria todos.
- `personagem.prepareClips(nomes?)` cria antes; `cache.retainClips(chave)` segura um conjunto sem personagem.
- `personagem.addClip('Guarda', (p) => derivar(p.clips.Idle))`: refeito a cada troca de arma ou de corpo, quando usado.

## Desenvolvimento

```
npm install
npm run testar      # testes em Node: módulos (rig.mjs), defineRig/buildRig (esqueleto.mjs) e armas (armas.mjs)
npm run tipos       # gera tipos/
npm run testar:ts   # consumo em TypeScript
```

Licença: MIT. Veja o arquivo [LICENSE](LICENSE).
