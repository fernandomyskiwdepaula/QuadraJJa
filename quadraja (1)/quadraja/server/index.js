/**
 * index.js — servidor Express: serve o site (public/) e a API (/api/...)
 *   npm start   →   http://localhost:3000
 *
 * Todo SQL usa "?" (consulta parametrizada): os valores nunca são
 * concatenados na string, então não há SQL injection.
 */
const path = require('path');
const fs = require('fs');
const express = require('express');
const { abrir, transacao, ehRestricao, DB_PATH } = require('./db');

if (!fs.existsSync(DB_PATH)) {
  console.error(`Banco não encontrado em ${DB_PATH}.\nRode primeiro:  npm run seed`);
  process.exit(1);
}
const db = abrir();
const app = express();
app.use(express.json());

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const hojeISO = () => iso(new Date());
const OPEN_HOUR = 7, CLOSE_HOUR = 23;   // início possível: 7h até 22h
const FATOR_TAXA = 0.07;

/* ------------------------------------------------------------------ QUADRAS */
const qQuadras = db.prepare('SELECT * FROM v_quadra WHERE ativa = 1 ORDER BY id_quadra');
const qComodidades = db.prepare('SELECT id_quadra, id_comodidade FROM quadra_comodidade');
const qOcupadas = db.prepare('SELECT hora FROM reserva_hora WHERE id_quadra = ? AND data = ? ORDER BY hora');
const qOcupadasHoje = db.prepare('SELECT id_quadra, hora FROM reserva_hora WHERE data = ? AND hora BETWEEN 17 AND 22');

// Lista todas as quadras (a página filtra/ordena no navegador, como antes)
app.get('/api/quadras', (req, res) => {
  const comod = {};
  qComodidades.all().forEach(r => (comod[r.id_quadra] ||= []).push(r.id_comodidade));

  const ocup = {};
  qOcupadasHoje.all(hojeISO()).forEach(r => (ocup[r.id_quadra] ||= new Set()).add(r.hora));
  const agora = new Date().getHours();

  const lista = qQuadras.all().map(q => {
    const slots = [];                                  // "vago hoje": 17h–22h livres e futuros
    for (let h = 17; h <= 22; h++) if (h > agora && !ocup[q.id_quadra]?.has(h)) slots.push(h);
    return { ...q, comodidades: comod[q.id_quadra] || [], slots };
  });
  res.json(lista);
});

// Horas ocupadas de uma quadra em uma data
app.get('/api/quadras/:id/ocupacao', (req, res) => {
  const { data } = req.query;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data || '')) return res.status(400).json({ erro: 'Informe ?data=AAAA-MM-DD' });
  res.json({ horas: qOcupadas.all(+req.params.id, data).map(r => r.hora) });
});

/* ------------------------------------------------------------------ RESERVA */
const qQuadraPreco = db.prepare('SELECT id_quadra, preco_hora FROM quadra WHERE id_quadra = ? AND ativa = 1');
const qClienteDemo = db.prepare("SELECT id_usuario FROM usuario WHERE email = 'cliente@quadraja.demo'");
const insReserva = db.prepare(`INSERT INTO reserva
  (id_quadra, id_cliente, data, hora_inicio, duracao_horas, valor, taxa_servico, valor_total)
  VALUES (?,?,?,?,?,?,?,?)`);
const insHora = db.prepare('INSERT INTO reserva_hora (id_reserva, id_quadra, data, hora) VALUES (?,?,?,?)');
const insPagamento = db.prepare('INSERT INTO pagamento (id_reserva, forma_pagamento, valor) VALUES (?,?,?)');
const pagar = db.prepare("UPDATE pagamento SET status = 'pago', data_pagamento = datetime('now') WHERE id_reserva = ?");
const qReserva = db.prepare('SELECT id_reserva, status, valor, taxa_servico, valor_total FROM reserva WHERE id_reserva = ?');

// Tudo ou nada: se um horário já estiver ocupado, o UNIQUE de reserva_hora
// derruba a transação inteira e nada é gravado.
const criarReserva = transacao(db, ({ quadra, data, inicio, duracao, forma }) => {
  const q = qQuadraPreco.get(quadra);
  if (!q) throw Object.assign(new Error('Quadra não encontrada'), { http: 404 });
  const cliente = qClienteDemo.get().id_usuario;       // login ainda é simulado no site
  const valor = q.preco_hora * duracao;
  const taxa = Math.round(valor * FATOR_TAXA);
  const id = insReserva.run(quadra, cliente, data, inicio, duracao, valor, taxa, valor + taxa).lastInsertRowid;
  for (let h = inicio; h < inicio + duracao; h++) insHora.run(id, quadra, data, h);
  insPagamento.run(id, forma, valor + taxa);
  pagar.run(id);                                       // o trigger muda a reserva para 'confirmada'
  return qReserva.get(id);
});

app.post('/api/reservas', (req, res) => {
  const b = req.body || {};
  const quadra = +b.quadra, inicio = +b.hora_inicio, duracao = +b.duracao_horas;
  const forma = b.forma_pagamento || 'pix';
  if (!Number.isInteger(quadra) || !Number.isInteger(inicio) || !Number.isInteger(duracao))
    return res.status(400).json({ erro: 'Dados da reserva inválidos' });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.data || '') || b.data < hojeISO())
    return res.status(400).json({ erro: 'Data inválida' });
  if (duracao < 1 || duracao > 3 || inicio < OPEN_HOUR || inicio + duracao > CLOSE_HOUR)
    return res.status(400).json({ erro: 'Horário fora do funcionamento (7h às 23h, de 1 a 3 horas)' });
  if (!['pix', 'credito', 'debito'].includes(forma))
    return res.status(400).json({ erro: 'Forma de pagamento inválida' });
  try {
    const r = criarReserva({ quadra, data: b.data, inicio, duracao, forma });
    res.status(201).json(r);
  } catch (e) {
    if (e.http) return res.status(e.http).json({ erro: e.message });
    if (ehRestricao(e)) return res.status(409).json({ erro: 'Esse horário acabou de ser reservado por outra pessoa' });
    console.error(e);
    res.status(500).json({ erro: 'Erro no servidor' });
  }
});

/* ------------------------------------------------- "ANUNCIE SEU ESPAÇO" */
const insCadastro = db.prepare(`INSERT INTO cadastro_espaco
  (nome_espaco, id_esporte, cidade, preco_hora, email, whatsapp) VALUES (?,?,?,?,?,?)`);

app.post('/api/cadastro-espaco', (req, res) => {
  const b = req.body || {};
  const preco = +b.preco_hora;
  if (!b.nome_espaco?.trim() || !b.cidade?.trim() || !/^\S+@\S+\.\S+$/.test(b.email || ''))
    return res.status(400).json({ erro: 'Preencha nome, cidade e um e-mail válido' });
  if (!(preco >= 10)) return res.status(400).json({ erro: 'O preço por hora mínimo é R$ 10' });
  try {
    const r = insCadastro.run(b.nome_espaco.trim(), b.id_esporte, b.cidade.trim(), preco, b.email.trim(), b.whatsapp || null);
    res.status(201).json({ id: r.lastInsertRowid });
  } catch (e) {
    if (ehRestricao(e)) return res.status(400).json({ erro: 'Esporte inválido' });
    console.error(e);
    res.status(500).json({ erro: 'Erro no servidor' });
  }
});

/* ------------------------------------------------------------ SITE ESTÁTICO */
app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`QuadraJá no ar: http://localhost:${PORT}`));
