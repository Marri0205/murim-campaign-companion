export function Seal({ className = "size-9 text-2xl" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-sm border border-gold/50 bg-primary font-hanzi text-primary-foreground ${className}`}>
      影
    </span>
  );
}
