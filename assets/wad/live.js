/* ==========================================================================
   ود الخليفة — تحميل بيانات المتجر على النسخة المنشورة (GitHub Pages)
   يُنشَر تلقائيًا من لوحة الإدارة، ويعمل بدون أي واجهة إدارة.
   الخطوات: قراءة store-data.json ثم حقن البيانات محليًا ثم تحميل الجسر.
   ========================================================================== */
(function () {
  "use strict";

  window.__WAD_LIVE__ = true;

  var DATA_URL = "./store-data.json";
  var STORE_URL = "./assets/wad/store.js";
  var BRIDGE_URL = "./assets/wad/bridge.js";

  function loadScript(src) {
    return new Promise(function (resolve) {
      var script = document.createElement("script");
      script.src = src;
      script.async = false;
      script.onload = function () {
        resolve();
      };
      script.onerror = function () {
        resolve();
      };
      document.body.appendChild(script);
    });
  }

  function seed(data) {
    if (!data || typeof data !== "object") return;
    try {
      if (data.catalog && typeof data.catalog === "object") {
        localStorage.setItem("wad.catalog.v1", JSON.stringify(data.catalog));
      }
      if (Array.isArray(data.payments)) {
        localStorage.setItem("wad.payments.v1", JSON.stringify(data.payments));
      }
      if (data.settings && typeof data.settings === "object") {
        localStorage.setItem("wad.settings.v1", JSON.stringify(data.settings));
      }
      localStorage.setItem("wad.live.syncedAt", String(data.updatedAt || new Date().toISOString()));
    } catch (error) {
      /* مساحة التخزين ممتلئة أو محظورة — نكمل بدون بيانات */
    }
  }

  fetch(DATA_URL, { cache: "no-store" })
    .then(function (response) {
      return response.ok ? response.json() : null;
    })
    .then(seed)
    .catch(function () {
      return null;
    })
    .then(function () {
      return loadScript(STORE_URL);
    })
    .then(function () {
      return loadScript(BRIDGE_URL);
    });
})();
