"use client";

import React, { useEffect, useRef } from "react";
import Swiper from "swiper/bundle";
import "swiper/css/bundle";
import type { EnrichedCategory } from "@/lib/frontend-data";
import { CategoryCard } from "@/components/frontend/Cards";

export function CategoryCarouselClient({
  categories,
}: {
  categories: EnrichedCategory[];
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const paginationRef = useRef<HTMLDivElement>(null);
  const prevRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const swiperRef = useRef<Swiper | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || categories.length === 0) return;

    swiperRef.current = new Swiper(el, {
      slidesPerView: 1,
      slidesPerGroup: 1,
      spaceBetween: 16,
      speed: 750,
      grabCursor: true,
      allowTouchMove: true,
      loop: categories.length > 5,
      rewind: categories.length > 1 && categories.length <= 5,
      autoplay:
        categories.length > 1
          ? {
              delay: 3200,
              disableOnInteraction: false,
              pauseOnMouseEnter: true,
            }
          : false,
      navigation: {
        prevEl: prevRef.current,
        nextEl: nextRef.current,
      },
      pagination: {
        el: paginationRef.current,
        clickable: true,
      },
      breakpoints: {
        576: {
          slidesPerView: 2,
          slidesPerGroup: 1,
          spaceBetween: 16,
        },
        768: {
          slidesPerView: 3,
          slidesPerGroup: 1,
          spaceBetween: 18,
        },
        1200: {
          slidesPerView: 4,
          slidesPerGroup: 1,
          spaceBetween: 20,
        },
        1400: {
          slidesPerView: 5,
          slidesPerGroup: 1,
          spaceBetween: 20,
        },
      },
    });

    return () => {
      if (swiperRef.current) {
        swiperRef.current.destroy(true, true);
        swiperRef.current = null;
      }
    };
  }, [categories]);

  if (categories.length === 0) return null;

  return (
    <div className="kivi-category-carousel position-relative">
      <div ref={containerRef} className="swiper pb-2">
        <div className="swiper-wrapper align-items-stretch">
          {categories.map((cat) => (
            <div key={cat.id} className="swiper-slide h-auto">
              <CategoryCard category={cat} />
            </div>
          ))}
        </div>
      </div>

      {categories.length > 1 && (
        <div className="d-flex align-items-center justify-content-center gap-3 mt-4">
          <button
            ref={prevRef}
            type="button"
            className="kivi-cat-nav-btn"
            aria-label="Previous category"
          >
            <i className="ph ph-caret-left" />
          </button>
          <div ref={paginationRef} className="kivi-cat-pagination d-flex align-items-center justify-content-center" />
          <button
            ref={nextRef}
            type="button"
            className="kivi-cat-nav-btn"
            aria-label="Next category"
          >
            <i className="ph ph-caret-right" />
          </button>
        </div>
      )}
    </div>
  );
}
