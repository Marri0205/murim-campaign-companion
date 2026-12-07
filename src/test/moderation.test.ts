import { describe, expect, it } from "vitest";

import { banFor } from "@/lib/moderation";

describe("bans for flagged pictures", () => {
  it("takes the first inappropriate picture down without a ban, then a day, then a week, and so on", () => {
    expect(banFor("inappropriate", 0, 0)).toEqual({ days: null, permanent: false });
    expect(banFor("inappropriate", 1, 0)).toEqual({ days: 1, permanent: false });
    expect(banFor("inappropriate", 2, 0)).toEqual({ days: 7, permanent: false });
    expect(banFor("inappropriate", 3, 0).days).toBeGreaterThan(7);
    expect(banFor("inappropriate", 5, 0)).toEqual({ days: null, permanent: true });
  });

  it("bans pornography for a week at once, a year the second time and for life the third", () => {
    expect(banFor("pornography", 0, 0)).toEqual({ days: 7, permanent: false });
    expect(banFor("pornography", 1, 1)).toEqual({ days: 365, permanent: false });
    expect(banFor("pornography", 2, 2)).toEqual({ days: null, permanent: true });
  });

  it("never gives pornography less than an ordinary repeat offence would get", () => {
    // Fifth strike overall but first pornography: the ordinary ladder (a year) is harsher than a week.
    expect(banFor("pornography", 4, 0)).toEqual({ days: 365, permanent: false });
  });
});
