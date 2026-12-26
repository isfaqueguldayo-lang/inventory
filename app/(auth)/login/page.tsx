"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Link from "next/link";
import { Boxes, Eye, EyeOff, LoaderCircle, LockKeyhole, Mail } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const loginSchema = z.object({
    email: z.string().email("Invalid email address"),
    password: z.string().min(1, "Password is required"),
});

type LoginFormData = z.infer<typeof loginSchema>;

function LoginPageContent() {
    const searchParams = useSearchParams();
    const [isLoading, setIsLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [submitError, setSubmitError] = useState("");

    useEffect(() => {
        if (searchParams.get("setup") === "success") {
            toast.success("Setup complete. Please sign in.");
        }
        if (searchParams.get("error") === "shopInactive") {
            toast.error("Shop subscription inactive or expired");
        }
    }, [searchParams]);

    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm<LoginFormData>({
        resolver: zodResolver(loginSchema),
    });

    const onSubmit = async (data: LoginFormData) => {
        try {
            setIsLoading(true);
            setSubmitError("");
            const result = await signIn("credentials", {
                email: data.email,
                password: data.password,
                redirect: false,
            });

            if (result?.error) {
                setSubmitError(
                    result.code === "shopInactive"
                        ? "This shop subscription is inactive or expired. Contact your Shop Admin."
                        : result.code === "rateLimited"
                            ? "Too many failed login attempts. Wait for the 15-minute lockout window to expire before trying again."
                            : "The email or password is incorrect. Please try again."
                );
            } else {
                toast.success("Logged in successfully");
                window.location.assign("/");
            }
        } catch (error) {
            console.error("Login request failed:", error);
            setSubmitError("We could not sign you in right now. Please try again.");
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-10 text-slate-100">
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(34,211,238,0.16),_transparent_55%)]" />
            <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-1/3 h-72 w-72 rounded-full bg-blue-600/10 blur-3xl" />
            <div aria-hidden="true" className="pointer-events-none absolute -right-32 bottom-0 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl" />

            <section className="relative w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/85 p-6 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-9">
                <header className="mb-8 text-center">
                    <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-300/20 bg-gradient-to-br from-cyan-400/20 to-blue-500/20 text-cyan-200 shadow-lg shadow-cyan-950/30">
                        <Boxes className="h-7 w-7" aria-hidden="true" />
                    </div>
                    <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">Inventory Management</h1>
                    <p className="mt-2 text-sm text-slate-400">Sign in to manage your shop &amp; inventory</p>
                </header>

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                    {submitError && (
                        <div role="alert" aria-live="assertive" className="flex gap-3 rounded-xl border border-rose-400/25 bg-rose-950/45 px-4 py-3 text-sm text-rose-200">
                            <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-rose-400" />
                            <p>{submitError}</p>
                        </div>
                    )}
                    <div className="space-y-2">
                        <Label htmlFor="email" className="text-slate-300">Email</Label>
                        <div className="relative">
                            <Mail aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                            <Input
                                id="email"
                                type="email"
                                placeholder="you@yourshop.com"
                                autoComplete="email"
                                aria-invalid={Boolean(errors.email)}
                                aria-describedby={errors.email ? "email-error" : undefined}
                                disabled={isLoading}
                                {...register("email")}
                                className={`dark-autofill h-11 border-slate-700 bg-slate-950/75 pl-10 text-slate-100 placeholder:text-slate-500 focus-visible:border-cyan-400 focus-visible:ring-cyan-400/30 ${errors.email ? "border-rose-400 focus-visible:ring-rose-400/30" : ""}`}
                            />
                        </div>
                        {errors.email && <p id="email-error" className="text-xs text-rose-300">{errors.email.message}</p>}
                    </div>

                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <Label htmlFor="password" className="text-slate-300">Password</Label>
                            <Link href="/forgot-password" className="text-xs font-medium text-cyan-300 transition-colors hover:text-cyan-200 hover:underline">
                                Forgot password?
                            </Link>
                        </div>
                        <div className="relative">
                            <LockKeyhole aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                            <Input
                                id="password"
                                type={showPassword ? "text" : "password"}
                                placeholder="Enter your password"
                                autoComplete="current-password"
                                aria-invalid={Boolean(errors.password)}
                                aria-describedby={errors.password ? "password-error" : undefined}
                                disabled={isLoading}
                                {...register("password")}
                                className={`dark-autofill h-11 border-slate-700 bg-slate-950/75 pl-10 pr-12 text-slate-100 placeholder:text-slate-500 focus-visible:border-cyan-400 focus-visible:ring-cyan-400/30 ${errors.password ? "border-rose-400 focus-visible:ring-rose-400/30" : ""}`}
                            />
                            <button
                                type="button"
                                aria-label={showPassword ? "Hide password" : "Show password"}
                                aria-pressed={showPassword}
                                onClick={() => setShowPassword((visible) => !visible)}
                                className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                            >
                                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                        </div>
                        {errors.password && <p id="password-error" className="text-xs text-rose-300">{errors.password.message}</p>}
                    </div>

                    <Button
                        type="submit"
                        aria-busy={isLoading}
                        className="h-11 w-full bg-gradient-to-r from-cyan-500 to-blue-600 font-semibold text-white shadow-lg shadow-blue-950/40 transition-all hover:from-cyan-400 hover:to-blue-500"
                        disabled={isLoading}
                    >
                        {isLoading ? (
                            <>
                                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                                Signing in...
                            </>
                        ) : (
                            "Sign In"
                        )}
                    </Button>
                </form>

                <p className="mt-6 text-center text-xs text-slate-500">
                    Secure access for your shop team
                </p>
            </section>
            </main>
    );
}

export default function LoginPage() {
    return (
        <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-slate-950 text-sm text-slate-400">Loading...</div>}>
            <LoginPageContent />
        </Suspense>
    );
}