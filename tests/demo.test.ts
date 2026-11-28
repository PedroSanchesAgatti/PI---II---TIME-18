/* PI II - Testes HTTP de integração do modo de demonstração. Alterações assistidas por ChatGPT. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

test('Dashboard, autenticação e fluxo das demandas no modo demo', async () => {
    const port = process.env.TEST_PORT || '3391';
    const base = `http://127.0.0.1:${port}`;
    const servidor = spawn(process.execPath, ['--import', 'tsx', 'backend/src/server.ts', '--demo'], { env: { ...process.env, PORT: port, COOKIE_SECURE: 'false' }, stdio: 'ignore' });
    try {
        let pronto = false;
        for (let i = 0; i < 50; i++) {
            if (servidor.exitCode !== null) throw Error('Servidor de teste não iniciou.');
            try { const r = await fetch(base + '/ambiente'); pronto = r.ok && (await r.json()).demo; if (pronto) break; } catch {}
            await delay(200);
        }
        assert.ok(pronto, 'Servidor de demonstração indisponível');
        async function req(method: string, path: string, body?: object, cookie = '') {
            const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
            return { status: r.status, data: await r.json(), cookie: r.headers.get('set-cookie')?.split(';')[0] || '' };
        }
        assert.equal((await req('GET','/dashboard')).status,401);
        const login = await req('POST','/login',{email:'admin@demo.com',senha:'Demo@123'});
        assert.equal(login.status,200); assert.ok(login.cookie);
        const c = login.cookie;
        const painel = await req('GET','/dashboard',undefined,c);
        assert.equal(painel.data.total,6);
        assert.equal(painel.data.proximasDoPrazo.length,2);
        assert.equal(painel.data.porStatus.cancelada,1);
        const demanda = {titulo:'Teste HTTP',descricao:'Teste de prazo opcional',tipo:'Tarefa',prioridade:'Alta',projetoId:1,responsavelId:3,prazo:null,usuarioId:999};
        const nova = await req('POST','/demandas',demanda,c);
        assert.equal(nova.status,201); assert.equal(nova.data.demanda.prazo,null);
        const id = nova.data.demanda.id;
        assert.equal((await req('GET','/usuarios?projetoId=2',undefined,c)).data.length,1);
        assert.equal((await req('POST','/demandas',{...demanda,projetoId:2},c)).status,400);
        assert.equal((await req('POST','/demandas',{...demanda,titulo:'x'.repeat(151)},c)).status,400);
        assert.equal((await req('PUT',`/demandas/${id}`,{...demanda,status:'Aberta',descricao:'x'.repeat(1000)},c)).status,200);
        const historico = await req('GET',`/demandas/${id}/historico`,undefined,c);
        assert.ok(historico.data.historico.some((h:any)=>h.campo==='descricao' && h.valorNovo.length===1000 && h.usuarioId===1));
        assert.equal((await req('POST','/demandas',{...demanda,prazo:'2026-12-25'},c)).status,400);
        const membro = (await req('POST','/login',{email:'membro@demo.com',senha:'Demo@123'})).cookie;
        assert.equal((await req('GET','/demandas/6',undefined,membro)).status,403);
        assert.equal((await req('POST','/demandas',demanda,membro)).status,403);
        assert.equal((await req('PATCH',`/demandas/${id}/status`,{status:'Em andamento'},membro)).status,200);
        assert.equal((await req('PATCH',`/demandas/${id}/status`,{status:'Em revisão'},membro)).status,200);
        assert.equal((await req('PATCH',`/demandas/${id}/status`,{status:'Concluída'},membro)).status,403);
        assert.equal((await req('POST',`/demandas/${id}/comentarios`,{texto:'Teste',usuarioId:999},membro)).status,201);
        const comentarios = await req('GET',`/demandas/${id}/comentarios`,undefined,membro);
        assert.equal(comentarios.data.comentarios[0].usuarioId,3);
        assert.equal((await req('DELETE',`/demandas/${id}`,undefined,membro)).status,403);
        assert.equal((await req('DELETE',`/demandas/${id}`,undefined,c)).status,200);
        assert.equal((await req('GET',`/demandas/${id}`,undefined,c)).data.status,'Cancelada');
        assert.equal((await req('POST','/logout',{},c)).status,200);
        assert.equal((await req('GET','/dashboard',undefined,c)).status,401);
    } finally { servidor.kill(); }
});
