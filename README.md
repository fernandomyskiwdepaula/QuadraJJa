# QuadraJá

QuadraJá é uma plataforma para reserva de quadras esportivas. O sistema reúne em um só lugar proprietários de espaços e clientes: os proprietários cadastram suas quadras com fotos, preço por hora, piso, comodidades e horário de funcionamento; os clientes pesquisam por cidade, esporte e preço, favoritam quadras, reservam horários, pagam e avaliam a experiência depois do jogo, além de um formulário "Anuncie seu espaço" para que novos locais se candidatem a entrar no sistema.

```
navegador (fetch)  →  server/index.js (Express, rotas /api/...)  →  data/quadras.db (SQLite)
```

## Tecnologias utilizadas

O banco de dados foi escrito em SQL no dialeto do SQLite, e por isso faz uso de recursos como AUTOINCREMENT, datetime('now'), gatilhos (triggers) e uma view de consulta. As demais tecnologias do projeto são:

| Camada | Tecnologia |
|---|---|
| Back-end | **Node.js 22.13+** e **Express 5** (servidor e API REST) |
| Banco de dados | **SQLite**, usando o módulo `node:sqlite` que já vem dentro do Node (não precisa instalar nem compilar nada) |
| Front-end | **HTML5**, **JavaScript puro** (sem framework), **Tailwind CSS** (via CDN) e CSS próprio |
| Ícones e fontes | **Lucide** (ícones) e **Google Fonts** (Barlow e Big Shoulders Display) |
| Imagens | Ilustrações das quadras geradas em **SVG** pelo próprio navegador |

As ferramentas de apoio ao desenvolvimento são o **VS Code**, o **Git** e o **GitHub**.

## Como executar

**Pré-requisito:** Node.js **22.13 ou mais novo**. Baixe a versão LTS em [nodejs.org](https://nodejs.org) e confira com `node --version`.

Para rodar o projeto, clone o repositório em `https://github.com/SEU-USUARIO/NOME-DO-REPOSITORIO` (ou baixe o ZIP pelo botão *Code → Download ZIP* e extraia), entre na pasta do projeto, a que contém o `package.json`, e instale as dependências:

```bash
git clone https://github.com/SEU-USUARIO/NOME-DO-REPOSITORIO
cd NOME-DO-REPOSITORIO
npm install
```

Em seguida, crie o banco de dados e inicie a aplicação:

```bash
npm run seed     # cria data/quadras.db executando server/schema.sql e carrega os dados de exemplo
npm start        # sobe o servidor em http://localhost:3000
```

Abra **http://localhost:3000** no navegador. Não abra os arquivos `.html` direto pelo explorador de arquivos nem pelo Live Server: sem o servidor Node, a página mostra um aviso e não carrega as quadras.

**Observações:**

- `npm install` e `npm run seed` são feitos uma única vez. Depois basta `npm start`. Para parar o servidor, use `Ctrl + C`.
- No Windows, se o PowerShell bloquear o `npm` com a mensagem *"a execução de scripts foi desabilitada neste sistema"*, rode uma vez `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` e repita o comando.
- Rodar `npm run seed` de novo **apaga e recria o banco**, inclusive as reservas feitas durante os testes.

### Como testar

1. Na página inicial, escolha um esporte ou use a barra de busca. A lista abre com filtros por esporte, piso, comodidades, preço, nota e disponibilidade.
2. Abra uma quadra, escolha o dia, a duração (1 a 3 horas) e o horário e clique em **Reservar agora**.
3. Recarregue a página: o horário continua riscado, porque a reserva foi gravada no banco.
4. Preencha o formulário **Cadastre seu espaço** na página inicial para gravar um pedido de anúncio.

## Banco de dados

A estrutura do banco foi pensada para cobrir todo o fluxo da plataforma. Existe uma tabela central de usuários, que se especializa em três papéis: proprietário (identificado por CNPJ e com indicação de verificação), instrutor (com formação, CPF e esporte) e cliente (com seus esportes favoritos). As quadras ficam ligadas a um proprietário, a um esporte, a um tipo de piso e a uma cidade, e podem ter várias comodidades, várias fotos e um horário de funcionamento para cada dia da semana. As reservas guardam o valor, a taxa de serviço e o status (pendente, confirmada, cancelada ou concluída), e cada hora reservada é registrada separadamente, com uma restrição que impede duas reservas no mesmo horário da mesma quadra. O pagamento (Pix, crédito ou débito) e a avaliação com nota de 1 a 5 estão ligados a cada reserva. Dois gatilhos automatizam regras importantes: quando uma reserva é cancelada, as horas dela são liberadas, e quando um pagamento é confirmado, a reserva passa para o status de confirmada. Por fim, a view v_quadra junta os dados da quadra com cidade, esporte, piso, dono, nota média, total de avaliações e taxa de serviço, facilitando as buscas.

O script completo está em `server/schema.sql`. Além disso, o banco inclui aulas com instrutores, torneios com times, inscrições, chaveamento e partidas, e o formulário de candidatura de novos espaços (`cadastro_espaco`).

**Detalhes do SQLite que o projeto respeita:**

- `AUTOINCREMENT` só funciona em colunas declaradas como `INTEGER PRIMARY KEY` (com `INT` o script dá erro).
- As chaves estrangeiras (e o `ON DELETE CASCADE`) só valem com `PRAGMA foreign_keys = ON;`. O script começa com essa linha e o `server/db.js` liga o recurso em toda conexão.
- Datas e horas são guardadas como texto (`AAAA-MM-DD` e hora inteira), e valores em reais como `DECIMAL`.

**Dados de exemplo (`npm run seed`):** o seed cria 30 quadras, 7 proprietários verificados, um cliente de demonstração, cerca de 3,4 mil avaliações e a agenda ocupada de hoje até 60 dias à frente.

### O que vem do banco em cada tela

| Tela | Dado | Tabela / view |
|---|---|---|
| Home, busca e detalhe | quadras, preço, dono, nota média, nº de avaliações | `v_quadra` |
| Cards e filtros | comodidades | `quadra_comodidade` |
| Cards ("Vago hoje") e agenda da quadra | horários ocupados | `reserva_hora` |
| Botão **Reservar agora** | grava reserva, horas e pagamento (o gatilho confirma a reserva) | `reserva`, `reserva_hora`, `pagamento` |
| Formulário **Cadastre seu espaço** | grava o pedido de anúncio | `cadastro_espaco` |

## API

| Método e rota | O que faz |
|---|---|
| `GET /api/quadras` | todas as quadras ativas, com comodidades e horários livres de hoje |
| `GET /api/quadras/:id/ocupacao?data=AAAA-MM-DD` | horas ocupadas daquele dia |
| `POST /api/reservas` | cria a reserva: `{quadra, data, hora_inicio, duracao_horas, forma_pagamento}`. Devolve `409` se o horário já foi reservado |
| `POST /api/cadastro-espaco` | grava a candidatura: `{nome_espaco, id_esporte, cidade, preco_hora, email, whatsapp}` |

A reserva roda em uma **transação**: reserva, horas e pagamento são gravados juntos ou nada é gravado. Se duas pessoas tentarem o mesmo horário, a restrição `UNIQUE (id_quadra, data, hora)` derruba a segunda e o sistema responde `409`. Todas as consultas usam parâmetros (`?`), o que impede SQL injection.

## Estrutura de pastas

```
.
├── package.json        dependências (Express) e comandos npm run seed / npm start
├── README.md
├── server/             back-end e banco
│   ├── schema.sql      estrutura do banco: tabelas, índices, gatilhos e a view v_quadra
│   ├── seed.js         recria o banco e carrega os dados de exemplo  (npm run seed)
│   ├── mock-data.js    dados de exemplo usados pelo seed (quadras, esportes, pisos, cidades)
│   ├── db.js           abre o SQLite com foreign_keys ligado e oferece transações
│   └── index.js        servidor Express: serve o site e expõe a API (/api/...)
├── public/             front-end (servido pelo Express)
│   ├── index.html      página inicial
│   ├── busca.html      lista de quadras com filtros
│   ├── quadra.html     detalhe da quadra e reserva
│   ├── css/styles.css  estilos próprios (complementam o Tailwind)
│   └── js/
│       ├── api.js      busca as quadras na API e entrega ao restante do site
│       ├── data.js     esportes, pisos, comodidades, cidades e ilustrações SVG
│       ├── app.js      componentes compartilhados (cabeçalho, rodapé, cards, busca, modais)
│       ├── home.js     lógica da página inicial e do formulário "Anuncie seu espaço"
│       ├── search.js   filtros, ordenação, paginação e mapa da página de busca
│       ├── detail.js   página da quadra: calendário, horários e reserva
│       └── tw-config.js  cores e fontes do Tailwind
└── data/               criada pelo seed; guarda o arquivo quadras.db (não vai para o Git)
```

## Equipe e responsabilidades

Davi foi responsável pelo back-end do projeto. Coube a ele desenvolver a lógica do servidor, implementar as regras de negócio da plataforma, como cadastro, reservas e pagamentos, criar as rotas que conectam o sistema ao banco de dados e fazer a comunicação entre o back-end e o front-end.

Fernando atuou em três frentes: back-end, front-end e QA. No back-end, apoiou o desenvolvimento da lógica do servidor e das integrações. No front-end, construiu as telas e a interface com a qual o usuário interage. Como responsável pela garantia de qualidade, testou as funcionalidades, identificou e corrigiu erros e validou o funcionamento geral do sistema antes da entrega.

Marco ficou com a modelagem e o banco de dados. Ele elaborou o MER (Modelo Entidade-Relacionamento), definindo as entidades, os atributos e os relacionamentos, e escreveu todo o SQL do projeto: a criação das tabelas, as chaves primárias e estrangeiras, as restrições de validação, os índices de busca, os gatilhos de cancelamento e de confirmação de pagamento e a view que reúne as informações das quadras.

João Pedro cuidou da elaboração dos slides e do desenvolvimento de ideias. Foi ele quem ajudou a idealizar o conceito do projeto e a definir o direcionamento das funcionalidades, além de montar a apresentação.

Leandro foi responsável pelos slides, criando e organizando o material usado na apresentação do projeto.

## Considerações finais

O resultado é uma aplicação que funciona de ponta a ponta: o site lê as quadras do banco, mostra a agenda real de cada espaço, grava reservas e pagamentos com transação e impede reservas duplicadas no mesmo horário. As regras do SQL (restrições, gatilhos e a view v_quadra) estão ativas de verdade, e não apenas no papel.

Entre os desafios da equipe estiveram transformar um protótipo que usava dados fixos no navegador em um sistema ligado a um banco de verdade, ajustar o SQL às particularidades do SQLite (como o `INTEGER PRIMARY KEY AUTOINCREMENT` e as chaves estrangeiras desligadas por padrão), garantir que dois clientes não reservem o mesmo horário e corrigir detalhes de interface, como o cabeçalho e a barra de busca que não ficavam fixos ao rolar a página.

**O que ainda é simulado:**

- **Login e cadastro de usuário:** o modal de entrar é apenas visual. Toda reserva é gravada no "Cliente Demonstração" (`cliente@quadraja.demo`).
- **Favoritos** ficam no `localStorage` do navegador, porque dependem de login.
- **Pagamento:** a reserva já nasce paga (Pix), sem integração com um meio de pagamento real.
- **Fotos, distância e posição no mapa** são ilustrativas (geradas no navegador).
- **Formulário "Anuncie seu espaço":** grava o pedido em `cadastro_espaco`, mas ainda não existe uma tela para analisar e aprovar os pedidos.

**Possíveis melhorias futuras:**

- Login e cadastro reais, guardando `senha_hash` com bcrypt, e reservas no nome do usuário logado.
- Pagamento real com Pix e cartão, e uso da tabela `pagamento` com os estados `falhou` e `reembolsado`.
- Painel do proprietário para aprovar os pedidos de `cadastro_espaco`, cadastrar quadras, enviar fotos e definir o horário de funcionamento.
- Telas para avaliar a quadra depois do jogo, e para aulas com instrutores, torneios e times (as tabelas já existem no banco).
- Favoritos salvos no banco, cancelamento de reservas pelo site (que já libera os horários pelo gatilho) e uma busca por proximidade real, com mapa.

Projeto desenvolvido por Davi, Fernando, Marco, João Pedro e Leandro.
