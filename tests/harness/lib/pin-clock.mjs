// A suite whose fixtures carry fixed dates keeps its clock there too (it still ticks), so it does not
// turn red when the calendar passes them (01/01/2027, lesson 458). lib/ is not run as a suite.
export function pinClock(iso) {
  const Real = Date, shift = Real.parse(iso) - Real.now();
  globalThis.Date = class extends Real {
    constructor(...a) { super(...(a.length ? a : [Real.now() + shift])); }
    static now() { return Real.now() + shift; }
  };
}
