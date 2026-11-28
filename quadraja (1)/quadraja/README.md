# QuadraJá

Site de reserva de quadras por hora. O front-end (HTML + Tailwind + JS) conversa com um
servidor Node que guarda tudo num banco **SQLite** (o SQLite embutido do próprio Node, sem instalar nada extra).

```
navegador (fetch)  →  server/index.js (Express, /api/...)  →  data/quadras.db (SQLite)
```

## Como rodar

Precisa de **Node 22.13 ou mais novo** (baixe a versão LTS em nodejs.org; confira com `node --version`). Na pasta do projeto:

```bash
npm install
npm run seed     # cria data/quadras.db a partir de server/schema.sql e carrega os dados de exemplo
npm start        # abre em http://localhost:3000
```

Abra **http://localhost:3000**. Não abra os `.html` direto pelo explorador de arquivos:
sem o servidor a página mostra um aviso e não carrega as quadras.

## Estrutura

```
server/
  schema.sql      estrutura do banco (tabelas, triggers, view v_quadra)
  seed.js         recria o banco e carrega os dados  (npm run seed)
  mock-data.js    os dados de exemplo que o seed usa (antigo data.js)
  db.js           abre o SQLite com foreign_keys = ON
  index.js        servidor Express + rotas da API
public/
  index.html, busca.html, quadra.html
  css/styles.css
  js/api.js       NOVO: busca as quadras na API e preenche COURTS
  js/data.js      esportes, pisos, comodidades, cidades e as ilustrações SVG
  js/app.js, home.js, search.js, detail.js
```

## O que vem do banco

| Tela | Dado | Tabela / view |
|---|---|---|
| Home, busca, detalhe | lista de quadras, preço, dono, nota média, nº de avaliações | `v_quadra` |
| Cards | comodidades | `quadra_comodidade` |
| Cards ("Vago hoje") e agenda da quadra | horários ocupados | `reserva_hora` |
| Botão **Reservar agora** | grava reserva + pagamento (o trigger confirma a reserva) | `reserva`, `reserva_hora`, `pagamento` |
| Formulário **Cadastre seu espaço** | grava o pedido | `cadastro_espaco` |

## API

| Método e rota | O que faz |
|---|---|
| `GET /api/quadras` | todas as quadras ativas, com comodidades e horários livres de hoje |
| `GET /api/quadras/:id/ocupacao?data=AAAA-MM-DD` | horas ocupadas daquele dia |
| `POST /api/reservas` | `{quadra, data, hora_inicio, duracao_horas, forma_pagamento}`. Devolve `409` se o horário já foi reservado |
| `POST /api/cadastro-espaco` | `{nome_espaco, id_esporte, cidade, preco_hora, email, whatsapp}` |

## Limitações (ainda simuladas)

- **Login e cadastro de usuário**: o modal continua de mentira. Toda reserva é gravada no
  cliente "Cliente Demonstração" (`cliente@quadraja.demo`). O próximo passo natural é criar
  `POST /api/login` e `/api/cadastro` (guardando `senha_hash` com bcrypt) e usar o id do usuário logado.
- **Favoritos** continuam no `localStorage` do navegador, porque dependem de login.
- **Fotos, distância e posição no mapa** são ilustrativas (geradas no navegador).
- **Pagamento** é simulado: a reserva já nasce paga (Pix).
- A agenda ocupada do seed cobre hoje + 60 dias. Rode `npm run seed` de novo para renovar
  (isso **apaga** o banco, inclusive reservas feitas por você).
- O número de avaliações e a nota média agora são calculados da tabela `avaliacao`
  (o seed cria avaliações para reproduzir os números do protótipo).

## Ver o banco

```bash
sqlite3 data/quadras.db
sqlite> SELECT nome, preco_hora, nota_media FROM v_quadra ORDER BY nota_media DESC LIMIT 5;
sqlite> SELECT * FROM cadastro_espaco;
```
Ou use o app gratuito **DB Browser for SQLite** e abra `data/quadras.db`.
