/**
 * Unit tests for date utilities
 * @module __tests__/utils/date.test
 */

import {
    add,
    diffInDays,
    diffInHours,
    diffInMinutes,
    diffInMs,
    formatDisplay,
    formatDisplayWithTime,
    formatForInput,
    formatRelativeTime,
    formatRelativeToDate,
    formatSmart,
    formatTime,
    fromUnix,
    getEndOfDay,
    getEndOfMonth,
    getEndOfWeek,
    getStartOfDay,
    getStartOfMonth,
    getStartOfWeek,
    isExpired,
    isFuture,
    isPast,
    isSessionValid,
    isValidDate,
    now,
    nowUnix,
    parseDate,
    subtract,
    toISOString,
    toUnix,
} from "@/utils/date";

describe("Date Utilities", () => {
  // Fixed date for consistent testing
  const fixedDate = new Date("2024-01-15T10:30:00.000Z");
  const fixedISOString = "2024-01-15T10:30:00.000Z";
  const fixedTimestamp = fixedDate.getTime();

  describe("parseDate", () => {
    it("should parse ISO string correctly", () => {
      const result = parseDate(fixedISOString);
      expect(result.getTime()).toBe(fixedTimestamp);
    });

    it("should return Date object as-is", () => {
      const result = parseDate(fixedDate);
      expect(result).toBe(fixedDate);
    });

    it("should parse Unix timestamp in milliseconds", () => {
      const result = parseDate(fixedTimestamp);
      expect(result.getTime()).toBe(fixedTimestamp);
    });

    it("should parse Unix timestamp in seconds", () => {
      const unixSeconds = Math.floor(fixedTimestamp / 1000);
      const result = parseDate(unixSeconds);
      expect(result.getTime()).toBe(unixSeconds * 1000);
    });
  });

  describe("isValidDate", () => {
    it("should return true for valid date string", () => {
      expect(isValidDate(fixedISOString)).toBe(true);
    });

    it("should return true for valid Date object", () => {
      expect(isValidDate(fixedDate)).toBe(true);
    });

    it("should return true for valid timestamp", () => {
      expect(isValidDate(fixedTimestamp)).toBe(true);
    });

    it("should return false for invalid date string", () => {
      expect(isValidDate("invalid-date")).toBe(false);
    });

    it("should return false for NaN", () => {
      expect(isValidDate(NaN)).toBe(false);
    });
  });

  describe("toISOString", () => {
    it("should convert Date to ISO string", () => {
      const result = toISOString(fixedDate);
      expect(result).toBe(fixedISOString);
    });

    it("should return current time ISO string when no input", () => {
      const result = toISOString();
      expect(result).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    });

    it("should handle timestamp input", () => {
      const result = toISOString(fixedTimestamp);
      expect(result).toBe(fixedISOString);
    });
  });

  describe("formatDisplay", () => {
    it("should format date for display", () => {
      const result = formatDisplay(fixedISOString);
      expect(result).toBe("Jan 15, 2024");
    });

    it("should handle Date object", () => {
      const result = formatDisplay(fixedDate);
      expect(result).toBe("Jan 15, 2024");
    });
  });

  describe("formatDisplayWithTime", () => {
    it("should format date with time", () => {
      const result = formatDisplayWithTime(fixedISOString);
      // The exact format depends on timezone, so check pattern
      expect(result).toMatch(/Jan 15, 2024/);
      expect(result).toMatch(/at/);
    });
  });

  describe("formatTime", () => {
    it("should format time only", () => {
      const result = formatTime(fixedDate);
      expect(result).toMatch(/\d{1,2}:\d{2} (AM|PM)/);
    });
  });

  describe("formatForInput", () => {
    it("should format date for input fields", () => {
      const result = formatForInput(fixedDate);
      expect(result).toBe("2024-01-15");
    });
  });

  describe("formatRelativeTime", () => {
    it("should format time relative to now", () => {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
      const result = formatRelativeTime(oneHourAgo);
      expect(result).toMatch(/hour|about 1 hour/i);
    });

    it("should handle future times", () => {
      const oneHourLater = new Date(Date.now() + 60 * 60 * 1000);
      const result = formatRelativeTime(oneHourLater);
      expect(result).toContain("in");
    });

    it("should work without suffix", () => {
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
      const result = formatRelativeTime(oneHourAgo, false);
      expect(result).not.toContain("ago");
    });
  });

  describe("formatRelativeToDate", () => {
    it("should format date relative to another date", () => {
      const baseDate = new Date("2024-01-15T10:00:00Z");
      const targetDate = new Date("2024-01-14T15:30:00Z");
      const result = formatRelativeToDate(targetDate, baseDate);
      expect(typeof result).toBe("string");
      expect(result.length).toBeGreaterThan(0);
    });
  });

  describe("formatSmart", () => {
    it("should show time for today", () => {
      const nowDate = new Date();
      const result = formatSmart(nowDate);
      expect(result).toMatch(/\d{1,2}:\d{2} (AM|PM)/);
    });

    it("should show Yesterday for yesterday", () => {
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const result = formatSmart(yesterday);
      expect(result).toBe("Yesterday");
    });

    it("should show day name for recent days", () => {
      const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
      const result = formatSmart(threeDaysAgo);
      const dayNames = [
        "Sunday",
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
      ];
      expect(dayNames).toContain(result);
    });
  });

  describe("isPast", () => {
    it("should return true for past date", () => {
      const pastDate = new Date(Date.now() - 10000);
      expect(isPast(pastDate)).toBe(true);
    });

    it("should return false for future date", () => {
      const futureDate = new Date(Date.now() + 10000);
      expect(isPast(futureDate)).toBe(false);
    });
  });

  describe("isFuture", () => {
    it("should return true for future date", () => {
      const futureDate = new Date(Date.now() + 10000);
      expect(isFuture(futureDate)).toBe(true);
    });

    it("should return false for past date", () => {
      const pastDate = new Date(Date.now() - 10000);
      expect(isFuture(pastDate)).toBe(false);
    });
  });

  describe("isExpired", () => {
    it("should return true for past date", () => {
      const pastDate = new Date(Date.now() - 10000);
      expect(isExpired(pastDate)).toBe(true);
    });

    it("should return false for future date", () => {
      const futureDate = new Date(Date.now() + 10000);
      expect(isExpired(futureDate)).toBe(false);
    });
  });

  describe("isSessionValid", () => {
    it("should return false for null/undefined", () => {
      expect(isSessionValid(null)).toBe(false);
      expect(isSessionValid(undefined)).toBe(false);
    });

    it("should return true for future expiry", () => {
      const futureDate = new Date(Date.now() + 60000);
      expect(isSessionValid(futureDate)).toBe(true);
    });

    it("should return false for past expiry", () => {
      const pastDate = new Date(Date.now() - 60000);
      expect(isSessionValid(pastDate)).toBe(false);
    });
  });

  describe("diffInMs", () => {
    it("should calculate difference in milliseconds", () => {
      const date1 = new Date("2024-01-15T10:00:00Z");
      const date2 = new Date("2024-01-15T10:00:05Z");
      const result = diffInMs(date1, date2);
      expect(result).toBe(-5000);
    });
  });

  describe("diffInMinutes", () => {
    it("should calculate difference in minutes", () => {
      const date1 = new Date("2024-01-15T10:30:00Z");
      const date2 = new Date("2024-01-15T10:00:00Z");
      const result = diffInMinutes(date1, date2);
      expect(result).toBe(30);
    });
  });

  describe("diffInHours", () => {
    it("should calculate difference in hours", () => {
      const date1 = new Date("2024-01-15T13:00:00Z");
      const date2 = new Date("2024-01-15T10:00:00Z");
      const result = diffInHours(date1, date2);
      expect(result).toBe(3);
    });
  });

  describe("diffInDays", () => {
    it("should calculate difference in days", () => {
      const date1 = new Date("2024-01-20T10:00:00Z");
      const date2 = new Date("2024-01-15T10:00:00Z");
      const result = diffInDays(date1, date2);
      expect(result).toBe(5);
    });
  });

  describe("add", () => {
    it("should add minutes to date", () => {
      const result = add(fixedDate, 30, "minutes");
      expect(result.getTime() - fixedDate.getTime()).toBe(30 * 60 * 1000);
    });

    it("should add hours to date", () => {
      const result = add(fixedDate, 2, "hours");
      expect(result.getTime() - fixedDate.getTime()).toBe(2 * 60 * 60 * 1000);
    });

    it("should add days to date", () => {
      const result = add(fixedDate, 7, "days");
      expect(result.getTime() - fixedDate.getTime()).toBe(
        7 * 24 * 60 * 60 * 1000,
      );
    });
  });

  describe("subtract", () => {
    it("should subtract minutes from date", () => {
      const result = subtract(fixedDate, 30, "minutes");
      expect(fixedDate.getTime() - result.getTime()).toBe(30 * 60 * 1000);
    });

    it("should subtract hours from date", () => {
      const result = subtract(fixedDate, 2, "hours");
      expect(fixedDate.getTime() - result.getTime()).toBe(2 * 60 * 60 * 1000);
    });

    it("should subtract days from date", () => {
      const result = subtract(fixedDate, 7, "days");
      expect(fixedDate.getTime() - result.getTime()).toBe(
        7 * 24 * 60 * 60 * 1000,
      );
    });
  });

  describe("getStartOfDay", () => {
    it("should get start of day", () => {
      const result = getStartOfDay(fixedDate);
      // Note: startOfDay returns local time, not UTC
      expect(result.getHours()).toBe(0);
      expect(result.getMinutes()).toBe(0);
      expect(result.getSeconds()).toBe(0);
    });

    it("should use current date when no input", () => {
      const result = getStartOfDay();
      expect(result instanceof Date).toBe(true);
    });
  });

  describe("getEndOfDay", () => {
    it("should get end of day", () => {
      const result = getEndOfDay(fixedDate);
      // Note: endOfDay returns local time, not UTC
      expect(result.getHours()).toBe(23);
      expect(result.getMinutes()).toBe(59);
      expect(result.getSeconds()).toBe(59);
    });
  });

  describe("getStartOfWeek", () => {
    it("should get start of week", () => {
      const result = getStartOfWeek(fixedDate);
      expect(result.getDay()).toBe(0); // Sunday
    });
  });

  describe("getEndOfWeek", () => {
    it("should get end of week", () => {
      const result = getEndOfWeek(fixedDate);
      expect(result.getDay()).toBe(6); // Saturday
    });
  });

  describe("getStartOfMonth", () => {
    it("should get start of month", () => {
      const result = getStartOfMonth(fixedDate);
      expect(result.getDate()).toBe(1);
    });
  });

  describe("getEndOfMonth", () => {
    it("should get end of month", () => {
      const januaryDate = new Date("2024-01-15T00:00:00Z");
      const result = getEndOfMonth(januaryDate);
      expect(result.getDate()).toBe(31);
    });
  });

  describe("now", () => {
    it("should return current timestamp in milliseconds", () => {
      const before = Date.now();
      const result = now();
      const after = Date.now();
      expect(result).toBeGreaterThanOrEqual(before);
      expect(result).toBeLessThanOrEqual(after);
    });
  });

  describe("nowUnix", () => {
    it("should return current Unix timestamp in seconds", () => {
      const beforeSeconds = Math.floor(Date.now() / 1000);
      const result = nowUnix();
      const afterSeconds = Math.floor(Date.now() / 1000);
      expect(result).toBeGreaterThanOrEqual(beforeSeconds);
      expect(result).toBeLessThanOrEqual(afterSeconds);
    });
  });

  describe("toUnix", () => {
    it("should convert date to Unix timestamp", () => {
      const result = toUnix(fixedDate);
      expect(result).toBe(Math.floor(fixedTimestamp / 1000));
    });
  });

  describe("fromUnix", () => {
    it("should convert Unix timestamp to Date", () => {
      const unixSeconds = Math.floor(fixedTimestamp / 1000);
      const result = fromUnix(unixSeconds);
      expect(result.getTime()).toBe(unixSeconds * 1000);
    });
  });
});
