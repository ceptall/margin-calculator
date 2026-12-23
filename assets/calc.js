/* =========================================================
   ceptall · 스마트스토어·위탁판매 마진 계산 — 순수 계산 로직
   화면과 분리해 두어 node로 단위 테스트할 수 있게 했습니다.
   모든 금액은 원(KRW), 수수료율은 "결제금액 대비 실제 차감 비율(VAT 포함)"입니다.
   ========================================================= */
(function (root, factory) {
  if (typeof module === "object" && module.exports) { module.exports = factory(); }
  else { root.MarginCalc = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var VAT_RATE = 0.1;

  /* ---- 마켓 요율 기준 (2026-12 판매자센터·마켓플레이스 공개 자료) ---- */
  // 스마트스토어: 주문관리수수료(VAT 포함) + 판매수수료(VAT 별도 → 1.1배)
  var SMARTSTORE_ORDER = [
    { key: "micro", label: "영세 · 연매출 3억 이하", rate: 1.947 },
    { key: "small1", label: "중소1 · 3억~5억", rate: 2.563 },
    { key: "small2", label: "중소2 · 5억~10억", rate: 2.728 },
    { key: "small3", label: "중소3 · 10억~30억", rate: 3.003 },
    { key: "general", label: "일반 · 30억 초과", rate: 3.63 }
  ];
  var SMARTSTORE_SALES = [
    { key: "search", label: "네이버쇼핑·검색 유입", rate: 2.73 },
    { key: "link", label: "셀러 마케팅 링크 유입", rate: 0.91 }
  ];
  // 쿠팡: 카테고리별 판매수수료(VAT 별도 → 1.1배)
  var COUPANG_CATS = [
    { key: "food", label: "식품 (건강기능식품 포함)", rate: 10.6 },
    { key: "fashion", label: "패션의류·잡화", rate: 10.5 },
    { key: "beauty", label: "뷰티", rate: 9.6 },
    { key: "living", label: "생활용품", rate: 7.8 },
    { key: "digital", label: "가전·디지털", rate: 7.8 },
    { key: "kitchen", label: "주방용품", rate: 10.8 },
    { key: "home", label: "가구·홈인테리어", rate: 10.8 },
    { key: "baby", label: "출산·유아", rate: 10.0 },
    { key: "sports", label: "스포츠·레저", rate: 10.8 },
    { key: "book", label: "도서·음반·문구", rate: 10.8 },
    { key: "pet", label: "반려·애완용품", rate: 10.8 }
  ];

  function findRate(list, key) {
    for (var i = 0; i < list.length; i++) { if (list[i].key === key) { return list[i].rate; } }
    return list[0].rate;
  }

  // 스마트스토어 실효 수수료율(%) — 주문관리(VAT 포함) + 판매수수료×1.1
  function smartstoreRate(orderKey, inflowKey) {
    var a = findRate(SMARTSTORE_ORDER, orderKey);
    var b = findRate(SMARTSTORE_SALES, inflowKey);
    return round2(a + b * (1 + VAT_RATE));
  }
  // 쿠팡 실효 수수료율(%) — 표기 요율은 VAT 별도이므로 ×1.1
  function coupangRate(catKey) {
    return round2(findRate(COUPANG_CATS, catKey) * (1 + VAT_RATE));
  }

  /* ---- 위탁 상품군 원클릭 예시 3종 (18회차 소싱 리서치 시나리오) ----
     모두 스마트스토어 일반 등급(3.63%) · 셀러링크 유입(0.91%) = 4.63%, 일반과세, 무료배송·택배비 0 기준. */
  var CONSIGNMENT_PRESETS = [
    {
      key: "fruit", emoji: "🍎", name: "제철 과일",
      market: "smartstore", ssGrade: "general", ssInflow: "link", tax: "general",
      price: 29900, cost: 19000, shipIn: 0, shipCost: 0, pack: 0, etc: 0, ad: 0
    },
    {
      key: "cosmetics", emoji: "🧴", name: "화장품",
      market: "smartstore", ssGrade: "general", ssInflow: "link", tax: "general",
      price: 32900, cost: 19000, shipIn: 0, shipCost: 0, pack: 0, etc: 0, ad: 0
    },
    {
      key: "supplement", emoji: "💊", name: "건기식",
      market: "smartstore", ssGrade: "general", ssInflow: "link", tax: "general",
      price: 49900, cost: 29000, shipIn: 0, shipCost: 0, pack: 0, etc: 0, ad: 0
    }
  ];
  function findConsignmentPreset(key) {
    for (var i = 0; i < CONSIGNMENT_PRESETS.length; i++) {
      if (CONSIGNMENT_PRESETS[i].key === key) { return CONSIGNMENT_PRESETS[i]; }
    }
    return null;
  }

  function round1(v) { return Math.round(v * 10) / 10; }
  function round2(v) { return Math.round(v * 100) / 100; }

  function num(v) {
    if (v === null || v === undefined || v === "") { return 0; }
    var n = typeof v === "number" ? v : parseFloat(String(v).replace(/[^0-9.\-]/g, ""));
    return isFinite(n) ? n : 0;
  }

  /* ---- 한 건 정산 ---- */
  // inp: { price, cost, shipIn, shipCost, pack, etc, ad, feeRate,
  //        taxType: 'general' | 'simple' | 'exempt', simpleRate, vatDeductCosts }
  function settle(inp) {
    var T = num(inp.price) + num(inp.shipIn);          // 고객 결제 총액 (VAT 포함)
    var feeRate = Math.max(0, Math.min(60, num(inp.feeRate)));
    var fee = Math.round(T * feeRate / 100);
    var costBase = num(inp.cost) + num(inp.shipCost) + num(inp.pack) + num(inp.etc) + num(inp.ad);

    var vatDue = 0;
    var vatSales = 0;
    var vatInput = 0;
    if (inp.taxType === "general") {
      vatSales = T / (1 + VAT_RATE);                   // 매출세액 = T - T/1.1
      vatSales = T - vatSales;
      var deductible = fee + (inp.vatDeductCosts === false ? 0 : costBase);
      vatInput = deductible - deductible / (1 + VAT_RATE);
      vatDue = vatSales - vatInput;
    } else if (inp.taxType === "simple") {
      vatDue = T * Math.max(0, num(inp.simpleRate)) / 100;
    }

    var payout = T - fee;                              // 마켓 정산 예정액
    var net = payout - costBase - vatDue;              // 건당 순수익

    return {
      total: T,
      feeRate: feeRate,
      fee: fee,
      payout: payout,
      costs: costBase,
      vatSales: vatSales,
      vatInput: vatInput,
      vatDue: vatDue,
      net: net,
      margin: T > 0 ? (net / T) * 100 : 0
    };
  }

  /* ---- 판매가를 모르는 상태에서 순수익 계산(역산용) ---- */
  function netForTotal(T, inp) {
    var copy = {};
    for (var k in inp) { if (Object.prototype.hasOwnProperty.call(inp, k)) { copy[k] = inp[k]; } }
    copy.price = T;
    copy.shipIn = 0;
    return settle(copy);
  }

  // 순수익 = 0 이 되는 총 결제금액
  function breakEvenTotal(inp) {
    var lo = 0, hi = Math.max(1000, (num(inp.cost) + num(inp.shipCost) + num(inp.pack) + num(inp.etc) + num(inp.ad)) * 2 + 1000);
    var guard = 0;
    while (netForTotal(hi, inp).net < 0 && guard < 60) { hi *= 2; guard++; }
    if (netForTotal(hi, inp).net < 0) { return null; }
    for (var i = 0; i < 80; i++) {
      var mid = (lo + hi) / 2;
      if (netForTotal(mid, inp).net < 0) { lo = mid; } else { hi = mid; }
    }
    return (lo + hi) / 2;
  }

  // 목표 마진율(총 결제금액 대비)을 만족하는 총 결제금액
  function targetTotal(inp, targetMargin) {
    var m = Math.max(0, num(targetMargin)) / 100;
    if (m >= 0.95) { return null; }
    var lo = 0;
    var hi = Math.max(1000, (num(inp.cost) + num(inp.shipCost) + num(inp.pack) + num(inp.etc) + num(inp.ad)) * 2 + 1000);
    var guard = 0;
    function f(T) { return netForTotal(T, inp).net - m * T; }
    while (f(hi) < 0 && guard < 60) { hi *= 2; guard++; }
    if (f(hi) < 0) { return null; }
    for (var i = 0; i < 80; i++) {
      var mid = (lo + hi) / 2;
      if (f(mid) < 0) { lo = mid; } else { hi = mid; }
    }
    return (lo + hi) / 2;
  }

  // 100원 단위로 올림
  function roundPrice(v, unit) {
    var u = unit || 100;
    if (!isFinite(v)) { return 0; }
    return Math.max(0, Math.ceil(v / u) * u);
  }

  /* ---- 화면용 종합 결과 ---- */
  function run(inp, targetMargin) {
    var base = settle(inp);
    // 손익분기 판매가·ROAS는 광고비를 0으로 두고 계산해야 '허용 광고비'가 나옵니다.
    var inpNoAd = {};
    for (var kk in inp) { if (Object.prototype.hasOwnProperty.call(inp, kk)) { inpNoAd[kk] = inp[kk]; } }
    inpNoAd.ad = 0;
    var beTotal = breakEvenTotal(inpNoAd);
    var beRoas = (beTotal !== null && base.total > 0 && base.total - beTotal > 0)
      ? (base.total / (base.total - beTotal)) * 100
      : null;

    var target = (targetMargin === undefined || targetMargin === null) ? 30 : num(targetMargin);
    var tTotal = targetTotal(inp, target);
    var targetPrice = tTotal === null ? null : roundPrice(tTotal - num(inp.shipIn));
    var atTarget = null;
    if (targetPrice !== null) {
      var c = {};
      for (var k in inp) { if (Object.prototype.hasOwnProperty.call(inp, k)) { c[k] = inp[k]; } }
      c.price = targetPrice;
      atTarget = settle(c);
    }

    var adRoas = num(inp.ad) > 0 ? (base.total / num(inp.ad)) * 100 : null;

    return {
      base: base,
      beTotal: beTotal,
      bePrice: beTotal === null ? null : Math.max(0, beTotal - num(inp.shipIn)),
      beRoas: beRoas,
      targetMargin: target,
      targetPrice: targetPrice,
      atTarget: atTarget,
      adRoas: adRoas,
      allowedAd: base.total > 0 && beTotal !== null ? Math.max(0, base.total - beTotal) : 0
    };
  }

  /* =========================================================
     결과 공유 링크 (?pr=35000&c=18000 …) 직렬화·복원
     - 기본값과 같은 값은 링크에서 뺀다.
     - 생성은 짧은 키(pr=35000&c=18000)를 쓴다. 워드프레스 우회 스니펫(12208)이
       마진 계산기 페이지에서 이 짧은 키들을 iframe으로 넘겨준다.
     - 복원은 짧은 키와 예전 링크의 utm_ 접두 키(utm_pr=…) 둘 다 받는다.
     - 워드프레스 예약어(?p=글 ID → 홈으로 301)는 쓰지 않는다.
     ========================================================= */
  var SHARE_PREFIX = "";
  var SHARE_LEGACY_PREFIX = "utm_";
  var SHARE_DEFAULTS = {
    market: "smartstore", ssGrade: "micro", ssInflow: "search", cpCat: "food", tax: "general",
    price: 29900, cost: 12000, shipIn: 3000, shipCost: 3000, pack: 500, etc: 0, ad: 0,
    simpleRate: 1.5, vatDeducts: true, target: 30
  };
  var SHARE_MONEY_MAX = 1000000000; // 10억 원

  function hasKey(list, key) {
    for (var i = 0; i < list.length; i++) { if (list[i].key === key) { return true; } }
    return false;
  }

  // st: { market, ssGrade, ssInflow, cpCat, tax, target, feeManual }
  // inp: readInputs() 결과
  function buildShareQuery(st, inp) {
    st = st || {}; inp = inp || {};
    var D = SHARE_DEFAULTS;
    var parts = [];
    function add(key, value, def) {
      if (value === undefined || value === null) { return; }
      value = String(value);
      if (value === String(def)) { return; }
      parts.push(SHARE_PREFIX + key + "=" + encodeURIComponent(value));
    }
    var market = st.market || D.market;
    add("m", market, D.market);
    if (market === "smartstore") {
      add("g", st.ssGrade || D.ssGrade, D.ssGrade);
      add("i", st.ssInflow || D.ssInflow, D.ssInflow);
    } else if (market === "coupang") {
      add("k", st.cpCat || D.cpCat, D.cpCat);
    }
    var tax = st.tax || D.tax;
    add("t", tax, D.tax);
    add("pr", Math.round(num(inp.price)), D.price);
    add("c", Math.round(num(inp.cost)), D.cost);
    add("si", Math.round(num(inp.shipIn)), D.shipIn);
    add("sc", Math.round(num(inp.shipCost)), D.shipCost);
    add("pk", Math.round(num(inp.pack)), D.pack);
    add("e", Math.round(num(inp.etc)), D.etc);
    add("a", Math.round(num(inp.ad)), D.ad);
    if (st.feeManual || market === "custom") {
      parts.push(SHARE_PREFIX + "f=" + encodeURIComponent(String(round2(num(inp.feeRate)))));
    }
    if (tax === "simple") { add("r", num(inp.simpleRate), D.simpleRate); }
    if (tax === "general" && inp.vatDeductCosts === false) { parts.push(SHARE_PREFIX + "v=0"); }
    var tm = (st.target === undefined || st.target === null) ? D.target : num(st.target);
    add("tm", tm, D.target);
    return parts.join("&");
  }

  // 쿼리 문자열에서 공유 상태를 읽는다. 잘못된 값·범위 밖 값·모르는 키는 버리고 기본값을 쓴다.
  function parseShare(search) {
    var out = {};
    var s = String(search || "");
    var qi = s.indexOf("?");
    if (qi !== -1) { s = s.slice(qi + 1); }
    var hi = s.indexOf("#");
    if (hi !== -1) { s = s.slice(0, hi); }
    if (!s) { return out; }

    var map = {};
    s.split("&").forEach(function (pair) {
      if (!pair) { return; }
      var eq = pair.indexOf("=");
      var k = (eq === -1 ? pair : pair.slice(0, eq)).toLowerCase();
      var v = eq === -1 ? "" : pair.slice(eq + 1);
      try {
        k = decodeURIComponent(k.replace(/\+/g, " "));
        v = decodeURIComponent(v.replace(/\+/g, " ")).trim();
      } catch (e) { return; }
      if (k && !Object.prototype.hasOwnProperty.call(map, k)) { map[k] = v; }
    });
    function str(key) {
      if (Object.prototype.hasOwnProperty.call(map, key)) { return map[key]; }
      var legacy = SHARE_LEGACY_PREFIX + key;
      if (Object.prototype.hasOwnProperty.call(map, legacy)) { return map[legacy]; }
      return undefined;
    }
    function ranged(key, lo, hi) {
      var raw = str(key);
      if (raw === undefined || !/^\d+(\.\d+)?$/.test(raw)) { return undefined; }
      var n = parseFloat(raw);
      if (!isFinite(n) || n < lo || n > hi) { return undefined; }
      return n;
    }
    function money(key) {
      var n = ranged(key, 0, SHARE_MONEY_MAX);
      return n === undefined ? undefined : Math.round(n);
    }

    var market = str("m");
    if (market === "smartstore" || market === "coupang" || market === "custom") { out.market = market; }
    var g = str("g");
    if (g !== undefined && hasKey(SMARTSTORE_ORDER, g)) { out.ssGrade = g; }
    var i = str("i");
    if (i !== undefined && hasKey(SMARTSTORE_SALES, i)) { out.ssInflow = i; }
    var k = str("k");
    if (k !== undefined && hasKey(COUPANG_CATS, k)) { out.cpCat = k; }
    var t = str("t");
    if (t === "general" || t === "simple" || t === "exempt") { out.tax = t; }
    var p = money("pr"); if (p !== undefined) { out.price = p; }
    var c = money("c"); if (c !== undefined) { out.cost = c; }
    var si = money("si"); if (si !== undefined) { out.shipIn = si; }
    var sc = money("sc"); if (sc !== undefined) { out.shipCost = sc; }
    var pk = money("pk"); if (pk !== undefined) { out.pack = pk; }
    var e = money("e"); if (e !== undefined) { out.etc = e; }
    var a = money("a"); if (a !== undefined) { out.ad = a; }
    var f = ranged("f", 0, 60); if (f !== undefined) { out.feeRate = round2(f); }
    var r = ranged("r", 0, 10); if (r !== undefined) { out.simpleRate = r; }
    var v = str("v");
    if (v === "0") { out.vatDeducts = false; } else if (v === "1") { out.vatDeducts = true; }
    var tm = ranged("tm", 0, 90); if (tm !== undefined) { out.target = tm; }
    return out;
  }

  return {
    VAT_RATE: VAT_RATE,
    SMARTSTORE_ORDER: SMARTSTORE_ORDER,
    SMARTSTORE_SALES: SMARTSTORE_SALES,
    COUPANG_CATS: COUPANG_CATS,
    smartstoreRate: smartstoreRate,
    coupangRate: coupangRate,
    settle: settle,
    run: run,
    breakEvenTotal: breakEvenTotal,
    targetTotal: targetTotal,
    roundPrice: roundPrice,
    round1: round1,
    round2: round2,
    CONSIGNMENT_PRESETS: CONSIGNMENT_PRESETS,
    findConsignmentPreset: findConsignmentPreset,
    SHARE_PREFIX: SHARE_PREFIX,
    SHARE_LEGACY_PREFIX: SHARE_LEGACY_PREFIX,
    SHARE_DEFAULTS: SHARE_DEFAULTS,
    buildShareQuery: buildShareQuery,
    parseShare: parseShare
  };
});
