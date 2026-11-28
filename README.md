# Sistema de Acompanhamento de Demandas de Desenvolvimento

## Sobre o Projeto

O **Sistema de Acompanhamento de Demandas de Desenvolvimento** é uma aplicação desenvolvida como parte do componente curricular **Projeto Integrador II**. Seu objetivo é facilitar o cadastro, a organização e o acompanhamento de demandas relacionadas ao desenvolvimento de projetos de software.

A plataforma permite registrar demandas, definir prioridades, acompanhar seus status, atribuir responsáveis e consultar o histórico de alterações, contribuindo para uma melhor organização e gestão das atividades da equipe.

## Funcionalidades

- Cadastro e consulta de demandas.
- Edição de informações das demandas.
- Definição de tipos e prioridades.
- Atribuição de responsáveis e projetos.
- Atualização e acompanhamento do status das demandas.
- Registro de comentários.
- Histórico de alterações.
- Filtros, pesquisa e ordenação de demandas.
- Dashboard com indicadores e informações gerais.
- Controle de acesso conforme o perfil do usuário.

## Tecnologias Utilizadas

- **Frontend:** HTML, CSS e JavaScript.
- **Backend:** Node.js, TypeScript e Express.
- **Banco de Dados:** Oracle Database.
- **Controle de Versão:** Git e GitHub.

## Equipe de Desenvolvimento

**PI - II - TIME 18**

### Integrantes

- Gabriel Castro Alves
- Hyan Victor Sedia dos Santos
- Júlia Andrade Guarnieri
- Larissa Souza Quito Sampaio
- Pedro Henrique Sanches Agatti Godoy

## Informações Acadêmicas

| Informação | Descrição |
|---|---|
| Componente Curricular | Projeto Integrador II |
| Instituição | Pontifícia Universidade Católica de Campinas (PUC-Campinas) |
| Curso | Engenharia de Software |
| Semestre | 2º Semestre – 1º Ano |
| Professora Orientadora | Profa. Renata Antonia Tadeu Arantes |
| Local | Campinas – SP |
| Ano | 2026 |

---

**Projeto desenvolvido para fins acadêmicos como parte das atividades do curso de Engenharia de Software.**

## Instalação e execução — Windows / VS Code

Abra a pasta raiz (onde está o `package.json`) no VS Code. Utilize Node.js 24 LTS (o modo de demonstração utiliza `node:sqlite`). No terminal:

```powershell
npm install
```

### Demonstração local, sem Oracle

```powershell
npm run dev:demo
```

Abra **http://localhost:3000**. Use uma das contas fictícias:

| Perfil | E-mail | Senha |
|---|---|---|
| Administrador | admin@demo.com | Demo@123 |
| Líder | lider@demo.com | Demo@123 |
| Membro | membro@demo.com | Demo@123 |

O banco em memória é descartável, reiniciado quando o servidor reinicia. Não envia nada ao Oracle. A validação de feriados usa um conjunto fixo simulado nesse modo; não é o calendário completo. O dashboard apresenta prazos entre hoje e os próximos sete dias inclusive; exclui concluídas, canceladas e atrasadas. O modo demo não substitui o teste da entrega com o Oracle.

### Execução oficial com Oracle (banco existente)

1. Pare o servidor antigo. Guarde uma cópia do projeto anterior, incluindo o `.env` que já funciona (não publique esse arquivo).
2. No SQL Developer, use a conexão **PI**; confira o usuário, faça backup das seis tabelas e verifique os gatilhos existentes com `database/verificacao-oracle.sql` (F5). Se já houver gatilhos de auditoria ou de regras das demandas, revise-os com a equipe antes de instalar outros; não desabilite nem apague automaticamente gatilhos existentes.
3. Execute **`database/migracao-oracle.sql`** (F5) nessa mesma conexão. Não execute `schema-oracle.sql` sobre o banco existente. A migração mantém os registros, torna o prazo opcional, amplia o histórico, cria índices e protege o ciclo de vida e a preservação do histórico. DDL Oracle implica commit; se ocorrer erro, pare, examine o resultado e consulte a equipe antes de repetir.
4. Rode novamente `database/verificacao-oracle.sql`. Confirme `NULLABLE=Y` para PRAZO_FINALIZACAO, capacidade de 4000 bytes no histórico e os dois gatilhos novos habilitados e válidos.
5. Copie o `.env` que funcionou anteriormente para a nova pasta (raiz que contém package.json). Se não tiver, copie `.env.example` para `.env`, preencha ORACLE_USER e ORACLE_PASSWORD. A conexão da equipe confirmada anteriormente usa host 172.16.12.14, porta 1521, SID xe, descritor completo em `.env.example`.
6. Execute `npm install` e `npm run dev`. Acesse http://localhost:3000. Use o login real cadastrado na tabela USUARIOS, diferente das credenciais do SQL Developer.
7. A BrasilAPI precisa de internet para validar novos prazos; se estiver indisponível, a operação que define um prazo será bloqueada. Cadastro sem prazo e alterações sem mudança do prazo não dependem da API.

**Banco novo, vazio:** apenas nesse caso execute `database/schema-oracle.sql`, depois `database/migracao-oracle.sql`. Cadastre os projetos necessários no SQL Developer e os usuários reais. Não execute o script de criação sobre o esquema existente.

### Usuários e vínculos

O script original fornecido contém apenas um INSERT de administrador. Confira os perfis reais usando `database/verificacao-oracle.sql`. Se faltarem contas de líder ou membro, a equipe pode criar contas reais com o utilitário abaixo (não usa senha em texto puro e imprime uma senha aleatória). Use o ID verdadeiro do projeto e e-mail/nome reais; os valores abaixo são apenas exemplos, não são executados automaticamente.

```powershell
npm run db:usuario -- --nome "Nome do líder" --email lider@example.com --perfil Lider --projeto 1
npm run db:usuario -- --nome "Nome do membro" --email membro@example.com --perfil Membro --projeto 1
```

Para vincular usuários já existentes a outros projetos, use `database/vincular-usuario.sql`, editando os IDs. Não crie contas duplicadas. Para migrar senhas antigas para hash scrypt após login, configure `ORACLE_UPGRADE_PASSWORDS=true` no `.env` **somente depois de backup e de substituir a versão antiga em todos os ambientes**. A nova versão continua aceitando as senhas anteriores e as armazenadas com hash; a versão antiga não consegue autenticar senhas já convertidas. Troque a senha inicial de administrador divulgada anteriormente por uma senha privada conforme o procedimento da equipe.

### Validação antes da banca

- `npm run build` verifica a compilação TypeScript; `npm start` executa o build.
- `npm run test:demo` executa testes HTTP locais (porta 3391) com banco em memória. Não testa PL/SQL nem BrasilAPI real.
- Teste manualmente no Oracle os três perfis, o ciclo de status, o cadastro sem prazo, a recusa de feriado, a edição de descrição com mais de 500 bytes, a persistência, o histórico e o dashboard.
- Sessões ficam no servidor e expiram após oito horas ou reinício. Use HTTPS e COOKIE_SECURE=true em implantação HTTPS. A autorização de projeto e o histórico são aplicados nas rotas; alterações feitas diretamente por SQL não ganham autoria automaticamente. Não use DML direto para alterar demandas durante o uso do sistema.
- Confirme e preencha os autores reais nos cabeçalhos; mantenha o histórico Git, confira o nome do repositório e registros no GitHub Projects, e crie a tag `1.0.0-final` após validação.
