/* Excluir a conta de uma revendedora (só o ADM, e só com senha confirmada há pouco).
 * Sem dependência direta do Firebase para dar para testar: recebe as operações prontas. */
import { Erro } from "./mp.js";

export const MAX_IDADE_LOGIN_S = 5 * 60; // a senha do ADM precisa ter sido confirmada nos últimos 5 minutos
const UID_OK = /^[A-Za-z0-9]{6,64}$/;
const norm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").trim().replace(/\s+/g, " ").toLowerCase();

/** Tudo o que pertence à revendedora (cada caminho é apagado com as subcoleções). */
export const caminhosDaLoja = (uid) => [
  `catalogos/${uid}`, `precos/${uid}`, `banners/${uid}`, `acessos/${uid}`,
  `rascunhos/${uid}`, `planos/${uid}`, `assinaturas/${uid}`, `contas/${uid}`,
  `lojas/${uid}`, // por último: pedidos, vendas, avaliações, peças próprias, fotos… Enquanto ela existir, dá para tentar de novo
];

/**
 * @param op { get(path), apagarTudo(path), apagarUsuario(uid), cancelarCartao(uid), registrar(dados), agora() }
 * @param pedido { eu: {uid, admin, authTime}, uid, confirma }
 */
export async function excluirLoja(op, { eu, uid, confirma }) {
  if (!eu || !eu.admin) throw new Erro("so_adm", 403);
  const idade = Math.floor(op.agora() / 1000) - Number(eu.authTime || 0);
  if (!(idade >= -60 && idade <= MAX_IDADE_LOGIN_S)) throw new Erro("confirme_senha", 401);
  if (typeof uid !== "string" || !UID_OK.test(uid)) throw new Erro("uid", 400);
  if (uid === eu.uid) throw new Erro("propria_conta", 400);
  if (await op.get(`admins/${uid}`)) throw new Erro("conta_adm", 400);
  const loja = await op.get(`lojas/${uid}`);
  if (!loja) throw new Erro("nao_existe", 404);
  if (!norm(confirma) || norm(confirma) !== norm(loja.nome)) throw new Erro("nome_nao_confere", 400);

  // não deixa cartão cobrando de quem não tem mais conta: cancela antes de apagar
  const ass = (await op.get(`assinaturas/${uid}`)) || {};
  const c = ass.cartao;
  if (c && ["authorized", "pending", "paused"].includes(c.status)) {
    try { await op.cancelarCartao(uid); } catch (e) { throw new Erro("cartao_nao_cancelou", 502); }
  }
  const conta = (await op.get(`contas/${uid}`)) || {};
  const slug = typeof loja.slug === "string" ? loja.slug : "";
  if (slug) { const s = await op.get(`slugs/${slug}`); if (s && s.uid === uid) await op.apagarTudo(`slugs/${slug}`); }
  // o login sai primeiro e a loja por último: se cair no meio, é só excluir de novo que continua de onde parou
  try { await op.apagarUsuario(uid); } catch (e) { if (e && e.code !== "auth/user-not-found") throw e; }
  for (const p of caminhosDaLoja(uid)) await op.apagarTudo(p);
  // registro mínimo para o ADM saber quem excluiu o quê e quando (sem pedidos nem dados de clientes)
  await op.registrar({ uid, nome: String(loja.nome || "").slice(0, 80), slug, email: String(conta.email || "").slice(0, 120), por: eu.uid, em: op.agora() });
  return { ok: true, uid, slug };
}
