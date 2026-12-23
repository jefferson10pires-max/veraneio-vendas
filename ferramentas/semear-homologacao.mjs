/**
 * Cria (ou refaz) os dados FICTÍCIOS do ambiente de teste. Rodar no Cloud Shell, na pasta ~/veraneio-lojas:
 *   node ferramentas/semear-homologacao.mjs
 * Só funciona no projeto vitrine-homologacao: o nome está fixo aqui de propósito, para nunca tocar na produção.
 * Não lê nada da produção. As senhas das lojas de teste ficam só em ~/homologacao-contas.txt (fora do repositório).
 */
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";

const PROJETO = "vitrine-homologacao";
const ADM_EMAIL = "jefferson123pires@gmail.com"; // o dono cria a senha em /painel → "Esqueci minha senha"
const req = createRequire(new URL("../functions/package.json", import.meta.url));
const { initializeApp, applicationDefault } = req("firebase-admin/app");
const { getFirestore, Timestamp, FieldValue } = req("firebase-admin/firestore");
const C = await import("data:text/javascript;base64," + fs.readFileSync(new URL("../public/catalogo.js", import.meta.url)).toString("base64"));

const app = initializeApp({ projectId: PROJETO, credential: applicationDefault() });
const db = getFirestore(app);
if (app.options.projectId !== PROJETO) throw new Error("projeto errado");
/* as funções do app usam a API da web; aqui elas falam com o banco pelo servidor */
const F = {
  collection: (_, ...p) => db.collection(p.join("/")), doc: (_, ...p) => db.doc(p.join("/")),
  getDocs: (c) => c.get(), writeBatch: () => db.batch(), serverTimestamp: () => FieldValue.serverTimestamp(),
};

/* ---------- logins ---------- */
const token = execFileSync("gcloud", ["auth", "print-access-token"], { encoding: "utf8" }).trim();
async function idt(caminho, corpo) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${PROJETO}/${caminho}`, { method: "POST",
    headers: { Authorization: `Bearer ${token}`, "x-goog-user-project": PROJETO, "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
  const j = await r.json(); if (!r.ok) throw new Error(`login (${caminho}): ${j.error && j.error.message}`); return j;
}
const ARQ = os.homedir() + "/homologacao-contas.txt", contas = [];
async function login(email, mostrar) {
  const achou = ((await idt("accounts:lookup", { email: [email] })).users || [])[0];
  const senha = "Teste-" + randomBytes(6).toString("hex");
  if (achou && !mostrar) return achou.localId; // ADM que já existe: não mexe na senha dele
  const uid = achou ? (await idt("accounts:update", { localId: achou.localId, password: senha })).localId
    : (await idt("accounts", { email, password: senha + randomBytes(mostrar ? 0 : 12).toString("hex"), emailVerified: true })).localId;
  if (mostrar) contas.push(`${email}  |  ${senha}`);
  return uid;
}

/* ---------- dados ---------- */
const DIA = 864e5, agora = Date.now(), t = (dias) => Timestamp.fromMillis(agora + dias * DIA);
const CATS = ["Anéis", "Brincos", "Colares", "Pulseiras"];
const pecas = Array.from({ length: 24 }, (_, i) => ({ id: "teste" + String(i + 1).padStart(2, "0"), nome: `${["Anel", "Brinco", "Colar", "Pulseira"][i % 4]} de Teste ${i + 1}`, cat: CATS[i % 4],
  banho: "Ouro 18k", desc: "", preco: 15 + i, fotos: [], novo: i < 4, ordem: i, ativo: true, origem: "teste", ...(i === 0 ? { var: { nome: "Tamanho", ops: ["14", "16", "18"] } } : {}) }));
const b = db.batch();
for (const p of pecas) b.set(db.doc("produtos/" + p.id), p);
b.set(db.doc("config/planos"), { diasGratis: 30, tolerancia: 3, carenciaVitrine: 5, valor: 29.9, valorPix: 29.9 }, { merge: true });
await b.commit();
const at = pecas.map(C.paraAtacado);
await C.gravarAtacado(F, db, at);

const LOJAS = [
  { slug: "loja-gratuita", nome: "Loja Gratuita (teste)", resp: "Ana Teste", criada: -10, plano: { plano: "gratuito", primeiroAcesso: t(-10) } },
  { slug: "loja-assinante", nome: "Loja Assinante (teste)", resp: "Bia Teste", criada: -60, plano: { plano: "assinante", origem: "manual", manualForma: "pix", manualDesde: t(-40), manualValor: 29.9, pagoAte: t(300), primeiroAcesso: t(-60) }, cheia: true },
  { slug: "loja-vencida", nome: "Loja Vencida (teste)", resp: "Carla Teste", criada: -32, plano: { plano: "gratuito", primeiroAcesso: t(-32) } }, // painel bloqueado, vitrine ainda no ar
  { slug: "loja-fora-do-ar", nome: "Loja Fora do Ar (teste)", resp: "Duda Teste", criada: -60, plano: { plano: "gratuito", primeiroAcesso: t(-60) } }, // passou dos 5 dias
];
let n = 0;
for (const l of LOJAS) {
  n++;
  const email = `${l.slug}@teste.exemplo.com`, uid = await login(email, true);
  const precos = { margem: 100, arred: "90", over: {}, ...(l.cheia ? { pronta: ["teste02", "teste05"], promos: { teste03: 20 } } : {}) };
  const w = db.batch();
  w.set(db.doc("slugs/" + l.slug), { uid });
  w.set(db.doc("lojas/" + uid), { nome: l.nome, slug: l.slug, whats: "2290000000" + n, status: "ativa", cor: "#043034", frase: "Loja fictícia para testes", sobre: "Loja fictícia do ambiente de teste.",
    aviso: "AMBIENTE DE TESTE ✦ nada aqui é venda de verdade", frete: 199, freteRegra: "acima", parcelas: 3, insta: "", logo: null, criadoEm: t(l.criada) });
  w.set(db.doc("precos/" + uid), precos);
  w.set(db.doc("contas/" + uid), { email, resp: l.resp, cidade: "Cidade Teste", criadoEm: t(l.criada) });
  w.set(db.doc("planos/" + uid), { ...l.plano, mudadoEm: t(l.criada) });
  if (l.cheia) {
    const it = (i, q = 1) => ({ id: pecas[i].id, nome: pecas[i].nome, q, preco: 50 + i });
    const L = (id, o) => w.set(db.doc(`lojas/${uid}/leads/${id}`), { uid: null, tel: "22900001111", ...o });
    L("pedidoTeste1", { nome: "Cliente Novo", status: "enviado", itens: [it(1), it(2, 2)], total: 155, ts: t(-0.2) });
    L("pedidoTeste2", { nome: "Cliente Pago", status: "enviado", etapa: "pago", venda: "vendido", itens: [it(4)], total: 54, ts: t(-3) });
    L("pedidoTeste3", { nome: "Cliente Cancelou", status: "enviado", etapa: "cancelado", itens: [it(5)], total: 55, ts: t(-5) });
    L("carrinhoTeste", { nome: "Cliente Carrinho", status: "abandonado", itens: [it(3)], total: 53, ts: t(-1) });
    w.set(db.doc(`lojas/${uid}/vendas/vendaTeste1`), { data: t(-2), itens: [{ id: "rtestecusto0001", nome: "Anel Próprio de Teste", q: 1, preco: 100 }], subtotal: 100, desconto: 0, total: 100, pagamento: "pix", origem: "whatsapp", etapa: "pago", obs: "" });
    w.set(db.doc(`lojas/${uid}/proprios/rtestecusto0001`), { nome: "Anel Próprio de Teste", cat: "Anéis", preco: 100, custo: 37.4, desc: "", novo: true, fotosN: 0, fotosV: null, criadoEm: t(-20) });
  }
  await w.commit();
  await C.publicarLoja(F, db, uid, precos, at, l.cheia ? undefined : []);
  console.log("ok", l.slug);
}
const adm = await login(ADM_EMAIL, false);
await db.doc("admins/" + adm).set({ nome: "Jefferson" });
fs.writeFileSync(ARQ, "Contas FICTÍCIAS do ambiente de teste (https://vitrine-homologacao.web.app/painel)\n\n" + contas.join("\n") + "\n", { mode: 0o600 });
console.log("ADM liberado | senhas das lojas de teste em " + ARQ + "\nSEMEADO-FIM");
