/* ==========================================================================
   ود الخليفة — جسر المتجر مع لوحة الإدارة
   يُحقن في نسخة www فقط (لا يُعدّل ملفات site الأصلية)، أو يُحمَّل من
   النسخة المنشورة على GitHub Pages بعد قراءة store-data.json.
   - يطبّق تعديلات الأسعار والأسماء
   - يعرض المنتجات المضافة من الإدارة
   - يضيف اختيار طريقة الدفع في صفحة الطلب
   - يسجّل طريقة الدفع داخل الطلب
   - يضيف زر الدخول إلى لوحة الإدارة (داخل التطبيق فقط)
   ========================================================================== */
(function () {
  "use strict";

  var Data = window.WadData;
  if (!Data) return;

  // النسخة العامة على الويب: لا زر إدارة ولا فتح مخفي
  var LIVE = Boolean(window.__WAD_LIVE__);

  var KINDS = {
    game: "شحن ألعاب",
    digital: "بطاقات رقمية",
    subscription: "اشتراكات",
    service: "خدمات"
  };

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function money(cents) {
    return "$" + (Number(cents || 0) / 100).toFixed(2);
  }

  /* ------------------------- 1) أسعار المتجر الحالية ---------------------- */

  var catalog = Data.getCatalog();
  var overrides = catalog.overrides || {};

  // تطابق أسعار السلة المحفوظة مع الأسعار الحالية (قبل تهيئة المتجر)
  try {
    var rawCart = window.localStorage.getItem(Data.KEYS.cart);
    if (rawCart) {
      var cart = JSON.parse(rawCart);
      if (Array.isArray(cart)) {
        var changed = false;
        cart.forEach(function (item) {
          var override = overrides[item.id];
          if (override && typeof override.price === "number" && override.price !== item.price) {
            item.price = override.price;
            changed = true;
          }
          if (override && override.name && override.name !== item.name) {
            item.name = override.name;
            changed = true;
          }
        });
        if (changed) {
          window.localStorage.setItem(Data.KEYS.cart, JSON.stringify(cart));
        }
      }
    }
  } catch (error) {
    /* تجاهل */
  }

  function applyOverrides() {
    var buttons = document.querySelectorAll("[data-add]");
    Array.prototype.forEach.call(buttons, function (button) {
      var id = button.getAttribute("data-add");
      var override = overrides[id];
      if (!override) return;

      if (typeof override.price === "number") {
        button.setAttribute("data-price", String(override.price));
        var priceEl = button.querySelector("bdi");
        if (priceEl) priceEl.textContent = money(override.price);
      }
      if (override.name) {
        button.setAttribute("data-name", override.name);
      }
      if (override.active === false) {
        button.disabled = true;
        button.classList.add("wad-pkg-disabled");
        button.setAttribute("aria-disabled", "true");
        button.title = "غير متوفر حاليًا";
        if (!button.querySelector(".wad-soldout")) {
          var badge = document.createElement("small");
          badge.className = "wad-soldout";
          badge.textContent = "غير متوفر";
          button.appendChild(badge);
        }
      }
    });
  }

  /* --------------------- 2) منتجات مضافة من الإدارة ---------------------- */

  function renderExtraProducts() {
    var products = (catalog.products || []).filter(function (product) {
      return product.active !== false;
    });
    if (!products.length) return;
    var checkout = $("#checkout");
    if (!checkout || $("#wadExtraProducts")) return;

    var byKind = {};
    products.forEach(function (product) {
      var kind = KINDS[product.kind] ? product.kind : "digital";
      (byKind[kind] = byKind[kind] || []).push(product);
    });

    var cards = Object.keys(byKind)
      .map(function (kind) {
        var buttons = byKind[kind]
          .map(function (product) {
            return (
              '<button class="pkg" type="button" data-add="' +
              escapeHtml(product.id) +
              '" data-name="' +
              escapeHtml(product.name) +
              '" data-price="' +
              Number(product.price || 0) +
              '" data-kind="' +
              escapeHtml(kind) +
              '"><span>' +
              escapeHtml(product.label || product.name) +
              "</span><bdi>" +
              money(product.price) +
              "</bdi></button>"
            );
          })
          .join("");

        return (
          '<article class="product-card">' +
          '<div class="product-body">' +
          "<h3>" +
          escapeHtml(KINDS[kind]) +
          "</h3>" +
          '<div class="packages">' +
          buttons +
          "</div>" +
          "</div>" +
          "</article>"
        );
      })
      .join("");

    var section = document.createElement("section");
    section.className = "section";
    section.id = "wadExtraProducts";
    section.innerHTML =
      '<div class="container">' +
      '<div class="section-head"><div>' +
      '<span class="eyebrow"><span class="dot"></span> ' +
      (LIVE ? "جديد في المتجر" : "أُضيفت من الإدارة") +
      "</span>" +
      '<h2 class="section-title">منتجات <span class="accent">إضافية</span></h2>' +
      '<p class="section-sub">' +
      (LIVE
        ? "منتجات وعروض إضافية متوفرة الآن."
        : "منتجات أُنشئت من لوحة الإدارة على هذا الجهاز.") +
      "</p></div></div>" +
      '<div class="products-grid">' +
      cards +
      "</div></div>";

    checkout.parentNode.insertBefore(section, checkout);
  }

  /* ------------------------ 3) طرق الدفع في الطلب ------------------------ */

  function renderPayments() {
    var form = $("#checkoutForm");
    if (!form || $("#wadPayMethod")) return;
    var grid = form.querySelector(".form-grid");
    if (!grid) return;

    var methods = Data.activePayments();
    if (!methods.length) return;

    var options = methods
      .map(function (payment) {
        return (
          '<option value="' +
          escapeHtml(payment.id) +
          '">' +
          escapeHtml(payment.name) +
          "</option>"
        );
      })
      .join("");

    var field = document.createElement("div");
    field.className = "field full wad-pay-field";
    field.innerHTML =
      '<label for="wadPayMethod">طريقة الدفع</label>' +
      '<select id="wadPayMethod" name="wadPayMethod" class="wad-select">' +
      options +
      "</select>" +
      '<span class="field-hint" id="wadPayHint"></span>';

    var noteField = $("#note");
    var noteWrapper = noteField ? noteField.closest(".field") : null;
    if (noteWrapper && noteWrapper.parentNode === grid) {
      grid.insertBefore(field, noteWrapper.nextSibling);
    } else {
      grid.appendChild(field);
    }

    var select = $("#wadPayMethod");
    var hint = $("#wadPayHint");

    function updateHint() {
      var selected = methods.filter(function (payment) {
        return payment.id === select.value;
      })[0];
      if (hint) hint.textContent = selected && selected.note ? selected.note : "";
    }

    select.addEventListener("change", updateHint);
    updateHint();
  }

  // تسجيل طريقة الدفع داخل الطلب عند حفظه
  function installOrderPatch() {
    if (window.__wadOrderPatch) return;
    window.__wadOrderPatch = true;
    var original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === Data.KEYS.orders) {
        try {
          var orders = JSON.parse(value);
          if (Array.isArray(orders) && orders.length && !orders[0].payment) {
            var select = document.getElementById("wadPayMethod");
            if (select && select.value) {
              orders[0].payment = select.options[select.selectedIndex].textContent.trim();
              value = JSON.stringify(orders);
            }
          }
        } catch (error) {
          /* تجاهل */
        }
      }
      return original.call(this, key, value);
    };
  }

  /* --------------------------- 4) شريط الإعلان --------------------------- */

  function renderAnnouncement() {
    var settings = Data.getSettings();
    if (!settings.announcementEnabled || !settings.announcement) return;
    if ($("#wadAnnounce")) return;
    var bar = document.createElement("div");
    bar.id = "wadAnnounce";
    bar.className = "wad-announce";
    bar.textContent = settings.announcement;
    document.body.insertBefore(bar, document.body.firstChild);
  }

  /* ------------------------- 5) زر لوحة الإدارة -------------------------- */

  function renderAdminButton() {
    if (LIVE) return;
    if (!Data.getSettings().showAdminButton) return;
    if ($(".wad-admin-fab")) return;
    var link = document.createElement("a");
    link.className = "wad-admin-fab";
    link.href = "./admin.html";
    link.setAttribute("aria-label", "لوحة الإدارة");
    link.title = "لوحة الإدارة";
    link.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M12 3l7 3v5.2c0 4.3-2.9 7.7-7 9.8-4.1-2.1-7-5.5-7-9.8V6l7-3z"/>' +
      '<path d="M9.2 12.3l1.8 1.8 3.8-3.9"/>' +
      "</svg>";
    document.body.appendChild(link);
  }

  /* --------------------- 6) فتح مخفي: 5 نقرات على الشعار ------------------ */

  function installSecretTap() {
    if (LIVE) return;
    if (window.__wadSecretTap) return;
    window.__wadSecretTap = true;

    var taps = [];
    var WINDOW_MS = 2600;
    var NEEDED = 5;

    function handle(event) {
      var now = Date.now();
      taps = taps.filter(function (time) {
        return now - time < WINDOW_MS;
      });
      taps.push(now);
      if (taps.length >= NEEDED) {
        taps = [];
        event.preventDefault();
        window.location.href = "./admin.html";
      }
    }

    var targets = document.querySelectorAll(".site-header .brand, .brand");
    if (!targets.length) return;
    Array.prototype.forEach.call(targets, function (target) {
      target.addEventListener("click", handle);
    });
  }

  function start() {
    applyOverrides();
    renderExtraProducts();
    renderPayments();
    renderAnnouncement();
    renderAdminButton();
    installSecretTap();
  }

  installOrderPatch();

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
