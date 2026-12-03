"use client";

import { useEffect, useRef } from "react";
import type { ApexOptions } from "apexcharts";

interface ApexChartProps {
  options: ApexOptions;
  series: ApexOptions["series"];
  type: "bar" | "line" | "area" | "pie" | "donut";
  height?: number | string;
  width?: number | string;
  id?: string;
}

export default function ApexChart({
  options,
  series,
  type,
  height = 350,
  width = "100%",
  id,
}: ApexChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let chart: { destroy: () => void } | null = null;
    let cancelled = false;

    async function mount() {
      const ApexCharts = (await import("apexcharts")).default;
      if (cancelled || !containerRef.current) return;
      containerRef.current.innerHTML = "";
      const instance = new ApexCharts(containerRef.current, {
        ...options,
        chart: {
          ...(options.chart || {}),
          type,
          height,
          width,
        },
        series,
      });
      await instance.render();
      chart = instance;
    }

    mount();
    return () => {
      cancelled = true;
      chart?.destroy();
    };
  }, [options, series, type, height, width]);

  return <div id={id} ref={containerRef} />;
}
