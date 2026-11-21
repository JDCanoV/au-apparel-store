export type PaginationItem = number | "...";

export interface PaginationRangeInfo {
  from: number;
  to: number;
  total: number;
}

/**
 * Generates an array of page numbers and ellipsis ("...") for a pagination bar.
 * Rules:
 * - If totalPages <= 7, returns all pages [1, 2, ..., totalPages].
 * - For larger totalPages, always includes page 1, page totalPages, and 1 sibling on each side of currentPage.
 * - Shows "..." when there is a gap between 1 and the left sibling, or between the right sibling and totalPages.
 */
export function getPaginationItems(
  currentPage: number,
  totalPages: number,
): PaginationItem[] {
  if (totalPages <= 0) return [];
  if (totalPages === 1) return [1];

  const current = Math.min(Math.max(1, currentPage), totalPages);

  if (totalPages <= 7) {
    const pages: PaginationItem[] = [];
    for (let i = 1; i <= totalPages; i++) {
      pages.push(i);
    }
    return pages;
  }

  const items: PaginationItem[] = [];

  const leftSibling = Math.max(1, current - 1);
  const rightSibling = Math.min(totalPages, current + 1);

  const showLeftDots = leftSibling > 2;
  const showRightDots = rightSibling < totalPages - 1;

  // Always include first page
  items.push(1);

  if (showLeftDots) {
    items.push("...");
  }

  const rangeStart = showLeftDots ? leftSibling : 2;
  const rangeEnd = showRightDots ? rightSibling : totalPages - 1;

  for (let i = rangeStart; i <= rangeEnd; i++) {
    items.push(i);
  }

  if (showRightDots) {
    items.push("...");
  }

  // Always include last page
  items.push(totalPages);

  return items;
}

/**
 * Calculates the 1-based item range displayed on the current page.
 * e.g. Page 2 with pageSize 24 and 73 total items -> { from: 25, to: 48, total: 73 }
 */
export function getPaginationRangeInfo(
  currentPage: number,
  pageSize: number,
  totalItems: number,
): PaginationRangeInfo {
  if (totalItems <= 0) {
    return { from: 0, to: 0, total: 0 };
  }

  const validPage = Math.max(1, currentPage);
  const from = (validPage - 1) * pageSize + 1;
  const to = Math.min(validPage * pageSize, totalItems);

  return {
    from,
    to,
    total: totalItems,
  };
}
