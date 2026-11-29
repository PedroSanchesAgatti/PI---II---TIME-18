/* PI II - Validação de feriados nacionais no backend. Alterações feitas por Gabriel Castro Hyan Sedia Victor. */
export async function validarFeriado(prazo: string): Promise<string | null> {
    if (!prazo) return null;
    if (process.argv.includes('--demo')) {
        // Dados fictícios para demonstração offline; não representam o calendário completo.
        return ['01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25'].includes(prazo.slice(5)) ? 'O prazo não pode ser um feriado nacional (simulação).' : null;
    }
    try {
        const resposta = await fetch(`https://brasilapi.com.br/api/feriados/v1/${prazo.slice(0,4)}`, { signal: AbortSignal.timeout(10000) });
        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
        const feriados: unknown = await resposta.json();
        if (!Array.isArray(feriados) || !feriados.every(f => typeof f?.date === 'string')) throw new Error('Resposta inválida');
        const feriado = feriados.find(f => f.date === prazo);
        return feriado ? `O prazo não pode ser um feriado nacional: ${feriado.name}.` : null;
    } catch (erro) {
        console.error('Falha ao consultar feriados:', erro);
        throw new Error('Não foi possível consultar os feriados nacionais. Tente novamente.');
    }
}
