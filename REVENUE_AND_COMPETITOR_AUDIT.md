# Prob8 — 3-Year Revenue Projections (`$199 -> $299` @ `1,000` Subs · PPCP)

> **Parameters:** **Free (`$0`, `10` dossiers/county)** · **Pro Tier 1 (`$199/mo` Early Adopter, First `1,000` Paid Subs, grandfathered while active)** · **Pro Tier 2 (`$299/mo` Standard, programmatic flip at `1,000` Paid Subs)** · **Zero Launch Promo Discounts (`$0` M1 discount)** · **Payment Processor:** **PayPal Complete Payments / PPCP (`2.89% + $0.29` Advanced Card + PayPal Payouts/Hyperwallet)** · **Affiliates:** `25% / 30%+$250 / 35%+$500 / 40%+$1k` (**Months 1–12 only -> `0%` at Month 13+**) + `$5,000 / 250 net >=3-cycle verified` + Top-3 Monthly Leaderboard (`$850/mo`).

---

## 1. Realistic Base Case (`60%` Affiliate @ `33%–37%` Blended Tier · `1,000th` Sub Flips `$199 -> $299` in Month 13)

| Metric | Year 1 (`$199` Ramp to `960`) | Year 2 (`1,000` -> `$299` + Y1 `0%` Decay) | Year 3 (`$299` Scale + Full `0%` Decay) | **3-Year Cumulative** |
| :--- | :---: | :---: | :---: | :---: |
| **Ending Active Paid Subs** | **960** *(`$199`)* | **2,490** *(`625` `$199` + `1,865` `$299`)* | **4,220** *(`435` `$199` + `3,785` `$299`)* | **4,220** |
| **Ending Monthly Pace -> Year-End ARR** | `$191,040/mo` -> **`$2.29M` ARR** | `$682,010/mo` -> **`$8.18M` ARR** | `$1,218,280/mo` -> **`$14.62M` ARR** | **`$14.62M` Ending ARR** |
| **Billed Subscriber-Months** | `4,145` | `20,265` *(`8,580` @ `$199` + `11,685` @ `$299`)* | `41,640` *(`6,360` @ `$199` + `35,280` @ `$299`)* | `66,050` |
| **Gross Scheduled Revenue** | `$824,855` | `$5,201,235` | `$11,814,360` | **`$17,840,450`** |
| *(Less)* `Refer 3 = Free Month` Redemptions | `-$8,159` | `-$51,968` | `-$118,144` | `-$178,271` |
| **ACTUAL CASH COLLECTED (Net Rev)** | **`$816,696`** | **`$5,149,267`** | **`$11,696,216`** | **`$17,662,179`** |
| *(Less)* Affiliate Recurring (M1–M12 Only, M13+ = `$0`) | `-$161,706` *(33%)* | `-$921,719` *(35%)* | `-$1,660,863` *(37%)* | `-$2,744,288` |
| *(Less)* Tier + `$5k/250` + Leaderboard Bonuses | `-$10,150` | `-$45,700` | `-$75,200` | `-$131,050` |
| **Total Affiliate Payout (% of Net Cash)** | **`-$171,856` (`21.0%`)** | **`-$967,419` (`18.8%`)** | **`-$1,736,063` (`14.8%`)** | **`-$2,875,338` (`16.3%`)** |
| *(Less)* PPCP (`2.89% + $0.29` + Payouts/ACH) | `-$25,243` | `-$156,132` | `-$352,976` | `-$534,351` |
| *(Less)* Enterprise Hosting & Proxy Pool | `-$9,600` | `-$36,000` | `-$78,000` | `-$123,600` |
| **NET OPERATING PROFIT (SDE Margin)** | **`$609,997` (`74.7%`)** | **`$3,989,716` (`77.5%`)** | **`$9,529,177` (`81.5%`)** | **`$14,128,890` (`80.0%`)** |

```
YEAR 1 CASH WATERFALL ($816,696 Net Cash -> $609,997 Operating Profit = 74.7% SDE)
Net Cash Collected   [████████████████████████████████████████] $816,696 (100.0%)
Affiliate Payouts    [████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░] -$171,856 (21.0%)
PPCP Merchant Fees   [█░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░] -$25,243  (3.1%)
Enterprise Infra     [░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░] -$9,600   (1.2%)
OPERATING PROFIT     [██████████████████████████████░░░░░░░░░░] $609,997  (74.7%)
```

*(PPCP Fee Note: Primary Advanced Card Processing = `2.89% + $0.29`; buyers choosing branded PayPal Wallet/Venmo inside PPCP incur `3.49% + $0.49` [`+0.60%` delta], representing `<0.15%` net variance depending on wallet mix.)*

---

## 2. Stress Test & Conservative Ramp (`$199 -> $299`)

| Scenario | Year 1 Net Cash -> Profit (`Margin`) | Year 2 Net Cash -> Profit (`Margin`) | Year 3 Net Cash -> Profit (`Margin`) | **3-Year Cumulative Profit** |
| :--- | :---: | :---: | :---: | :---: |
| **Base Case (`60%` Aff · `4,220` Y3 Subs)** | `$816,696` -> **`$609,997` (`74.7%`)** | `$5,149,267` -> **`$3,989,716` (`77.5%`)** | `$11,696,216` -> **`$9,529,177` (`81.5%`)** | **`$14,128,890` (`80.0%`)** |
| **80% Platinum Stress (`80%` Aff @ `40%` Tier)** | `$816,696` -> **`$506,010` (`62.0%`)** | `$5,149,267` -> **`$3,487,435` (`67.7%`)** | `$11,696,216` -> **`$8,766,936` (`75.0%`)** | **`$12,760,381` (`72.2%`)** |
| **Conservative (`40%` Slower Ramp · `2,530` Y3 Subs)** | `$492,500` -> **`$358,400` (`72.8%`)** | `$2,450,000` -> **`$1,842,000` (`75.2%`)** | `$5,950,000` -> **`$4,688,000` (`78.8%`)** | **`$6,888,400` (`77.5%`)** |
