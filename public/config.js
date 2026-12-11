// Configuração do Firebase de cada ambiente. Estes dados são públicos por natureza (vão para o navegador);
// a segurança vem das regras do Firestore. O ambiente é escolhido pelo endereço do site:
//   vitrine-homologacao.web.app / .firebaseapp.com  -> HOMOLOGAÇÃO (teste)
//   qualquer outro endereço                         -> PRODUÇÃO
(function () {
  var AMBIENTES = {
    producao: {
      apiKey: "AIzaSyDjbDd3izuYX8MfxwVjCD8U7_4fmpjULAE",
      authDomain: "site-revendedoras-veraneio.firebaseapp.com",
      projectId: "site-revendedoras-veraneio",
      storageBucket: "site-revendedoras-veraneio.firebasestorage.app",
      messagingSenderId: "761625834649",
      appId: "1:761625834649:web:99f81f8c614c3a28fdf408"
    },
    homologacao: {
      apiKey: "AIzaSyBRK3omXZQi6S_BhMe1fErSGEr4RFdEYZo",
      authDomain: "vitrine-homologacao.firebaseapp.com",
      projectId: "vitrine-homologacao",
      storageBucket: "vitrine-homologacao.firebasestorage.app",
      messagingSenderId: "1067520957184",
      appId: "1:1067520957184:web:8f46c727ca2c8cb8da31e5"
    }
  };
  var h = String(location.hostname || "");
  var amb = /^vitrine-homologacao(--[a-z0-9-]+)?\.(web\.app|firebaseapp\.com)$/.test(h) ? "homologacao" : "producao";
  window.VERANEIO_AMBIENTE = amb;
  window.VERANEIO_CONFIG = AMBIENTES[amb];
  // Região onde as Cloud Functions foram publicadas (a mesma de functions/index.js)
  window.VERANEIO_REGIAO = "southamerica-east1";
  // Faixa fixa para nunca confundir o ambiente de teste com a produção
  if (amb === "homologacao") {
    var faixa = function () {
      if (document.getElementById("faixa-homolog")) return;
      var d = document.createElement("div");
      d.id = "faixa-homolog";
      d.textContent = "HOMOLOGAÇÃO · ambiente de teste, dados fictícios";
      d.setAttribute("style", "position:fixed;left:0;right:0;bottom:0;z-index:2147483647;background:#b45309;color:#fff;font:600 12px/1.2 system-ui,sans-serif;text-align:center;padding:4px 8px;pointer-events:none;opacity:.92");
      document.body.appendChild(d);
    };
    if (document.body) faixa(); else document.addEventListener("DOMContentLoaded", faixa);
  }
})();
