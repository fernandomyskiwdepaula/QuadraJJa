/**
 * db.js — conexão com o banco SQLite (arquivo data/quadras.db)
 * Usa o SQLite que já vem dentro do Node (node:sqlite, Node 22.13+):
 * não precisa instalar nem compilar nada.
 */
const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'quadras.db');

function abrir(caminho = DB_PATH) {
  fs.mkdirSync(path.dirname(caminho), { recursive: true });
  const db = new DatabaseSync(caminho);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');   // o SQLite só respeita FOREIGN KEY com isto ligado
  return db;
}

/* Executa fn dentro de uma transação: COMMIT se der certo, ROLLBACK se lançar erro. */
function transacao(db, fn) {
  return (...args) => {
    db.exec('BEGIN');
    try {
      const r = fn(...args);
      db.exec('COMMIT');
      return r;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  };
}

/* O erro é de restrição (UNIQUE, FOREIGN KEY, CHECK...)? */
const ehRestricao = e => (e.errcode & 0xff) === 19 || /constraint/i.test(e.message || '');

module.exports = { abrir, transacao, ehRestricao, DB_PATH };
