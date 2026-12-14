"use server";

export async function verifySetupLicense(_licenseKey: string) {
    void _licenseKey;
    return {
        success: false as const,
        message: "Self-service setup is unavailable. A Super Admin must provision your shop.",
    };
}

export async function completeFirstTimeSetup(_input: unknown) {
    void _input;
    return {
        success: false as const,
        message: "Self-service setup is unavailable. A Super Admin must provision your shop.",
    };
}
