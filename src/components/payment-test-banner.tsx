import { getPaddleEnvironment } from "@/lib/paddle";

export function PaymentTestModeBanner() {
  if (getPaddleEnvironment() !== "sandbox") return null;
  return (
    <div className="w-full border-b border-border bg-gold/15 px-3 py-1 text-center text-xs text-gold sm:px-4 sm:py-2 sm:text-sm">
      <span className="sm:hidden">Test mode: payments here are not real.</span>
      <span className="hidden sm:inline">All payments made in the preview are in test mode.</span>{" "}
      <a
        href="https://docs.lovable.dev/features/payments#test-and-live-environments"
        target="_blank"
        rel="noopener noreferrer"
        className="font-medium underline"
      >
        Read more
      </a>
    </div>
  );
}
