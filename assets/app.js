/* =========================================================
   ceptall · 마진 계산기 — 화면 연결
   ========================================================= */
(function () {
  "use strict";
  var C = window.MarginCalc;
  var $ = function (id) { return document.getElementById(id); };
  var state = {
    market: "smartstore",
    ssGrade: "micro",
    ssInflow: "search",
    cpCat: "food",
    tax: "general",
    target: 30,
    feeManual: false,
    touched: false,
    activePreset: null
  };
  // 공유 링크(?pr=… / ?utm_pr=… 등 유효한 공유 파라미터)로 복원된 진입인지
  var sharedEntry = false;

  /* ---------------- 분석 이벤트 (부모 ceptall 트래커) ---------------- */
  function caTrack(kind, label) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: "ceptall-track",
          target_type: kind,
          target: "margin-calculator",
          label: String(label || "").slice(0, 80)
        }, "https://ceptall.co.kr");
      }
    } catch (e) {}
  }
  function trackComplete() {
    if (state.touched) { return; }
    state.touched = true;
    try {
      if (sessionStorage.getItem("ceptall_tc_margin")) { return; }
      sessionStorage.setItem("ceptall_tc_margin", "1");
    } catch (e) {}
    caTrack("app_complete", (sharedEntry ? "shared/" : "") + state.market + "/" + state.tax);
  }

  /* ---------------- 숫자 도우미 ---------------- */
  function fmt(v) {
    if (v === null || v === undefined || !isFinite(v)) { return "—"; }
    var n = Math.round(v);
    var s = Math.abs(n).toLocaleString("ko-KR");
    return (n < 0 ? "−" : "") + s;
  }
  function won(v) { return fmt(v) + "원"; }
  function pct(v, d) {
    if (v === null || v === undefined || !isFinite(v)) { return "—"; }
    return v.toFixed(d === undefined ? 1 : d) + "%";
  }

  /* ---------------- 셀렉트 채우기 ---------------- */
  function option(v, t) {
    var o = document.createElement("option");
    o.value = v; o.textContent = t; return o;
  }
  function fillSelects() {
    var g = $("ss-grade");
    C.SMARTSTORE_ORDER.forEach(function (r) { g.appendChild(option(r.key, r.label)); });
    var f = $("ss-inflow");
    C.SMARTSTORE_SALES.forEach(function (r) { f.appendChild(option(r.key, r.label)); });
    var c = $("cp-cat");
    C.COUPANG_CATS.forEach(function (r) { c.appendChild(option(r.key, r.label + " " + r.rate + "%")); });
    g.value = state.ssGrade; f.value = state.ssInflow; c.value = state.cpCat;
  }

  /* ---------------- 입력 읽기 ---------------- */
  function readInputs() {
    return {
      price: $("price").value,
      cost: $("cost").value,
      shipIn: $("ship-in").value,
      shipCost: $("ship-cost").value,
      pack: $("pack").value,
      etc: $("etc").value,
      ad: $("ad").value,
      feeRate: $("fee-rate").value,
      taxType: state.tax,
      simpleRate: $("simple-rate").value,
      vatDeductCosts: $("vat-deduct").checked
    };
  }

  /* ---------------- 프리셋 요율 ---------------- */
  function applyPreset() {
    var note = $("preset-note");
    var feeEl = $("fee-rate");
    if (state.market === "smartstore") {
      var r = C.smartstoreRate(state.ssGrade, state.ssInflow);
      if (!state.feeManual) { feeEl.value = r; }
      note.innerHTML = "주문관리 " + C.SMARTSTORE_ORDER.filter(function (x) { return x.key === state.ssGrade; })[0].rate +
        "% (부가세 포함) + 판매수수료 " + C.SMARTSTORE_SALES.filter(function (x) { return x.key === state.ssInflow; })[0].rate +
        "% × 1.1 = <b>" + r + "%</b>. 등급·유입에 따라 4.95~6.63% 사이예요. 정산서의 실효 요율과 다르면 직접 고치세요.";
    } else if (state.market === "coupang") {
      var cat = C.COUPANG_CATS.filter(function (x) { return x.key === state.cpCat; })[0];
      var r2 = C.coupangRate(state.cpCat);
      if (!state.feeManual) { feeEl.value = r2; }
      note.innerHTML = "카테고리 표기 " + cat.rate + "% 는 부가세 별도예요. × 1.1 = <b>" + r2 +
        "%</b>가 실제로 빠져요. 배송비 수수료와 월 55,000원 서비스 이용료(월 매출 100만 원 이상)는 따로예요.";
    } else {
      note.innerHTML = "정산서에 찍힌 <b>실효 수수료율</b>을 그대로 넣으면 가장 정확해요. 11번가·G마켓·자사몰도 여기에 넣으면 됩니다.";
    }
    if (state.feeManual && state.market !== "custom") {
      note.innerHTML += " <b>지금은 직접 입력한 요율로 계산 중이에요.</b>";
    }
  }

  /* ---------------- 렌더 ---------------- */
  function render() {
    var inp = readInputs();
    var out = C.run(inp, state.target);
    var b = out.base;

    // 순수익
    var netEl = $("res-net");
    netEl.textContent = won(b.net);
    netEl.className = "res-net " + (b.net < 0 ? "is-minus" : "is-plus");

    var mBadge = $("res-margin-badge");
    mBadge.textContent = "실제 마진율 " + pct(b.margin);
    mBadge.className = "badge" + (b.margin < 0 ? " is-minus" : "");
    $("res-payout-badge").textContent = "정산 예정액 " + won(b.payout);

    // 줄
    $("line-total").textContent = won(b.total);
    $("line-total-hint").textContent = "(판매가+배송비)";
    $("line-fee").textContent = "−" + won(b.fee);
    $("line-fee-hint").textContent = "(" + pct(b.feeRate, 2) + ")";
    $("line-cost").textContent = "−" + won(inp.cost);
    $("line-ship").textContent = "−" + won(inp.shipCost);
    $("line-pack").textContent = "−" + won(Number(inp.pack || 0) + Number(inp.etc || 0));
    $("line-ad-wrap").className = "minus" + (Number(inp.ad || 0) > 0 ? "" : " hidden");
    $("line-ad").textContent = "−" + won(inp.ad);
    $("line-vat").textContent = "−" + won(b.vatDue);
    $("line-vat-hint").textContent = state.tax === "general"
      ? "(일반 · 매출 " + fmt(b.vatSales) + " − 매입 " + fmt(b.vatInput) + ")"
      : (state.tax === "simple" ? "(간이 " + pct(Number(inp.simpleRate || 0), 1) + ")" : "(면세)");
    var netLine = $("line-net");
    netLine.textContent = won(b.net);
    netLine.className = b.net < 0 ? "is-minus" : "";

    // 분해 막대
    var parts = [
      { k: "cost", label: "매입가", v: Number(inp.cost || 0), cls: "bar-cost" },
      { k: "fee", label: "수수료", v: b.fee, cls: "bar-fee" },
      { k: "ship", label: "택배비", v: Number(inp.shipCost || 0), cls: "bar-ship" },
      { k: "pack", label: "포장·기타", v: Number(inp.pack || 0) + Number(inp.etc || 0), cls: "bar-ship" },
      { k: "ad", label: "광고", v: Number(inp.ad || 0), cls: "bar-vat" },
      { k: "vat", label: "부가세", v: b.vatDue, cls: "bar-vat" }
    ].filter(function (p) { return p.v > 0; });

    var totalAbs = Math.max(b.total, 1);
    var used = parts.reduce(function (s, p) { return s + p.v; }, 0);
    var netPos = Math.max(0, b.net);
    var bar = $("res-split");
    var html = '<div class="bar">';
    parts.forEach(function (p) {
      html += '<span class="' + p.cls + '" style="width:' + (p.v / totalAbs * 100).toFixed(2) + '%"></span>';
    });
    html += '<span class="' + (b.net < 0 ? "bar-neg" : "bar-net") + '" style="width:' + ((b.net < 0 ? Math.min(totalAbs, used - totalAbs) : netPos) / totalAbs * 100).toFixed(2) + '%"></span>';
    html += "</div>";
    html += '<div class="bar-legend">';
    parts.forEach(function (p) { html += '<em class="l-' + p.k + '">' + p.label + " " + fmt(p.v) + "</em>"; });
    html += '<em class="l-net">' + (b.net < 0 ? "손실 " : "남는 돈 ") + fmt(Math.abs(b.net)) + "</em>";
    html += "</div>";
    bar.innerHTML = html;

    // ROAS
    var beRoasEl = $("res-be-roas");
    var verdict = $("roas-verdict");
    verdict.className = "roas-note";
    if (out.beRoas === null) {
      beRoasEl.textContent = "—";
      $("res-be-roas-sub").textContent = "";
      verdict.innerHTML = "지금 조건에서는 <b>한 건 팔 때마다 손해</b>예요. 광고를 켜기 전에 판매가나 매입가를 먼저 손봐야 해요.";
      verdict.className = "roas-note is-warn";
    } else {
      beRoasEl.textContent = pct(out.beRoas, 0);
      $("res-be-roas-sub").textContent = "손익분기 ROAS · 허용 광고비 " + won(out.allowedAd);
      if (out.adRoas !== null) {
        var good = out.adRoas >= out.beRoas;
        verdict.innerHTML = "지금 광고 ROAS는 <b>" + pct(out.adRoas, 0) + "</b> (" + won(b.total) + " ÷ 광고비 " + won(inp.ad) +
          ") — 손익분기 " + pct(out.beRoas, 0) + "보다 " + (good ? "높아 이익" : "낮아 손실") + "이에요.";
        verdict.className = "roas-note" + (good ? "" : " is-warn");
      } else {
        verdict.innerHTML = "광고비를 넣으면 이 숫자보다 높아야 남아요. 광고를 켜기 전 <b>허용 광고비는 " + won(out.allowedAd) + "까지</b>예요.";
      }
    }

    // 목표 마진 역산
    var tp = $("res-target-price");
    var tn = $("res-target-note");
    if (out.targetPrice === null) {
      tp.textContent = "계산 불가";
      tn.innerHTML = "수수료율(" + pct(b.feeRate, 2) + ")이 너무 높아 목표 마진 " + pct(out.targetMargin, 1) + "을 만들 수 없어요.";
    } else {
      tp.textContent = won(out.targetPrice);
      var priceNow = Number(inp.price || 0);
      var diff = out.targetPrice - priceNow;
      var word = diff > 0 ? "높여야 해요" : (diff < 0 ? "낮아도 목표 마진이 나와요" : "그대로면 돼요");
      tn.innerHTML = "목표 마진 <b>" + pct(out.targetMargin, 1) + "</b>를 남기려면 판매가 <b>" + won(out.targetPrice) + "</b>. " +
        (diff === 0 ? "지금 판매가와 같아요." : "지금 " + won(priceNow) + "보다 " + won(Math.abs(diff)) + " " + word + ".") +
        " 이 가격의 실제 마진은 " + pct(out.atTarget.margin, 1) + " (건당 " + won(out.atTarget.net) + ").";
    }
    var bp = $("res-be-price");
    if (out.bePrice === null) {
      bp.innerHTML = "손익분기 판매가 <b>—</b>";
    } else {
      bp.innerHTML = "손익분기 판매가 <b>" + won(out.bePrice) + "</b> · 이 아래로 내리면 팔수록 손해예요.";
    }

    // 흐름
    renderFlow(b, inp);
  }

  function renderFlow(b, inp) {
    var rows = [
      { name: "매입가", v: Number(inp.cost || 0), cls: "c-cost" },
      { name: "마켓 수수료", v: b.fee, cls: "c-fee" },
      { name: "택배비", v: Number(inp.shipCost || 0), cls: "c-ship" },
      { name: "포장·기타", v: Number(inp.pack || 0) + Number(inp.etc || 0), cls: "c-pack" },
      { name: "광고비", v: Number(inp.ad || 0), cls: "c-ad" },
      { name: "부가세", v: b.vatDue, cls: "c-vat" }
    ];
    var max = Math.max.apply(null, [b.total, 1].concat(rows.map(function (r) { return r.v; })));
    var html = "";
    rows.forEach(function (r) {
      if (r.v === 0) { return; }
      html += '<div class="flow-row"><span class="name">' + r.name + '</span>' +
        '<span class="flow-track"><span class="flow-fill ' + r.cls + '" style="width:' + (r.v / max * 100).toFixed(2) + '%"></span></span>' +
        '<span class="val">' + fmt(r.v) + "</span></div>";
    });
    html += '<div class="flow-row is-result"><span class="name">남는 돈</span>' +
      '<span class="flow-track"><span class="flow-fill ' + (b.net < 0 ? "c-neg" : "c-net") + '" style="width:' +
      (Math.min(max, Math.abs(b.net)) / max * 100).toFixed(2) + '%"></span></span>' +
      '<span class="val">' + fmt(b.net) + "</span></div>";
    $("flow").innerHTML = html;
  }

  /* ---------------- 복사 ---------------- */
  function copyResult() {
    var inp = readInputs();
    var b = C.run(inp, state.target);
    var lines = [
      "[ceptall 마진 계산기]",
      "판매가 " + won(inp.price) + (Number(inp.shipIn || 0) > 0 ? " + 배송비 " + won(inp.shipIn) : " (무료배송)"),
      "마켓 수수료 " + pct(b.base.feeRate, 2) + " = " + won(b.base.fee),
      "매입 " + won(inp.cost) + " · 택배 " + won(inp.shipCost) + " · 포장/기타 " + won(Number(inp.pack || 0) + Number(inp.etc || 0)) +
        (Number(inp.ad || 0) > 0 ? " · 광고 " + won(inp.ad) : ""),
      "부가세 " + won(b.base.vatDue),
      "→ 건당 순수익 " + won(b.base.net) + " (마진 " + pct(b.base.margin) + ")",
      b.beRoas === null ? "손익분기 ROAS: 계산 불가(손실)" : "손익분기 ROAS " + pct(b.beRoas, 0) + " · 허용 광고비 " + won(b.allowedAd),
      b.targetPrice === null ? "" : "목표 " + pct(state.target, 1) + " 판매가 " + won(b.targetPrice),
      "https://ceptall.co.kr/margin-calculator/"
    ].filter(Boolean);
    var text = lines.join("\n");
    writeClipboard(text, function () { toast("결과를 복사했어요"); }, function () { toast("복사가 안 되면 화면을 캡처해 주세요"); });
  }
  function writeClipboard(text, onOk, onFail) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onOk, function () { fallbackCopy(text, onOk, onFail); });
    } else { fallbackCopy(text, onOk, onFail); }
  }
  function fallbackCopy(text, onOk, onFail) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", "");
    ta.style.position = "fixed"; ta.style.left = "-9999px";
    document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    if (ok) { if (onOk) { onOk(); } } else if (onFail) { onFail(); }
  }

  /* ---------------- 공유 링크 ---------------- */
  var SHARE_BASE = "https://ceptall.co.kr/margin-calculator/";
  var shareBtnTimer = null;
  function shareUrl() {
    var q = C.buildShareQuery(state, readInputs());
    return SHARE_BASE + (q ? "?" + q : "");
  }
  function shareLink() {
    var btn = $("share-btn");
    caTrack("app_share", state.market + "/" + state.tax);
    writeClipboard(shareUrl(), function () {
      toast("공유 링크를 복사했어요");
      if (!btn) { return; }
      if (!btn.getAttribute("data-label")) { btn.setAttribute("data-label", btn.textContent); }
      btn.textContent = "복사했어요 ✓";
      btn.classList.add("is-done");
      clearTimeout(shareBtnTimer);
      shareBtnTimer = setTimeout(function () {
        btn.textContent = btn.getAttribute("data-label");
        btn.classList.remove("is-done");
      }, 1600);
    }, function () { toast("복사가 안 되면 주소를 길게 눌러 복사해 주세요"); });
  }
  var toastTimer = null;
  function toast(msg) {
    var t = $("toast");
    if (!t) {
      t = document.createElement("div");
      t.className = "toast"; t.id = "toast"; t.setAttribute("role", "status");
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.className = "toast is-on";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = "toast"; }, 1800);
  }

  /* ---------------- 위탁 예시 칩 ---------------- */
  function setActivePreset(key) {
    state.activePreset = key || null;
    document.querySelectorAll("[data-consign]").forEach(function (btn) {
      var on = btn.getAttribute("data-consign") === state.activePreset;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  function clearActivePreset() {
    if (state.activePreset) { setActivePreset(null); }
  }
  function applyConsignPreset(key) {
    var p = C.findConsignmentPreset(key);
    if (!p) { return false; }
    state.activePreset = null;
    state.ssGrade = p.ssGrade; $("ss-grade").value = p.ssGrade;
    state.ssInflow = p.ssInflow; $("ss-inflow").value = p.ssInflow;
    var fields = { price: p.price, cost: p.cost, "ship-in": p.shipIn, "ship-cost": p.shipCost, pack: p.pack, etc: p.etc, ad: p.ad };
    Object.keys(fields).forEach(function (k) { $(k).value = fields[k]; });
    $("vat-deduct").checked = true;
    setMarket(p.market);   // 수수료율을 등급·유입 기준으로 다시 채움
    setTax(p.tax);
    render();
    setActivePreset(p.key);
    toast(p.name + " 예시를 넣었어요");
    trackComplete();
    if (window.ceptallSyncHeight) { setTimeout(window.ceptallSyncHeight, 40); }
    return true;
  }

  /* ---------------- 이벤트 ---------------- */
  function setMarket(m) {
    state.market = m;
    state.feeManual = false;
    document.querySelectorAll("[data-market]").forEach(function (btn) {
      var on = btn.getAttribute("data-market") === m;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
    document.querySelectorAll("[data-preset]").forEach(function (el) {
      el.classList.toggle("hidden", el.getAttribute("data-preset") !== m);
    });
    $("fee-rate").readOnly = false;
    applyPreset();
    render();
  }
  function setTax(t) {
    state.tax = t;
    document.querySelectorAll("[data-tax]").forEach(function (btn) {
      var on = btn.getAttribute("data-tax") === t;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-selected", on ? "true" : "false");
    });
    $("simple-wrap").classList.toggle("hidden", t !== "simple");
    $("deduct-wrap").classList.toggle("hidden", t !== "general");
    render();
  }
  function bind() {
    document.querySelectorAll("[data-consign]").forEach(function (btn) {
      btn.addEventListener("click", function () { applyConsignPreset(btn.getAttribute("data-consign")); });
    });
    document.querySelectorAll("[data-market]").forEach(function (btn) {
      btn.addEventListener("click", function () { clearActivePreset(); setMarket(btn.getAttribute("data-market")); trackComplete(); });
    });
    document.querySelectorAll("[data-tax]").forEach(function (btn) {
      btn.addEventListener("click", function () { clearActivePreset(); setTax(btn.getAttribute("data-tax")); trackComplete(); });
    });
    $("ss-grade").addEventListener("change", function () {
      clearActivePreset(); state.ssGrade = this.value; state.feeManual = false; applyPreset(); render();
    });
    $("ss-inflow").addEventListener("change", function () {
      clearActivePreset(); state.ssInflow = this.value; state.feeManual = false; applyPreset(); render();
    });
    $("cp-cat").addEventListener("change", function () {
      clearActivePreset(); state.cpCat = this.value; state.feeManual = false; applyPreset(); render();
    });
    $("fee-rate").addEventListener("input", function () {
      clearActivePreset(); state.feeManual = true; applyPreset(); render();
    });
    ["price", "cost", "ship-in", "ship-cost", "pack", "etc", "ad", "simple-rate"].forEach(function (id) {
      $(id).addEventListener("input", function () { clearActivePreset(); render(); trackComplete(); });
    });
    $("vat-deduct").addEventListener("change", function () { clearActivePreset(); render(); });
    $("target-margin").addEventListener("input", function () {
      state.target = Math.max(0, Math.min(90, parseFloat(this.value) || 0));
      $("target-range").value = Math.max(5, Math.min(60, state.target));
      render();
    });
    $("target-range").addEventListener("input", function () {
      state.target = parseFloat(this.value) || 0;
      $("target-margin").value = state.target;
      render();
      trackComplete();
    });
    $("copy-btn").addEventListener("click", copyResult);
    $("share-btn").addEventListener("click", shareLink);
    $("sample-btn").addEventListener("click", function () {
      clearActivePreset();
      var v = { price: 29900, cost: 12000, "ship-in": 3000, "ship-cost": 3000, pack: 500, etc: 0, ad: 0 };
      Object.keys(v).forEach(function (k) { $(k).value = v[k]; });
      render();
      toast("예시 값을 넣었어요");
    });
    $("reset-btn").addEventListener("click", function () {
      clearActivePreset();
      var v = { price: 0, cost: 0, "ship-in": 0, "ship-cost": 0, pack: 0, etc: 0, ad: 0 };
      Object.keys(v).forEach(function (k) { $(k).value = v[k]; });
      render();
    });
    // 링크로 들어온 ?utm 등은 건드리지 않고, 결과 화면 높이만 다시 알림
    if (window.ceptallSyncHeight) { setTimeout(window.ceptallSyncHeight, 60); }
  }

  /* ---------------- 공유 링크로 들어온 값 복원 ---------------- */
  function applyShare() {
    var s;
    try { s = C.parseShare(location.search); } catch (e) { return false; }
    var has = function (k) { return Object.prototype.hasOwnProperty.call(s, k); };
    if (!Object.keys(s).length) { return false; }

    if (has("market")) { setMarket(s.market); }
    if (has("ssGrade")) { state.ssGrade = s.ssGrade; $("ss-grade").value = s.ssGrade; }
    if (has("ssInflow")) { state.ssInflow = s.ssInflow; $("ss-inflow").value = s.ssInflow; }
    if (has("cpCat")) { state.cpCat = s.cpCat; $("cp-cat").value = s.cpCat; }
    if (has("tax")) { setTax(s.tax); }

    var fields = { price: "price", cost: "cost", shipIn: "ship-in", shipCost: "ship-cost", pack: "pack", etc: "etc", ad: "ad", simpleRate: "simple-rate" };
    Object.keys(fields).forEach(function (k) { if (has(k)) { $(fields[k]).value = s[k]; } });
    if (has("vatDeducts")) { $("vat-deduct").checked = s.vatDeducts; }
    if (has("target")) {
      state.target = s.target;
      $("target-margin").value = s.target;
      $("target-range").value = Math.max(5, Math.min(60, s.target));
    }
    if (has("feeRate")) {
      $("fee-rate").value = s.feeRate;
      state.feeManual = state.market !== "custom";
    }
    applyPreset();
    render();
    return true;
  }

  function init() {
    fillSelects();
    bind();
    var shared = false;
    try { shared = applyShare(); } catch (e) { shared = false; }
    sharedEntry = !!shared;
    if (!shared) {
      applyPreset();
      render();
    }
    try {
      var q = new URLSearchParams(location.search);
      if (q.get("demo") === "1") { state.touched = false; }
    } catch (e) {}
    if (window.ceptallSyncHeight) { setTimeout(window.ceptallSyncHeight, 80); }
  }

  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", init); }
  else { init(); }
})();
