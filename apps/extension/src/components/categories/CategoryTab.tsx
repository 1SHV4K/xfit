import type { ReactNode } from "react";
export function CategoryTab({
  active,
  select,
  children,
}: {
  active: boolean;
  select: () => void;
  children: ReactNode;
}) {
  return (
    <button aria-pressed={active} onClick={select}>
      {children}
    </button>
  );
}
