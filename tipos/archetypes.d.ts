/**
 * Devolve o arquétipo (ou undefined).
 * @param {string} id
 * @returns {Archetype | undefined}
 */
export function archetype(id: string): Archetype | undefined;
/**
 * Confere um arquétipo. Devolve a lista de erros (vazia = válido).
 * @param {Partial<Archetype>} a
 * @returns {string[]}
 */
export function validateArchetype(a: Partial<Archetype>): string[];
/**
 * Registra (ou substitui) um arquétipo. Campos que faltam: `hands` 'right', `allowedHands` [hands] (só se o arquétipo
 * tem pose de mão), `secondaryGrip` null, `points` {}, `clips` [], e `mount` = sockets.hand.mount, se houver.
 * Lança um erro com a lista de problemas se for inválido.
 * @param {Partial<Archetype> & { id: string, name: string, sockets: Record<string, SocketPose>, grip: Archetype['grip'], envelope: Archetype['envelope'] }} def
 * @returns {Archetype}
 */
export function registerArchetype(def: Partial<Archetype> & {
    id: string;
    name: string;
    sockets: Record<string, SocketPose>;
    grip: Archetype["grip"];
    envelope: Archetype["envelope"];
}): Archetype;
/**
 * Acrescenta (ou troca) a pose de um arquétipo num tipo de encaixe. Ex.: espada na boca de um cachorro:
 * `setArchetypePose('sword1H', 'mouth', { mount: { x: [1, 0, 0], y: [0, 0, 1], z: [0, -1, 0] } })`.
 * @param {string} id
 * @param {string} type tipo de encaixe
 * @param {SocketPose | null} pose null tira a pose (o arquétipo deixa de ir nesse tipo)
 */
export function setArchetypePose(id: string, type: string, pose: SocketPose | null): void;
/**
 * Tipos de encaixe em que o arquétipo pode ir.
 * @param {Archetype} a
 * @returns {string[]}
 */
export function archetypeSocketTypes(a: Archetype): string[];
/**
 * O arquétipo tem pose para esse tipo de encaixe?
 * @param {Archetype} a
 * @param {string} type
 */
export function canMount(a: Archetype, type: string): boolean;
/**
 * Eixos de encaixe para um lado: no lado oposto ao da pose, espelha em X.
 * @param {Archetype} a
 * @param {'right' | 'left'} side
 * @param {string} [type] tipo de encaixe (padrão 'hand')
 * @returns {MountAxes}
 */
export function mountForSide(a: Archetype, side: "right" | "left", type?: string): MountAxes;
/**
 * Deslocamento (voxels, no sistema do encaixe) da pegada da arma para um lado: o `offset` da pose, espelhado em X no
 * lado oposto ao dela.
 * @param {Archetype} a
 * @param {'right' | 'left'} side
 * @param {string} [type] tipo de encaixe (padrão 'hand')
 * @returns {Vec3}
 */
export function mountOffset(a: Archetype, side: "right" | "left", type?: string): Vec3;
/** @type {Record<string, Archetype>} */
export const ARCHETYPES: Record<string, Archetype>;
/** Lista dos ids de arquétipo, na ordem da interface (registerArchetype acrescenta no fim). */
export const ARCHETYPE_IDS: string[];
export type Vec3 = [number, number, number];
export type MountAxes = {
    x: Vec3;
    y: Vec3;
    z: Vec3;
};
/**
 * Pose de um arquétipo num tipo de encaixe.
 */
export type SocketPose = {
    /**
     * eixos da arma no sistema do encaixe (do lado `side`)
     */
    mount: MountAxes;
    /**
     * lado para o qual `mount` foi escrito (no outro, espelha em X). Padrão: o lado
     * de `hands` do arquétipo ('left' se hands = 'left', senão 'right')
     */
    side?: "right" | "left";
    /**
     * deslocamento da arma em voxels, no sistema do encaixe (padrão 0): a pegada fica nesse ponto
     * em vez da origem do encaixe. Ex.: nas costas, para a ponta do cabo ficar no encaixe. Espelhado em X no outro lado
     */
    offset?: Vec3;
};
export type Archetype = {
    id: string;
    /**
     * texto da interface
     */
    name: string;
    /**
     * mão padrão; 'both' = presa na direita, a esquerda segura a secondaryGrip
     */
    hands: "right" | "left" | "both";
    /**
     * em quais mãos a arma pode ir (arma de duas mãos: só 'right')
     */
    allowedHands: Array<"right" | "left">;
    /**
     * eixos da arma no encaixe de mão (= sockets.hand.mount)
     */
    mount: MountAxes;
    /**
     * poses por tipo de encaixe (os básicos: só 'hand')
     */
    sockets: Record<string, SocketPose>;
    /**
     * região (voxels) onde a mão fecha: precisa ter ao menos um voxel
     */
    grip: {
        min: Vec3;
        max: Vec3;
    };
    /**
     * onde a outra mão segura (voxels, posição fixa: as poses dependem dela)
     */
    secondaryGrip: Vec3 | null;
    /**
     * caixa máxima em voxels (min incluso, max excluso)
     */
    envelope: {
        min: Vec3;
        max: Vec3;
    };
    /**
     * pontos nomeados padrão (voxels): tip, bladeStart, bladeEnd, fire, effect, center…
     */
    points: Record<string, Vec3>;
    /**
     * clipes que o arquétipo substitui ou acrescenta
     */
    clips: string[];
    /**
     * só no arco: pontas da corda (voxels)
     */
    bowstring?: Record<string, Vec3>;
    /**
     * acrescenta peças à malha criada (o arco monta a corda e a flecha)
     */
    decorate?: (mesh: import("three").Mesh, info: {
        def: object;
        archetype: Archetype;
        points: Record<string, Vec3>;
        options: object;
    }) => void;
};
