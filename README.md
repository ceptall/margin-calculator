# 마진 계산기 — 스마트스토어 · 위탁판매

판매가와 매입가로 **수수료·부가세를 뺀 건당 순수익**, 실제 마진율, 손익분기 ROAS, 목표 마진 판매가를 계산하는 웹앱입니다.

- 라이브: https://ceptall.co.kr/margin-calculator/
- 단독: https://ceptall.github.io/margin-calculator/
- 마켓 프리셋: 스마트스토어(매출 등급 × 주문 유입), 쿠팡(카테고리), 직접 입력
- 과세: 일반과세자(매입세액 공제 반영) / 간이과세자(1.5%) / 면세
- 계산 로직은 `assets/calc.js`에 분리되어 있고, `work/night13/test-calc.js`로 단위 테스트합니다.

요율 기준은 2026년 12월 판매자센터 공개 자료이며 참고용입니다.
