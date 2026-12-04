"use client";

import * as React from "react";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Password input with a Show/Hide toggle.
 *
 * The toggle is `type="button"` so it never submits the form, and it only
 * flips the input's `type` — the value is never copied or re-rendered
 * elsewhere, so password managers and autofill behave exactly as they would
 * on a plain password field.
 */
export function PasswordField({
  className,
  ...props
}: React.ComponentProps<typeof Input>) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Input
        {...props}
        type={visible ? "text" : "password"}
        className={cn("pr-16", className)}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-pressed={visible}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-2 inline-flex items-center gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
      >
        {visible ? (
          <>
            <EyeOff className="h-3.5 w-3.5" /> Hide
          </>
        ) : (
          <>
            <Eye className="h-3.5 w-3.5" /> Show
          </>
        )}
      </button>
    </div>
  );
}
