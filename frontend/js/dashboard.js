
/*
    Autor: Hyan Victor
    Arquivo: dashboard.js
    Tela: Dashboard
    Projeto Integrador II - Engenharia de Software - 2026
*/

const API_URL = "";

const usuario = obterUsuarioAutenticado();
let atualizando = false;

if (!usuario) {
    window.location.href = "login.html";
}

document.addEventListener("DOMContentLoaded", function () {
    if (usuario) {
        const elementoUsuario = document.querySelector("#usuario-logado");

        if (elementoUsuario) {
            elementoUsuario.textContent =
                `Usuário: ${usuario.nome} | Perfil: ${usuario.perfil}`;
        }
    }

    if (!usuario) return;

    carregarDashboard();

    // Atualiza a tela periodicamente e ao retornar para a aba.
    setInterval(() => {
        if (!document.hidden) carregarDashboard();
    }, 60000);

    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) carregarDashboard();
    });

    window.addEventListener("pageshow", evento => {
        if (evento.persisted) carregarDashboard();
    });

    const botaoAtualizar = document.querySelector("#botao-atualizar");

    if (botaoAtualizar) {
        botaoAtualizar.addEventListener("click", carregarDashboard);
    }

    const botaoSair = document.querySelector("#botao-sair");

    if (botaoSair) {
        botaoSair.addEventListener("click", sairDoSistema);
    }
});

async function buscarDados(url) {
    const resposta = await apiFetch(url, { cache: "no-store" });

    let dados = {};

    try {
        dados = await resposta.json();
    } catch (erro) {
        dados = {};
    }

    if (!resposta.ok) {
        throw new Error(
            dados.mensagem ||
            dados.erro ||
            `Erro na consulta. HTTP ${resposta.status}`
        );
    }

    return dados;
}

async function carregarDashboard() {
    if (atualizando || !usuario) return;
    atualizando = true;
    mostrarErro("");
    mostrarMensagem("Atualizando informações...");

    definirCarregando(
        "lista-demandas-recentes",
        5,
        "Carregando demandas..."
    );

    definirCarregando(
        "lista-proximas-prazo",
        4,
        "Carregando prazos..."
    );

    try {
        const [resultadoDashboard, resultadoDemandas] =
            await Promise.allSettled([
                buscarDados(`${API_URL}/dashboard`),
                buscarDados(`${API_URL}/demandas`)
            ]);

        if (resultadoDashboard.status === "fulfilled") {
            atualizarIndicadores(resultadoDashboard.value);

            const proximas = Array.isArray(
                resultadoDashboard.value.proximasDoPrazo
            )
                ? resultadoDashboard.value.proximasDoPrazo
                : [];

            atualizarProximasDoPrazo(proximas, []);
            atualizarCriticas(resultadoDashboard.value.criticasEmAberto || [], []);
        } else {
            throw resultadoDashboard.reason;
        }

        if (resultadoDemandas.status === "fulfilled") {
            const dados = resultadoDemandas.value;

            const demandas = Array.isArray(dados)
                ? dados
                : Array.isArray(dados.demandas)
                    ? dados.demandas
                    : [];

            atualizarDemandasRecentes(demandas);

            const proximas = Array.isArray(
                resultadoDashboard.value.proximasDoPrazo
            )
                ? resultadoDashboard.value.proximasDoPrazo
                : [];

            // As listas de prazo e críticas usam apenas o snapshot retornado pelo dashboard.
            atualizarProximasDoPrazo(proximas, []);
            atualizarCriticas(resultadoDashboard.value.criticasEmAberto || [], []);
        } else {
            exibirLinhaVazia(
                "lista-demandas-recentes",
                5,
                "Não foi possível carregar as demandas."
            );
        }

        mostrarMensagem(resultadoDemandas.status === "fulfilled"
            ? `Informações atualizadas às ${new Date().toLocaleTimeString("pt-BR")}.`
            : "Indicadores atualizados, mas a lista completa de demandas não pôde ser consultada.");

    } catch (erro) {
        console.error("Erro ao carregar o Dashboard:", erro);

        mostrarErro(
            erro.message || "Não foi possível carregar o Dashboard."
        );

        mostrarMensagem(
            "Verifique se o servidor está em execução e tente novamente."
        );

        exibirLinhaVazia(
            "lista-demandas-recentes",
            5,
            "Não foi possível carregar as demandas."
        );

        exibirLinhaVazia(
            "lista-proximas-prazo",
            4,
            "Não foi possível carregar os prazos."
        );
        exibirLinhaVazia("lista-demandas-criticas", 4, "Não foi possível carregar as demandas críticas.");
    } finally {
        atualizando = false;
    }
}

function atualizarIndicadores(dados) {
    const status = dados.porStatus || {};
    const prioridades = dados.porPrioridade || {};
    const tipos = dados.porTipo || {};

    definirTexto("total-demandas", dados.total);
    definirTexto("demandas-abertas", status.aberta);
    definirTexto("demandas-andamento", status.andamento);
    definirTexto("demandas-concluidas", status.concluida);
    definirTexto("demandas-revisao", status.revisao);
    definirTexto("demandas-canceladas", status.cancelada);

    definirTexto("tipo-tarefa", tipos.tarefa);
    definirTexto("tipo-defeito", tipos.defeito);
    definirTexto("tipo-melhoria", tipos.melhoria);
    definirTexto("tipo-documentacao", tipos.documentacao);

    definirTexto("prioridade-critica", prioridades.critica);
    definirTexto("prioridade-alta", prioridades.alta);
    definirTexto("prioridade-media", prioridades.media);
    definirTexto("prioridade-baixa", prioridades.baixa);
}

function atualizarDemandasRecentes(demandas) {
    const tabela = document.querySelector("#lista-demandas-recentes");

    if (!tabela) return;

    tabela.replaceChildren();

    const recentes = [...demandas]
        .sort((a, b) =>
            compararDatas(
                b.dataCriacao || b.data_criacao,
                a.dataCriacao || a.data_criacao
            )
        )
        .slice(0, 5);

    if (recentes.length === 0) {
        exibirLinhaVazia(
            "lista-demandas-recentes",
            5,
            "Nenhuma demanda cadastrada."
        );
        return;
    }

    recentes.forEach(demanda => {
        const linha = document.createElement("tr");

        linha.appendChild(criarCelula(demanda.titulo));
        linha.appendChild(criarCelula(demanda.prioridade));
        linha.appendChild(criarCelula(demanda.status));

        linha.appendChild(
            criarCelula(obterNomeResponsavel(demanda))
        );

        linha.appendChild(
            criarCelula(
                formatarData(
                    demanda.dataCriacao || demanda.data_criacao
                )
            )
        );

        tabela.appendChild(linha);
    });
}

function atualizarProximasDoPrazo(proximas, demandasCompletas) {
    const tabela = document.querySelector("#lista-proximas-prazo");

    if (!tabela) return;

    tabela.replaceChildren();

    const dadosCompletos = new Map(
        demandasCompletas.map(demanda => [
            Number(demanda.id),
            demanda
        ])
    );

    const lista = [...proximas].sort((a, b) =>
        String(a.prazo || a.prazoFinalizacao || "")
            .localeCompare(
                String(b.prazo || b.prazoFinalizacao || "")
            )
    );

    if (lista.length === 0) {
        exibirLinhaVazia(
            "lista-proximas-prazo",
            4,
            "Nenhuma demanda próxima do prazo."
        );
        return;
    }

    lista.forEach(demanda => {
        const completa =
            dadosCompletos.get(Number(demanda.id)) || demanda;

        const linha = document.createElement("tr");

        linha.appendChild(
            criarCelula(completa.titulo || demanda.titulo)
        );

        linha.appendChild(
            criarCelula(
                formatarData(
                    completa.prazo ||
                    completa.prazoFinalizacao ||
                    demanda.prazo ||
                    demanda.prazoFinalizacao
                )
            )
        );

        linha.appendChild(
            criarCelula(completa.status || demanda.status)
        );

        linha.appendChild(
            criarCelula(obterNomeResponsavel(completa))
        );

        tabela.appendChild(linha);
    });
}

// Exibe as demandas críticas ainda não finalizadas, retornadas pela API.
function atualizarCriticas(criticas, demandasCompletas) {
    const tabela = document.getElementById("lista-demandas-criticas");
    if (!tabela) return;
    tabela.replaceChildren();

    if (!Array.isArray(criticas) || criticas.length === 0) {
        exibirLinhaVazia("lista-demandas-criticas", 4, "Nenhuma demanda crítica em aberto.");
        return;
    }

    const completas = new Map(demandasCompletas.map(d => [Number(d.id), d]));
    criticas.forEach(demanda => {
        const completa = completas.get(Number(demanda.id)) || demanda;
        const linha = document.createElement("tr");
        linha.appendChild(criarCelula(completa.titulo));
        linha.appendChild(criarCelula(formatarData(completa.prazo)));
        linha.appendChild(criarCelula(completa.status));
        linha.appendChild(criarCelula(obterNomeResponsavel(completa)));
        tabela.appendChild(linha);
    });
}

function obterNomeResponsavel(demanda) {
    if (demanda.responsavel?.nome) {
        return demanda.responsavel.nome;
    }

    if (demanda.responsavelNome) {
        return demanda.responsavelNome;
    }

    if (demanda.responsavelId) {
        return `Usuário ${demanda.responsavelId}`;
    }

    return "Sem responsável";
}

function definirTexto(id, valor) {
    const elemento = document.getElementById(id);

    if (elemento) {
        elemento.textContent = valor ?? 0;
    }
}

function criarCelula(texto) {
    const celula = document.createElement("td");

    celula.textContent = texto ?? "—";

    return celula;
}

function definirCarregando(id, colunas, mensagem) {
    exibirLinhaVazia(id, colunas, mensagem);
}

function exibirLinhaVazia(id, colunas, mensagem) {
    const tabela = document.getElementById(id);

    if (!tabela) return;

    tabela.replaceChildren();

    const linha = document.createElement("tr");
    const celula = document.createElement("td");

    celula.colSpan = colunas;
    celula.textContent = mensagem;

    linha.appendChild(celula);
    tabela.appendChild(linha);
}

function formatarData(data) {
    if (!data) return "—";

    const valor = String(data).substring(0, 10);
    const partes = valor.split("-");

    if (partes.length !== 3) {
        return valor;
    }

    return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function compararDatas(dataA, dataB) {
    const data1 = dataA ? new Date(dataA).getTime() : 0;
    const data2 = dataB ? new Date(dataB).getTime() : 0;

    return (
        (Number.isNaN(data1) ? 0 : data1) -
        (Number.isNaN(data2) ? 0 : data2)
    );
}

function mostrarErro(mensagem) {
    const elemento = document.querySelector(
        "#mensagem-erro-dashboard"
    );

    if (!elemento) return;

    elemento.textContent = mensagem;
    elemento.hidden = !mensagem;
}

function mostrarMensagem(mensagem) {
    const elemento = document.querySelector(
        "#mensagem-dashboard"
    );

    if (elemento) {
        elemento.textContent = mensagem;
    }
}
