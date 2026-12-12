export default function DashboardLoading() {
    return (
        <div className="space-y-6 animate-pulse" aria-label="Loading dashboard">
            <div className="space-y-2">
                <div className="h-8 w-40 rounded bg-muted" />
                <div className="h-4 w-56 rounded bg-muted" />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4">
                {Array.from({ length: 6 }, (_, index) => (
                    <div key={index} className="h-24 rounded-xl border bg-card" />
                ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {Array.from({ length: 2 }, (_, index) => (
                    <div key={index} className="h-80 rounded-xl border bg-card" />
                ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {Array.from({ length: 2 }, (_, index) => (
                    <div key={index} className="h-64 rounded-xl border bg-card" />
                ))}
            </div>
        </div>
    );
}
