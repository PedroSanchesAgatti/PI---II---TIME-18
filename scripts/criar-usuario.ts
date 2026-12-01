/* PI II - Utilitário de administração local, não exposto pela API. Alteração feita por Gabriel Castro e Hyan Victor. */
import { randomBytes } from 'node:crypto';
import { conectarBanco } from '../backend/src/database';
import { gerarHash } from '../backend/src/senha';
import oracledb from 'oracledb';

function arg(chave: string): string {
    const i = process.argv.indexOf(chave);
    return i >= 0 ? (process.argv[i + 1] || '').trim() : '';
}
async function executar() {
    if (process.argv.includes('--demo')) throw new Error('Este utilitário é somente para o Oracle real.');
    const nome = arg('--nome'), email = arg('--email').toLowerCase(), perfil = arg('--perfil');
    const projeto = Number(arg('--projeto'));
    if (!nome || Buffer.byteLength(nome) > 100 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || Buffer.byteLength(email) > 150 || !['Administrador','Lider','Membro'].includes(perfil)) {
        throw new Error('Informe --nome, --email e --perfil (Administrador, Lider ou Membro).');
    }
    if ((perfil !== 'Administrador' || arg('--projeto')) && (!Number.isSafeInteger(projeto) || projeto <= 0)) throw new Error('Informe --projeto com o ID de um projeto existente.');
    const senha = `Aa1@${randomBytes(12).toString('base64url')}`;
    const db = await conectarBanco();
    try {
        if (projeto) {
            const p = await db.execute('SELECT ID FROM PROJETOS WHERE ID = :id', { id: projeto });
            if (!p.rows?.length) throw new Error('Projeto não encontrado.');
        }
        const r = await db.execute('INSERT INTO USUARIOS (NOME,EMAIL,SENHA,PERFIL) VALUES (:nome,:email,:senha,:perfil) RETURNING ID INTO :id', { nome,email,senha:gerarHash(senha),perfil,id:{dir:oracledb.BIND_OUT,type:oracledb.NUMBER} }, {autoCommit:false});
        const id = (r.outBinds as {id:number[]}).id[0];
        if (projeto) await db.execute('INSERT INTO USUARIO_PROJETO (USUARIO_ID,PROJETO_ID) VALUES (:id,:projeto)', {id,projeto}, {autoCommit:false});
        await db.commit();
        console.log(`Usuário criado: ${id} | ${email} | ${perfil}`);
        console.log(`Senha gerada (guarde em local seguro, não publique): ${senha}`);
    } catch (erro) { await db.rollback(); throw erro; }
    finally { await db.close(); }
}
executar().catch(erro => { console.error('Não foi possível criar usuário:', erro); process.exitCode = 1; });
