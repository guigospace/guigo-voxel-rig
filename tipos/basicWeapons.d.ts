/**
 * Registra as armas básicas que ainda não estão registradas (importar o módulo já faz isso). Uma arma de mesmo id já
 * registrada (por outro pacote com as mesmas básicas, ou uma versão do jogo) fica como está.
 */
export function registerBasicWeapons(): void;
/** @type {import('./weapons.js').WeaponDefinition[]} */
export const BASIC_WEAPONS: import("./weapons.js").WeaponDefinition[];
