/* PI II - Validação de feriados nacionais no backend.
   Alterações feitas por Gabriel Castro Hyan Sedia Victor. */

// Valida se a data informada corresponde a um feriado nacional.
export async function validarFeriado(prazo: string): Promise<string | null> {

    // Caso nenhuma data seja informada, não há validação a realizar.
    if (!prazo) return null;

    // No modo demonstração utiliza uma lista fixa de feriados.
    if (process.argv.includes('--demo')) {

        // Dados fictícios utilizados apenas para testes offline.
        // Não representam todos os feriados nacionais.
        return [
            '01-01',
            '04-21',
            '05-01',
            '09-07',
            '10-12',
            '11-02',
            '11-15',
            '11-20',
            '12-25'
        ].includes(prazo.slice(5))
            ? 'O prazo não pode ser um feriado nacional (simulação).'
            : null;
    }

    try {

        // Consulta os feriados do ano informado utilizando a BrasilAPI.
        const resposta = await fetch(
            `https://brasilapi.com.br/api/feriados/v1/${prazo.slice(0,4)}`,
            {
                signal: AbortSignal.timeout(10000)
            }
        );

        // Interrompe o processamento em caso de erro na requisição.
        if (!resposta.ok) {
            throw new Error(`HTTP ${resposta.status}`);
        }

        const feriados: unknown = await resposta.json();

        // Valida se o retorno recebido possui o formato esperado.
        if (
            !Array.isArray(feriados) ||
            !feriados.every(f => typeof f?.date === 'string')
        ) {
            throw new Error('Resposta inválida');
        }

        // Procura um feriado que coincida com a data informada.
        const feriado = feriados.find(
            f => f.date === prazo
        );

        // Retorna a mensagem de erro caso a data seja um feriado.
        return feriado
            ? `O prazo não pode ser um feriado nacional: ${feriado.name}.`
            : null;

    } catch (erro) {

        // Registra falhas da consulta para fins de diagnóstico.
        console.error('Falha ao consultar feriados:', erro);

        throw new Error(
            'Não foi possível consultar os feriados nacionais. Tente novamente.'
        );
    }
}