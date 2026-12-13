"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, KeyRound, ShieldCheck } from "lucide-react";
import { completeFirstTimeSetup, verifySetupLicense } from "@/actions/setup";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

type Props = { machineId: string };

export function SetupWizard({ machineId }: Props) {
    const router = useRouter();
    const [step, setStep] = useState<1 | 2>(1);
    const [licenseKey, setLicenseKey] = useState("");
    const [shopName, setShopName] = useState("");
    const [error, setError] = useState("");
    const [isLoading, setIsLoading] = useState(false);

    async function handleVerify(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");
        setIsLoading(true);
        try {
            const result = await verifySetupLicense(licenseKey);
            if (!result.success) {
                setError(result.message);
                return;
            }
            setShopName("");
            setStep(2);
        } catch {
            setError("Could not validate the activation key. Please try again.");
        } finally {
            setIsLoading(false);
        }
    }

    async function handleSetup(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setError("");
        setIsLoading(true);
        const formData = new FormData(event.currentTarget);
        try {
            const result = await completeFirstTimeSetup({
                licenseKey,
                shopName: String(formData.get("shopName") ?? ""),
                name: String(formData.get("name") ?? ""),
                email: String(formData.get("email") ?? ""),
                password: String(formData.get("password") ?? ""),
                confirmPassword: String(formData.get("confirmPassword") ?? ""),
            });
            if (!result.success) {
                setError(result.message);
                return;
            }
            router.push("/login?setup=success");
        } catch {
            setError("Setup could not be completed. Please try again.");
        } finally {
            setIsLoading(false);
        }
    }

    async function copyMachineId() {
        try {
            await navigator.clipboard.writeText(machineId);
            toast.success("Machine ID copied");
        } catch {
            setError("Could not copy the Machine ID. Please select and copy it manually.");
        }
    }

    return (
        <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-10 dark:bg-gray-950">
            <Card className="w-full max-w-2xl border-gray-200 shadow-xl dark:border-gray-800">
                <CardHeader className="space-y-5 text-center">
                    <div className="mx-auto flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <ShieldCheck className="size-6" />
                    </div>
                    <div className="space-y-2">
                        <CardTitle className="text-2xl">Welcome to Inventory Management</CardTitle>
                        <CardDescription>
                            Activate this computer and create your shop administrator account.
                        </CardDescription>
                    </div>
                    <div className="mx-auto grid w-full max-w-md grid-cols-2 gap-3 text-left">
                        <div className={`rounded-lg border p-3 ${step === 1 ? "border-primary bg-primary/5" : "border-border"}`}>
                            <p className="text-xs font-medium text-muted-foreground">STEP 1</p>
                            <p className="mt-1 flex items-center gap-2 text-sm font-semibold">
                                <KeyRound className="size-4" /> Software activation
                            </p>
                        </div>
                        <div className={`rounded-lg border p-3 ${step === 2 ? "border-primary bg-primary/5" : "border-border"}`}>
                            <p className="text-xs font-medium text-muted-foreground">STEP 2</p>
                            <p className="mt-1 flex items-center gap-2 text-sm font-semibold">
                                {step === 2 ? <Check className="size-4" /> : <ShieldCheck className="size-4" />}
                                Master admin account
                            </p>
                        </div>
                    </div>
                </CardHeader>

                {step === 1 ? (
                    <form onSubmit={handleVerify}>
                        <CardContent className="space-y-5">
                            <div className="space-y-2">
                                <Label htmlFor="machineId">This computer&apos;s Machine ID</Label>
                                <div className="flex gap-2">
                                    <Input
                                        id="machineId"
                                        value={machineId}
                                        readOnly
                                        className="font-mono text-base tracking-wider"
                                    />
                                    <Button type="button" variant="outline" onClick={copyMachineId} aria-label="Copy Machine ID">
                                        <Copy className="size-4" />
                                        Copy
                                    </Button>
                                </div>
                                <p className="text-sm text-muted-foreground">
                                    Provide this ID to your software provider to receive an activation key.
                                </p>
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="licenseKey">Confirmation / License Key</Label>
                                <Input
                                    id="licenseKey"
                                    value={licenseKey}
                                    onChange={(event) => setLicenseKey(event.target.value.toUpperCase())}
                                    placeholder="KEY-<Ed25519 Base32 signature>"
                                    autoComplete="off"
                                    required
                                    className="font-mono tracking-wider"
                                />
                            </div>
                            {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
                            <Button type="submit" className="w-full" disabled={isLoading}>
                                {isLoading ? "Validating..." : "Validate activation key"}
                            </Button>
                        </CardContent>
                    </form>
                ) : (
                    <form onSubmit={handleSetup}>
                        <CardContent className="space-y-4">
                            <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
                                Activation key accepted for this computer. Complete the details below to finish setup.
                            </p>
                            <div className="space-y-2">
                                <Label htmlFor="shopName">Shop Name</Label>
                                <Input
                                    id="shopName"
                                    name="shopName"
                                    value={shopName}
                                    onChange={(event) => setShopName(event.target.value)}
                                    placeholder="Your shop name"
                                    maxLength={255}
                                    required
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="name">Admin Full Name</Label>
                                <Input id="name" name="name" placeholder="Full name" minLength={2} maxLength={255} required />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="email">Admin Email</Label>
                                <Input id="email" name="email" type="email" autoComplete="email" placeholder="admin@example.com" required />
                            </div>
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div className="space-y-2">
                                    <Label htmlFor="password">Admin Password</Label>
                                    <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="confirmPassword">Confirm Password</Label>
                                    <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required />
                                </div>
                            </div>
                            {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
                            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-between">
                                <Button type="button" variant="outline" onClick={() => { setError(""); setStep(1); }}>
                                    Back
                                </Button>
                                <Button type="submit" disabled={isLoading}>
                                    {isLoading ? "Creating account..." : "Complete setup"}
                                </Button>
                            </div>
                        </CardContent>
                    </form>
                )}
            </Card>
        </main>
    );
}
