"use client";

import { useI18n } from "@/components/shared/I18nContext";

interface PaginationBarProps {
  page: number;
  totalPages: number;
  onPageChange: (nextPage: number) => void;
}

/**
 * Shared Bootstrap-style pagination bar matching PHP's Laravel paginator CSS.
 */
export default function PaginationBar({
  page,
  totalPages,
  onPageChange,
}: PaginationBarProps) {
  const { t } = useI18n();
  if (totalPages <= 1) return null;

  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === totalPages || Math.abs(p - page) <= 2
  );

  return (
    <nav className="mt-4 d-flex flex-wrap justify-content-between align-items-center gap-2" aria-label="Pagination">
      <span className="small text-muted">
        {t("Page")} {page} / {totalPages}
      </span>
      <ul className="pagination pagination-sm mb-0">
        <li className={`page-item ${page <= 1 ? "disabled" : ""}`}>
          <button
            type="button"
            className="page-link"
            disabled={page <= 1}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            aria-label={t("Previous")}
          >
            &laquo;
          </button>
        </li>
        {pages.map((p, idx) => {
          const prev = pages[idx - 1];
          return (
            <span key={p} className="d-inline-flex">
              {prev && p - prev > 1 && (
                <li className="page-item disabled">
                  <span className="page-link">...</span>
                </li>
              )}
              <li className={`page-item ${p === page ? "active" : ""}`}>
                <button
                  type="button"
                  className="page-link"
                  onClick={() => onPageChange(p)}
                >
                  {p}
                </button>
              </li>
            </span>
          );
        })}
        <li className={`page-item ${page >= totalPages ? "disabled" : ""}`}>
          <button
            type="button"
            className="page-link"
            disabled={page >= totalPages}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            aria-label={t("Next")}
          >
            &raquo;
          </button>
        </li>
      </ul>
    </nav>
  );
}
