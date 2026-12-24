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
    // "T" laranja na aba do navegador, só no ambiente de teste
    if (document.head) {
      var ic = document.createElement("link");
      ic.rel = "icon"; ic.type = "image/png"; ic.sizes = "64x64";
      ic.href = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAMAAACdt4HsAAAAYFBMVEW0Uwn+/f2vSQAAAADivaLZqYS1UwjAbS+0UgevUge9aCl/fwC/PwCqVQC2VAjBWQr/AAD/fwB/AACvTwfXonu5YBvAcDLRlWjmxayrPwDNjFrftpfgt5j37eUAAAAAAAA/8QoGAAAAIHRSTlP+//8A///K/1As/wIEA5H/AQICQP////////////8AAPkJKUgAAAEUSURBVHhe7ZfdEoIgEIVPbCGioqb91/u/ZoM0aTUgujNd8V14oZ4DHmTYBVmKhvbKSEQijdpTUwxS2EtFpKLVDqkGmTMoKZd15OBvaplT6QxK6paqHZ11ALWUr9MDObWEYr3eOhRom4XxTZFNC1KL85skqQgVYwKArKDWJuhQMDwDA9YX4FsuYqYTeEmcHpt5+oDDvNqivQ6HOIPMP4Vk8LcQ/cso+phluId+RZ3pzHHUt9HtrI+v21r7x7eIN7jsRoOtmD6JRHwaLCcZIGWQMnAbM22mlEH6D372wjmqfPtCXMejLVSY+QtNcdq+6P3nmgyVupOT1ovhF9vscp/dcLBbHnbTxW77+I0nv/XlN9+s9v8Jg68NIe3ycFkAAAAASUVORK5CYII=";
      document.head.appendChild(ic);
    }
    var faixa = function () {
      if (document.getElementById("faixa-homolog")) return;
      var d = document.createElement("div");
      d.id = "faixa-homolog";
      d.textContent = "HOMOLOGAÇÃO · ambiente de teste, dados fictícios";
      d.setAttribute("style", "background:#b45309;color:#fff;font:600 12px/1.2 system-ui,sans-serif;text-align:center;padding:5px 8px");
      document.body.insertBefore(d, document.body.firstChild);
      // filete que continua visível ao rolar, sem cobrir menu nem botões
      var l = document.createElement("div");
      l.setAttribute("aria-hidden", "true");
      l.setAttribute("style", "position:fixed;left:0;right:0;top:0;height:4px;z-index:2147483647;background:#b45309;pointer-events:none");
      document.body.appendChild(l);
    };
    if (document.body) faixa(); else document.addEventListener("DOMContentLoaded", faixa);
  }
})();
