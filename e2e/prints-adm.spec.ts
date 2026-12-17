import { test, expect, Page } from "@playwright/test";
import fs from "node:fs";
const FAKE = fs.readFileSync("e2e/fake-firebase.js", "utf8");
const FOTO = "https://images.yampi.me/assets/stores/veraneio/uploads/images/peca-large.jpg";
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#f4eee4"/><circle cx="50" cy="55" r="24" fill="none" stroke="#c9a24a" stroke-width="7"/></svg>`;
const CATS = ["Anéis", "Brincos", "Colares", "Pulseiras"], NOMES = ["Anel Solitário", "Brinco Gota", "Colar Lua", "Pulseira Riviera", "Anel Aparador", "Brinco Argola", "Colar Coração", "Pulseira Elos"];
const dia = 864e5, ag = Date.now();
const LOJAS = [["u1", "Bella Semijoias", "assinante", 9], ["u2", "Ateliê da Rô", "assinante", 6], ["u3", "Brilho de Mel", "gratuito", 4], ["u4", "Joias da Duda", "gratuito", 2], ["u5", "Luz Acessórios", "gratuito", 0], ["u6", "Encanto Prata", "gratuito", 1]] as const;
function seed() {
  const at = Array.from({ length: 30 }, (_, i) => ({ id: "y" + i, nome: NOMES[i % 8] + (i > 7 ? " " + i : ""), cat: CATS[i % 4], banho: "Ouro 18k", desc: "", fotos: [FOTO], novo: false, ordem: 999, preco: 20 + (i % 30) }));
  const d: any = { "atacado/p0": { itens: at }, "admins/adm1": { nome: "Jefferson" }, "config/planos": { diasGratis: 30, carenciaVitrine: 5, valor: 29.9 }, "sistema/yampi": { total: 30, novos: 0, em: { __ts: ag } } };
  for (const p of at) d["produtos/" + p.id] = { ...p, yampiId: p.id.slice(1), ativo: true, origem: "yampi" };
  LOJAS.forEach(([u, nome, plano, nv], k) => {
    const slug = nome.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ /g, "-");
    d["lojas/" + u] = { nome, slug, cor: ["#043034", "#7a1030", "#5a3e1b", "#2f4858", "#6b4e71", "#3d5a40"][k], status: "ativa", whats: "2299999000" + k };
    d["slugs/" + slug] = { uid: u }; d["precos/" + u] = { margem: 100, arred: "90", over: {} }; d["contas/" + u] = { email: slug + "@teste.com" };
    d["planos/" + u] = plano === "assinante" ? { plano, pagoAte: { __ts: ag + 20 * dia }, origem: "pix" } : { plano, primeiroAcesso: { __ts: ag - (k === 5 ? 40 : 10 + k * 3) * dia }, ...(k === 3 ? { gratisAte: { __ts: new Date(2027, 0, 1, 23, 59, 59).getTime() } } : {}) };
    for (let j = 0; j < nv; j++) { const it = [{ id: "y" + ((j + k) % 30), nome: NOMES[(j + k) % 8], q: 1 + (j % 2), preco: 59.9 + ((j * 13 + k * 7) % 60) }];
      const tot = it.reduce((s, i) => s + i.q * i.preco, 0);
      if (j % 2) d[`lojas/${u}/leads/L${j}`] = { nome: ["Ana", "Bia", "Carla", "Duda", "Eva"][j % 5] + " " + ["Souza", "Lima", "Alves"][j % 3], tel: "22988887777", uid: u, status: "enviado", venda: "vendido", etapa: "pago", ts: { __ts: ag - (j * 2 + 1) * dia }, itens: it, total: tot };
      else d[`lojas/${u}/vendas/V${j}`] = { data: { __ts: ag - (j * 2 + 1) * dia }, cliente: ["Renata", "Paula", "Júlia", "Lara"][j % 4], tel: "", itens: it, subtotal: tot, desconto: 0, total: tot, pagamento: "pix", origem: ["whatsapp", "presencial", "instagram"][j % 3], obs: "", etapa: "entregue" }; }
  });
  d["lojas/u1"].criadoEm = { __ts: ag - 70 * dia }; d["planos/u1"] = { plano: "assinante", origem: "pix", pagoAte: { __ts: ag + 22 * dia }, primeiroAcesso: { __ts: ag - 65 * dia }, mudadoEm: { __ts: ag - 8 * dia } };
  [[-38, "a"], [-8, "b"]].forEach(([dd, k]) => d[`assinaturas/u1/pagamentos/1${k}`] = { tipo: "pix", valor: 29.9, status: "approved", aplicado: true, criadoEm: { __ts: ag + (dd as number) * dia }, pagoEm: { __ts: ag + (dd as number) * dia + 36e5 }, aplicadoEm: { __ts: ag + (dd as number) * dia + 36e5 } });
  d["assinaturas/u1/pagamentos/1c"] = { tipo: "pix", valor: 29.9, status: "cancelled", criadoEm: { __ts: ag - 9 * dia } };
  d["planos/u2"] = { plano: "assinante", origem: "cartao", pagoAte: { __ts: ag + 26 * dia }, primeiroAcesso: { __ts: ag - 40 * dia } };
  d["assinaturas/u2"] = { cartao: { id: "pre9", status: "authorized", valor: 29.9, desde: { __ts: ag - 4 * dia }, proxima: { __ts: ag + 26 * dia } } };
  d["assinaturas/u2/pagamentos/9001"] = { tipo: "cartao", valor: 29.9, status: "approved", aplicado: true, pagoEm: { __ts: ag - 4 * dia }, aplicadoEm: { __ts: ag - 4 * dia } };
  d["planos/u6"] = { plano: "assinante", origem: "cartao", pagoAte: { __ts: ag + 14 * dia }, primeiroAcesso: { __ts: ag - 50 * dia } };
  d["assinaturas/u6"] = { cartao: { id: "p6", status: "cancelled", canceladoEm: { __ts: ag - 1 * dia }, canceladoPor: "revendedora", motivo: { codigo: "nao_vendo", texto: "Volto depois do Carnaval" } } };
  d["planos/u4"] = { plano: "assinante", origem: "pix", pagoAte: { __ts: ag - 9 * dia }, primeiroAcesso: { __ts: ag - 70 * dia } };
  d["exclusoes/e1"] = { uid: "u9", nome: "Loja Exemplo Antiga", slug: "loja-exemplo-antiga", email: "antiga@exemplo.com", por: "adm1", em: { __ts: ag - 6 * dia } };
  d["planos/u5"] = { plano: "assinante", origem: "manual", manualForma: "pix", manualValor: 29.9, manualDesde: { __ts: ag - 75 * dia }, pagoAte: { __ts: ag + 12 * dia }, primeiroAcesso: { __ts: ag - 80 * dia } };
  [[-75, "a", 29.9, "pix", ""], [-48, "b", 59.8, "pix", "pagou 2 meses"], [-18, "c", 29.9, "dinheiro", ""]].forEach(([dd, k, v, f, o]) => d[`planos/u5/manuais/m${k}0000`] = { data: { __ts: ag + (dd as number) * dia }, valor: v, forma: f, obs: o, criadoEm: { __ts: ag + (dd as number) * dia } });
  return d;
}
const O = "/home/claude/prints-adm/";
test("adm", async ({ page }) => {
  await page.route(/gstatic\.com\/firebasejs\//, (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.route(/images\.yampi\.(me|io)|wsrv\.nl/, (r) => r.fulfill({ contentType: "image/svg+xml", body: SVG }));
  await page.addInitScript(([s]) => { (window as any).__FAKE_SEED = s; (window as any).__FAKE_USERS = { "adm@teste.com": { senha: "senha123", uid: "adm1" } }; (window as any).__FAKE_DELAY = {}; }, [seed()] as const);
  for (const [nome, vp] of [["pc", { width: 1366, height: 860 }], ["cel", { width: 390, height: 844 }]] as const) {
    await page.setViewportSize(vp);
    await page.goto("/adm");
    await page.locator("#lE, input[type=email], .kpi").first().waitFor();
    if (await page.getByLabel("E-mail").isVisible().catch(() => false)) { await page.getByLabel("E-mail").fill("adm@teste.com"); await page.getByLabel("Senha").fill("senha123"); await page.getByRole("button", { name: "Entrar" }).click(); }
    await expect(page.getByText("Lojas ativas")).toBeVisible();
    await page.locator("#nav").getByRole("button", { name: "Vendas" }).click(); await expect(page.locator("#rFat")).toBeVisible();
    await page.locator("#vPer [data-p=30d]").click().catch(() => {});
    await page.waitForTimeout(500); await page.screenshot({ path: O + nome + "-1-vendas.png" });
    await page.locator("#vRank .vrh").first().click(); await page.waitForTimeout(400);
    await page.locator("#vRank .vdet").scrollIntoViewIfNeeded(); await page.mouse.wheel(0, -200); await page.waitForTimeout(300);
    await page.screenshot({ path: O + nome + "-2-vendas-loja.png" });
    await page.locator("#nav").getByRole("button", { name: "Revendedoras" }).click(); await page.waitForTimeout(500);
    await page.screenshot({ path: O + nome + "-3-revendedoras.png" });
    await page.locator(".rescard", { hasText: "Bella Semijoias" }).scrollIntoViewIfNeeded(); await page.mouse.wheel(0, -60); await page.waitForTimeout(300);
    await page.screenshot({ path: O + nome + "-7-cartao-loja.png" });
    await page.getByRole("button", { name: "Assinatura de Bella Semijoias" }).click(); await page.waitForTimeout(400);
    await page.screenshot({ path: O + nome + "-8-assinatura.png" });
    if (nome === "cel") { await page.locator("#sheet .sh-body").evaluate((e) => e.scrollTo(0, 9999)); await page.waitForTimeout(300); await page.screenshot({ path: O + "cel-9-assinatura-pagamentos.png" }); }
    await page.locator("#sheet [data-x]").click();
    await page.getByRole("button", { name: "Assinatura de Ateliê da Rô" }).click(); await page.waitForTimeout(400);
    await page.screenshot({ path: O + nome + "-10-assinatura-cartao.png" });
    await page.locator("#sheet [data-x]").click();
    if (nome === "cel") {
      await page.locator("#rst").selectOption("manual"); await page.waitForTimeout(300); await page.screenshot({ path: O + "cel-11-manuais.png" });
      await page.getByRole("button", { name: "Assinatura de Luz Acessórios" }).click(); await page.waitForTimeout(400); await page.screenshot({ path: O + "cel-12-ficha-manual.png" });
      await page.locator("#sheet .sh-body").evaluate((e) => e.scrollTo(0, 9999)); await page.waitForTimeout(300); await page.screenshot({ path: O + "cel-13-ficha-manual-pag.png" });
      await page.getByRole("button", { name: "Registrar pagamento" }).click(); await page.waitForTimeout(400); await page.screenshot({ path: O + "cel-14-registrar.png" });
      await page.locator("#sheet [data-x]").click();
      await page.locator("#rst").selectOption("todas");
      await page.getByRole("button", { name: "Tornar assinante" }).first().click(); await page.waitForTimeout(400); await page.screenshot({ path: O + "cel-15-tornar.png" });
      await page.locator("#sheet [data-x]").click();
      await page.getByRole("button", { name: "Fim do grátis (todas)" }).click(); await page.waitForTimeout(400); await page.screenshot({ path: O + "cel-4-fim-gratis.png" }); await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Planos e cobrança" }).click(); await page.waitForTimeout(400); await page.screenshot({ path: O + "cel-5-planos.png" }); await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Prazo grátis de Brilho de Mel" }).click(); await page.waitForTimeout(400); await page.screenshot({ path: O + "cel-6-prazo-loja.png" });
    }
  }
});
test("excluir", async ({ page }) => {
  await page.route(/gstatic\.com\/firebasejs\//, (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.route(/images\.yampi\.(me|io)|wsrv\.nl/, (r) => r.fulfill({ contentType: "image/svg+xml", body: SVG }));
  await page.addInitScript(([s]) => { (window as any).__FAKE_SEED = s; (window as any).__FAKE_USERS = { "adm@teste.com": { senha: "senha123", uid: "adm1" } }; (window as any).__FAKE_DELAY = {}; }, [seed()] as const);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/adm");
  await page.locator("#lE, input[type=email], .kpi").first().waitFor();
  if (await page.getByLabel("E-mail").isVisible().catch(() => false)) { await page.getByLabel("E-mail").fill("adm@teste.com"); await page.getByLabel("Senha").fill("senha123"); await page.getByRole("button", { name: "Entrar" }).click(); }
  await page.locator("#nav").getByRole("button", { name: "Revendedoras" }).click(); await page.waitForTimeout(500);
  await page.locator(".rescard").first().getByRole("button", { name: /^Excluir conta/ }).scrollIntoViewIfNeeded(); await page.mouse.wheel(0, 120); await page.waitForTimeout(300);
  await page.screenshot({ path: "/home/claude/prints-exc/1-botao.png" });
  await page.locator(".rescard").first().getByRole("button", { name: /^Excluir conta/ }).click(); await page.waitForTimeout(300);
  await page.locator("#exN").fill(String(await page.locator(".rescard b").first().textContent())); await page.locator("#exS").fill("senha123"); await page.waitForTimeout(300);
  await page.screenshot({ path: "/home/claude/prints-exc/2-confirmar.png" });
});

test("cancelamentos", async ({ page }) => {
  await page.route(/gstatic\.com\/firebasejs\//, (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.route(/images\.yampi\.(me|io)|wsrv\.nl/, (r) => r.fulfill({ contentType: "image/svg+xml", body: SVG }));
  await page.addInitScript(([s]) => { (window as any).__FAKE_SEED = s; (window as any).__FAKE_USERS = { "adm@teste.com": { senha: "senha123", uid: "adm1" } }; (window as any).__FAKE_DELAY = {}; }, [seed()] as const);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/adm");
  await page.locator("#lE, input[type=email], .kpi").first().waitFor();
  if (await page.getByLabel("E-mail").isVisible().catch(() => false)) { await page.getByLabel("E-mail").fill("adm@teste.com"); await page.getByLabel("Senha").fill("senha123"); await page.getByRole("button", { name: "Entrar" }).click(); }
  await page.locator("#nav").getByRole("button", { name: "Revendedoras" }).click(); await page.waitForTimeout(500);
  await page.locator("#rst").selectOption("pediu"); await page.waitForTimeout(300);
  await page.screenshot({ path: "/home/claude/prints-exc/c1-filtro.png" });
  await page.locator("#ccAbre").click(); await page.waitForTimeout(800);
  await page.screenshot({ path: "/home/claude/prints-exc/c2-lista.png" });
});
