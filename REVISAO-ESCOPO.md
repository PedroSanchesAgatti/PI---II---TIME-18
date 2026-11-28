# Revisão do escopo — Time 18

Alterações sobre o ZIP original, preservando páginas, identidade visual, rotas e integração Oracle. Esta revisão não é uma certificação de conformidade com o banco real.

| Item do documento | Situação no código revisado |
|---|---|
| 2.1 Autenticação e perfis | Sessão no servidor, controle das rotas e vínculo com projetos. Testar os usuários e perfis reais. |
| 2.2.1–2.2.4 Tipos, prioridades, status e ciclo | Mantidos, com autorização do backend e transições por perfil. |
| 2.2.5 Informações da demanda | Prazo opcional e consulta de feriados nacionais no modo Oracle; verificar nulabilidade e defaults no banco existente. |
| 2.2.6 Comentários | Autoria derivada da sessão; data e horário dependem do default do banco. |
| 2.2.7 Histórico | Autoria derivada da sessão, inclusive no cancelamento; registros preservados. |
| 2.2.8–2.2.9 CRUD e listagem | Mantidos, sem exclusão física, com acesso por projeto. |
| 2.3 Filtros, buscas e ordenação | Mantidos três filtros, busca textual e ordem por urgência. |
| 2.4 Dashboard | Dez indicadores, atualização ao voltar à aba e a cada 60 segundos, janela de hoje a sete dias. |
| 3 Ambiente | Node/TypeScript/Express/Oracle mantidos; SQLite em memória somente para demonstração local. |
| 4.4 README | Instruções de instalação, configuração e teste adicionadas. |
| 4.1–4.3, 4.5–4.8 e 5.9 | Conferir no GitHub/Canvas, autoria real, esforço, reuniões, convites, tag e preparação da banca. Não verificáveis apenas pelo ZIP. |

## Revisão adicional (SQL oficial informado pela equipe)

- A migração incremental corrige `PRAZO_FINALIZACAO NOT NULL`, amplia os dois campos de histórico a 4000 bytes, acrescenta índices e instala gatilhos para status inicial, transições, datas automáticas e proteção contra exclusão física e alteração de histórico. Não altera dados existentes. O histórico com autoria continua sendo escrito na transação do backend, evitando duplicidade por gatilho.
- As rotas limitam textos a tamanhos compatíveis com o esquema fornecido (150 bytes para título, 2000 para descrição e comentário), verificam responsáveis por projeto, protegem mudanças concorrentes com bloqueio de linha no Oracle e tratam erros de sessão. A seleção no frontend segue o projeto escolhido.
- Foi incluído utilitário de criação de contas reais com senha aleatória e hash scrypt, e opção de migrar senhas legadas no login. O SQL fornecido contém apenas o administrador; a existência de outros usuários e vínculos no banco real precisa ser confirmada.
- A configuração de exemplo utiliza o SID xe confirmado na conversa; o .env real não foi incluído.

## Validações realizadas

Verificação sintática dos JavaScript e transpile dos 12 arquivos TypeScript, incluindo testes e utilitário. Teste direto das rotas e middleware com SQLite de demonstração e adaptadores de Express/oracledb: autenticação, escopo, dashboard, prazo nulo, feriado simulado, transições, comentários, histórico, cancelamento, edição de descrição de 1000 bytes, rejeição de título excessivo e associação de responsável por projeto. A instalação offline das dependências reais falhou por ausência de pacotes no cache. Não foram executados `npm run build` com tipos reais, os testes HTTP, o navegador, o Oracle da PUC ou a API BrasilAPI real. A equipe deve realizar essas verificações antes da entrega.

## Cuidados

Use `database/verificacao-oracle.sql` antes e depois de `database/migracao-oracle.sql`, após backup e revisão de gatilhos existentes. Não execute `schema-oracle.sql` sobre o banco existente. DDL Oracle faz commit implícito. Alterações diretas via SQL não geram histórico com autoria; realize as operações pela aplicação. Os gatilhos requerem privilégio de criação no esquema. Confirme autores reais dos arquivos e exigências Git/GitHub/Canvas antes da banca. Não publique .env nem senhas. O script não foi executado no banco oficial.
