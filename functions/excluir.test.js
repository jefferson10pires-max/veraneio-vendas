import { test } from "node:test";
import assert from "node:assert/strict";
import { excluirLoja, caminhosDaLoja } from "./excluir.js";

function cenario(extra = {}) {
  const banco = {
    "admins/adm1aa": { nome: "J" },
    "lojas/u1aaaa": { nome: "Bella Joias", slug: "bella-joias" }, "slugs/bella-joias": { uid: "u1aaaa" }, "contas/u1aaaa": { email: "bella@x.com" },
    "assinaturas/u1aaaa": { cartao: { status: "authorized" } },
    ...extra,
  };
  const log = { apagados: [], usuarios: [], cancelou: [], registro: null };
  const agora = 1_800_000_000_000;
  const op = {
    get: async (p) => banco[p] || null,
    apagarTudo: async (p) => { log.apagados.push(p); Object.keys(banco).forEach((k) => { if (k === p || k.startsWith(p + "/")) delete banco[k]; }); },
    apagarUsuario: async (uid) => log.usuarios.push(uid),
    cancelarCartao: async (uid) => log.cancelou.push(uid),
    registrar: async (d) => { log.registro = d; },
    agora: () => agora,
  };
  const eu = { uid: "adm1aa", admin: true, authTime: Math.floor(agora / 1000) - 30 };
  return { banco, log, op, eu, agora };
}

test("ADM com senha recente e nome certo: cancela cartão, apaga tudo da loja, o login e registra", async () => {
  const { banco, log, op, eu } = cenario();
  const r = await excluirLoja(op, { eu, uid: "u1aaaa", confirma: "  bella JOIAS " });
  assert.equal(r.ok, true);
  assert.deepEqual(log.cancelou, ["u1aaaa"]);
  assert.deepEqual(log.usuarios, ["u1aaaa"]);
  for (const p of caminhosDaLoja("u1aaaa")) assert.ok(log.apagados.includes(p), p);
  assert.ok(log.apagados.includes("slugs/bella-joias"));
  assert.equal(banco["lojas/u1aaaa"], undefined);
  assert.deepEqual(log.registro, { uid: "u1aaaa", nome: "Bella Joias", slug: "bella-joias", email: "bella@x.com", por: "adm1aa", em: 1_800_000_000_000 });
});

test("recusa: não ADM, senha antiga, nome errado, a própria conta, outro ADM, loja que não existe, uid inválido", async () => {
  const { op, eu } = cenario({ "admins/u2bbbb": { nome: "x" }, "lojas/u2bbbb": { nome: "Outra" } });
  const tenta = (p, cod) => assert.rejects(excluirLoja(op, p), (e) => e.codigo === cod);
  await tenta({ eu: { ...eu, admin: false }, uid: "u1aaaa", confirma: "Bella Joias" }, "so_adm");
  await tenta({ eu: { ...eu, authTime: eu.authTime - 600 }, uid: "u1aaaa", confirma: "Bella Joias" }, "confirme_senha");
  await tenta({ eu, uid: "u1aaaa", confirma: "Bella" }, "nome_nao_confere");
  await tenta({ eu, uid: "u1aaaa", confirma: "" }, "nome_nao_confere");
  await tenta({ eu, uid: "adm1aa", confirma: "J" }, "propria_conta");
  await tenta({ eu, uid: "u2bbbb", confirma: "Outra" }, "conta_adm");
  await tenta({ eu, uid: "u9zzzz", confirma: "X" }, "nao_existe");
  await tenta({ eu, uid: "../x", confirma: "X" }, "uid");
});

test("se o cartão não cancela no Mercado Pago, não apaga nada", async () => {
  const { op, log, eu, banco } = cenario();
  op.cancelarCartao = async () => { throw new Error("mp fora"); };
  await assert.rejects(excluirLoja(op, { eu, uid: "u1aaaa", confirma: "Bella Joias" }), (e) => e.codigo === "cartao_nao_cancelou");
  assert.equal(log.apagados.length, 0);
  assert.ok(banco["lojas/u1aaaa"]);
});

test("sem cartão ativo não chama o Mercado Pago; endereço de outra loja não é apagado; login já apagado não trava", async () => {
  const { op, log, eu } = cenario({ "assinaturas/u1aaaa": { cartao: { status: "cancelled" } }, "slugs/bella-joias": { uid: "outra" } });
  op.apagarUsuario = async () => { const e = new Error("x"); e.code = "auth/user-not-found"; throw e; };
  await excluirLoja(op, { eu, uid: "u1aaaa", confirma: "Bella Joias" });
  assert.deepEqual(log.cancelou, []);
  assert.ok(!log.apagados.includes("slugs/bella-joias"));
});

test("se cair no meio, excluir de novo termina o serviço (a loja é a última a sair)", async () => {
  const { banco, op, eu, log } = cenario({ "precos/u1aaaa": { margem: 1 } });
  const apagar = op.apagarTudo; let falhas = 1;
  op.apagarTudo = async (p) => { if (p.startsWith("precos/") && falhas-- > 0) throw new Error("timeout"); return apagar(p); };
  const pedido = { eu, uid: "u1aaaa", confirma: "Bella Joias" };
  await assert.rejects(excluirLoja(op, pedido));
  assert.ok(banco["lojas/u1aaaa"]);
  await excluirLoja(op, pedido);
  assert.deepEqual(Object.keys(banco), ["admins/adm1aa"]);
  assert.equal(log.registro.email, "bella@x.com");
});
