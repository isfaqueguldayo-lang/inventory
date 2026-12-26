import { PrismaAdapter } from "@auth/prisma-adapter";
import NextAuth, { CredentialsSignin, DefaultSession, NextAuthConfig } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prismaAuth } from "./prisma";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { rateLimit, clearRateLimit } from "./rate-limit";
import { isPermission, type Permission } from "./permissions";

class InactiveShopCredentialsError extends CredentialsSignin {
    code = "shopInactive";
}

class RateLimitedCredentialsError extends CredentialsSignin {
    code = "rateLimited";
}

declare module "next-auth" {
    interface Session {
        user: {
            id: string;
            role: string;
            permissions: Permission[] | null;
            shopId: string | null;
            isSuperAdmin: boolean;
        } & DefaultSession["user"];
    }
}

declare module "next-auth/jwt" {
    interface JWT {
        id: string;
        role: string;
        permissions: Permission[] | null;
        shopId: string | null;
        isSuperAdmin: boolean;
    }
}

const authConfig: NextAuthConfig = {
    adapter: PrismaAdapter(prismaAuth),
    trustHost: true,
    useSecureCookies: process.env.NEXTAUTH_URL?.startsWith("https://") ?? false,
    session: {
        strategy: "jwt",
        maxAge: 12 * 60 * 60, // 12 hours (role/isActive are re-checked from the DB on every action anyway)
    },
    pages: {
        signIn: "/login",
        error: "/login",
    },
    providers: [
        CredentialsProvider({
            name: "credentials",
            credentials: {
                email: { label: "Email", type: "email" },
                password: { label: "Password", type: "password" },
            },
            async authorize(credentials, request) {
                const validatedCredentials = z
                    .object({
                        email: z.string().email(),
                        password: z.string().min(1),
                    })
                    .safeParse(credentials);

                if (!validatedCredentials.success) {
                    return null;
                }

                const { password } = validatedCredentials.data;
                const email = validatedCredentials.data.email.trim().toLowerCase();
                const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
                    || request.headers.get("x-real-ip")?.trim();

                const emailLimitKey = `login:email:${email}`;
                const ipLimitKey = ip ? `login:ip:${ip.slice(0, 100)}` : null;
                const windowMs = 15 * 60 * 1000;
                const emailLimit = rateLimit(emailLimitKey, 5, windowMs);
                const ipLimit = ipLimitKey ? rateLimit(ipLimitKey, 5, windowMs) : null;
                if (!emailLimit.ok || (ipLimit && !ipLimit.ok)) {
                    throw new RateLimitedCredentialsError();
                }

                const user = await prismaAuth.user.findFirst({
                    where: { email },
                    include: { role: true },
                });

                if (!user || user.isActive === false) {
                    return null;
                }

                const isPasswordValid = await bcrypt.compare(
                    password,
                    user.passwordHash
                );

                if (!isPasswordValid) {
                    return null;
                }

                if (user.isSuperAdmin && user.shopId) {
                    return null;
                }

                if (!user.isSuperAdmin) {
                    if (!user.shopId) {
                        throw new InactiveShopCredentialsError();
                    }
                    const shop = await prismaAuth.shop.findUnique({
                        where: { id: user.shopId },
                        select: { isActive: true, expiresAt: true },
                    });
                    if (!shop || !shop.isActive || (shop.expiresAt && shop.expiresAt <= new Date())) {
                        throw new InactiveShopCredentialsError();
                    }
                }

                // Update last login
                await prismaAuth.user.update({
                    where: { id: user.id },
                    data: { lastLogin: new Date() },
                });

                clearRateLimit(emailLimitKey);
                if (ipLimitKey) clearRateLimit(ipLimitKey);

                return {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    role: user.role.name,
                    permissions: Array.isArray(user.permissions)
                        ? user.permissions.filter(isPermission)
                        : null,
                    shopId: user.shopId,
                    isSuperAdmin: user.isSuperAdmin,
                };
            },
        }),
    ],
    callbacks: {
        async jwt({ token, user }) {
            if (user) {
                token.id = user.id as string;
                token.role = (user as { role: string }).role;
                token.permissions = (user as { permissions: Permission[] | null }).permissions;
                token.shopId = (user as { shopId: string | null }).shopId;
                token.isSuperAdmin = (user as { isSuperAdmin: boolean }).isSuperAdmin;
            }
            return token;
        },
        async session({ session, token }) {
            if (session.user) {
                session.user.id = token.id as string;
                session.user.role = token.role as string;
                session.user.permissions = token.permissions ?? null;
                session.user.shopId = token.shopId ?? null;
                session.user.isSuperAdmin = token.isSuperAdmin ?? false;
            }
            return session;
        },
    },
};

export const { auth, signIn, signOut, handlers } = NextAuth(authConfig);