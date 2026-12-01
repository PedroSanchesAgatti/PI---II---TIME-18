
/*
    Projeto Integrador II - Engenharia de Software - 2026
    Arquivo: demandas.js
    Tela: Listagem de Demandas
    Autora: Júlia Guarnieri e Larissa Quito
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
    // Se não houver usuário autenticado, redireciona para o login.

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
    // Adiciona um evento para identificar quando uma tecla é pressionada
    // dentro do campo de pesquisa.
    campoBusca.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
            // Verifica se a tecla pressionada foi Enter.
            event.preventDefault(); // Impede o comportamento padrão do Enter.
            botaoFiltrar.click();
            // Simula o clique no botão de filtrar.
            // Assim, o usuário pode pesquisar apertando Enter.
        }
    });

    carregarDemandas();
}
// Autoria: Júlia Guarnieri e Larissa Quito
// Valida os filtros informados pelo usuário antes de realizar a busca.

function validarFiltros() {
    let valido = true;

    // Verifica se o status selecionado está dentro da lista de opções permitidas.
    // includes() verifica se um valor existe dentro de um array.
    if (!statusPermitidos.includes(campoStatus.value)) {
        exibirErro(erroStatus, campoStatus, "Status inválido.");
        valido = false;
    }
    // Verifica se a prioridade selecionada está na lista de prioridades permitidas.
    if (!prioridadesPermitidas.includes(campoPrioridade.value)) {
        exibirErro(
            erroPrioridade,
            campoPrioridade,
            "Prioridade inválida."// Mensagem de erro
        );
        valido = false;
    }

    if (!tiposPermitidos.includes(campoTipo.value)) {
        mostrarMensagem("Tipo de demanda inválido.");
        valido = false;
    }

    const busca = campoBusca.value.trim();
 // Verifica se o usuário digitou algum texto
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

// Autoria: Júlia Guarnieri e Larissa Quito
// Exibe mensagens de erro nos campos que possuem valores inválidos.
function exibirErro(elementoErro, campo, mensagem) {
    if (elementoErro) {
        // Coloca o texto de erro dentro do elemento HTML.
        elementoErro.textContent = mensagem;
    }

    if (campo) {
        // Adiciona a classe CSS "invalido" ao campo.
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
    // Percorre os elementos responsáveis pelas mensagens de erro.
    [erroStatus, erroPrioridade, erroBusca].forEach(elemento => {
        if (elemento) {
            elemento.textContent = ""; // Apaga o texto da mensagem de erro.

        }
    });

    mostrarMensagem("");//Limpa mensagem geral
}

// Autoria: Júlia Guarnieri e Larissa Quito
// Monta os parâmetros da URL de acordo com os filtros selecionados.

function montarQuery() {
    // Cria um objeto para organizar os parâmetros que serão enviados na URL.
    const params = new URLSearchParams();
    // Adiciona o status como parâmetro da URL.
    if (campoStatus.value) {
        params.set("status", campoStatus.value);
    }
    // Verifica se alguma prioridade foi selecionada.
    if (campoPrioridade.value) {
        // Adiciona a prioridade como parâmetro.
        params.set("prioridade", campoPrioridade.value);
    }

    if (campoTipo.value) {
        params.set("tipo", campoTipo.value);
    }

    // Verifica se o campo de busca possui algum texto,
    if (campoBusca.value.trim()) {
        params.set("busca", campoBusca.value.trim());
    }
    // Verifica se foi selecionado algum critério de ordenação.
    if (campoOrdenarPor.value) {
        // Adiciona o critério escolhido.
        params.set("ordenarPor", campoOrdenarPor.value);
    }
    // Verifica se foi selecionada uma ordem de classificação.
    if (campoOrdem.value) {
            // Adiciona a ordem escolhida, como crescente ou decrescente.
        params.set("ordem", campoOrdem.value);
    }

    return params.toString();
}

// Autoria: Júlia Guarnieri e Larissa Quito
// Formata as datas recebidas da API para o padrão brasileiro.
function formatarData(data) {
    if (!data) {
        return "—";  // Retorna um travessão quando não existe data.

    }
    // Converte a data para texto e pega somente os primeiros 10 caracteres.
    // Exemplo: 2026-12-01T10:30:00 vira 2026-12-01.
    const valor = String(data).substring(0, 10);
    // Separa a data em três partes usando o hífen como separador.
    // Exemplo: ["2026", "12", "01"].

    const partes = valor.split("-");
    // Verifica se a data possui exatamente três partes.
    if (partes.length !== 3) {
        // Se não estiver no formato esperado, retorna o valor original.
        return valor;
    }
    // Reorganiza a data para o padrão brasileiro: dia/mês/ano.
    // Exemplo: 2026-12-01 vira 01/12/2026.
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

// Autoria: Júlia Guarnieri e Larissa Quito
// Cria uma célula da tabela e define seu conteúdo.
function criarCelula(texto) {
    const td = document.createElement("td");
    td.textContent = texto ?? "—";
    return td;
}

// Autoria: Júlia Guarnieri e Larissa Quito
// Obtém o nome do projeto associado à demanda.
function obterNomeProjeto(demanda) {
    // Verifica se existe um projeto e se ele possui um nome.
    // O ?. evita erro caso demanda.projeto não exista.
    if (demanda.projeto?.nome) {
        return demanda.projeto.nome;
    }
    // Se não encontrou o nome no objeto projeto,
    // tenta buscar diretamente na propriedade projetoNome.
    if (demanda.projetoNome) {
        return demanda.projetoNome;
    }
// Se não encontrar nenhum nome, retorna um travessão.
    return "—";
}
// Autoria: Júlia Guarnieri e Larissa Quito
// Obtém o nome do responsável pela demanda.
function obterNomeResponsavel(demanda) {
    // Verifica se existe um responsável e se ele possui um nome.
    if (demanda.responsavel?.nome) {
        return demanda.responsavel.nome;
    }
    // Caso não encontre, tenta utilizar a propriedade responsavelNome.
    if (demanda.responsavelNome) {
        return demanda.responsavelNome;
    }
    // Se houver apenas o ID do responsável,
    // exibe a palavra "Usuário" junto com esse número.
    if (demanda.responsavelId) {
        return `Usuário ${demanda.responsavelId}`;
    }
    // Se não existir nenhuma informação do responsável,
    // informa que a demanda não possui responsável.
    return "Sem responsável";
}
// Autoria: Júlia Guarnieri e Larissa Quito
// Monta e exibe as demandas recebidas na tabela da tela.
function renderizar(demandas) {
    // Remove todas as linhas que já estavam na tabela.
    tabela.replaceChildren();

    if (demandas.length === 0) {
        exibirLinhaVazia("Nenhuma demanda encontrada.");
        return;
    }
    // Percorre cada demanda recebida da API.
    demandas.forEach(function (demanda) {
        // Cria uma nova linha HTML (<tr>) para a demanda.
        const tr = document.createElement("tr");

        tr.appendChild(criarCelula(demanda.titulo));
        tr.appendChild(criarCelula(demanda.tipo));
        tr.appendChild(criarCelula(demanda.prioridade));
        tr.appendChild(criarCelula(demanda.status));
        tr.appendChild(criarCelula(obterNomeProjeto(demanda)));
        tr.appendChild(criarCelula(obterNomeResponsavel(demanda)));
        // Formata a data de criação antes de exibi-la.
        // Tenta primeiro dataCriacao e, se não existir, utiliza data_criacao.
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
        // Define o endereço da página de detalhes.
        // O ID identifica qual demanda será aberta.
        // encodeURIComponent protege o valor ao colocá-lo na URL.
        link.href = `detalhes-demanda.html?id=${encodeURIComponent(demanda.id)}`;
        link.textContent = "Detalhes";
        link.classList.add("botao");

        acoes.appendChild(link);
        tr.appendChild(acoes);

        tabela.appendChild(tr);
    });
}

// Autoria: Júlia Guarnieri e Larissa Quito
// Exibe uma mensagem na tabela quando nenhuma demanda é encontrada.
function exibirLinhaVazia(mensagem) {
    // Limpa o conteúdo atual da tabela.
    tabela.replaceChildren();

    // Cria uma nova linha.
    const tr = document.createElement("tr");

    // Cria uma célula para exibir a mensagem.
    const td = document.createElement("td");

    // Faz a célula ocupar o espaço de 9 colunas da tabela.
    td.colSpan = 9;

    // Define a mensagem que será exibida.
    td.textContent = mensagem;

    // Coloca a célula dentro da linha.
    tr.appendChild(td);

    // Adiciona a linha à tabela.
    tabela.appendChild(tr);
}


// Autoria: Larissa Quito
// Consulta a API, carrega as demandas e atualiza a listagem.
async function carregarDemandas() {
    mensagemLista.textContent = "Carregando demandas...";

    try {
        // Faz uma requisição GET para buscar as demandas na API.
        // montarQuery() adiciona os filtros selecionados na URL.
        // await aguarda a resposta do servidor.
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
            // Exibe a mensagem enviada pelo servidor.
            // Se não existir, apresenta uma mensagem padrão.
            mensagemLista.textContent =
                dados.mensagem ||
                "Não foi possível listar as demandas.";
            // Encerra a função porque ocorreu um erro na requisição.
            return;
        }
        // Verifica onde está a lista de demandas recebida.
        const lista = Array.isArray(dados)
            ? dados // Se dados já for um array, utiliza ele diretamente.
            // Caso contrário, verifica se existe um array dentro de dados.demandas.
            : Array.isArray(dados.demandas)
                ? dados.demandas
                // Se nenhum dos formatos for encontrado, utiliza um array vazio.

                : [];

        renderizar(lista);
        // Atualiza a mensagem de acordo com a quantidade de demandas.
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
