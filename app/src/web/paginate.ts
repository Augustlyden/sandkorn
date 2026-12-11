export interface Page<T> {
  items: T[];
  page: number;
  totalPages: number;
  total: number;
}

export function paginate<T>(
  items: T[],
  requestedPage: unknown,
  pageSize: number
): Page<T> {
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  let page = parseInt(String(requestedPage ?? "1"), 10);
  if (Number.isNaN(page)) page = 1;
  page = Math.min(Math.max(page, 1), totalPages);

  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), page, totalPages, total };
}