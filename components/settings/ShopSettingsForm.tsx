"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/use-toast";
import { getShopSettings, updateShopSettings } from "@/actions/shop-settings";

export function ShopSettingsForm({ canEdit }: { canEdit: boolean }) {
    const [shopName, setShopName] = useState("My Shop");
    const [phone, setPhone] = useState("");
    const [address, setAddress] = useState("");
    const [logoUrl, setLogoUrl] = useState("");
    const [footerNote, setFooterNote] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);

    useEffect(() => {
        getShopSettings()
            .then((settings) => {
                setShopName(settings.shopName);
                setPhone(settings.phone ?? "");
                setAddress(settings.address ?? "");
                setLogoUrl(settings.logoUrl ?? "");
                setFooterNote(settings.footerNote ?? "");
            })
            .catch((error: unknown) => {
                console.error("Failed to load shop settings:", error);
                toast({ title: "Unable to load shop details", variant: "destructive" });
            })
            .finally(() => setLoading(false));
    }, []);

    const save = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setSaving(true);
        try {
            const result = await updateShopSettings({ shopName, phone, address, logoUrl, footerNote });
            if (!result.ok) {
                toast({ title: "Shop details not saved", description: result.error, variant: "destructive" });
                return;
            }
            toast({ title: "Shop details saved", description: "New receipts will use these details." });
        } catch (error) {
            console.error("Failed to save shop details:", error);
            toast({
                title: "Shop details not saved",
                description: error instanceof Error ? error.message : "Please try again.",
                variant: "destructive",
            });
        } finally {
            setSaving(false);
        }
    };

    const uploadLogo = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;
        setUploading(true);
        try {
            const body = new FormData();
            body.append("file", file);
            body.append("folder", "shop");
            const response = await fetch("/api/upload", { method: "POST", body });
            const result = await response.json();
            if (!response.ok) throw new Error(result.error || "Logo upload failed");
            setLogoUrl(result.url);
            toast({ title: "Logo uploaded", description: "Save shop details to apply it to receipts." });
        } catch (error) {
            toast({
                title: "Logo upload failed",
                description: error instanceof Error ? error.message : "Could not upload logo",
                variant: "destructive",
            });
        } finally {
            setUploading(false);
            event.target.value = "";
        }
    };

    return (
        <Card>
            <CardHeader>
                <CardTitle>Shop Details</CardTitle>
                <CardDescription>These details appear on printed and downloadable receipts.</CardDescription>
            </CardHeader>
            <form onSubmit={save}>
                <CardContent className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="shop-name">Shop name</Label>
                        <Input id="shop-name" value={shopName} onChange={(event) => setShopName(event.target.value)} maxLength={255} required disabled={!canEdit || loading} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="shop-phone">Phone</Label>
                        <Input id="shop-phone" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={50} disabled={!canEdit || loading} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="shop-address">Address</Label>
                        <Textarea id="shop-address" value={address} onChange={(event) => setAddress(event.target.value)} maxLength={2000} rows={3} disabled={!canEdit || loading} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="shop-footer-note">Receipt footer / terms</Label>
                        <Textarea id="shop-footer-note" value={footerNote} onChange={(event) => setFooterNote(event.target.value)} maxLength={500} rows={2} placeholder="Thank you for shopping!" disabled={!canEdit || loading} />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="shop-logo-upload">Logo</Label>
                        <Input id="shop-logo-upload" type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={uploadLogo} disabled={!canEdit || loading || uploading} />
                        <Input aria-label="Logo URL" value={logoUrl} onChange={(event) => setLogoUrl(event.target.value)} maxLength={500} placeholder="Or paste a site-relative or HTTPS image URL" disabled={!canEdit || loading} />
                        {logoUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={logoUrl} alt="Shop logo preview" className="h-16 max-w-48 rounded border bg-white object-contain p-1" />
                        )}
                        {uploading && <p className="text-sm text-muted-foreground">Uploading logo...</p>}
                    </div>
                </CardContent>
                <CardFooter className="flex flex-col items-start gap-2">
                    <Button type="submit" disabled={!canEdit || loading || saving || uploading}>
                        {loading ? "Loading..." : saving ? "Saving..." : "Save Shop Details"}
                    </Button>
                    {!canEdit && <p className="text-sm text-muted-foreground">A manager is required to edit shop details.</p>}
                </CardFooter>
            </form>
        </Card>
    );
}
