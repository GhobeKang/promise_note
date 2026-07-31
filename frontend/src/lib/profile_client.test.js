import { describe, expect, it } from "vitest";

import { fallback_timezone, get_device_timezone } from "./profile_client.js";

describe("profile timezone bootstrap", () => {
  it("uses a valid IANA timezone returned by the device", () => {
    const intl_implementation = {
      DateTimeFormat: function DateTimeFormat(_locale, options) {
        if (options?.timeZone === "America/New_York") {
          return {};
        }
        return { resolvedOptions: () => ({ timeZone: "America/New_York" }) };
      },
    };

    expect(get_device_timezone(intl_implementation)).toBe("America/New_York");
  });

  it("falls back to Asia/Seoul for an invalid or missing device timezone", () => {
    const intl_implementation = {
      DateTimeFormat: function DateTimeFormat(_locale, options) {
        if (options?.timeZone === "Not/AZone") {
          throw new RangeError("invalid timezone");
        }
        return { resolvedOptions: () => ({ timeZone: "Not/AZone" }) };
      },
    };

    expect(get_device_timezone(intl_implementation)).toBe(fallback_timezone);
  });
});
