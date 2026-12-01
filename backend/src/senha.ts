/* PI II - Hash de senha com salt.
Alterações feitas por Gabriel Castro e Hyan Sedia Victor. */

import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

// Gera um hash seguro para armazenamento da senha.
export function gerarHash(senha: string): string {

    // Cria um salt aleatório para tornar cada hash único.
    const salt = randomBytes(16).toString('hex');

    // Gera o hash utilizando o algoritmo scrypt.
    return `scrypt$${salt}$${scryptSync(senha, salt, 64).toString('hex')}`;
}

// Verifica se a senha informada corresponde à senha armazenada.
export function verificarSenha(
    senha: string,
    armazenada: string
): boolean {

    // Compatibilidade com registros antigos armazenados sem hash.
    if (!armazenada.startsWith('scrypt$')) {
        return senha === armazenada;
    }

    // Extrai o salt e o hash armazenados.
    const [, salt, hash] = armazenada.split('$');

    // Valida o formato esperado dos dados armazenados.
    if (
        !/^[a-f0-9]{32}$/.test(salt || '') ||
        !/^[a-f0-9]{128}$/.test(hash || '')
    ) {
        return false;
    }

    // Recalcula o hash da senha informada utilizando o mesmo salt.
    // A comparação é feita de forma segura para evitar ataques por tempo de resposta.
    return timingSafeEqual(
        scryptSync(senha, salt, 64),
        Buffer.from(hash, 'hex')
    );
}