/* PI II - Hash de senha com salt. Alterações feitas por Gabriel Castro Hyan Sedia Victor. */
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
export function gerarHash(senha: string): string {
    const salt = randomBytes(16).toString('hex');
    return `scrypt$${salt}$${scryptSync(senha, salt, 64).toString('hex')}`;
}
export function verificarSenha(senha: string, armazenada: string): boolean {
    if (!armazenada.startsWith('scrypt$')) return senha === armazenada;
    const [, salt, hash] = armazenada.split('$');
    if (!/^[a-f0-9]{32}$/.test(salt || '') || !/^[a-f0-9]{128}$/.test(hash || '')) return false;
    return timingSafeEqual(scryptSync(senha, salt, 64), Buffer.from(hash, 'hex'));
}
