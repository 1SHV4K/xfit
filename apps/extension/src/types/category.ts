export interface ExperimentalCategory {
  id: string;
  name: string;
}
export const categories: ExperimentalCategory[] = [
  { id: "programming", name: "Programming" },
  { id: "ai", name: "AI" },
  { id: "startups", name: "Startups" },
];
export function categoryName(id: string | null) {
  return (
    categories.find((category) => category.id === id)?.name ?? "Uncategorized"
  );
}
