# Sistema de Acompanhamento de Demandas de Desenvolvimento

Aplicação académica do **Projeto Integrador II — Time 18**, criada para registar e acompanhar demandas de desenvolvimento de software. Permite gerir prioridades, responsáveis, projetos e estados, bem como comentários, histórico de alterações, pesquisa, filtros e indicadores num dashboard.

## Tecnologias

- **Frontend:** HTML, CSS e JavaScript.

- **Backend:** Node.js, TypeScript e Express.

- **Base de dados oficial:** Oracle Database.

- **Modo de demonstração:** SQLite em memória, integrado no Node.js.

## Requisitos

- Node.js **22 ou superior** e npm. O modo de demonstração utiliza o módulo `node:sqlite`, incluído no Node.js.

- Git, para clonar o repositório.

- Para a execução oficial: acesso de rede ao servidor Oracle, credenciais de uma conta de aplicação e SQL Developer (ou ferramenta equivalente) para preparar e verificar o esquema.

- Acesso à Internet para validar feriados nacionais quando é definido ou alterado um prazo.

> O modo de demonstração não necessita de Oracle. Os dados são fictícios e ficam apenas em memória.

## 1. Obter o projeto e instalar dependências

Clone o repositório e entre na pasta do projeto, que contém o `package.json`:

```bash
git clone https://github.com/PedroSanchesAgatti/PI---II---TIME-18.git
cd PI---II---TIME-18
npm ci
```

Se não tiver o Git instalado, descarregue o repositório como ZIP no GitHub, extraia-o e abra a pasta raiz do projeto num terminal.

## 2. Executar a demonstração local sem Oracle

Na pasta raiz, execute:

```bash
npm run dev:demo
```

Abra [http://localhost:3000](http://localhost:3000). O modo de demonstração inicia o servidor apenas em `127.0.0.1` e utiliza estas contas fictícias:

- **Administrador:** `admin@demo.com` — palavra-passe `Demo@123`.

- **Líder:** `lider@demo.com` — palavra-passe `Demo@123`.

- **Membro:** `membro@demo.com` — palavra-passe `Demo@123`.

Os registos são reiniciados quando o servidor pára. Este modo não lê nem grava dados no Oracle. A validação de feriados é simulada e não representa o calendário oficial completo; use a execução com Oracle para validar a integração real.

Para parar o servidor, prima `Ctrl+C` no terminal.

## 3. Configurar a ligação ao Oracle

A execução oficial usa uma base de dados Oracle acessível a partir do computador onde o backend será executado. Obtenha com o responsável pela base de dados os valores corretos para utilizador, palavra-passe e endereço de ligação. O exemplo incluído no repositório pode conter valores específicos do ambiente da equipa; confirme-os e substitua-os pelos valores autorizados para o seu ambiente.

Na pasta raiz, crie o ficheiro `.env` a partir do modelo:

**Windows PowerShell**

```
Copy-Item .env.example .env
```

**Linux ou macOS**

```bash
cp .env.example .env
```

Edite `.env` e configure, pelo menos, as seguintes variáveis:

```
ORACLE_USER=utilizador_da_aplicacao
ORACLE_PASSWORD=palavra_passe
ORACLE_CONNECT_STRING="(DESCRIPTION=(ADDRESS=(PROTOCOL=TCP)(HOST=servidor)(PORT=1521))(CONNECT_DATA=(SERVICE_NAME=servico)))"
PORT=3000
ORACLE_UPGRADE_PASSWORDS=false
```

Use o descritor fornecido pelo administrador da base de dados. Dependendo da instalação, a ligação pode usar `SERVICE_NAME` ou `SID`; não invente esses valores. Também pode ser usado o formato `host:porta/nome_do_servico`, se for o formato disponibilizado para o ambiente.

`PORT` é a porta HTTP da aplicação e, se for omitida, é usada a porta `3000`. `HOST` é opcional; por predefinição, o servidor oficial escuta apenas em `127.0.0.1`. Só altere essa exposição de rede quando a infraestrutura o exigir e estiver protegida por firewall ou proxy adequado. `COOKIE_SECURE` é opcional e deve ser definido como `true` quando a aplicação for servida por HTTPS.

O ficheiro `.env` contém segredos e não deve ser enviado para o GitHub, partilhado ou incluído em capturas de ecrã. Guarde-o na pasta raiz, ao lado do `package.json`.

## 4. Preparar o esquema Oracle

Execute os scripts na conta/esquema Oracle correto. Antes de alterar uma base de dados existente, confirme que está ligado ao esquema esperado e faça uma cópia de segurança das tabelas. Os comandos DDL Oracle podem efetuar `COMMIT` implícito; não conte com um rollback global da migração.

### Base de dados existente

1. No SQL Developer, abra a ligação autorizada ao esquema da aplicação.

1. Execute `database/verificacao-oracle.sql` (F5) e confirme o esquema, as seis tabelas e os gatilhos existentes. Reveja eventuais gatilhos de auditoria ou de regras de demandas com a equipa antes de prosseguir, para evitar duplicação ou conflito.

1. Faça uma cópia de segurança das tabelas `USUARIOS`, `PROJETOS`, `USUARIO_PROJETO`, `DEMANDAS`, `COMENTARIOS` e `HISTORICO_DEMANDAS`.

1. Execute `database/migracao-oracle.sql` (F5) na mesma ligação. **Não execute ****`database/schema-oracle.sql`**** sobre uma base de dados que já tenha tabelas.** Se ocorrer um erro, pare, examine a mensagem e confirme o estado do esquema antes de tentar novamente.

1. Volte a executar `database/verificacao-oracle.sql` e confirme que a migração terminou, que `PRAZO_FINALIZACAO` permite `NULL` e que os gatilhos `TRG_PI_DEMANDA_REGRAS` e `TRG_PI_HIST_PROTEGER` estão válidos.

A migração foi concebida para o esquema esperado pelo projeto. Não apaga tabelas nem dados, mas altera a estrutura e instala gatilhos; faça sempre a cópia de segurança e valide o resultado.

### Esquema Oracle novo e vazio

Use esta opção apenas num esquema vazio dedicado à aplicação:

1. Execute `database/schema-oracle.sql`.

1. Execute `database/migracao-oracle.sql`.

1. Execute `database/verificacao-oracle.sql` e verifique o resultado.

1. Crie os projetos necessários e as contas reais de utilizador. Os scripts SQL não criam dados de demonstração nem projetos de produção automaticamente.

## 5. Criar contas reais de utilizador

A autenticação da aplicação usa as contas da tabela `USUARIOS`; não usa o utilizador Oracle configurado em `.env` como conta de login. O utilitário abaixo cria uma conta com palavra-passe aleatória, armazenada com hash, e mostra essa palavra-passe no terminal uma única vez. Guarde-a num local seguro.

Criar um administrador sem o associar a um projeto:

```bash
npm run db:usuario -- --nome "Nome do administrador" --email admin@example.com --perfil Administrador
```

Criar um líder ou membro associado a um projeto existente (substitua `ID_DO_PROJETO` pelo ID real):

```bash
npm run db:usuario -- --nome "Nome do líder" --email lider@example.com --perfil Lider --projeto ID_DO_PROJETO
npm run db:usuario -- --nome "Nome do membro" --email membro@example.com --perfil Membro --projeto ID_DO_PROJETO
```

O utilitário liga-se à base de dados Oracle configurada em `.env`; não funciona no modo de demonstração. Para associar uma conta existente a outro projeto, reveja e utilize o modelo `database/vincular-usuario.sql`, substituindo os IDs apenas depois de os confirmar. Evite criar contas duplicadas.

`ORACLE_UPGRADE_PASSWORDS` mantém-se como `false` por predefinição. Só ative a migração automática das palavras-passe antigas para hash depois de fazer cópia de segurança e atualizar todas as instâncias da aplicação: uma versão antiga do sistema pode não conseguir autenticar palavras-passe já convertidas.

## 6. Executar a aplicação com Oracle

Depois de preparar a base de dados, configurar `.env` e confirmar que o servidor da aplicação consegue alcançar o Oracle, inicie o modo de desenvolvimento:

```bash
npm run dev
```

O backend testa a ligação ao Oracle antes de iniciar. Quando o servidor arrancar, abra [http://localhost:3000](http://localhost:3000) (ou a porta definida em `PORT`) e entre com uma conta real registada em `USUARIOS`.

A aplicação serve o frontend e a API na mesma origem. Se não conseguir ligar-se, confirme o acesso à rede/VPN, o endereço e a porta Oracle, o `SERVICE_NAME` ou `SID`, o utilizador, a palavra-passe e as permissões sobre as tabelas.

Para uma execução compilada:

```bash
npm run build
npm start
```

`npm run build` compila o backend TypeScript para `dist/`. `npm start` executa essa compilação e requer o `.env` válido e uma ligação Oracle acessível.

## 7. Testes e validação

Execute os testes automatizados do modo de demonstração com:

```bash
npm run test:demo
```

Para validar a compilação sem iniciar o servidor:

```bash
npm run build
```

Os testes automáticos cobrem fluxos HTTP no modo de demonstração; não substituem testes de integração com Oracle nem validam a resposta real da API de feriados. Para validar a execução oficial, teste com contas e dados autorizados os perfis, o fluxo de estados, os comentários, o histórico e os prazos.

## Notas de operação e segurança

- A validação de feriados usa a BrasilAPI e requer Internet ao definir ou alterar um prazo. Se o serviço estiver indisponível, essa operação pode falhar. No modo demo, a verificação é simulada.

- As sessões expiram após oito horas e são guardadas no servidor; reiniciar o processo termina as sessões existentes.

- Em produção, use HTTPS, defina `COOKIE_SECURE=true` e não exponha diretamente o servidor sem os controlos de rede apropriados.

- Não altere demandas diretamente por SQL enquanto o sistema estiver em uso. O backend regista a autoria e o histórico nas operações feitas pela aplicação.

- Nunca publique credenciais reais, palavras-passe geradas ou ficheiros `.env`.

## Equipa e contexto académico

**PI — II — Time 18**

- Gabriel Castro Alves

- Hyan Victor Sedia dos Santos

- Júlia Andrade Guarnieri

- Larissa Souza Quito Sampaio

- Pedro Henrique Sanches Agatti Godoy

Projeto desenvolvido no componente curricular **Projeto Integrador II**, do curso de **Engenharia de Software** da **PUC-Campinas**, no 2.º semestre do 1.º ano, em 2026, sob orientação da Profa. Renata Antonia Tadeu Arantes.

---

Projeto desenvolvido para fins académicos.
