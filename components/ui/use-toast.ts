"use client";

import { toast as sonnerToast } from "sonner";

type ToastVariant = "default" | "destructive" | "success";

interface ToastOptions {
    title?: string;
    description?: string;
    variant?: ToastVariant;
}

/**
 * Bridges the shadcn-style `toast({ title, description, variant })` API
 * to the sonner toaster that is actually mounted in app/layout.tsx.
 */
function toast({ title, description, variant = "default" }: ToastOptions) {
    const message = title ?? "";
    const options = description ? { description } : undefined;

    if (variant === "destructive") {
        return sonnerToast.error(message, options);
    }

    if (variant === "success") {
        return sonnerToast.success(message, options);
    }

    return sonnerToast(message, options);
}

export function useToast() {
    return { toast };
}

export { toast };
