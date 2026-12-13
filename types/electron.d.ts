export {};

declare global {
    interface Window {
        ishfaqInventory?: {
            print: () => Promise<{ success: boolean; error?: string }>;
        };
    }
}
