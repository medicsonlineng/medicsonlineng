import AnimatedErrorPage from "@/components/shared/AnimatedErrorPage";

export default function NotFound() {
  return (
    <AnimatedErrorPage
      code={404}
      title="Page Not Found...!"
      fallbackImage="404_not_found.png"
    />
  );
}
