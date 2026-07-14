import type { ReactNode } from "react";

export interface DataListProps<T> {
  items: T[];
  keyOf: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  onSelect?: (item: T) => void;
  selectedId?: string;
  emptyMessage?: string;
  className?: string;
}

export function DataList<T>({
  items,
  keyOf,
  renderItem,
  onSelect,
  selectedId,
  emptyMessage = "No items",
  className = "",
}: DataListProps<T>) {
  if (items.length === 0) {
    return (
      <div className={`overflow-y-auto text-[var(--text-muted)] px-3 py-2 ${className}`}>
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className={`overflow-y-auto ${className}`} role="list">
      {items.map((item) => {
        const id = keyOf(item);
        const selected = selectedId != null && id === selectedId;
        return (
          <div
            key={id}
            role="listitem"
            aria-selected={selected}
            onClick={() => onSelect?.(item)}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-[var(--surface-2)] cursor-pointer ${
              selected ? "bg-[var(--accent-soft)]" : ""
            }`}
          >
            {renderItem(item)}
          </div>
        );
      })}
    </div>
  );
}

export default DataList;
