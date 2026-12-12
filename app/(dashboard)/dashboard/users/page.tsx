import { getManagedUsers } from "@/actions/users";
import { UsersPageClient } from "@/components/users/UsersPageClient";

export default async function UsersPage() {
    const users = await getManagedUsers();
    return <UsersPageClient users={users} />;
}
