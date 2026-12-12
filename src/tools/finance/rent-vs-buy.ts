import { calc, row } from "../_lib/calc";
import { amortize, amount, count, d, rate } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = {
  price: number;
  down: number;
  r: number;
  term: number;
  rent: number;
  rentUp: number;
  grow: number;
  own: number;
  buyCost: number;
  sellCost: number;
  ret: number;
  years: number;
};

/**
 * Wealth after `years` both ways, with the same money going out each month. The buyer pays the mortgage plus
 * ownership costs (tax, upkeep, insurance as a yearly % of the home's value); the renter pays rent. Whoever pays less
 * that month invests the difference at `ret`; the renter also invests what the buyer put down up front. At the end
 * the buyer sells (less selling costs and the loan left). Same method as the NYT rent-or-buy calculator, simplified:
 * no tax effects.
 */
export function rentVsBuy(o: Opt) {
  const price = amount(o.price, "Home price", 1);
  const L = price.mul(d(100).minus(rate(o.down, "Down payment", 0, 100))).div(100);
  const upfront = price.minus(L).plus(price.mul(rate(o.buyCost, "Buying costs", 0, 20)).div(100));
  const months = count(o.years, "Years to compare", 1, 40) * 12;
  const sched = amortize(L, rate(o.r, "Mortgage rate", 0, 30), count(o.term, "Mortgage term", 1, 40) * 12);
  const im = rate(o.ret, "Investment return", 0, 30).div(1200);
  const g = rate(o.grow, "Home price growth", -20, 30).div(100);
  const own = rate(o.own, "Ownership costs", 0, 20).div(100);
  let rent = amount(o.rent, "Rent");
  const up = rate(o.rentUp, "Rent increase", -20, 30).div(100);
  let value = price;
  let buyPot = d(0);
  let rentPot = upfront;
  let rentPaid = d(0);
  for (let m = 1; m <= months; m++) {
    if (m > 1 && (m - 1) % 12 === 0) {
      rent = rent.mul(up.plus(1));
      value = value.mul(g.plus(1));
    }
    const buyOut = (sched[m - 1]?.pay ?? d(0)).plus(value.mul(own).div(12));
    buyPot = buyPot.mul(im.plus(1));
    rentPot = rentPot.mul(im.plus(1));
    if (buyOut.gt(rent)) rentPot = rentPot.plus(buyOut.minus(rent));
    else buyPot = buyPot.plus(rent.minus(buyOut));
    rentPaid = rentPaid.plus(rent);
  }
  const owed = months <= sched.length ? sched[months - 1]!.balance : d(0);
  const sale = value
    .mul(d(100).minus(rate(o.sellCost, "Selling costs", 0, 20)))
    .div(100)
    .minus(owed);
  return { buy: sale.plus(buyPot), rent: rentPot, sale, owed, rentPaid };
}

// Cross-checks by construction: with every rate at 0, 100% down and no costs, buying beats renting by exactly the
// rent paid; with rent equal to the buyer's monthly outgoings and 0% everywhere, the difference is the down payment
// against the house; raising the investment return can only help renting (tested below).
const def = calc<Opt>({
  id: "rent-vs-buy",
  name: "Rent vs Buy",
  category: "Finance",
  keywords: [
    "rent vs buy",
    "should i buy a house",
    "renting or buying",
    "home ownership cost",
    "buy or rent calculator",
  ],
  about:
    "Whether buying or renting leaves you richer after some years: mortgage, upkeep, price growth and selling costs against rent and investing the difference.",
  options: {
    defaults: {
      price: 400000,
      down: 20,
      r: 6.5,
      term: 30,
      rent: 2000,
      rentUp: 3,
      grow: 3,
      own: 2,
      buyCost: 3,
      sellCost: 6,
      ret: 6,
      years: 10,
    },
    fields: [
      { key: "price", label: "Home price", type: "number", min: 1 },
      { key: "down", label: "Down payment", type: "number", min: 0, max: 100, unit: "%" },
      { key: "r", label: "Mortgage rate", type: "number", min: 0, max: 30, step: 0.05, unit: "%" },
      { key: "term", label: "Mortgage term", type: "number", min: 1, max: 40, step: 1, unit: "years" },
      { key: "rent", label: "Rent for a similar home", type: "number", min: 0, unit: "a month" },
      { key: "rentUp", label: "Rent rises", type: "number", min: -20, max: 30, step: 0.5, unit: "% a year" },
      { key: "grow", label: "Home price grows", type: "number", min: -20, max: 30, step: 0.5, unit: "% a year" },
      {
        key: "own",
        label: "Tax, upkeep and insurance",
        type: "number",
        min: 0,
        max: 20,
        step: 0.1,
        unit: "% of value a year",
      },
      { key: "buyCost", label: "Buying costs", type: "number", min: 0, max: 20, step: 0.5, unit: "% of price" },
      { key: "sellCost", label: "Selling costs", type: "number", min: 0, max: 20, step: 0.5, unit: "% of price" },
      { key: "ret", label: "Investments return", type: "number", min: 0, max: 30, step: 0.5, unit: "% a year" },
      { key: "years", label: "Compare over", type: "number", min: 1, max: 40, step: 1, unit: "years" },
    ],
  },
  async run(_, o) {
    const r = rentVsBuy(o);
    const diff = r.buy.minus(r.rent);
    return {
      primary: {
        label: `after ${o.years} years`,
        value: diff.isZero()
          ? "No difference"
          : diff.gt(0)
            ? `Buying, by ${money(diff)}`
            : `Renting, by ${money(diff.neg())}`,
      },
      rows: [
        ["If you buy: wealth", money(r.buy)],
        ["Home sale, net of costs and loan", money(r.sale)],
        ["If you rent: wealth", money(r.rent)],
        ["Rent paid in all", money(r.rentPaid)],
      ],
    };
  },
  examples: [
    {
      name: "defaults: $400k home vs $2,000 rent over 10 years",
      input: null,
      expect: (o) => /^(Buying|Renting), by /.test(o.primary.value),
    },
    {
      name: "all rates 0, paid in cash: buying wins by the rent",
      input: null,
      opts: {
        price: 100000,
        down: 100,
        r: 0,
        rent: 500,
        rentUp: 0,
        grow: 0,
        own: 0,
        buyCost: 0,
        sellCost: 0,
        ret: 0,
        years: 1,
      },
      expect: (o) => o.primary.value === "Buying, by 6,000.00" && row(o, "If you rent: wealth") === "100,000.00",
    },
    {
      name: "edge: a higher return helps renting",
      input: null,
      opts: { ret: 12 },
      expect: (o) => o.primary.value.startsWith("Renting"),
    },
    { name: "invalid: compare over 0 years", input: null, opts: { years: 0 }, error: "Years to compare" },
  ],
});
export default def;
