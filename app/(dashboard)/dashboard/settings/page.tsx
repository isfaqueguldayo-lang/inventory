"use client";

import { useState, useEffect } from "react";
import { useSession } from "next-auth/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import { updateProfile, changePassword, getCurrentUser } from "@/actions/auth";
import { ShopSettingsForm } from "@/components/settings/ShopSettingsForm";
import { getEffectivePermissions } from "@/lib/permissions";
import { Download } from "lucide-react";

const profileSchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters"),
    email: z.string().email("Invalid email address"),
});

const passwordSchema = z
    .object({
        currentPassword: z.string().min(1, "Required"),
        newPassword: z.string().min(8, "Password must be at least 8 characters"),
        confirmPassword: z.string().min(1, "Please confirm your password"),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
        message: "Passwords don't match",
        path: ["confirmPassword"],
    });

type ProfileFormData = z.infer<typeof profileSchema>;
type PasswordFormData = z.infer<typeof passwordSchema>;

export default function SettingsPage() {
    const { toast } = useToast();
    const { data: session, update: updateSession } = useSession();
    const [loading, setLoading] = useState(true);
    const [savingProfile, setSavingProfile] = useState(false);
    const [savingPassword, setSavingPassword] = useState(false);
    const [canManageShop, setCanManageShop] = useState(false);

    const profileForm = useForm<ProfileFormData>({
        resolver: zodResolver(profileSchema),
    });

    const passwordForm = useForm<PasswordFormData>({
        resolver: zodResolver(passwordSchema),
    });

    useEffect(() => {
        const loadUser = async () => {
            try {
                const user = await getCurrentUser();
                if (user) {
                    profileForm.reset({ name: user.name, email: user.email });
                    setCanManageShop(
                        user.role === "Admin" ||
                        getEffectivePermissions(user.role, user.permissions).includes("settings.manage")
                    );
                }
            } catch (error) {
                toast({
                    title: "Error",
                    description: "Failed to load your profile",
                    variant: "destructive",
                });
            } finally {
                setLoading(false);
            }
        };
        loadUser();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const onProfileSubmit = async (data: ProfileFormData) => {
        try {
            setSavingProfile(true);
            const result = await updateProfile(data);
            if (!result.success) {
                toast({
                    title: "Error",
                    description: result.message,
                    variant: "destructive",
                });
                return;
            }
            toast({ title: "Success", description: result.message });
            updateSession?.();
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to update profile",
                variant: "destructive",
            });
        } finally {
            setSavingProfile(false);
        }
    };

    const onPasswordSubmit = async (data: PasswordFormData) => {
        try {
            setSavingPassword(true);
            const result = await changePassword({
                currentPassword: data.currentPassword,
                newPassword: data.newPassword,
            });
            if (!result.success) {
                toast({
                    title: "Error",
                    description: result.message,
                    variant: "destructive",
                });
                return;
            }
            toast({ title: "Success", description: result.message });
            passwordForm.reset();
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to change password",
                variant: "destructive",
            });
        } finally {
            setSavingPassword(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
                <p className="text-gray-500 dark:text-gray-400">
                    Manage your account and application preferences
                </p>
            </div>

            <Tabs defaultValue="profile" className="space-y-4">
                <TabsList className="grid h-auto w-full grid-cols-2 gap-1 sm:grid-cols-3 xl:grid-cols-5">
                    <TabsTrigger value="profile">Profile</TabsTrigger>
                    <TabsTrigger value="shop">Shop</TabsTrigger>
                    <TabsTrigger value="backup">Backup</TabsTrigger>
                    <TabsTrigger value="security">Security</TabsTrigger>
                    <TabsTrigger value="about">About</TabsTrigger>
                </TabsList>

                <TabsContent value="profile">
                    <Card>
                        <CardHeader>
                            <CardTitle>Profile Information</CardTitle>
                            <CardDescription>
                                Update your name and email address
                            </CardDescription>
                        </CardHeader>
                        <form onSubmit={profileForm.handleSubmit(onProfileSubmit)}>
                            <CardContent className="space-y-4">
                                <div className="space-y-2">
                                    <Label htmlFor="name">Full Name</Label>
                                    <Input id="name" {...profileForm.register("name")} />
                                    {profileForm.formState.errors.name && (
                                        <p className="text-sm text-red-500">
                                            {profileForm.formState.errors.name.message}
                                        </p>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="email">Email</Label>
                                    <Input id="email" type="email" {...profileForm.register("email")} />
                                    {profileForm.formState.errors.email && (
                                        <p className="text-sm text-red-500">
                                            {profileForm.formState.errors.email.message}
                                        </p>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    <Label>Role</Label>
                                    <Input value={session?.user?.role || ""} disabled />
                                </div>
                            </CardContent>
                            <CardFooter>
                                <Button type="submit" disabled={savingProfile}>
                                    {savingProfile ? "Saving..." : "Save Changes"}
                                </Button>
                            </CardFooter>
                        </form>
                    </Card>
                </TabsContent>

                <TabsContent value="shop">
                    <ShopSettingsForm canEdit={canManageShop} />
                </TabsContent>

                <TabsContent value="backup">
                    <Card>
                        <CardHeader>
                            <CardTitle>Download Shop Backup</CardTitle>
                            <CardDescription>
                                Download a timestamped JSON backup of this shop’s products, categories, suppliers, warehouses, customers, orders, and purchases.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {session?.user?.role === "Admin" ? (
                                <Button asChild>
                                    <a href="/api/backup/json">
                                        <Download className="mr-2 h-4 w-4" />
                                        Download Backup (JSON)
                                    </a>
                                </Button>
                            ) : (
                                <p className="text-sm text-muted-foreground">Only a Shop Admin can download a backup.</p>
                            )}
                        </CardContent>
                    </Card>
                </TabsContent>

                <TabsContent value="security">
                    <Card>
                        <CardHeader>
                            <CardTitle>Change Password</CardTitle>
                            <CardDescription>
                                Update your password to keep your account secure
                            </CardDescription>
                        </CardHeader>
                        <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)}>
                            <CardContent className="space-y-4">
                                <div className="space-y-2">
                                    <Label htmlFor="currentPassword">Current Password</Label>
                                    <Input
                                        id="currentPassword"
                                        type="password"
                                        {...passwordForm.register("currentPassword")}
                                    />
                                    {passwordForm.formState.errors.currentPassword && (
                                        <p className="text-sm text-red-500">
                                            {passwordForm.formState.errors.currentPassword.message}
                                        </p>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="newPassword">New Password</Label>
                                    <Input
                                        id="newPassword"
                                        type="password"
                                        {...passwordForm.register("newPassword")}
                                    />
                                    {passwordForm.formState.errors.newPassword && (
                                        <p className="text-sm text-red-500">
                                            {passwordForm.formState.errors.newPassword.message}
                                        </p>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    <Label htmlFor="confirmPassword">Confirm New Password</Label>
                                    <Input
                                        id="confirmPassword"
                                        type="password"
                                        {...passwordForm.register("confirmPassword")}
                                    />
                                    {passwordForm.formState.errors.confirmPassword && (
                                        <p className="text-sm text-red-500">
                                            {passwordForm.formState.errors.confirmPassword.message}
                                        </p>
                                    )}
                                </div>
                            </CardContent>
                            <CardFooter>
                                <Button type="submit" disabled={savingPassword}>
                                    {savingPassword ? "Updating..." : "Update Password"}
                                </Button>
                            </CardFooter>
                        </form>
                    </Card>
                </TabsContent>

                <TabsContent value="about">
                    <Card>
                        <CardHeader>
                            <CardTitle>About This System</CardTitle>
                            <CardDescription>
                                Inventory Management System built with Next.js, Prisma & PostgreSQL
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-2 text-sm text-gray-600 dark:text-gray-400">
                            <p>Version: 0.1.0</p>
                            <p>Signed in as: {session?.user?.email}</p>
                            <p>Role: {session?.user?.role}</p>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
    );
}
