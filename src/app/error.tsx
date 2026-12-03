"use client";

import AnimatedErrorPage from "@/components/shared/AnimatedErrorPage";

export default function GlobalError() {
  return (
    <AnimatedErrorPage
      code={500}
      title="Server Error...!"
      fallbackImage="500-(Server-Error).png"
    />
  );
}
