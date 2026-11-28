/* =========================================================
   QuadraJá — api.js
   Busca as quadras no servidor (banco SQLite) e preenche COURTS
   no mesmo formato que o resto do site já espera.
   Carregue DEPOIS de data.js e ANTES das páginas.
   As páginas esperam por QJ.ready antes de desenhar a tela.
   ========================================================= */
const QJ = (() => {
  /* Linha da view v_quadra (banco) -> objeto de quadra usado pela interface */
  function toCourt(r) {
    const id = r.id_quadra;
    const g = seeded(id * 7919 + 3);   // distância e posição no mapa ainda são ilustrativas
    const pal = id % 3;
    return {
      id,
      name: r.nome,
      sport: r.id_esporte,
      sportLabel: r.esporte,
      neighborhood: r.bairro,
      city: r.cidade,
      uf: r.uf,
      street: r.rua || '',
      price: r.preco_hora,
      floor: r.id_piso,
      floorLabel: r.piso,
      size: r.tamanho_m2,
      capacity: r.capacidade,
      amenities: r.comodidades,
      slots: r.slots,
      rating: r.nota_media ?? 0,
      reviews: r.total_avaliacoes,
      featured: !!r.destaque,
      owner: r.dono,
      phone: r.telefone,
      description: r.descricao,
      dist: Math.round((0.5 + g() * 14) * 10) / 10,
      mx: 8 + Math.floor(g() * 82), my: 10 + Math.floor(g() * 78),
      pal,
      photos: [0, 1, 2, 3, 4].map(v => courtArt(r.id_esporte, r.id_piso, pal, v, id))
    };
  }

  const domPronto = new Promise(ok =>
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', ok) : ok());

  const carregar = fetch('/api/quadras')
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(rows => { COURTS.length = 0; rows.forEach(r => COURTS.push(toCourt(r))); });

  const ready = Promise.all([carregar, domPronto]).catch(err => {
    console.error('Falha ao carregar as quadras:', err);
    document.body.insertAdjacentHTML('afterbegin',
      `<div role="alert" style="background:#000;color:#fff;padding:16px;font:600 16px Barlow,sans-serif;border-bottom:4px solid #FF5C00">
         Não foi possível carregar as quadras. Inicie o servidor com <code>npm start</code> e abra
         <b>http://localhost:3000</b> (não abra o arquivo .html direto).</div>`);
    throw err;   // impede a página de desenhar com dados vazios
  });

  /* Chamadas de escrita */
  async function enviar(url, corpo) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    const json = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(json.erro || 'Erro ao falar com o servidor'), { status: r.status });
    return json;
  }
  const ocupacao = (quadra, data) =>
    fetch(`/api/quadras/${quadra}/ocupacao?data=${data}`).then(r => r.json()).then(j => new Set(j.horas));

  return { ready, enviar, ocupacao };
})();
