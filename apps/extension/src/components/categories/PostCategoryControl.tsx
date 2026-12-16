import { BookmarkLogo } from "../BookmarkLogo";
import { UNCATEGORIZED_ID } from "@xbm/shared/constants";
import { useCategories } from "../LibraryCategories";

export function CategoryDot({ color, icon }: { color?: string; icon?: string }) {
  if (icon) return <span aria-hidden="true" style={{color, marginInlineEnd: 5}}>{icon}</span>;
  return color ? (
    <span
      aria-hidden="true"
      className="category-dot"
      style={{ backgroundColor: color }}
    />
  ) : null;
}

export function PostCategoryControl({
  categoryId,
  open,
  loading = false,
}: {
  loading?: boolean;
  categoryId?: string | null;
  open: (anchor: HTMLButtonElement) => void;
}) {
  const { categories } = useCategories();
  const category = categories.find((c) => c.id === categoryId);
  const recorded = categoryId !== undefined;
  const label = loading
    ? "Opening…"
    : !recorded
      ? "Categorize"
      : !categoryId || categoryId === UNCATEGORIZED_ID
        ? "Uncategorized"
        : (category?.name ?? "Category");
  return (
    <button
      disabled={loading}
      className="post-control"
      aria-haspopup="dialog"
      aria-label={
        recorded ? "Move to category · " + label : "Categorize this post"
      }
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        open(e.currentTarget);
      }}
    >
      {recorded ? <BookmarkLogo size={16}/> : <span aria-hidden="true">+</span>}
      <CategoryDot icon={category?.icon} color={category?.color} />
      <span className="post-label">{label}</span>
      {recorded && <span aria-hidden="true">▾</span>}
    </button>
  );
}
