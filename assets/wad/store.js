/* ==========================================================================
   ود الخليفة — طبقة بيانات لوحة الإدارة (محلية فقط)
   تُستخدم من صفحة الإدارة ومن جسر المتجر.
   ========================================================================== */
(function (global) {
  "use strict";

  var KEYS = {
    users: "wad.admin.users.v1",
    catalog: "wad.catalog.v1",
    payments: "wad.payments.v1",
    orders: "wd.orders.v1",
    cart: "wd.cart.v1",
    session: "wad.session.v1",
    settings: "wad.settings.v1",
    audit: "wad.audit.v1"
  };

  var PERMS = [
    { id: "prices.edit", label: "تعديل الأسعار" },
    { id: "products.add", label: "إضافة منتجات" },
    { id: "products.remove", label: "تعطيل أو حذف منتجات" },
    { id: "payments.manage", label: "إدارة طرق الدفع" },
    { id: "orders.view", label: "عرض الطلبات" },
    { id: "orders.manage", label: "تحديث حالة الطلبات" },
    { id: "users.manage", label: "إدارة المستخدمين" },
    { id: "settings.manage", label: "إعدادات المتجر" },
    { id: "backup.manage", label: "نسخ احتياطي واستعادة" }
  ];

  var DEFAULT_STAFF_PERMS = ["prices.edit", "products.add", "orders.view"];

  var SEED_PAYMENTS = [
    {
      id: "pay-bank",
      name: "تحويل بنكي",
      note: "حوّل المبلغ إلى حساب المتجر ثم أرسل صورة الإيصال. (تجريبي — لا يوجد دفع حقيقي)",
      enabled: true
    },
    {
      id: "pay-wallet",
      name: "محفظة إلكترونية",
      note: "جوالي / كاش / STC Pay — أرسل رقم العملية بعد التحويل. (تجريبي)",
      enabled: true
    },
    {
      id: "pay-card",
      name: "بطاقة بنكية",
      note: "دفع بطاقة تجريبي — لا تُخصم أي مبالغ ولا تُخزَّن بيانات البطاقة.",
      enabled: true
    }
  ];

  /* ----------------------------- storage --------------------------------- */

  function readJSON(key, fallback) {
    try {
      var raw = global.localStorage.getItem(key);
      if (!raw) return fallback;
      var value = JSON.parse(raw);
      return value == null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  /* ------------------------------- sha256 -------------------------------- */

  function sha256(ascii) {
    function rightRotate(value, amount) {
      return (value >>> amount) | (value << (32 - amount));
    }

    var mathPow = Math.pow;
    var maxWord = mathPow(2, 32);
    var i;
    var j;
    var result = "";
    var words = [];
    var asciiBitLength = ascii.length * 8;
    var hash = sha256.h = sha256.h || [];
    var k = sha256.k = sha256.k || [];
    var primeCounter = k.length;

    var isComposite = {};
    for (var candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (i = 0; i < 313; i += candidate) {
          isComposite[i] = candidate;
        }
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }

    ascii += "\x80";
    while (ascii.length % 64 - 56) ascii += "\x00";
    for (i = 0; i < ascii.length; i++) {
      j = ascii.charCodeAt(i);
      if (j >> 8) return "";
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;

    for (j = 0; j < words.length; ) {
      var w = words.slice(j, (j += 16));
      var oldHash = hash;
      hash = hash.slice(0, 8);

      for (i = 0; i < 64; i++) {
        var w15 = w[i - 15];
        var w2 = w[i - 2];
        var a = hash[0];
        var e = hash[4];
        if (i >= 16) {
          w[i] =
            (w[i - 16] +
              (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
              w[i - 7] +
              (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
            0;
        }
        var temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          w[i];
        var temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }

      for (i = 0; i < 8; i++) {
        hash[i] = (hash[i] + oldHash[i]) | 0;
      }
    }

    for (i = 0; i < 8; i++) {
      for (j = 3; j + 1; j--) {
        var b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  function utf8(value) {
    try {
      return unescape(encodeURIComponent(String(value)));
    } catch (error) {
      return String(value);
    }
  }

  function randomSalt() {
    var bytes = new Uint8Array(16);
    try {
      (global.crypto || {}).getRandomValues(bytes);
    } catch (error) {
      for (var i = 0; i < bytes.length; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    var out = "";
    for (var j = 0; j < bytes.length; j++) {
      out += (bytes[j] < 16 ? "0" : "") + bytes[j].toString(16);
    }
    return out;
  }

  var ITERATIONS = 1200;

  function hashPassword(password, salt, iterations) {
    salt = salt || randomSalt();
    iterations = iterations || ITERATIONS;
    var value = utf8(password);
    var digest = sha256(salt + "|" + value);
    for (var i = 1; i < iterations; i++) {
      digest = sha256(digest + salt);
    }
    return { salt: salt, hash: digest, iterations: iterations };
  }

  function verifyPassword(password, user) {
    if (!user || !user.salt || !user.hash) return false;
    var iterations = user.iterations || ITERATIONS;
    var digest = sha256(user.salt + "|" + utf8(password));
    for (var i = 1; i < iterations; i++) {
      digest = sha256(digest + user.salt);
    }
    if (digest.length !== user.hash.length) return false;
    var diff = 0;
    for (var j = 0; j < digest.length; j++) {
      diff |= digest.charCodeAt(j) ^ user.hash.charCodeAt(j);
    }
    return diff === 0;
  }

  /* -------------------------------- users -------------------------------- */

  function getUsers() {
    var users = readJSON(KEYS.users, []);
    return Array.isArray(users) ? users : [];
  }

  function saveUsers(users) {
    return writeJSON(KEYS.users, users);
  }

  function findUser(username) {
    var needle = String(username || "").trim().toLowerCase();
    return (
      getUsers().filter(function (user) {
        return String(user.username || "").toLowerCase() === needle;
      })[0] || null
    );
  }

  function createUser(data) {
    var users = getUsers();
    var username = String(data.username || "").trim();
    if (!/^[a-zA-Z0-9._-]{3,32}$/.test(username)) {
      return { ok: false, error: "اسم المستخدم يجب أن يكون 3–32 حرفًا إنجليزيًا/رقمًا." };
    }
    if (findUser(username)) {
      return { ok: false, error: "اسم المستخدم مستخدم مسبقًا." };
    }
    if (String(data.password || "").length < 6) {
      return { ok: false, error: "كلمة المرور 6 أحرف على الأقل." };
    }
    var role = data.role === "admin" ? "admin" : "staff";
    var perms =
      role === "admin"
        ? PERMS.map(function (perm) {
            return perm.id;
          })
        : (data.perms || []).filter(function (id) {
            return PERMS.some(function (perm) {
              return perm.id === id;
            });
          });
    var secret = hashPassword(data.password, null, ITERATIONS);
    var user = {
      username: username,
      name: String(data.name || username).trim(),
      role: role,
      perms: perms,
      salt: secret.salt,
      hash: secret.hash,
      iterations: secret.iterations,
      active: true,
      createdAt: new Date().toISOString()
    };
    users.push(user);
    if (!saveUsers(users)) return { ok: false, error: "تعذر الحفظ في المتصفح." };
    return { ok: true, user: user };
  }

  function updateUser(username, patch) {
    var users = getUsers();
    var index = users.findIndex(function (user) {
      return user.username === username;
    });
    if (index < 0) return false;
    users[index] = Object.assign({}, users[index], patch || {});
    return saveUsers(users);
  }

  function setPassword(username, password) {
    if (String(password || "").length < 6) {
      return { ok: false, error: "كلمة المرور 6 أحرف على الأقل." };
    }
    var secret = hashPassword(password, null, ITERATIONS);
    return updateUser(username, secret) ? { ok: true } : { ok: false, error: "تعذر الحفظ." };
  }

  function deleteUser(username) {
    var users = getUsers().filter(function (user) {
      return user.username !== username;
    });
    return saveUsers(users);
  }

  /* ------------------------------- session ------------------------------- */

  function getSession() {
    try {
      var raw = global.localStorage.getItem(KEYS.session);
      if (!raw) return null;
      var session = JSON.parse(raw);
      if (!session || !session.username) return null;
      if (!session.at || Date.now() - session.at > 7 * 24 * 60 * 60 * 1000) return null;
      return session;
    } catch (error) {
      return null;
    }
  }

  function setSession(user) {
    try {
      global.localStorage.setItem(
        KEYS.session,
        JSON.stringify({ username: user.username, at: Date.now() })
      );
      return true;
    } catch (error) {
      return false;
    }
  }

  function clearSession() {
    try {
      global.localStorage.removeItem(KEYS.session);
    } catch (error) {
      /* ignore */
    }
  }

  function currentUser() {
    var session = getSession();
    if (!session) return null;
    var user = findUser(session.username);
    return user && user.active ? user : null;
  }

  function can(user, perm) {
    if (!user || !user.active) return false;
    if (user.role === "admin") return true;
    return (user.perms || []).indexOf(perm) >= 0;
  }

  /* ------------------------------- catalog ------------------------------- */

  function getCatalog() {
    var catalog = readJSON(KEYS.catalog, null);
    if (!catalog || typeof catalog !== "object") catalog = {};
    if (!catalog.overrides || typeof catalog.overrides !== "object") catalog.overrides = {};
    if (!Array.isArray(catalog.products)) catalog.products = [];
    return catalog;
  }

  function saveCatalog(catalog) {
    return writeJSON(KEYS.catalog, catalog);
  }

  function setOverride(id, patch) {
    if (!id) return false;
    var catalog = getCatalog();
    catalog.overrides[id] = Object.assign({}, catalog.overrides[id], patch || {});
    return saveCatalog(catalog);
  }

  function clearOverride(id) {
    var catalog = getCatalog();
    delete catalog.overrides[id];
    return saveCatalog(catalog);
  }

  function addProduct(data) {
    var catalog = getCatalog();
    var product = {
      id: "wadx-" + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36),
      name: String(data.name || "").trim(),
      label: String(data.label || "").trim(),
      price: Math.max(0, Math.round(Number(data.price) || 0)),
      kind: ["game", "digital", "subscription", "service"].indexOf(data.kind) >= 0 ? data.kind : "digital",
      active: true,
      createdAt: new Date().toISOString()
    };
    if (!product.name) return { ok: false, error: "اسم المنتج مطلوب." };
    catalog.products.push(product);
    if (!saveCatalog(catalog)) return { ok: false, error: "تعذر الحفظ." };
    return { ok: true, product: product };
  }

  function updateProduct(id, patch) {
    var catalog = getCatalog();
    var index = catalog.products.findIndex(function (item) {
      return item.id === id;
    });
    if (index < 0) return false;
    catalog.products[index] = Object.assign({}, catalog.products[index], patch || {});
    return saveCatalog(catalog);
  }

  function removeProduct(id) {
    var catalog = getCatalog();
    catalog.products = catalog.products.filter(function (item) {
      return item.id !== id;
    });
    return saveCatalog(catalog);
  }

  /* ------------------------------- payments ------------------------------ */

  function getPayments() {
    var payments = readJSON(KEYS.payments, null);
    if (!Array.isArray(payments)) {
      payments = SEED_PAYMENTS.map(function (item) {
        return Object.assign({}, item);
      });
      writeJSON(KEYS.payments, payments);
    }
    return payments;
  }

  function savePayments(payments) {
    return writeJSON(KEYS.payments, payments);
  }

  function activePayments() {
    return getPayments().filter(function (payment) {
      return payment.enabled !== false;
    });
  }

  function addPayment(data) {
    var payments = getPayments();
    var name = String(data.name || "").trim();
    if (!name) return { ok: false, error: "اسم طريقة الدفع مطلوب." };
    var payment = {
      id: "pay-" + Date.now().toString(36) + Math.floor(Math.random() * 1000).toString(36),
      name: name,
      note: String(data.note || "").trim(),
      enabled: true,
      createdAt: new Date().toISOString()
    };
    payments.push(payment);
    if (!savePayments(payments)) return { ok: false, error: "تعذر الحفظ." };
    return { ok: true, payment: payment };
  }

  function updatePayment(id, patch) {
    var payments = getPayments();
    var index = payments.findIndex(function (item) {
      return item.id === id;
    });
    if (index < 0) return false;
    payments[index] = Object.assign({}, payments[index], patch || {});
    return savePayments(payments);
  }

  function removePayment(id) {
    return savePayments(
      getPayments().filter(function (item) {
        return item.id !== id;
      })
    );
  }

  /* -------------------------------- orders ------------------------------- */

  function getOrders() {
    var orders = readJSON(KEYS.orders, []);
    return Array.isArray(orders) ? orders : [];
  }

  function saveOrders(orders) {
    return writeJSON(KEYS.orders, orders.slice(0, 60));
  }

  function updateOrderStatus(number, status) {
    var orders = getOrders();
    var order = orders.filter(function (item) {
      return item.number === number;
    })[0];
    if (!order) return false;
    if (["processing", "completed", "cancelled"].indexOf(status) < 0) return false;
    order.status = status;
    if (status === "completed") {
      order.completedAt = new Date().toISOString();
      (order.items || []).forEach(function (item) {
        item.deliveryStatus = "delivered";
      });
    }
    order.events = order.events || [];
    order.events.push({
      title: status === "completed" ? "اكتمل الطلب" : status === "cancelled" ? "أُلغي الطلب" : "أُعيد الطلب قيد التنفيذ",
      note: "تحديث من لوحة الإدارة على هذا الجهاز.",
      at: new Date().toISOString()
    });
    return saveOrders(orders);
  }

  function deleteOrder(number) {
    return saveOrders(
      getOrders().filter(function (item) {
        return item.number !== number;
      })
    );
  }

  /* ------------------------------- settings ------------------------------ */

  var DEFAULT_SETTINGS = {
    announcement: "",
    announcementEnabled: false,
    supportEmail: "",
    supportWhatsapp: "",
    showAdminButton: false,
    publishRepo: "albra000/albra000.github.io",
    publishBranch: "main",
    publishToken: "",
    lastPublishAt: ""
  };

  function getSettings() {
    var settings = readJSON(KEYS.settings, null);
    if (!settings || typeof settings !== "object") settings = {};
    return Object.assign({}, DEFAULT_SETTINGS, settings);
  }

  function saveSettings(patch) {
    var settings = Object.assign({}, getSettings(), patch || {});
    return writeJSON(KEYS.settings, settings);
  }

  /* -------------------------------- audit -------------------------------- */

  function getAudit() {
    var entries = readJSON(KEYS.audit, []);
    return Array.isArray(entries) ? entries : [];
  }

  function logAudit(action, details) {
    var session = getSession();
    var entries = getAudit();
    entries.unshift({
      at: new Date().toISOString(),
      user: session ? session.username : "system",
      action: String(action || ""),
      details: String(details || "")
    });
    return writeJSON(KEYS.audit, entries.slice(0, 250));
  }

  /* -------------------------------- format ------------------------------- */

  function formatMoney(cents) {
    return "$" + (Number(cents || 0) / 100).toFixed(2);
  }

  function formatDate(iso) {
    var date = new Date(iso);
    if (isNaN(date.getTime())) return "—";
    try {
      return date.toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" });
    } catch (error) {
      return date.toISOString().slice(0, 16).replace("T", " ");
    }
  }

  global.WadData = {
    KEYS: KEYS,
    PERMS: PERMS,
    DEFAULT_STAFF_PERMS: DEFAULT_STAFF_PERMS,
    readJSON: readJSON,
    writeJSON: writeJSON,
    getUsers: getUsers,
    saveUsers: saveUsers,
    findUser: findUser,
    createUser: createUser,
    updateUser: updateUser,
    setPassword: setPassword,
    deleteUser: deleteUser,
    getSession: getSession,
    setSession: setSession,
    clearSession: clearSession,
    currentUser: currentUser,
    can: can,
    verifyPassword: verifyPassword,
    getCatalog: getCatalog,
    saveCatalog: saveCatalog,
    setOverride: setOverride,
    clearOverride: clearOverride,
    addProduct: addProduct,
    updateProduct: updateProduct,
    removeProduct: removeProduct,
    getPayments: getPayments,
    activePayments: activePayments,
    addPayment: addPayment,
    updatePayment: updatePayment,
    removePayment: removePayment,
    getOrders: getOrders,
    saveOrders: saveOrders,
    updateOrderStatus: updateOrderStatus,
    deleteOrder: deleteOrder,
    getSettings: getSettings,
    saveSettings: saveSettings,
    getAudit: getAudit,
    logAudit: logAudit,
    formatMoney: formatMoney,
    formatDate: formatDate
  };
})(window);
