/**
 * Confere uma definição de esqueleto e devolve o rig pronto para `buildRig`. Lança um erro com a lista de todos os
 * problemas encontrados (campos, ossos, cadeias, encaixes, colisão), inclusive os que só aparecem ao resolver a
 * configuração padrão (medidas, pivôs).
 * @param {RigDefinition} def
 * @returns {Rig}
 */
export function defineRig(def: RigDefinition): Rig;
export function isRig(x: any): boolean;
export type Vec3 = [number, number, number];
export type Voxels = import("guigo-voxel-engine").Voxels;
/**
 * Campo da configuração (vira o padrão, a validação de `normalize` e um controle no criador).
 */
export type RigField = {
    type: "option" | "number" | "color" | "boolean";
    /**
     * valor padrão (precisa ser válido para o campo)
     */
    default: string | number | boolean;
    /**
     * nome na interface (padrão: o do campo)
     */
    label?: string;
    /**
     * grupo do campo: é o primeiro argumento de `setPart` e a seção no criador (padrão 'body')
     */
    group?: string;
    /**
     * opções de um campo 'option': [valor, nome]
     */
    options?: [string, string][];
    /**
     * menor valor de um campo 'number'
     */
    min?: number;
    /**
     * maior valor de um campo 'number'
     */
    max?: number;
    /**
     * passo de um campo 'number' (padrão 1 = inteiros; 0 = contínuo)
     */
    step?: number;
    /**
     * paleta sugerida para um campo 'color'
     */
    palette?: string;
};
/**
 * O que as funções da definição recebem. `m`, `colors` e `cfg` acusam um nome que não existe (erro claro, em vez de
 * voxels que somem em silêncio); para um nome opcional, use `'nome' in m`.
 */
export type RigContext = {
    /**
     * configuração normalizada (só leitura)
     */
    cfg: Record<string, any>;
    /**
     * medidas (o que `measure` devolveu)
     */
    m: Record<string, any>;
    /**
     * cores [r, g, b]: os campos 'color' e o que `colors` acrescentou
     */
    colors: Record<string, number[]>;
};
/**
 * bone: nome do osso; i: índice do segmento (0 = o preso ao pai); n: quantos há; t: 0 na base, 1 na ponta; last: é a
 * ponta. Num osso comum: i = 0, n = 1, t = 0, last = true.
 */
export type RigPartContext = RigContext & {
    bone: string;
    i: number;
    n: number;
    t: number;
    last: boolean;
};
export type RigValue<T, C = RigContext> = T | ((ctx: C) => T);
/**
 * Desenha a parte de um osso em `v`, em coordenadas inteiras com a origem no pivô.
 */
export type RigDraw = (v: Voxels, ctx: RigPartContext) => void | Voxels;
/**
 * Um osso.
 */
export type RigBone = {
    /**
     * nome único (sem espaços nem `. : / [ ]`)
     */
    name: string;
    /**
     * osso pai, declarado antes. Só o osso raiz (um só) não tem. Numa cadeia: 'Pescoco:last'
     * (a ponta, seja qual for o número de segmentos), 'Pescoco:first' ou 'Pescoco2'
     */
    parent?: string;
    /**
     * posição do pivô no sistema do pai, em voxels (no osso raiz: a partir do chão)
     */
    pivot: RigValue<number[]>;
    /**
     * rotação de repouso em graus (Euler XYZ). As chaves dos clipes somam a ela
     */
    rotation?: RigValue<number[]>;
    /**
     * o osso (e tudo o que está abaixo dele) só existe se devolver verdadeiro
     */
    when?: (ctx: RigContext) => any;
    /**
     * a parte voxel do osso
     */
    draw?: RigDraw;
};
/**
 * Uma cadeia de N ossos (cauda, pescoço, tentáculo): 'Cauda1', 'Cauda2'… cada um filho do anterior.
 */
export type RigChain = {
    /**
     * nome da cadeia (os ossos são esse nome + 1, 2, 3…)
     */
    chain: string;
    parent: string;
    /**
     * quantos segmentos (inteiro, 1 ou mais; para não ter a cadeia, use `when`)
     */
    count: RigValue<number>;
    /**
     * pivô do primeiro segmento, no sistema do pai
     */
    pivot: RigValue<number[]>;
    /**
     * pivô de cada segmento seguinte, no sistema do segmento anterior
     */
    step: RigValue<number[], RigPartContext>;
    /**
     * rotação de repouso de cada segmento (um valor fixo vale para todos)
     */
    rotation?: RigValue<number[], RigPartContext>;
    when?: (ctx: RigContext) => any;
    /**
     * chamada uma vez por segmento
     */
    draw?: RigDraw;
};
/**
 * Grupo de colisão: lista de ossos (as malhas deles e de tudo abaixo; o nome de uma cadeia vale por todos os
 * segmentos), `{ only: [...] }` (só as malhas desses ossos, sem os filhos) ou um predicado.
 */
export type RigCollisionGroup = string[] | {
    only: string[];
} | import("./validation.js").GroupPredicate;
/**
 * O que uma fábrica de clipes de um rig recebe.
 */
export type RigClipContext = {
    root: import("three").Object3D;
    /**
     * medidas
     */
    m: Record<string, any>;
    /**
     * configuração. Não leia cores nem `name`: não entram na chave dos clipes no cache
     */
    cfg: Record<string, any>;
    has: (boneName: string) => boolean;
    /**
     * ossos existentes, na ordem da declaração
     */
    bones: string[];
    /**
     * ossos de cada cadeia, da base à ponta (cadeia ausente: lista vazia)
     */
    chains: Record<string, string[]>;
    /**
     * ligado ao osso raiz (x, y, z das chaves o deslocam, em metros);
     * todos os ossos ganham trilha, e as rotações das chaves somam à de repouso
     */
    clip: import("./animations.js").ClipBuilder;
    /**
     * armas da configuração, por encaixe (vazio = desarmado). Os nós delas
     * também ganham trilha em todos os clipes: gire a arma no encaixe com `p: { [weapons.boca.node]: [rx, ry, rz] }`
     */
    weapons: Record<string, RigClipWeapon>;
};
/**
 * O que uma fábrica sabe da arma de um encaixe (nada de cores nem do id: armas do mesmo arquétipo dividem os clipes).
 */
export type RigClipWeapon = {
    archetype: string;
    /**
     * tipo do encaixe
     */
    type: string;
    /**
     * nome do nó da arma (filho do osso do encaixe)
     */
    node: string;
    /**
     * caixa máxima do arquétipo, em voxels, no sistema da arma
     */
    envelope: {
        min: Vec3;
        max: Vec3;
    };
    /**
     * pontos da arma (voxels)
     */
    points: Record<string, Vec3>;
};
export type RigClipFactory = {
    create: (ctx: RigClipContext) => Record<string, import("three").AnimationClip>;
    name?: string;
    priority?: number;
    when?: (ctx: RigClipContext) => boolean;
};
export type RigDefinition = {
    id: string;
    /**
     * nome na interface (padrão: o id)
     */
    name?: string;
    fields?: Record<string, RigField>;
    /**
     * nome de cada grupo de campos na interface
     */
    groups?: Record<string, string>;
    palettes?: Record<string, import("guigo-voxel-engine").ColorInput[]>;
    /**
     * medidas derivadas da configuração, em voxels
     */
    measure?: (cfg: Record<string, any>) => Record<string, any>;
    /**
     * cores derivadas
     */
    colors?: (ctx: RigContext) => Record<string, import("guigo-voxel-engine").ColorInput>;
    bones: (RigBone | RigChain)[];
    /**
     * encaixes (`bone` aceita 'Cauda:last'). Um
     * encaixe num osso que não existe nesta configuração (`when`, cadeia curta) é omitido
     */
    sockets?: RigValue<import("./sockets.js").SocketDefinition[]>;
    /**
     * pairs: [a, b] ou
     * [a, b, rótulo]; weapons: grupos medidos contra as armas da configuração (padrão: todos). O grupo que contém o encaixe
     * da arma nunca é medido contra ela
     */
    collision?: {
        groups: Record<string, RigCollisionGroup>;
        pairs?: string[][];
        weapons?: string[];
    };
    clips?: RigClipFactory[];
};
/**
 * Osso resolvido para uma configuração.
 */
export type ResolvedBone = {
    name: string;
    parent: string | null;
    pivot: Vec3;
    rotation: Vec3 | null;
    draw: RigDraw | null;
    ctx: RigPartContext;
};
/**
 * Esqueleto resolvido para uma configuração (ainda sem malhas).
 */
export type ResolvedRig = {
    cfg: Record<string, any>;
    m: Record<string, any>;
    colors: Record<string, number[]>;
    /**
     * pais antes dos filhos
     */
    bones: ResolvedBone[];
    chains: Record<string, string[]>;
    sockets: readonly import("./sockets.js").SocketDefinition[];
    collision: import("./validation.js").CollisionRules;
    /**
     * armas da configuração, por encaixe
     */
    weapons: Record<string, RigClipWeapon>;
};
/**
 * Rig pronto para montar (resultado de defineRig).
 */
export type Rig = {
    id: string;
    name: string;
    fields: Readonly<Record<string, RigField & {
        label: string;
        group: string;
    }>>;
    /**
     * grupo → campos (os grupos de `setPart`)
     */
    groups: Readonly<Record<string, string[]>>;
    groupLabels: Readonly<Record<string, string>>;
    palettes: Readonly<Record<string, string[]>>;
    /**
     * configuração padrão completa
     */
    defaults: Readonly<Record<string, any>>;
    /**
     * registro de clipes do rig: um jogo acrescenta
     * os seus com `rig.clips.register(fábrica, { name, priority, when })` (vale para as criaturas criadas depois)
     */
    clips: import("./animations.js").ClipRegistry<RigClipContext>;
    /**
     * completa e corrige uma configuração
     */
    normalize: (cfg?: object, warnings?: string[]) => Record<string, any>;
    /**
     * medidas, cores, ossos, encaixes e regras de colisão de uma
     * configuração, sem desenhar nada
     */
    resolve: (cfg?: object) => ResolvedRig;
    /**
     * uso interno: identifica o rig e as
     * fábricas registradas na chave dos clipes no cache
     */
    clipVersion: (root: import("three").Object3D, cfg: object) => string;
    definition: RigDefinition;
};
