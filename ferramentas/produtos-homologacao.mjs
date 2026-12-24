/**
 * Põe peças FICTÍCIAS com foto no ambiente de teste e republica as lojas de teste. No Cloud Shell, em ~/veraneio-lojas:
 *   node ferramentas/produtos-homologacao.mjs
 * Só funciona no projeto vitrine-homologacao (nome fixo de propósito). Não lê nada da produção.
 * Nome e preço são inventados. A foto é o link público da vitrine da Veraneio na Yampi (nada é copiado).
 * Pode rodar de novo: refaz só as peças "teste…"; não mexe em senha, plano, preços nem peças próprias das lojas.
 */
import { createRequire } from "node:module";
import fs from "node:fs";

const PROJETO = "vitrine-homologacao", SECO = process.argv.includes("--seco"); // --seco: só mostra, não grava
const LOJAS = ["loja-gratuita", "loja-assinante", "loja-vencida", "loja-fora-do-ar"];
const C = await import("data:text/javascript;base64," + fs.readFileSync(new URL("../public/catalogo.js", import.meta.url)).toString("base64"));

/* ---------- peças ---------- */
const TAM = { nome: "Tamanho", ops: ["14", "16", "18", "20"] }, COMP = { nome: "Comprimento", ops: ["40 cm", "45 cm", "60 cm"] };
const NOVAS = {
  "Anéis": ["Anel Solitário Fictício", "Anel Aparador Fictício|T", "Anel Trançado Fictício|T", "Anel Coração Fictício", "Anel Meia Aliança Fictício|T"],
  "Brincos": ["Argola Lisa Fictícia", "Brinco Gota Fictício", "Brinco Ponto de Luz Fictício", "Argola Cravejada Fictícia", "Ear Cuff Fictício", "Brinco Folha com Nome Bem Comprido para Testar Duas Linhas no Card da Loja"],
  "Colares": ["Colar Riviera Fictício|C", "Choker Lisa Fictícia", "Colar Coração Fictício|C", "Colar Ponto de Luz Fictício", "Gargantilha Fictícia"],
  "Pulseiras": ["Pulseira Riviera Fictícia", "Pulseira Elos Fictícia", "Pulseira Infinito Fictícia", "Pulseira Masculina Fictícia", "Pulseira Bolinhas Fictícia"],
  "Tornozeleiras": ["Tornozeleira Lisa Fictícia", "Tornozeleira Estrela Fictícia", "Tornozeleira Bolinhas Fictícia", "Tornozeleira Dupla Fictícia"],
  "Conjuntos": ["Conjunto Gota Fictício", "Conjunto Coração Fictício", "Conjunto Riviera Fictício", "Conjunto Pérola Fictício"],
  "Berloques": ["Berloque Coração Fictício", "Berloque Estrela Fictício", "Berloque Flor Fictício"],
  "Bracelete": ["Bracelete Liso Fictício", "Bracelete Trançado Fictício", "Bracelete Cravejado Fictício", "Bracelete Aberto Fictício"],
};
const SLUG = { "Anéis": "aneis", "Brincos": "brincos", "Colares": "colares", "Pulseiras": "pulseiras", "Tornozeleiras": "tornozeleiras", "Conjuntos": "conjuntos", "Berloques": "berloques", "Bracelete": "bracelete" };
const CATS = ["Anéis", "Brincos", "Colares", "Pulseiras"], id = (n) => "teste" + String(n).padStart(2, "0");
const pecas = Array.from({ length: 24 }, (_, i) => ({ id: id(i + 1), nome: `${["Anel", "Brinco", "Colar", "Pulseira"][i % 4]} de Teste ${i + 1}`, cat: CATS[i % 4], preco: 15 + i, novo: i < 4, ...(i === 0 ? { var: { nome: "Tamanho", ops: ["14", "16", "18"] } } : {}) }));
/* uma de cada categoria por vez, para as novas ficarem misturadas na loja */
for (let k = 0; k < 6; k++) for (const [cat, l] of Object.entries(NOVAS)) if (l[k]) {
  const [nome, v] = l[k].split("|"), n = pecas.length + 1;
  pecas.push({ id: id(n), nome, cat, preco: 12.5 + ((n * 7) % 60), novo: k === 0, ...(v ? { var: v === "T" ? TAM : COMP } : {}), ...(C.ehMasc(nome, cat) ? { masc: true } : {}) });
}
pecas.forEach((p, i) => Object.assign(p, { banho: "Ouro 18k", desc: "", fotos: [], ordem: i, ativo: true, origem: "teste" }));

/* ---------- fotos: links públicos da vitrine ---------- */
const lista = (x) => (Array.isArray(x) ? x : x && Array.isArray(x.data) ? x.data : []);
const semFoto = [];
for (const [cat, slug] of Object.entries(SLUG)) {
  const r = await fetch(`https://api.dooki.com.br/v2/${C.YAMPI_ALIAS}/public/search/products?context=category&slug=${slug}&limit=100&page=1&sort_by=best_sellers&include=skus,images,categories`);
  if (!r.ok) throw new Error(`a vitrine respondeu ${r.status} em "${slug}". Nada foi gravado.`);
  const fotos = lista(await r.json()).map((p) => [...new Set(lista(p.images).map((i) => i && (i.url || (i.large && i.large.url))).filter((u) => /^https:\/\/images\.yampi\.me\//.test(u || "")))].slice(0, 4)).filter((f) => f.length);
  pecas.filter((p) => p.cat === cat).forEach((p, i) => { if (fotos[i]) p.fotos = fotos[i]; else semFoto.push(p.nome); });
}
const conta = {}; pecas.forEach((p) => (conta[p.cat] = (conta[p.cat] || 0) + 1));
console.log(`${pecas.length} peças`, conta, `| com foto: ${pecas.filter((p) => p.fotos.length).length} | com 2+ fotos: ${pecas.filter((p) => p.fotos.length > 1).length}`, semFoto.length ? "| sem foto: " + semFoto.join(", ") : "");
if (SECO) process.exit(0);

/* ---------- gravação (só no projeto de teste) ---------- */
const req = createRequire(new URL("../functions/package.json", import.meta.url));
const { initializeApp, applicationDefault } = req("firebase-admin/app");
const { getFirestore, FieldValue } = req("firebase-admin/firestore");
const app = initializeApp({ projectId: PROJETO, credential: applicationDefault() });
if (app.options.projectId !== PROJETO) throw new Error("projeto errado");
const db = getFirestore(app);
const F = { collection: (_, ...p) => db.collection(p.join("/")), doc: (_, ...p) => db.doc(p.join("/")), getDocs: (c) => c.get(), writeBatch: () => db.batch(), serverTimestamp: () => FieldValue.serverTimestamp() };

const b = db.batch(); for (const p of pecas) b.set(db.doc("produtos/" + p.id), p); await b.commit();
/* peças que não são "teste…" (ex.: importadas pelo ADM) continuam como estão */
const outras = (await C.lerAtacado(F, db)).filter((p) => !/^teste\d+$/.test(String(p.id)));
const at = [...pecas.map(C.paraAtacado), ...outras];
await C.gravarAtacado(F, db, at);
for (const slug of LOJAS) {
  const s = await db.doc("slugs/" + slug).get(); if (!s.exists) { console.log("não achei", slug); continue; }
  const uid = s.data().uid, pr = (await db.doc("precos/" + uid).get()).data() || {};
  console.log("ok", slug, await C.publicarLoja(F, db, uid, pr, at, "publicados"), "peças");
}
console.log("PRODUTOS-FIM");
