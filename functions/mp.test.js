import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { motivoLimpo, criarAssinaturas, avisoAutentico, conferirAviso, maisMeses, novoPagoAte, DIA, Erro, urlSite, urlPainel, urlWebhook } from "./mp.js";

const AGORA = Date.UTC(2026, 10, 20, 12);
function montar({ docs = {}, respostas = {} } = {}) {
  const banco = structuredClone(docs);
  const chamadas = [];
  const merge = (p, o, opt) => { banco[p] = opt && opt.merge ? { ...(banco[p] || {}), ...o } : { ...o }; };
  const store = {
    get: async (p) => (banco[p] ? structuredClone(banco[p]) : null),
    set: async (p, o, opt) => merge(p, o, opt),
    tx: async (fn) => { const w = []; const r = await fn({ get: store.get, set: (p, o, opt) => w.push([p, o, opt]) }); w.forEach((x) => merge(...x)); return r; },
  };
  const mp = async (method, path, body) => {
    chamadas.push({ method, path, body });
    const r = respostas[`${method} ${path}`];
    if (r instanceof Error) throw r;
    if (typeof r === "function") return r(body);
    if (!r) throw new Erro("mp_falhou", 502);
    return structuredClone(r);
  };
  const s = criarAssinaturas({ store, mp, agora: () => AGORA, ts: (ms) => ms });
  return { s, banco, chamadas };
}
const base = { "config/planos": { valor: 39.9, valorPix: 35 }, "lojas/u1": { nome: "Loja" } };

test("datas: soma de mês no calendário e validade", () => {
  assert.equal(new Date(maisMeses(Date.UTC(2026, 0, 31))).toISOString().slice(0, 10), "2026-02-28");
  assert.equal(novoPagoAte({ atual: null, tipo: "pix", agora: AGORA }), maisMeses(AGORA));
  const adiantado = AGORA + 10 * DIA; // Pix pago antes de vencer soma a partir do vencimento
  assert.equal(novoPagoAte({ atual: adiantado, tipo: "pix", agora: AGORA }), maisMeses(adiantado));
  assert.equal(novoPagoAte({ atual: AGORA + 60 * DIA, tipo: "cartao", dataPagamento: AGORA, agora: AGORA }), AGORA + 60 * DIA);
});

test("aviso do Mercado Pago: aceita só com a assinatura certa", () => {
  const segredo = "s3gr3d0", ts = "1704908010", rid = "abc-123";
  const v1 = createHmac("sha256", segredo).update(`id:999;request-id:${rid};ts:${ts};`).digest("hex");
  assert.equal(avisoAutentico({ assinatura: `ts=${ts},v1=${v1}`, requestId: rid, dataId: "999", segredo }), true);
  assert.equal(avisoAutentico({ assinatura: `ts=${ts},v1=${v1}`, requestId: rid, dataId: "998", segredo }), false);
  assert.equal(avisoAutentico({ assinatura: `ts=${ts},v1=${v1}`, requestId: "outro", dataId: "999", segredo }), false);
  assert.equal(avisoAutentico({ assinatura: `ts=${ts},v1=${v1}`, requestId: rid, dataId: "999", segredo: "x" }), false);
  assert.equal(avisoAutentico({ assinatura: "", requestId: rid, dataId: "999", segredo }), false);
  assert.equal(avisoAutentico({ assinatura: "ts=1,v1=zz", requestId: rid, dataId: "999", segredo }), false);
});

test("Pix: gera com o valor do banco, reaproveita o pendente, libera 1 mês só depois de aprovado e só uma vez", async () => {
  const { s, banco, chamadas } = montar({ docs: base, respostas: {
    "POST /v1/payments": { id: 555, status: "pending", point_of_interaction: { transaction_data: { qr_code: "000201PIX", qr_code_base64: "iVBOR" } } },
    "GET /v1/payments/555": { id: 555, status: "approved", currency_id: "BRL", transaction_amount: 35, external_reference: "pix:u1", date_approved: new Date(AGORA).toISOString() },
  } });
  const q = await s.gerarPix("u1", "a@b.com");
  assert.equal(q.valor, 35);
  assert.equal(chamadas[0].body.transaction_amount, 35);
  assert.equal(chamadas[0].body.external_reference, "pix:u1");
  assert.equal((await s.gerarPix("u1", "a@b.com")).id, "555"); // reaproveitou
  assert.equal(chamadas.filter((c) => c.method === "POST").length, 1);
  assert.equal(banco["planos/u1"], undefined); // ainda não pagou
  assert.deepEqual(await s.conferirPix("u1", "555"), { pago: true });
  assert.equal(banco["planos/u1"].plano, "assinante");
  assert.equal(banco["planos/u1"].origem, "pix");
  assert.equal(banco["planos/u1"].pagoAte, maisMeses(AGORA));
  assert.equal(await s.aviso("payment", "555"), "ja_aplicado"); // repetido: não soma de novo
  assert.equal(banco["planos/u1"].pagoAte, maisMeses(AGORA));
});

test("Pix de outra revendedora, valor menor ou pendente não libera", async () => {
  const { s, banco } = montar({ docs: { ...base, "assinaturas/u1/pagamentos/7": { tipo: "pix", valor: 35 }, "assinaturas/u2/pagamentos/8": { tipo: "pix", valor: 35 } }, respostas: {
    "GET /v1/payments/7": { id: 7, status: "approved", currency_id: "BRL", transaction_amount: 1, external_reference: "pix:u1" },
    "GET /v1/payments/8": { id: 8, status: "pending", currency_id: "BRL", transaction_amount: 35, external_reference: "pix:u2" },
  } });
  assert.deepEqual(await s.conferirPix("u1", "7"), { pago: false });
  await assert.rejects(s.conferirPix("u1", "8"), /nao_encontrado/); // não é dela
  assert.deepEqual(await s.conferirPix("u2", "8"), { pago: false });
  assert.equal(banco["planos/u1"], undefined);
  assert.equal(banco["planos/u2"], undefined);
  assert.equal(await s.aviso("payment", "8"), "pix_pendente");
});

test("cartão: cria assinatura recorrente com valor do banco, libera provisório e a cobrança aprovada vira 1 mês", async () => {
  const { s, banco, chamadas } = montar({ docs: base, respostas: {
    "POST /preapproval": (b) => ({ id: "pre1", status: "authorized", external_reference: b.external_reference }),
    "GET /authorized_payments/77": { id: 77, preapproval_id: "pre1", transaction_amount: 39.9, currency_id: "BRL", debit_date: new Date(AGORA).toISOString(), payment: { id: 9001, status: "approved" } },
    "GET /preapproval/pre1": { id: "pre1", status: "authorized", external_reference: "u1", next_payment_date: new Date(AGORA + 30 * DIA).toISOString() },
  } });
  await s.assinarCartao("u1", "a@b.com", { token: "abcdef0123456789abcdef" });
  const pre = chamadas.find((c) => c.path === "/preapproval").body;
  assert.equal(pre.auto_recurring.transaction_amount, 39.9);
  assert.equal(pre.auto_recurring.frequency_type, "months");
  assert.equal(pre.external_reference, "u1");
  assert.equal(banco["planos/u1"].pagoAte, AGORA + 2 * DIA);
  await assert.rejects(s.assinarCartao("u1", "a@b.com", { token: "abcdef0123456789abcdef" }), /ja_tem_cartao/);
  await assert.rejects(s.gerarPix("u1", "a@b.com"), /ja_tem_cartao/);
  assert.equal(await s.aviso("subscription_authorized_payment", "77"), "cartao_aplicado");
  assert.equal(banco["planos/u1"].pagoAte, maisMeses(AGORA) + DIA);
  assert.equal(await s.aviso("subscription_authorized_payment", "77"), "cartao_aplicado");
  assert.equal(banco["planos/u1"].pagoAte, maisMeses(AGORA) + DIA); // mesma cobrança não soma
  assert.equal(banco["assinaturas/u1/pagamentos/9001"].aplicado, true);
  assert.ok(typeof banco["assinaturas/u1/pagamentos/9001"].pagoEm === "number"); // dia do pagamento, para o ADM
});

test("cobrança de assinatura que não é a guardada para a revendedora é ignorada", async () => {
  const { s, banco } = montar({ docs: { ...base, "assinaturas/u1": { cartao: { id: "preX", status: "authorized" } } }, respostas: {
    "GET /authorized_payments/5": { id: 5, preapproval_id: "preY", transaction_amount: 39.9, payment: { id: 1, status: "approved" } },
    "GET /preapproval/preY": { id: "preY", status: "authorized", external_reference: "u1" },
  } });
  assert.equal(await s.aviso("subscription_authorized_payment", "5"), "desconhecido");
  assert.equal(banco["planos/u1"], undefined);
});

test("assinante manual sem vencimento continua sem vencimento se pagar", async () => {
  const { s, banco } = montar({ docs: { ...base, "planos/u1": { plano: "assinante", pagoAte: null, origem: "manual" }, "assinaturas/u1/pagamentos/9": { tipo: "pix", valor: 35 } }, respostas: {
    "GET /v1/payments/9": { id: 9, status: "approved", currency_id: "BRL", transaction_amount: 35, external_reference: "pix:u1" },
  } });
  assert.deepEqual(await s.conferirPix("u1", "9"), { pago: true });
  assert.equal(banco["planos/u1"].pagoAte, null);
  assert.equal(banco["planos/u1"].origem, "manual");
});

test("sem valor configurado, token inválido ou cancelamento sem cartão: recusa", async () => {
  const { s } = montar({ docs: { "lojas/u1": {} } });
  await assert.rejects(s.gerarPix("u1", "a@b.com"), /sem_valor/);
  await assert.rejects(s.assinarCartao("u1", "a@b.com", { token: "<script>" }), /cartao_invalido/);
  await assert.rejects(s.cancelarCartao("u1"), /sem_cartao/);
});

test("conferir aviso: id da URL ou do corpo, com ou sem request-id; sempre exige o segredo", () => {
  const segredo = "abc", ts = "1700000000";
  const sig = (m) => `ts=${ts},v1=` + createHmac("sha256", segredo).update(m).digest("hex");
  assert.deepEqual(conferirAviso({ assinatura: sig(`id:55;request-id:r1;ts:${ts};`), requestId: "r1", idUrl: "55", idCorpo: "55", segredo }), { dataId: "55", variante: "url+rid" });
  assert.deepEqual(conferirAviso({ assinatura: sig(`id:55;ts:${ts};`), requestId: "r1", idUrl: "55", segredo }), { dataId: "55", variante: "url" });
  assert.deepEqual(conferirAviso({ assinatura: sig(`id:77;request-id:r1;ts:${ts};`), requestId: "r1", idUrl: "", idCorpo: "77", segredo }), { dataId: "77", variante: "corpo+rid" });
  assert.equal(conferirAviso({ assinatura: sig(`id:55;ts:${ts};`), requestId: "r1", idUrl: "55", segredo: "outro" }), null);
  assert.equal(conferirAviso({ assinatura: sig(`id:55;ts:${ts};`), requestId: "r1", idUrl: "56", segredo }), null);
});

test("endereço do site por ambiente: URL_SITE do .env, senão produção pelo projeto, senão <projeto>.web.app", () => {
  assert.equal(urlSite({ URL_SITE: "https://vitrine-homologacao.web.app/" }), "https://vitrine-homologacao.web.app");
  assert.equal(urlSite({ GCLOUD_PROJECT: "site-revendedoras-veraneio" }), "https://vitrine-de-semijoias.web.app");
  assert.equal(urlSite({ GCLOUD_PROJECT: "vitrine-homologacao" }), "https://vitrine-homologacao.web.app");
  assert.equal(urlSite({ FIREBASE_CONFIG: JSON.stringify({ projectId: "vitrine-homologacao" }) }), "https://vitrine-homologacao.web.app");
  assert.equal(urlSite({ URL_SITE: "javascript:alert(1)", GCLOUD_PROJECT: "site-revendedoras-veraneio" }), "https://vitrine-de-semijoias.web.app");
  assert.equal(urlSite({}), "https://vitrine-de-semijoias.web.app");
  assert.equal(urlPainel({ GCLOUD_PROJECT: "vitrine-homologacao" }), "https://vitrine-homologacao.web.app/painel");
  assert.equal(urlWebhook({ URL_SITE: "https://vitrine-de-semijoias.web.app" }), "https://vitrine-de-semijoias.web.app/api/mp-webhook");
});

test("cancelar cartão guarda quem cancelou e o motivo (limpo); ADM sem motivo", async () => {
  const { s, banco } = montar({ docs: { "lojas/u1": {}, "assinaturas/u1": { cartao: { id: "pre1", status: "authorized" } }, "lojas/u2": {}, "assinaturas/u2": { cartao: { id: "pre2", status: "authorized" } } },
    respostas: { "PUT /preapproval/pre1": { status: "cancelled" }, "PUT /preapproval/pre2": { status: "cancelled" } } });
  await s.cancelarCartao("u1", { por: "revendedora", motivo: { codigo: "preco", texto: "  caro <b>demais</b>\n" } });
  assert.equal(banco["assinaturas/u1"].cartao.status, "cancelled");
  assert.equal(banco["assinaturas/u1"].cartao.canceladoPor, "revendedora");
  assert.deepEqual(banco["assinaturas/u1"].cartao.motivo, { codigo: "preco", texto: "caro b demais /b" });
  assert.ok(banco["assinaturas/u1"].cartao.canceladoEm);
  await s.cancelarCartao("u2", { por: "adm" });
  assert.equal(banco["assinaturas/u2"].cartao.canceladoPor, "adm");
  assert.equal(banco["assinaturas/u2"].cartao.motivo, undefined);
  assert.equal(motivoLimpo({ codigo: "hack" }), null);
  assert.deepEqual(motivoLimpo({ codigo: "hack", texto: "x" }), { codigo: "outro", texto: "x" });
  assert.equal(motivoLimpo("texto solto"), null);
});

/* ---------- cartão nunca em dobro ---------- */
const OK_CARTAO = (n) => ({ id: "pre" + n, status: "authorized" });
const BUSCA = "GET /preapproval/search?payer_email=a%40b.com&status=authorized&limit=50";
const T1 = "a".repeat(32), T2 = "b".repeat(32);
const posts = (ch) => ch.filter((c) => c.method === "POST" && c.path === "/preapproval").length;

test("cartão: dois envios ao mesmo tempo criam uma assinatura só", async () => {
  let n = 0;
  const { s, chamadas } = montar({ docs: base, respostas: { [BUSCA]: { results: [] }, "POST /preapproval": async () => { await new Promise((r) => setTimeout(r, 10)); return OK_CARTAO(++n); } } });
  const p1 = s.assinarCartao("u1", "a@b.com", { token: T1 });
  await new Promise((r) => setTimeout(r, 3));
  await assert.rejects(s.assinarCartao("u1", "a@b.com", { token: T2 }), (e) => e.codigo === "em_andamento");
  await p1;
  assert.equal(posts(chamadas), 1);
});
test("cartão: sem resposta do Mercado Pago não cria outra; acha a que ficou pronta (sem pegar a de outra loja)", async () => {
  const resp = { [BUSCA]: { results: [] }, "POST /preapproval": new Error("TimeoutError") };
  const { s, banco, chamadas } = montar({ docs: base, respostas: resp });
  await assert.rejects(s.assinarCartao("u1", "a@b.com", { token: T1 }), (e) => e.codigo === "em_analise");
  resp["POST /preapproval"] = OK_CARTAO(2);
  resp[BUSCA] = { results: [{ id: "preX", status: "authorized", external_reference: "outra" }] };
  await assert.rejects(s.assinarCartao("u1", "a@b.com", { token: T2 }), (e) => e.codigo === "em_analise");
  assert.equal(posts(chamadas), 1);
  resp[BUSCA] = { results: [{ id: "pre1", status: "authorized", external_reference: "u1", auto_recurring: { transaction_amount: 39.9 } }] };
  await s.assinarCartao("u1", "a@b.com", { token: T2 });
  assert.equal(posts(chamadas), 1);
  assert.equal(banco["assinaturas/u1"].cartao.id, "pre1");
  assert.equal(banco["planos/u1"].plano, "assinante");
});
test("cartão: criação sem resposta é assumida quando o aviso do Mercado Pago chega; aviso solto não é", async () => {
  const pre = { id: "pre1", status: "authorized", external_reference: "u1", auto_recurring: { transaction_amount: 39.9 } };
  const a = montar({ docs: { ...base, "assinaturas/u1": { cartaoIncerto: AGORA - 5000 } }, respostas: { "GET /preapproval/pre1": pre } });
  assert.equal(await a.s.aviso("subscription_preapproval", "pre1"), "cartao_adotado");
  assert.equal(a.banco["assinaturas/u1"].cartao.id, "pre1");
  const b = montar({ docs: { ...base, "assinaturas/u1": {} }, respostas: { "GET /preapproval/pre1": pre } });
  assert.equal(await b.s.aviso("subscription_preapproval", "pre1"), "desconhecido");
});
test("cartão: recusa clara deixa tentar de novo na hora; busca fora do ar não impede a primeira assinatura", async () => {
  const resp = { "POST /preapproval": new Erro("mp_recusou", 400) };
  const { s, banco } = montar({ docs: base, respostas: resp });
  await assert.rejects(s.assinarCartao("u1", "a@b.com", { token: T1 }), (e) => e.codigo === "mp_recusou");
  resp["POST /preapproval"] = OK_CARTAO(1);
  await s.assinarCartao("u1", "a@b.com", { token: T2 });
  assert.equal(banco["assinaturas/u1"].cartao.id, "pre1");
});
test("cartão: assinar de novo limpa data e motivo do cancelamento antigo", async () => {
  const { s, banco } = montar({ docs: { ...base, "assinaturas/u1": { cartao: { id: "v", status: "cancelled", canceladoEm: 1, canceladoPor: "revendedora", motivo: { codigo: "preco" } } } }, respostas: { [BUSCA]: { results: [] }, "POST /preapproval": OK_CARTAO(1) } });
  await s.assinarCartao("u1", "a@b.com", { token: T1 });
  const c = banco["assinaturas/u1"].cartao;
  assert.deepEqual([c.canceladoEm, c.canceladoPor, c.motivo], [null, null, null]); // null (e não ausente): no banco o merge junta os campos antigos
});
