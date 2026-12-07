import React from "react";
import { getEnrichedCategories } from "@/lib/frontend-data";
import { Breadcrumb, CategoryCard } from "@/components/frontend/Cards";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const categories = await getEnrichedCategories();

  return (
    <div>
      <Breadcrumb title="Categories" />
      <section className="section-spacing">
        <div className="container">
          <div className="row row-cols-2 row-cols-md-3 row-cols-lg-4 g-4">
            {categories.map((cat) => (
              <div key={cat.id} className="col">
                <CategoryCard category={cat} />
              </div>
            ))}
          </div>
          {categories.length === 0 && (
            <div className="text-center py-5 text-muted">No categories found.</div>
          )}
        </div>
      </section>
    </div>
  );
}
