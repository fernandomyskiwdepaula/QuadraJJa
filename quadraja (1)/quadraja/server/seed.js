/**
 * seed.js — cria o banco do zero a partir do schema.sql e carrega os dados.
 *   npm run seed
 *
 * Os dados vêm de server/mock-data.js (cópia do antigo data.js).
 * ATENÇÃO: apaga o banco anterior. Os horários ocupados são gerados para
 * hoje + 60 dias; rode o seed de novo de vez em quando para renovar a agenda.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { DatabaseSync } = require('node:sqlite');
const { DB_PATH, transacao } = require('./db');

// ---- 1) carrega os dados fictícios ---------------------------------------
const src = fs.readFileSync(path.join(__dirname, 'mock-data.js'), 'utf8');
const { SPORTS, FLOORS, AMENITIES, CITIES, COURTS, OWNERS } = vm.runInNewContext(
  src + '\n;({ SPORTS, FLOORS, AMENITIES, CITIES, COURTS, OWNERS })',
  { encodeURIComponent, Math, Number, String, Array, Object, JSON }
);

// ---- 2) recria o banco ------------------------------------------------------
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
for (const ext of ['', '-wal', '-shm']) fs.rmSync(DB_PATH + ext, { force: true });
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON');
db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));

// ---- utilidades -------------------------------------------------------------
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const taxa = preco => Math.round(preco * 0.07);
// mesma função de hash que o antigo detail.js usava para simular a agenda
function hashBusy(courtId, data, hora) {
  let h = 0;
  for (const ch of `${courtId}-${data}-${hora}`) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 100 < 38;
}
const COMENTARIOS = [
  'Quadra bem cuidada e iluminação excelente. O atendimento resolveu tudo rápido.',
  'Boa estrutura. O vestiário poderia ter mais ganchos, mas o resto é ótimo.',
  'Reservamos para o racha da firma e foi tudo tranquilo. Vamos voltar.',
  'Fácil de achar, tem estacionamento e o piso está em ótimo estado.'
];

const hoje = new Date();
const DIAS_AGENDA = 60;

const seed = transacao(db, () => {
  // ---- catálogos -------------------------------------------------------------
  const insEsporte = db.prepare('INSERT INTO esporte (id_esporte, nome, nome_curto) VALUES (?,?,?)');
  SPORTS.forEach(s => insEsporte.run(s.id, s.label, s.short));
  const insPiso = db.prepare('INSERT INTO piso (id_piso, nome) VALUES (?,?)');
  FLOORS.forEach(f => insPiso.run(f.id, f.label));
  const insCom = db.prepare('INSERT INTO comodidade (id_comodidade, nome, icone) VALUES (?,?,?)');
  AMENITIES.forEach(a => insCom.run(a.id, a.label, a.icon));
  const insCidade = db.prepare('INSERT INTO cidade (nome, uf) VALUES (?,?)');
  const cidadeId = {};
  CITIES.forEach(c => { cidadeId[c.name] = insCidade.run(c.name, c.uf).lastInsertRowid; });

  // ---- usuários: um por proprietário + um cliente de demonstração ---------------
  const insUser = db.prepare('INSERT INTO usuario (nome, email, senha_hash, telefone) VALUES (?,?,?,?)');
  const insProp = db.prepare('INSERT INTO proprietario (id_proprietario, cnpj, telefone, nome_fantasia, verificado) VALUES (?,?,?,?,1)');
  const donoId = {};
  OWNERS.forEach((nome, i) => {
    const id = insUser.run(nome, `dono${i + 1}@quadraja.demo`, 'DEMO-SEM-LOGIN', '41999990000').lastInsertRowid;
    insProp.run(id, String(10000000000000 + i), '41999990000', nome);
    donoId[nome] = id;
  });
  const clienteId = insUser.run('Cliente Demonstração', 'cliente@quadraja.demo', 'DEMO-SEM-LOGIN', null).lastInsertRowid;
  db.prepare('INSERT INTO cliente (id_cliente) VALUES (?)').run(clienteId);

  // ---- quadras ----------------------------------------------------------------
  const insQuadra = db.prepare(`INSERT INTO quadra
    (id_quadra, id_proprietario, nome, descricao, id_esporte, id_piso, id_cidade, bairro, rua,
     tamanho_m2, capacidade, preco_hora, destaque, telefone)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insQC = db.prepare('INSERT INTO quadra_comodidade (id_quadra, id_comodidade) VALUES (?,?)');
  const insFunc = db.prepare('INSERT INTO quadra_funcionamento (id_quadra, dia_semana, abre, fecha) VALUES (?,?,7,23)');
  const insReserva = db.prepare(`INSERT INTO reserva
    (id_quadra, id_cliente, data, hora_inicio, duracao_horas, valor, taxa_servico, valor_total, status)
    VALUES (?,?,?,?,1,?,?,?,?)`);
  const insHora = db.prepare('INSERT INTO reserva_hora (id_reserva, id_quadra, data, hora) VALUES (?,?,?,?)');
  const insAval = db.prepare('INSERT INTO avaliacao (id_reserva, nota, comentario) VALUES (?,?,?)');

  for (const c of COURTS) {
    insQuadra.run(c.id, donoId[c.owner], c.name, c.description, c.sport, c.floor, cidadeId[c.city],
      c.neighborhood, c.street, c.size, c.capacity, c.price, c.featured ? 1 : 0, c.phone);
    c.amenities.forEach(a => insQC.run(c.id, a));
    for (let d = 0; d <= 6; d++) insFunc.run(c.id, d);

    const t = taxa(c.price);

    // agenda ocupada: hoje até hoje+60 dias (uma reserva de 1h por horário ocupado)
    for (let off = 0; off <= DIAS_AGENDA; off++) {
      const data = iso(addDays(hoje, off));
      for (let h = 7; h < 23; h++) {
        if (off === 0 && c.slots.includes(h)) continue;      // vagos de hoje, como no mock
        if (!hashBusy(c.id, data, h)) continue;
        const r = insReserva.run(c.id, clienteId, data, h, c.price, t, c.price + t, 'confirmada').lastInsertRowid;
        insHora.run(r, c.id, data, h);
      }
    }

    // avaliações: reservas concluídas no passado, com notas que dão a média do mock
    const n = c.reviews;
    const cinco = Math.round((c.rating - 4) * n);            // quantas notas 5; o resto é 4
    for (let i = 0; i < n; i++) {
      const data = iso(addDays(hoje, -1 - Math.floor(i / 16)));
      const h = 7 + (i % 16);
      const r = insReserva.run(c.id, clienteId, data, h, c.price, t, c.price + t, 'concluida').lastInsertRowid;
      insHora.run(r, c.id, data, h);
      insAval.run(r, i < cinco ? 5 : 4, COMENTARIOS[i % COMENTARIOS.length]);
    }
  }
});
seed();

const cont = t => db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n;
console.log(`Banco criado em ${DB_PATH}`);
console.log(`  quadras: ${cont('quadra')} | reservas: ${cont('reserva')} | avaliações: ${cont('avaliacao')} | proprietários: ${cont('proprietario')}`);
db.close();
