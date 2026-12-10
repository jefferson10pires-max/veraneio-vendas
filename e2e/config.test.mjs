// node --test e2e/config.test.mjs — confere que cada endereço usa a config do ambiente certo
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const src = fs.readFileSync(new URL("../public/config.js", import.meta.url), "utf8");
const rodar = (hostname) => { const ctx = { location: { hostname }, document: { body: null, addEventListener() {} } }; ctx.window = ctx; vm.runInNewContext(src, ctx); return ctx; };
test("produção, homologação e local escolhem a config certa", () => {
  for (const h of ["vitrine-de-semijoias.web.app", "site-revendedoras-veraneio.web.app", "localhost", "vitrine-homologacao.example.com", "xvitrine-homologacao.web.app"]) {
    const c = rodar(h); assert.equal(c.VERANEIO_AMBIENTE, "producao", h); assert.equal(c.VERANEIO_CONFIG.projectId, "site-revendedoras-veraneio", h);
  }
  for (const h of ["vitrine-homologacao.web.app", "vitrine-homologacao.firebaseapp.com", "vitrine-homologacao--pr12-abc.web.app"]) {
    const c = rodar(h); assert.equal(c.VERANEIO_AMBIENTE, "homologacao", h); assert.equal(c.VERANEIO_CONFIG.projectId, "vitrine-homologacao", h);
  }
  assert.equal(rodar("x").VERANEIO_REGIAO, "southamerica-east1");
});
