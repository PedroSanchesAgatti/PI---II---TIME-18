/* PI II - Controle de sessão e permissões. Autoria das alterações: assistência ChatGPT; validar com a equipe. */
import { randomBytes } from 'crypto';
import { Request, Response, NextFunction } from 'express';
import oracledb from 'oracledb';
import { conectarBanco } from './database';

type Usuario = { id: number; nome: string; email: string; perfil: string };
const sessoes = new Map<string, { usuario: Usuario; expira: number }>();
export function perfilNormalizado(perfil: string) {
    return String(perfil || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}
function token(req: Request) {
    return req.headers.cookie?.match(/(?:^|;\s*)pi2_sessao=([a-f0-9]{64})(?:;|$)/)?.[1];
}
export function criarSessao(req: Request, res: Response, usuario: Usuario) {
    const anterior = token(req);
    if (anterior) sessoes.delete(anterior);
    for (const [chave, sessao] of sessoes) if (sessao.expira < Date.now()) sessoes.delete(chave);
    const chave = randomBytes(32).toString('hex');
    sessoes.set(chave, { usuario, expira: Date.now() + 8 * 60 * 60 * 1000 });
    res.cookie('pi2_sessao', chave, { httpOnly: true, sameSite: 'strict', secure: process.env.COOKIE_SECURE === 'true', maxAge: 8 * 60 * 60 * 1000, path: '/' });
}
export function encerrarSessao(req: Request, res: Response) {
    const chave = token(req);
    if (chave) sessoes.delete(chave);
    res.clearCookie('pi2_sessao', { path: '/', httpOnly: true, sameSite: 'strict', secure: process.env.COOKIE_SECURE === 'true' });
    return res.json({ mensagem: 'Sessão encerrada.' });
}
export function escopoProjeto(res: Response, coluna: string): string {
    if (res.locals.admin) return '1=1';
    const ids: number[] = res.locals.projetos || [];
    return ids.length ? `${coluna} IN (${ids.join(',')})` : '1=0';
}
export async function proteger(req: Request, res: Response, next: NextFunction) {
    const caminho = req.path.toLowerCase().replace(/\/+$/, '') || '/';
    if (caminho === '/login' && req.method === 'POST') return next();
    if (!/^\/(dashboard|demandas|projetos|usuarios|logout|sessao)(\/|$)/.test(caminho)) return next();
    const chave = token(req);
    const sessao = chave && sessoes.get(chave);
    if (!sessao || sessao.expira < Date.now()) return res.status(401).json({ mensagem: 'Faça login novamente.' });
    const usuario = sessao.usuario;

const usuarioDaAba = req.get('X-Usuario-Esperado');

if (usuarioDaAba !== undefined && usuarioDaAba !== String(usuario.id)) {
    return res.status(409).json({
        codigo: 'SESSAO_TROCADA',
        mensagem: 'A conta mudou em outra aba. Faça login novamente.'
    });
}

const perfil = perfilNormalizado(usuario.perfil);
    const admin = perfil === 'administrador';
    const lider = ['lider', 'lider de projeto'].includes(perfil);
    const membro = ['membro', 'membro da equipe'].includes(perfil);
    if (!admin && !lider && !membro) return res.status(403).json({ mensagem: 'Perfil sem permissão.' });
    res.locals.usuario = usuario;
    res.locals.admin = admin;
    res.locals.membro = membro;
    res.locals.projetos = [];
    res.setHeader('Cache-Control', 'no-store');
    // Não confiar no ID de autoria informado pelo navegador.
    if (['POST','PUT','PATCH'].includes(req.method) && caminho !== '/logout' && (!req.body || typeof req.body !== 'object' || Array.isArray(req.body))) return res.status(400).json({ mensagem: 'Envie um objeto JSON válido.' });
    if (req.body && typeof req.body === 'object') req.body.usuarioId = usuario.id;
    if (caminho === '/logout' || caminho === '/sessao') return next();
    let conexao: oracledb.Connection | undefined;
    try {
        if (!admin) {
            conexao = await conectarBanco();
            const vinculos = await conexao.execute('SELECT PROJETO_ID AS "id" FROM USUARIO_PROJETO WHERE USUARIO_ID = :id', { id: usuario.id }, { outFormat: oracledb.OUT_FORMAT_OBJECT });
            res.locals.projetos = (vinculos.rows as any[] || []).map(v => Number(v.id)).filter(v => Number.isSafeInteger(v) && v > 0);
        }
        if (caminho === '/demandas' && req.method === 'POST' || /^\/demandas\/\d+$/.test(caminho) && req.method === 'PUT') {
            if (membro) return res.status(403).json({ mensagem: 'Seu perfil não pode cadastrar ou editar demandas.' });
            if (!admin && !res.locals.projetos.includes(Number(req.body?.projetoId))) return res.status(403).json({ mensagem: 'Projeto não vinculado ao usuário.' });
        }
        const detalhe = caminho.match(/^\/demandas\/([^/]+)(?:\/|$)/);
        if (detalhe && !/^\d+$/.test(detalhe[1])) return res.status(400).json({ mensagem: "ID inválido." });
        if (detalhe && !admin) {
            const resultado = await conexao!.execute('SELECT PROJETO_ID AS "projetoId", RESPONSAVEL_ID AS "responsavelId" FROM DEMANDAS WHERE ID = :id', { id: Number(detalhe[1]) }, { outFormat: oracledb.OUT_FORMAT_OBJECT });
            const demanda = (resultado.rows as any[])?.[0];
            if (!demanda) return res.status(404).json({ mensagem: 'Demanda não encontrada.' });
            if (!res.locals.projetos.includes(Number(demanda.projetoId))) return res.status(403).json({ mensagem: 'Demanda de projeto não vinculado.' });
            if (membro && (['PUT','DELETE'].includes(req.method) || req.method === 'PATCH' && Number(demanda.responsavelId) !== usuario.id)) return res.status(403).json({ mensagem: 'Seu perfil não pode realizar esta alteração.' });
        }
    } catch (erro) {
        console.error('Erro ao verificar permissões:', erro);
        return res.status(500).json({ mensagem: 'Não foi possível verificar permissões.' });
    } finally { if (conexao) await conexao.close(); }
    return next();
}

