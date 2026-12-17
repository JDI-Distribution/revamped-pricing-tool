Subject: White Snowflake Pricing — Cost and Calculation Review

Hi,

I reviewed the saved quotes and the calculation logic, and updated the quotes in the Development pricing tool. Below are the findings and corrections.

### Filling and capping

Both Manual Filling and Capping are still present in the saved quotes. Their costs are rolled into the first shaker summary line when Production is enabled, rather than displayed as separate top-level lines.

The approximately **$0.87 per shaker** breaks down as follows:

| Component | Cost per finished shaker |
|---|---:|
| Shaker and cap materials, including waste | $0.316802 |
| Printed label materials, including waste | $0.058444 |
| Post-production handling and labeling labor | $0.078897 |
| Manual “3-Day Shipping” charge | $0.417100 |
| **Subtotal before filling and capping** | **$0.871243** |
| Filling labor | $0.067116 |
| Capping labor | $0.027384 |
| **Total including filling and capping** | **$0.965743** |

Raw material, cartons, setup, testing, and pallet preparation are separate costs outside this shaker line.

The $0.87 subtotal therefore does **not** include filling and capping. One issue identified is that the Production “Not Required” setting persists in the browser across quotes and can exclude those costs even when the saved quote contains the processes.

There is also a separate handling allowance at 12 units per minute. We should confirm the physical task this represents to ensure it does not duplicate filling or capping. The application calculates these as separate activities, but that alone does not confirm that the underlying work is distinct.

### Labeling labor

The direct labeling calculation is correct: **5,100 labels at 20 per minute take 4.25 hours**. The displayed 14.17 hours includes two additional elements:

| Calculation | Hours |
|---|---:|
| Labeling: 5,100 ÷ 20 ÷ 60 | 4.2500 |
| Additional handling: 5,100 ÷ 12 ÷ 60 | 7.0833 |
| Combined time before efficiency allowance | 11.3333 |
| Standard time: 11.3333 ÷ 80% availability | **14.1667** |

The 20% efficiency allowance reduces effective throughput to 80%. Staffing does not multiply standard labor cost; it affects elapsed time through available capacity.

The separate operation hours and efficiency adjustment are now visible in the Post-Production **Calculation details**.

For clarity, the saved 5,000-unit quote also compounds production waste before post-production waste. It therefore calculates 5,462.1 operational units and 15.1725 standard hours for the combined handling and labeling activities, rather than using only 5,100 units.

### Product and packaging inputs

The following corrections have been applied to the Development quotes:

- Corrected the product SKU to **BKS812**.
- Changed the case pack to **24 shakers**.
- Selected the **11×8×6 carton**, using the database cost of **$0.79 each** and the confirmed empty weight of **227 g**.
- Replaced the **2,000-unit quote with 2,500 units**.
- Recalculated the applicable packaging quantities, component costs, and labor.

| Finished shakers | Cartons for delivery | Total project cost |
|---:|---:|---:|
| 1,000 | 42 | $3,688.27 |
| 2,500 | 105 | $6,013.68 |
| 5,000 | 209 | $9,889.36 |

The delivery carton counts include a partial final case where needed; additional waste requirements are calculated separately. Existing selling prices per shaker were preserved. The existing quote links still open the updated records.

### Bulk labeling calculation

The previous 250 lb calculation was:

**250 × ($3.70 landed cost + $0.0972 labeling charge) = $949.30**, or **$3.7972/lb**.

As confirmed, the old charge has been replaced with two explicit inputs:

| Cost component | Per lb | Cost at 250 lb |
|---|---:|---:|
| Landed product cost | $3.70 | $925.00 |
| One 1 lb bag | $0.13 | $32.50 |
| One label per bag | $0.05 | $12.50 |
| **Total** | **$3.88** | **$970.00** |

This reconciles the intended cost basis. The $0.18 covers bag and label materials; the replaced $0.0972 charge is no longer included as separate labeling-application labor.

### Pallet planning

The automatic pallet calculation currently considers **weight only**:

**Pallets = round up (calculated product and packaging weight ÷ pallet weight limit), plus any additional pallets.**

A manual pallet count overrides the automatic calculation. These quotes use a 1,200 lb limit and currently calculate one pallet each.

Carton dimensions, stacking limits, and maximum pallet height do **not** constrain the automatic count. Operational overages also feed into the current weight estimate. The result should therefore be treated as a weight-based estimate; a physical loading plan still needs confirmation against carton layout and stacking restrictions.

### Schedule and lead time

Production lead time adds the elapsed time for sequential production processes. Post-production currently uses the longest enabled packaging-step duration, which assumes the packaging steps can overlap. It does not add every packaging step's duration together.

Standard labor hours are converted into elapsed time using staffing, machines where applicable, shift hours, and working days. The saved quotes contain a **−2-day buffer**, which shortens the calculated schedule:

| Finished shakers | Calculated workload | Saved buffer | Adjusted calculated lead time |
|---:|---:|---:|---:|
| 1,000 | 0.9335 days | −2 days | 0 days |
| 2,500 | 2.3338 days | −2 days | 0.3338 days |
| 5,000 | 4.6675 days | −2 days | 2.6675 days |

The adjusted calculation has a minimum of zero. A zero-day result therefore does **not** mean that no labor is required; in these cases it results from the negative buffer. Calendar date estimates also round to whole business days, and requested dates can override the calculated baseline.

The calculated workload, buffer, and adjusted duration are now visible in **Schedule calculation details**. The negative buffer and the assumption that packaging steps overlap should be reviewed before confirming a delivery commitment.

All changes described above are saved and verified in **Development**. They have not been promoted to Production.
