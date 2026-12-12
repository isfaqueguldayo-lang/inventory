export default function InventoryLoading() {
    return (
        <div className="space-y-6 animate-pulse" aria-label="Loading inventory transactions">
            <div className="h-8 w-40 rounded bg-muted" />
            <div className="h-10 w-full rounded bg-muted" />
            <div className="space-y-3 rounded-lg border p-4">
                {Array.from({ length: 8 }, (_, index) => (
                    <div key={index} className="h-10 rounded bg-muted" />
                ))}
            </div>
        </div>
    );
}
