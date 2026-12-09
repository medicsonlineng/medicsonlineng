"use client";

import React, { useMemo, useState } from "react";
import { sortRecords, type SortDirection } from "@/lib/table-sort";

export function useClientTableSort<T extends object>(
  rows: readonly T[],
  initialKey = "",
  initialDir: SortDirection = ""
) {
  const [sortBy, setSortBy] = useState(initialKey);
  const [sortDir, setSortDir] = useState<SortDirection>(initialDir);

  const handleSort = (key: string) => {
    if (!key) return;
    if (sortBy !== key) {
      setSortBy(key);
      setSortDir("asc");
    } else if (sortDir === "asc") {
      setSortDir("desc");
    } else {
      setSortBy("");
      setSortDir("");
    }
  };

  const sortedRows = useMemo(
    () => sortRecords(rows, sortBy, sortDir),
    [rows, sortBy, sortDir]
  );

  return { sortedRows, sortBy, sortDir, handleSort };
}

export function SortableTh({
  label,
  sortKey,
  sortBy,
  sortDir,
  onSort,
  sortable = true,
  className = "",
  style,
  children,
}: {
  label?: React.ReactNode;
  sortKey?: string;
  sortBy: string;
  sortDir: SortDirection;
  onSort: (key: string) => void;
  sortable?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}) {
  if (!sortable || !sortKey) {
    return (
      <th className={className} style={style}>
        {children ?? label}
      </th>
    );
  }
  const active = sortBy === sortKey ? sortDir : "";
  const sortCls = active === "asc" ? "sort-asc" : active === "desc" ? "sort-desc" : "";
  return (
    <th
      role="columnheader"
      tabIndex={0}
      aria-sort={active === "asc" ? "ascending" : active === "desc" ? "descending" : "none"}
      className={`kivi-sortable-th ${sortCls} ${className}`.trim()}
      style={style}
      onClick={() => onSort(sortKey)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSort(sortKey);
        }
      }}
    >
      {children ?? label}
    </th>
  );
}
