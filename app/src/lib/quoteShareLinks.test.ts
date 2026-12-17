import { describe, expect, it } from "vitest";
import { savedQuoteIdFromLocation } from "./quoteShareLinks";

describe("savedQuoteIdFromLocation", () => {
  it("reads the quoteId from a shared hash URL", () => {
    expect(savedQuoteIdFromLocation("", "#/?quoteId=56569000000450009"))
      .toBe("56569000000450009");
  });

  it("prefers the hash quote over a stale page query", () => {
    expect(savedQuoteIdFromLocation("?quoteId=old-quote", "#/?quoteId=shared-quote"))
      .toBe("shared-quote");
  });

  it("supports legacy shared quote parameter names", () => {
    expect(savedQuoteIdFromLocation("?quoteShareId=legacy-quote", "#/"))
      .toBe("legacy-quote");
  });
});
