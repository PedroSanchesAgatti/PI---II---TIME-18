
/*
    Projeto Integrador II - Engenharia de Software - 2026
    Arquivo: demandas.js
    Tela: Listagem de Demandas
    Autora: Júlia Guarnieri
    Funcionalidade: Listagem, filtragem e exibição de demandas.
*/

console.log("demandas.js carregado!");

const API_URL = "";

const usuario = obterUsuarioAutenticado();

const campoStatus = document.querySelector("#status");
const campoPrioridade = document.querySelector("#prioridade");
const campoTipo = document.querySelector("#tipo");
const campoBusca = document.querySelector("#busca");
const campoOrdenarPor = document.querySelector("#ordenarPor");
const campoOrdem = document.querySelector("#ordem");

const botaoFiltrar = document.querySelector("#botao-filtrar");
const tabela = document.querySelector("#tabela-demandas");
const mensagemLista = document.querySelector("#mensagem-lista");

const erroStatus = document.querySelector("#erroStatus");
const erroPrioridade = document.querySelector("#erroPrioridade");
const erroBusca = document.querySelector("#erroBusca");

const statusPermitidos = [
    "",
    "Aberta",
    "Em andamento",
    "Em revisão",
    "Concluída",
    "Cancelada"
];

const prioridadesPermitidas = [
    "",
    "Crítica",
    "Alta",
    "Média",
    "Baixa"
];

const tiposPermitidos = [
    "",
    "Tarefa",
    "Defeito",
    "Melhoria",
    "Documentação"
];

// Verifica autenticação e existência dos elementos da tela.
if (!usuario) {
    window.location.href = "login.html";
} else if (
    !campoStatus ||
    !campoPrioridade ||
    !campoTipo ||
    !campoBusca ||
    !campoOrdenarPor ||
    !campoOrdem ||
    !botaoFiltrar ||
    !tabela ||
    !mensagemLista
) {
    console.error("Um ou mais elementos da listagem não foram encontrados.");
} else {
    botaoFiltrar.addEventListener("click", function () {
        limparErros();

        if (validarFiltros()) {
            carregarDemandas();
        }
    });

    campoBusca.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
            event.preventDefault();
            botaoFiltrar.click();
        }
    });

    carregarDemandas();
}
// Autoria: Júlia Guarnieri
// Valida os filtros informados pelo usuário antes de realizar a busca.

function validarFiltros() {
    let valido = true;

    if (!statusPermitidos.includes(campoStatus.value)) {
        exibirErro(erroStatus, campoStatus, "Status inválido.");
        valido = false;
    }

    if (!prioridadesPermitidas.includes(campoPrioridade.value)) {
        exibirErro(
            erroPrioridade,
            campoPrioridade,
            "Prioridade inválida."
        );
        valido = false;
    }

    if (!tiposPermitidos.includes(campoTipo.value)) {
        mostrarMensagem("Tipo de demanda inválido.");
        valido = false;
    }

    const busca = campoBusca.value.trim();

    if (busca.length > 0 && busca.length < 3) {
        exibirErro(
            erroBusca,
            campoBusca,
            "Digite ao menos 3 caracteres."
        );
        valido = false;
    }

    return valido;
}

// Autoria: Júlia Guarnieri
// Exibe mensagens de erro nos campos que possuem valores inválidos.
function exibirErro(elementoErro, campo, mensagem) {
    if (elementoErro) {
        elementoErro.textContent = mensagem;
    }

    if (campo) {
        campo.classList.add("invalido");
    }
}
// Autoria: Júlia Guarnieri
// Limpa as mensagens de erro e remove os destaques dos campos inválidos.
function limparErros() {
    [
        campoStatus,
        campoPrioridade,
        campoBusca,
        campoTipo
    ].forEach(campo => {
        if (campo) {
            campo.classList.remove("invalido");
        }
    });

    [erroStatus, erroPrioridade, erroBusca].forEach(elemento => {
        if (elemento) {
            elemento.textContent = "";
        }
    });

    mostrarMensagem("");
}

// Autoria: Júlia Guarnieri
// Monta os parâmetros da URL de acordo com os filtros selecionados.

function montarQuery() {
    const params = new URLSearchParams();

    if (campoStatus.value) {
        params.set("status", campoStatus.value);
    }

    if (campoPrioridade.value) {
        params.set("prioridade", campoPrioridade.value);
    }

    if (campoTipo.value) {
        params.set("tipo", campoTipo.value);
    }

    if (campoBusca.value.trim()) {
        params.set("busca", campoBusca.value.trim());
    }

    if (campoOrdenarPor.value) {
        params.set("ordenarPor", campoOrdenarPor.value);
    }

    if (campoOrdem.value) {
        params.set("ordem", campoOrdem.value);
    }

    return params.toString();
}

// Autoria: Júlia Guarnieri
// Formata as datas recebidas da API para o padrão brasileiro.
function formatarData(data) {
    if (!data) {
        return "—";
    }

    const valor = String(data).substring(0, 10);
    const partes = valor.split("-");

    if (partes.length !== 3) {
        return valor;
    }

    return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

// Autoria: Júlia Guarnieri
// Cria uma célula da tabela e define seu conteúdo.
function criarCelula(texto) {
    const td = document.createElement("td");
    td.textContent = texto ?? "—";
    return td;
}

// Autoria: Júlia Guarnieri
// Obtém o nome do projeto associado à demanda.
function obterNomeProjeto(demanda) {
    if (demanda.projeto?.nome) {
        return demanda.projeto.nome;
    }

    if (demanda.projetoNome) {
        return demanda.projetoNome;
    }

    return "—";
}
// Autoria: Júlia Guarnieri
// Obtém o nome do responsável pela demanda.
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
// Autoria: Júlia Guarnieri
// Monta e exibe as demandas recebidas na tabela da tela.
function renderizar(demandas) {
    tabela.replaceChildren();

    if (demandas.length === 0) {
        exibirLinhaVazia("Nenhuma demanda encontrada.");
        return;
    }

    demandas.forEach(function (demanda) {
        const tr = document.createElement("tr");

        tr.appendChild(criarCelula(demanda.titulo));
        tr.appendChild(criarCelula(demanda.tipo));
        tr.appendChild(criarCelula(demanda.prioridade));
        tr.appendChild(criarCelula(demanda.status));
        tr.appendChild(criarCelula(obterNomeProjeto(demanda)));
        tr.appendChild(criarCelula(obterNomeResponsavel(demanda)));

        tr.appendChild(
            criarCelula(
                formatarData(
                    demanda.dataCriacao || demanda.data_criacao
                )
            )
        );

        tr.appendChild(
            criarCelula(
                formatarData(
                    demanda.prazo || demanda.prazoFinalizacao
                )
            )
        );

        const acoes = document.createElement("td");
        const link = document.createElement("a");

        link.href = `detalhes-demanda.html?id=${encodeURIComponent(demanda.id)}`;
        link.textContent = "Detalhes";
        link.classList.add("botao");

        acoes.appendChild(link);
        tr.appendChild(acoes);

        tabela.appendChild(tr);
    });
}

// Autoria: Júlia Guarnieri
// Exibe uma mensagem na tabela quando nenhuma demanda é encontrada.
function exibirLinhaVazia(mensagem) {
    tabela.replaceChildren();

    const tr = document.createElement("tr");
    const td = document.createElement("td");

    td.colSpan = 9;
    td.textContent = mensagem;

    tr.appendChild(td);
    tabela.appendChild(tr);
}


// Autoria: Júlia Guarnieri
// Consulta a API, carrega as demandas e atualiza a listagem.
async function carregarDemandas() {
    mensagemLista.textContent = "Carregando demandas...";

    try {
        const resposta = await apiFetch(
            `${API_URL}/demandas?${montarQuery()}`
        );

        let dados = {};

        try {
            dados = await resposta.json();
        } catch (erro) {
            dados = {};
        }

        console.log("Resposta /demandas:", dados);

        if (!resposta.ok) {
            tabela.replaceChildren();

            mensagemLista.textContent =
                dados.mensagem ||
                "Não foi possível listar as demandas.";

            return;
        }

        const lista = Array.isArray(dados)
            ? dados
            : Array.isArray(dados.demandas)
                ? dados.demandas
                : [];

        renderizar(lista);

        mensagemLista.textContent =
            lista.length === 0
                ? "Nenhuma demanda encontrada."
                : `${lista.length} demanda(s) encontrada(s).`;

    } catch (erro) {
        console.error("Erro ao carregar demandas:", erro);

        tabela.replaceChildren();

        mensagemLista.textContent =
            "Não foi possível conectar ao servidor.";
    }
}

// Autoria: Júlia Guarnieri
// Exibe mensagens de carregamento, sucesso ou erro na tela.
function mostrarMensagem(mensagem) {
    if (mensagemLista) {
        mensagemLista.textContent = mensagem;
    }
}
