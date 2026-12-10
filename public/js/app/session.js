/* The courier's device credential and local preferences. */
const TOKEN = 'ronda.token';
const SIM = 'ronda.sim';

export const getToken = () => localStorage.getItem(TOKEN);
export const setToken = (token) => localStorage.setItem(TOKEN, token);
export const clearToken = () => localStorage.removeItem(TOKEN);
export const simulated = () => localStorage.getItem(SIM) === '1';
export const setSimulated = (on) =>
  on ? localStorage.setItem(SIM, '1') : localStorage.removeItem(SIM);
