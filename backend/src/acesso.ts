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
   
