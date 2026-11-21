import { describe, expect, it } from "vitest";

import { getPaginationItems, getPaginationRangeInfo } from "../src/lib/pagination";

describe("getPaginationItems", () => {
  it("returns empty array when totalPages <= 0", () => {
    expect(getPaginationItems(1, 0)).toEqual([]);
    expect(getPaginationItems(1, -5)).toEqual([]);
  });

  it("returns [1] when totalPages is 1", () => {
    expect(getPaginationItems(1, 1)).toEqual([1]);
    expect(getPaginationItems(0, 1)).toEqual([1]);
    expect(getPaginationItems(2, 1)).toEqual([1]);
  });

  it("returns all pages when totalPages <= 7", () => {
    expect(getPaginationItems(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(getPaginationItems(3, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(getPaginationItems(5, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(getPaginationItems(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("displays right dots when on first pages of a large list", () => {
    // Current page 1 of 10 -> [1, 2, '...', 10]
    expect(getPaginationItems(1, 10)).toEqual([1, 2, "...", 10]);
    // Current page 2 of 10 -> [1, 2, 3, '...', 10]
    expect(getPaginationItems(2, 10)).toEqual([1, 2, 3, "...", 10]);
    // Current page 3 of 10 -> [1, 2, 3, 4, '...', 10]
    expect(getPaginationItems(3, 10)).toEqual([1, 2, 3, 4, "...", 10]);
  });

  it("displays both left and right dots when in the middle of a large list", () => {
    // Current page 4 of 10 -> [1, '...', 3, 4, 5, '...', 10]
    expect(getPaginationItems(4, 10)).toEqual([1, "...", 3, 4, 5, "...", 10]);
    // Current page 5 of 10 -> [1, '...', 4, 5, 6, '...', 10]
    expect(getPaginationItems(5, 10)).toEqual([1, "...", 4, 5, 6, "...", 10]);
    // Current page 6 of 10 -> [1, '...', 5, 6, 7, '...', 10]
    expect(getPaginationItems(6, 10)).toEqual([1, "...", 5, 6, 7, "...", 10]);
    // Current page 7 of 10 -> [1, '...', 6, 7, 8, '...', 10]
    expect(getPaginationItems(7, 10)).toEqual([1, "...", 6, 7, 8, "...", 10]);
  });

  it("displays left dots when on the last pages of a large list", () => {
    // Current page 8 of 10 -> [1, '...', 7, 8, 9, 10]
    expect(getPaginationItems(8, 10)).toEqual([1, "...", 7, 8, 9, 10]);
    // Current page 9 of 10 -> [1, '...', 8, 9, 10]
    expect(getPaginationItems(9, 10)).toEqual([1, "...", 8, 9, 10]);
    // Current page 10 of 10 -> [1, '...', 9, 10]
    expect(getPaginationItems(10, 10)).toEqual([1, "...", 9, 10]);
  });

  it("clamps currentPage if out of bounds", () => {
    expect(getPaginationItems(0, 10)).toEqual([1, 2, "...", 10]);
    expect(getPaginationItems(99, 10)).toEqual([1, "...", 9, 10]);
  });
});

describe("getPaginationRangeInfo", () => {
  it("handles empty total items", () => {
    expect(getPaginationRangeInfo(1, 24, 0)).toEqual({
      from: 0,
      to: 0,
      total: 0,
    });
  });

  it("calculates range on first page", () => {
    expect(getPaginationRangeInfo(1, 24, 73)).toEqual({
      from: 1,
      to: 24,
      total: 73,
    });
  });

  it("calculates range on second page", () => {
    expect(getPaginationRangeInfo(2, 24, 73)).toEqual({
      from: 25,
      to: 48,
      total: 73,
    });
  });

  it("calculates range on last partial page", () => {
    expect(getPaginationRangeInfo(4, 24, 73)).toEqual({
      from: 73,
      to: 73,
      total: 73,
    });
  });

  it("handles exact multiples of pageSize", () => {
    expect(getPaginationRangeInfo(2, 24, 48)).toEqual({
      from: 25,
      to: 48,
      total: 48,
    });
  });
});
