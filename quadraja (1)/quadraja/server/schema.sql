PRAGMA foreign_keys = ON;

CREATE TABLE usuario (
    id_usuario INTEGER PRIMARY KEY AUTOINCREMENT,
    nome VARCHAR(255) NOT NULL,
    data_nasc VARCHAR(255),
    email VARCHAR(255) NOT NULL UNIQUE,
    senha_hash VARCHAR(255) NOT NULL,
    foto VARCHAR(255),
    telefone VARCHAR(255),
    criado_em VARCHAR(255) NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE proprietario (
    id_proprietario INT PRIMARY KEY,
    cnpj VARCHAR(255) NOT NULL UNIQUE CHECK (length(cnpj) = 14),
    telefone VARCHAR(255) NOT NULL,
    nome_fantasia VARCHAR(255),
    verificado INT NOT NULL DEFAULT 0 CHECK (verificado IN (0,1)),
    FOREIGN KEY (id_proprietario) REFERENCES usuario (id_usuario) ON DELETE CASCADE
);

CREATE TABLE instrutor (
    id_instrutor INT PRIMARY KEY,
    biografia VARCHAR(255),
    formacao VARCHAR(255) NOT NULL,
    cpf VARCHAR(255) NOT NULL UNIQUE CHECK (length(cpf) = 11),
    esporte VARCHAR(255) NOT NULL,
    FOREIGN KEY (id_instrutor) REFERENCES usuario (id_usuario) ON DELETE CASCADE
);

CREATE TABLE cliente (
    id_cliente INT PRIMARY KEY,
    esportes_favoritos VARCHAR(255),
    FOREIGN KEY (id_cliente) REFERENCES usuario (id_usuario) ON DELETE CASCADE
);

-- CATÁLOGOS
CREATE TABLE esporte (
    id_esporte VARCHAR(255) PRIMARY KEY,
    nome VARCHAR(255) NOT NULL,
    nome_curto VARCHAR(255) NOT NULL
);

CREATE TABLE piso (
    id_piso VARCHAR(255) PRIMARY KEY,
    nome VARCHAR(255) NOT NULL
);

CREATE TABLE comodidade (
    id_comodidade VARCHAR(255) PRIMARY KEY,
    nome VARCHAR(255) NOT NULL,
    icone VARCHAR(255)
);

CREATE TABLE cidade (
    id_cidade INTEGER PRIMARY KEY AUTOINCREMENT,
    nome VARCHAR(255) NOT NULL,
    uf VARCHAR(255) NOT NULL CHECK (length(uf) = 2),
    UNIQUE (nome, uf)
);

-- QUADRAS
CREATE TABLE quadra (
    id_quadra INTEGER PRIMARY KEY AUTOINCREMENT,
    id_proprietario INT NOT NULL,
    nome VARCHAR(255) NOT NULL,
    descricao VARCHAR(255) NOT NULL,
    id_esporte VARCHAR(255) NOT NULL,
    id_piso VARCHAR(255) NOT NULL,
    id_cidade INT NOT NULL,
    bairro VARCHAR(255) NOT NULL,
    rua VARCHAR(255),
    tamanho_m2 INT CHECK (tamanho_m2 > 0),
    capacidade INT CHECK (capacidade > 0),
    preco_hora DECIMAL NOT NULL CHECK (preco_hora >= 0),
    destaque INT NOT NULL DEFAULT 0 CHECK (destaque IN (0,1)),
    telefone VARCHAR(255),
    ativa INT NOT NULL DEFAULT 1 CHECK (ativa IN (0,1)),
    criado_em VARCHAR(255) NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (id_proprietario) REFERENCES proprietario (id_proprietario),
    FOREIGN KEY (id_esporte) REFERENCES esporte (id_esporte),
    FOREIGN KEY (id_piso) REFERENCES piso (id_piso),
    FOREIGN KEY (id_cidade) REFERENCES cidade (id_cidade)
);

CREATE INDEX idx_quadra_busca ON quadra (id_cidade, id_esporte, preco_hora);

CREATE TABLE quadra_comodidade (
    id_quadra INT NOT NULL,
    id_comodidade VARCHAR(255) NOT NULL,
    PRIMARY KEY (id_quadra, id_comodidade),
    FOREIGN KEY (id_quadra) REFERENCES quadra (id_quadra) ON DELETE CASCADE,
    FOREIGN KEY (id_comodidade) REFERENCES comodidade (id_comodidade)
);

CREATE TABLE quadra_foto (
    id_foto INTEGER PRIMARY KEY AUTOINCREMENT,
    id_quadra INT NOT NULL,
    url VARCHAR(255) NOT NULL,
    ordem INT NOT NULL DEFAULT 0,
    FOREIGN KEY (id_quadra) REFERENCES quadra (id_quadra) ON DELETE CASCADE
);

-- HORÁRIO DE FUNCIONAMENTO
CREATE TABLE quadra_funcionamento (
    id_quadra INT NOT NULL,
    dia_semana INT NOT NULL CHECK (dia_semana BETWEEN 0 AND 6),
    abre INT NOT NULL DEFAULT 7 CHECK (abre BETWEEN 0 AND 23),
    fecha INT NOT NULL DEFAULT 23 CHECK (fecha BETWEEN 1 AND 24),
    PRIMARY KEY (id_quadra, dia_semana),
    FOREIGN KEY (id_quadra) REFERENCES quadra (id_quadra) ON DELETE CASCADE,
    CHECK (fecha > abre)
);

CREATE TABLE favorito (
    id_usuario INT NOT NULL,
    id_quadra INT NOT NULL,
    criado_em VARCHAR(255) NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (id_usuario, id_quadra),
    FOREIGN KEY (id_usuario) REFERENCES usuario (id_usuario) ON DELETE CASCADE,
    FOREIGN KEY (id_quadra) REFERENCES quadra (id_quadra) ON DELETE CASCADE
);

-- RESERVAS E PAGAMENTO
CREATE TABLE reserva (
    id_reserva INTEGER PRIMARY KEY AUTOINCREMENT,
    id_quadra INT NOT NULL,
    id_cliente INT NOT NULL,
    data VARCHAR(255) NOT NULL,
    hora_inicio INT NOT NULL CHECK (hora_inicio BETWEEN 0 AND 23),
    duracao_horas INT NOT NULL CHECK (duracao_horas BETWEEN 1 AND 3),
    valor DECIMAL NOT NULL,
    taxa_servico DECIMAL(10,2) NOT NULL DEFAULT 0,
    valor_total DECIMAL NOT NULL,
    status VARCHAR(255) NOT NULL DEFAULT 'pendente'
        CHECK (status IN ('pendente','confirmada','cancelada','concluida')),
    criado_em VARCHAR(255) NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (id_quadra) REFERENCES quadra (id_quadra),
    FOREIGN KEY (id_cliente) REFERENCES cliente (id_cliente)
);

CREATE INDEX idx_reserva_quadra_data ON reserva (id_quadra, data);

-- RESERVA POR HORA
CREATE TABLE reserva_hora (
    id_reserva INT NOT NULL,
    id_quadra INT NOT NULL,
    data VARCHAR(255) NOT NULL,
    hora INT NOT NULL CHECK (hora BETWEEN 0 AND 23),
    PRIMARY KEY (id_reserva, hora),
    UNIQUE (id_quadra, data, hora),
    FOREIGN KEY (id_reserva) REFERENCES reserva (id_reserva) ON DELETE CASCADE,
    FOREIGN KEY (id_quadra) REFERENCES quadra (id_quadra)
);

-- TRIGGER DE CANCELAMENTO
CREATE TRIGGER trg_reserva_cancelada
AFTER UPDATE OF status ON reserva
WHEN NEW.status = 'cancelada'
BEGIN
    DELETE FROM reserva_hora WHERE id_reserva = NEW.id_reserva;
END;

CREATE TABLE pagamento (
    id_pagamento INTEGER PRIMARY KEY AUTOINCREMENT,
    id_reserva INT NOT NULL UNIQUE,
    status VARCHAR(255) NOT NULL DEFAULT 'pendente'
        CHECK (status IN ('pendente','pago','falhou','reembolsado')),
    forma_pagamento VARCHAR(255) NOT NULL CHECK (forma_pagamento IN ('pix','credito','debito')),
    valor DECIMAL NOT NULL,
    data_pagamento VARCHAR(255),
    FOREIGN KEY (id_reserva) REFERENCES reserva (id_reserva)
);

-- TRIGGER DE CONFIRMAÇÃO DE PAGAMENTO
CREATE TRIGGER trg_pagamento_confirma
AFTER UPDATE OF status ON pagamento
WHEN NEW.status = 'pago'
BEGIN
    UPDATE reserva SET status = 'confirmada'
    WHERE id_reserva = NEW.id_reserva AND status = 'pendente';
END;

CREATE TABLE avaliacao (
    id_avaliacao INTEGER PRIMARY KEY AUTOINCREMENT,
    id_reserva INT NOT NULL UNIQUE,
    nota INT NOT NULL CHECK (nota BETWEEN 1 AND 5),
    comentario VARCHAR(255) NOT NULL,
    criado_em VARCHAR(255) NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (id_reserva) REFERENCES reserva (id_reserva)
);

-- AULAS
CREATE TABLE aula (
    id_aula INTEGER PRIMARY KEY AUTOINCREMENT,
    id_instrutor INT NOT NULL,
    id_quadra INT,
    modalidade VARCHAR(255) NOT NULL,
    data VARCHAR(255),
    hora_inicio INT CHECK (hora_inicio BETWEEN 0 AND 23),
    vagas INT CHECK (vagas > 0),
    valor DECIMAL,
    FOREIGN KEY (id_instrutor) REFERENCES instrutor (id_instrutor),
    FOREIGN KEY (id_quadra) REFERENCES quadra (id_quadra)
);

CREATE TABLE aula_aluno (
    id_aula INT NOT NULL,
    id_cliente INT NOT NULL,
    PRIMARY KEY (id_aula, id_cliente),
    FOREIGN KEY (id_aula) REFERENCES aula (id_aula) ON DELETE CASCADE,
    FOREIGN KEY (id_cliente) REFERENCES cliente (id_cliente)
);

-- TORNEIOS
CREATE TABLE torneio (
    id_torneio INTEGER PRIMARY KEY AUTOINCREMENT,
    id_usuario INT NOT NULL,
    id_esporte VARCHAR(255),
    nome_do_torneio VARCHAR(255) NOT NULL,
    regras VARCHAR(255) NOT NULL,
    descricao VARCHAR(255) NOT NULL,
    data_inicio VARCHAR(255),
    FOREIGN KEY (id_usuario) REFERENCES usuario (id_usuario),
    FOREIGN KEY (id_esporte) REFERENCES esporte (id_esporte)
);

CREATE TABLE times (
    id_time INTEGER PRIMARY KEY AUTOINCREMENT,
    nome_time VARCHAR(255) NOT NULL UNIQUE,
    foto VARCHAR(255),
    id_capitao INT,
    FOREIGN KEY (id_capitao) REFERENCES cliente (id_cliente)
);

CREATE TABLE time_membro (
    id_time INT NOT NULL,
    id_cliente INT NOT NULL,
    PRIMARY KEY (id_time, id_cliente),
    FOREIGN KEY (id_time) REFERENCES times (id_time) ON DELETE CASCADE,
    FOREIGN KEY (id_cliente) REFERENCES cliente (id_cliente)
);

CREATE TABLE inscricao (
    id_inscricao INTEGER PRIMARY KEY AUTOINCREMENT,
    id_torneio INT NOT NULL,
    id_time INT NOT NULL,
    criado_em VARCHAR(255) NOT NULL DEFAULT (datetime('now')),
    UNIQUE (id_torneio, id_time),
    FOREIGN KEY (id_torneio) REFERENCES torneio (id_torneio) ON DELETE CASCADE,
    FOREIGN KEY (id_time) REFERENCES times (id_time)
);

CREATE TABLE chaveamento (
    id_chaveamento INTEGER PRIMARY KEY AUTOINCREMENT,
    id_torneio INT NOT NULL,
    fase VARCHAR(255) NOT NULL,
    rodada VARCHAR(255) NOT NULL,
    FOREIGN KEY (id_torneio) REFERENCES torneio (id_torneio) ON DELETE CASCADE
);

CREATE TABLE partida (
    id_partida INTEGER PRIMARY KEY AUTOINCREMENT,
    id_chaveamento INT NOT NULL,
    id_time1 INT,
    id_time2 INT,
    placar1 INT,
    placar2 INT,
    id_quadra INT,
    data VARCHAR(255),
    hora_inicio INT CHECK (hora_inicio BETWEEN 0 AND 23),
    FOREIGN KEY (id_chaveamento) REFERENCES chaveamento (id_chaveamento) ON DELETE CASCADE,
    FOREIGN KEY (id_time1) REFERENCES times (id_time),
    FOREIGN KEY (id_time2) REFERENCES times (id_time),
    FOREIGN KEY (id_quadra) REFERENCES quadra (id_quadra),
    CHECK (id_time1 IS NULL OR id_time2 IS NULL OR id_time1 <> id_time2)
);

-- FORMULÁRIO "ANUNCIE SEU ESPAÇO"
CREATE TABLE cadastro_espaco (
    id_cadastro INTEGER PRIMARY KEY AUTOINCREMENT,
    nome_espaco VARCHAR(255) NOT NULL,
    id_esporte VARCHAR(255) NOT NULL,
    cidade VARCHAR(255) NOT NULL,
    preco_hora DECIMAL NOT NULL CHECK (preco_hora >= 10),
    email VARCHAR(255) NOT NULL,
    whatsapp VARCHAR(255),
    status VARCHAR(255) NOT NULL DEFAULT 'novo'
        CHECK (status IN ('novo','em_analise','aprovado','recusado')),
    criado_em VARCHAR(255) NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (id_esporte) REFERENCES esporte (id_esporte)
);

-- VIEW
CREATE VIEW v_quadra AS
SELECT q.*,
       c.nome AS cidade, c.uf,
       e.nome AS esporte, p.nome AS piso,
       pr.nome_fantasia AS dono, pr.verificado,
       ROUND(AVG(a.nota), 1) AS nota_media,
       COUNT(a.id_avaliacao) AS total_avaliacoes,
       ROUND(q.preco_hora * 0.07) AS taxa_servico
FROM quadra q
JOIN cidade c ON c.id_cidade = q.id_cidade
JOIN esporte e ON e.id_esporte = q.id_esporte
JOIN piso p ON p.id_piso = q.id_piso
JOIN proprietario pr ON pr.id_proprietario = q.id_proprietario
LEFT JOIN reserva r ON r.id_quadra = q.id_quadra
LEFT JOIN avaliacao a ON a.id_reserva = r.id_reserva
GROUP BY q.id_quadra;