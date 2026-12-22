import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-sm text-[15px] font-medium transition-colors duration-150 select-none disabled:pointer-events-none disabled:opacity-45 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "btn-sheen bg-primary text-on-primary font-semibold hover:bg-primary-hover active:translate-y-px",
        secondary: "border border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-2 active:bg-surface-2",
        ghost: "text-muted hover:bg-surface-2 hover:text-ink",
        ink: "bg-ink text-bg font-semibold hover:opacity-90",
        cat: "bg-cat-solid dark:bg-cat text-on-cat font-semibold hover:brightness-110",
        link: "h-auto px-0 text-primary underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-9 px-3 text-sm",
        md: "h-10 px-4",
        lg: "h-12 px-5 text-base",
        icon: "size-10",
        iconSm: "size-9",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export type ButtonProps = React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({ className, variant, size, asChild, ...props }: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
