/**
 * Sends the password-reset email through Resend's HTTP API (no extra
 * dependency). Needs RESEND_API_KEY and EMAIL_FROM. Returns false when email
 * is not configured or the provider rejects the request.
 */
export async function sendPasswordResetEmail(to: string, link: string): Promise<boolean> {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM;
    if (!apiKey || !from) return false;

    try {
        const res = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${apiKey}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                from,
                to,
                subject: "Reset your password",
                text: `Use this link to reset your password (valid for 1 hour):\n${link}\n\nIf you did not request this, ignore this email.`,
                html: `<p>Use this link to reset your password (valid for 1 hour):</p><p><a href="${link}">${link}</a></p><p>If you did not request this, ignore this email.</p>`,
            }),
        });
        return res.ok;
    } catch (error) {
        console.error("Failed to send reset email:", error);
        return false;
    }
}
