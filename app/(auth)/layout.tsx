export const dynamic = "force-dynamic";

export default async function AuthLayout({
    children,
}: Readonly<{ children: React.ReactNode }>) {
    return children;
}
