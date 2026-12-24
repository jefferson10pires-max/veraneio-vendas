// node --test e2e/config.test.mjs — confere que cada endereço usa a config do ambiente certo
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const src = fs.readFileSync(new URL("../public/config.js", import.meta.url), "utf8");
const rodar = (hostname) => { const icones = [], ctx = { icones, location: { hostname }, document: { body: null, head: { appendChild: (x) => icones.push(x) }, createElement: () => ({}), addEventListener() {} } }; ctx.window = ctx; vm.runInNewContext(src, ctx); return ctx; };
test("produção, homologação e local escolhem a config certa", () => {
  for (const h of ["vitrine-de-semijoias.web.app", "site-revendedoras-veraneio.web.app", "localhost", "vitrine-homologacao.example.com", "xvitrine-homologacao.web.app"]) {
    const c = rodar(h); assert.equal(c.VERANEIO_AMBIENTE, "producao", h); assert.equal(c.VERANEIO_CONFIG.projectId, "site-revendedoras-veraneio", h); assert.equal(c.icones.length, 0, h);
  }
  for (const h of ["vitrine-homologacao.web.app", "vitrine-homologacao.firebaseapp.com", "vitrine-homologacao--pr12-abc.web.app"]) {
    const c = rodar(h); assert.equal(c.VERANEIO_AMBIENTE, "homologacao", h); assert.equal(c.VERANEIO_CONFIG.projectId, "vitrine-homologacao", h); assert.equal(c.icones[0].rel, "icon", h);
  }
  assert.equal(rodar("x").VERANEIO_REGIAO, "southamerica-east1");
});

// RG-05: se a Yampi falhar no meio, a atualização para sem devolver catálogo pela metade
const { mkdtempSync, copyFileSync } = await import("node:fs");
const { tmpdir } = await import("node:os");
const { test: t5 } = await import("node:test");
const { default: as } = await import("node:assert/strict");
t5("Yampi: contagem de uma categoria falhando cancela a atualização", async () => {
  const dir = mkdtempSync(tmpdir() + "/cat-"); copyFileSync("public/catalogo.js", dir + "/c.mjs");
  const C = await import(dir + "/c.mjs"), st = globalThis.setTimeout, ft = globalThis.fetch;
  let falhar = false; globalThis.setTimeout = (f) => st(f, 0);
  globalThis.fetch = async (u) => {
    const slug = new URL(u).searchParams.get("slug");
    if (u.includes("/count")) return falhar && slug === "brincos" ? { ok: false, status: 503 } : { ok: true, json: async () => ({ data: { total_pages: slug === "brincos" ? 3 : 1 } }) };
    const pg = new URL(u).searchParams.get("page");
    return { ok: true, json: async () => ({ meta: { name: slug }, data: [{ id: slug + pg, name: slug, prices: { data: { price: 10 } }, skus: [], images: [] }] }) };
  };
  try {
    as.equal((await C.buscarYampi(["aneis", "brincos"])).produtos.size, 5);
    falhar = true; await as.rejects(C.buscarYampi(["aneis", "brincos"]), /brincos.*Nada foi alterado/);
  } finally { globalThis.setTimeout = st; globalThis.fetch = ft; }
});
