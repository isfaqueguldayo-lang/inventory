import { PrismaAdapter } from "@auth/prisma-adapter";
import NextAuth, { DefaultSession, NextAuthConfig } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "./prisma";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { rateLimit, clearRateLimit } from "./rate-limit";
import { isPermission, type Permission } from "./permissions";
import { isMachineActivated } from "./activation";

declare module "next-auth" {
    interface Session {
        user: {
            id: string;
            role: string;
            permissions: Permission[] | null;
        } & DefaultSession["user"];
    }
}

declare module "next-auth/jwt" {
    interface JWT {
        id: string;
        role: string;
        permissions: Permission[] | null;
    }
}

const authConfig: NextAuthConfig = {
    adapter: PrismaAdapter(prisma),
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
            async authorize(credentials) {
                if (!(await isMachineActivated())) {
                    return null;
                }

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

                // Slow down brute force: 10 attempts / 15 min per email
                const limitKey = `login:${email.toLowerCase()}`;
                if (!rateLimit(limitKey, 10, 15 * 60 * 1000).ok) {
                    return null;
                }

                const user = await prisma.user.findFirst({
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

                clearRateLimit(limitKey);

                // Update last login
                await prisma.user.update({
                    where: { id: user.id },
                    data: { lastLogin: new Date() },
                });

                return {
                    id: user.id,
                    email: user.email,
                    name: user.name,
                    role: user.role.name,
                    permissions: Array.isArray(user.permissions)
                        ? user.permissions.filter(isPermission)
                        : null,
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
            }
            return token;
        },
        async session({ session, token }) {
            if (session.user) {
                session.user.id = token.id as string;
                session.user.role = token.role as string;
                session.user.permissions = token.permissions ?? null;
            }
            return session;
        },
    },
};

export const { auth, signIn, signOut, handlers } = NextAuth(authConfig);