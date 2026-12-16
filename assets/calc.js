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
    round2: round2
  };
});
