import { test, expect, Page } from "@playwright/test";
import fs from "node:fs";
const FAKE = fs.readFileSync("e2e/fake-firebase.js", "utf8");
const FOTO = "https://images.yampi.me/assets/stores/veraneio/uploads/images/peca-large.jpg";
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#f4eee4"/><circle cx="50" cy="55" r="24" fill="none" stroke="#c9a24a" stroke-width="7"/><circle cx="50" cy="29" r="7" fill="#e8f1f4" stroke="#c9a24a" stroke-width="2"/></svg>`;
const CATS = ["Anéis", "Brincos", "Colares", "Pulseiras"];
const NOMES = ["Anel Solitário", "Brinco Gota", "Colar Lua", "Pulseira Riviera", "Anel Aparador", "Brinco Argola", "Colar Coração", "Pulseira Elos"];
const dia = 864e5, ag = Date.now();
function seed() {
  const at = Array.from({ length: 40 }, (_, i) => ({ id: "y" + i, nome: NOMES[i % 8] + (i > 7 ? " " + i : ""), cat: CATS[i % 4], banho: "Ouro 18k", desc: "", fotos: [FOTO], novo: false, ordem: 999, preco: 20 + (i % 30) }));
  const d: any = { "atacado/p0": { itens: at } };
  d["lojas/u1"] = { nome: "Minha Loja", slug: "minha-loja", cor: "#043034", status: "ativa", whats: "22999990000", frete: 199, freteRegra: "acima" };
  d["precos/u1"] = { margem: 100, arred: "90", over: {} };
  d["slugs/minha-loja"] = { uid: "u1" };
  d["contas/u1"] = { email: "rev@teste.com" };
  d["planos/u1"] = { plano: "assinante", primeiroAcesso: { __ts: Date.UTC(2026, 9, 1) } };
  for (const p of at.slice(0, 30)) d["produtos/" + p.id] = { ...p, yampiId: p.id.slice(1), ativo: true, origem: "yampi" };
  const L = (id: string, nome: string, h: number, itens: any[], extra: any = {}) => ({ nome, tel: "22988887777", uid: "u1", status: "enviado", ts: { __ts: ag - h * 36e5 }, itens, total: itens.reduce((s, i) => s + i.preco * i.q, 0), ...extra });
  d["lojas/u1/leads/A1"] = L("A1", "Mariana Souza", 1, [{ id: "y2", nome: "Colar Lua", q: 1, preco: 89.9 }, { id: "y1", nome: "Brinco Gota", q: 2, preco: 49.9 }]);
  d["lojas/u1/leads/A2"] = L("A2", "Fernanda Lima", 5, [{ id: "y3", nome: "Pulseira Riviera", q: 1, preco: 119.9 }], { venda: "vendido", etapa: "pago", hist: [{ etapa: "pago", em: ag - 4 * 36e5 }] });
  d["lojas/u1/leads/A3"] = L("A3", "Juliana Alves", 30, [{ id: "y0", nome: "Anel Solitário", q: 1, preco: 69.9 }], { venda: "vendido", etapa: "entregue", hist: [{ etapa: "pago", em: ag - 29 * 36e5, obs: "Pix" }, { etapa: "entregue", em: ag - 20 * 36e5 }] });
  d["lojas/u1/leads/A4"] = L("A4", "Patrícia Rocha", 60, [{ id: "y6", nome: "Colar Coração", q: 1, preco: 99.9 }], { venda: "vendido", etapa: "entregue" });
  d["lojas/u1/leads/A5"] = L("A5", "Camila Dias", 3, [{ id: "y5", nome: "Brinco Argola", q: 1, preco: 59.9 }], { status: "abandonado" });
  d["lojas/u1/vendas/V1"] = { data: { __ts: ag - 2 * dia }, cliente: "Renata (presencial)", tel: "", itens: [{ id: "y7", nome: "Pulseira Elos", q: 1, preco: 79.9 }], subtotal: 79.9, desconto: 0, total: 79.9, pagamento: "pix", origem: "presencial", obs: "", etapa: "entregue" };
  for (let k = 0; k < 8; k++) d["lojas/u1/vendas/H" + k] = { data: { __ts: ag - (3 + k * 3) * dia }, cliente: "Cliente " + k, tel: "", itens: [{ id: "y" + k, nome: NOMES[k], q: 1, preco: 60 + k * 9 }], subtotal: 60 + k * 9, desconto: 0, total: 60 + k * 9, pagamento: "pix", origem: k % 2 ? "whatsapp" : "instagram", obs: "", etapa: "entregue" };
  d["lojas/u1/avaliacoes/AAAAAAAAAAAAAAAAAAA1"] = { produto: "y2", nome: "Ana", nota: 5, texto: "Amei!", status: "pendente", ts: { __ts: ag } };
  return d;
}
async function prep(page: Page) {
  await page.route(/gstatic\.com\/firebasejs\//, (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.route(/images\.yampi\.(me|io)|wsrv\.nl/, (r) => r.fulfill({ contentType: "image/svg+xml", body: SVG }));
  await page.addInitScript(([s]) => { (window as any).__FAKE_SEED = s; (window as any).__FAKE_USERS = { "rev@teste.com": { senha: "senha123", uid: "u1" } }; (window as any).__FAKE_DELAY = {}; }, [seed()] as const);
  await page.goto("/painel");
  await page.getByLabel("E-mail").fill("rev@teste.com"); await page.getByLabel("Senha").fill("senha123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("Link da sua loja")).toBeVisible();
}
const O = "/home/claude/prints/";
const shot = async (page: Page, n: string, full = true) => { await page.waitForTimeout(400); await page.screenshot({ path: O + n + ".png", fullPage: false }); };
test("celular", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prep(page);
  await shot(page, "1-inicio");
  await page.locator("#nav [data-tab=pedidos]:visible").click(); await expect(page.locator("#pL .pitem").first()).toBeVisible();
  await shot(page, "2-pedidos");
  await page.locator("#pL .pitem", { hasText: "Juliana" }).click(); await expect(page.locator(".tl")).toBeVisible();
  await shot(page, "3-pedido");
  await page.mouse.wheel(0, 700); await shot(page, "3b-pedido-pecas");
  await page.locator("#pSt").click(); await shot(page, "4-status", false);
  await page.keyboard.press("Escape");
  await page.locator("#nav [data-tab=mais]:visible").click(); await shot(page, "5-mais", false);
  await page.keyboard.press("Escape");
  await page.locator("#nav [data-tab=analises]:visible").click(); await expect(page.locator("#kFat")).toBeVisible();
  await shot(page, "6-analises");
});
test("computador", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 820 });
  await prep(page);
  await page.locator("#nav [data-tab=pedidos]:visible").click(); await expect(page.locator("#pL .pitem").first()).toBeVisible();
  await shot(page, "7-pc-pedidos", false);
  await page.locator("#pL .pitem", { hasText: "Mariana" }).click(); await expect(page.locator(".tl")).toBeVisible();
  await shot(page, "8-pc-pedido", false);
  await page.locator("#nav [data-tab=analises]:visible").click(); await expect(page.locator("#kFat")).toBeVisible();
  await shot(page, "9-pc-analises", false);
});
test("mais", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prep(page);
  await page.locator("#nav [data-tab=mais]:visible").click(); await shot(page, "mais-celular", false);
  const el = page.locator(".folha, [role=dialog]").first();
  await el.evaluate((e: any) => { const sc = e.querySelector("#mais")?.closest("[class]"); });
});
test("pecas-status", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prep(page);
  await page.locator("#nav [data-tab=pecas]:visible").click(); await expect(page.locator("#modoHint")).toBeAttached();
  await shot(page, "pecas-topo", false);
  await page.locator("#nav [data-tab=pedidos]:visible").click();
  await page.locator("#pL .pitem", { hasText: "Fernanda" }).click(); await page.locator("#pSt").click();
  await page.locator("#sfE").click().catch(() => {});
  await shot(page, "status-novo", false);
});
test("calc", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prep(page);
  await page.locator("#nav [data-tab=mais]:visible").click(); await shot(page, "calc-mais", false);
  await page.locator("#mais [data-tab=calc]").click();
  await page.locator("#cProd").fill("20"); await page.locator("#cEnv").fill("3"); await page.locator("#cEmb").fill("2"); await page.locator("#cTx").fill("5");
  await page.screenshot({ path: "/home/claude/prints/calc-full.png", fullPage: true });
});

const C = "/home/claude/prints-clientes/";
const fixLink = (page: Page) => page.evaluate(() => { document.querySelectorAll("code,.linkbox").forEach((e: any) => { if (/localhost/.test(e.textContent)) e.textContent = e.textContent.replace(/https?:\/\/localhost:\d+/, "vitrine-de-semijoias.web.app").replace(/^localhost:\d+/, "vitrine-de-semijoias.web.app"); }); });
const sc = async (page: Page, n: string) => { await page.waitForTimeout(450); await fixLink(page); await page.screenshot({ path: C + n + ".png" }); };
test("clientes", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await prep(page);
  await sc(page, "1-inicio");
  await page.locator("#nav [data-tab=pedidos]:visible").click(); await expect(page.locator("#pL .pitem").first()).toBeVisible();
  await sc(page, "2-pedidos");
  await page.locator("#pL .pitem", { hasText: "Mariana" }).click(); await expect(page.locator(".tl")).toBeVisible();
  await sc(page, "3-pedido");
  await page.mouse.wheel(0, -2000); await page.locator("#pSt").click(); await sc(page, "5-atualizar-status");
  await page.keyboard.press("Escape");
  await page.locator("#nav [data-tab=mais]:visible").click(); await sc(page, "6-menu-mais");
  await page.locator("#mais [data-tab=calc]").click();
  await page.locator("#cProd").fill("20"); await page.locator("#cEnv").fill("3"); await page.locator("#cEmb").fill("2"); await page.locator("#cTx").fill("5");
  await sc(page, "7-calculadora");
  await page.locator("#cOut").scrollIntoViewIfNeeded(); await page.mouse.wheel(0, -120); await sc(page, "8-calculadora-precos");
  await page.locator("#nav [data-tab=analises]:visible").click(); await expect(page.locator("#kFat")).toBeVisible();
  await sc(page, "9-analises");
  await page.setViewportSize({ width: 1366, height: 820 });
  await page.locator("#nav [data-tab=pedidos]:visible").click(); await expect(page.locator("#pL .pitem").first()).toBeVisible();
  await page.locator("#pL .pitem", { hasText: "Mariana" }).click(); await expect(page.locator(".tl")).toBeVisible();
  await sc(page, "10-computador");
});
