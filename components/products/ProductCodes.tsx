"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function ProductCodes({ code }: { code: string }) {
    const [qrCode, setQrCode] = useState<{ code: string; url: string } | null>(null);
    const [error, setError] = useState<{ code: string; message: string } | null>(null);

    const setBarcodeElement = useCallback((element: SVGSVGElement | null) => {
        if (!element) return;
        try {
            JsBarcode(element, code, {
                format: "CODE128",
                width: 2,
                height: 56,
                displayValue: true,
                margin: 4,
            });
        } catch (generationError) {
            console.error("Failed to generate product barcode:", generationError);
            setError({ code, message: "Could not generate the barcode for this product code." });
        }
    }, [code]);

    useEffect(() => {
        let cancelled = false;
        QRCode.toDataURL(code, { width: 180, margin: 1 })
            .then((url) => {
                if (!cancelled) setQrCode({ code, url });
            })
            .catch((generationError: unknown) => {
                console.error("Failed to generate product QR code:", generationError);
                if (!cancelled) setError({ code, message: "Could not generate the QR code for this product code." });
            });

        return () => {
            cancelled = true;
        };
    }, [code]);

    return (
        <Card>
            <CardHeader>
                <CardTitle>Barcode &amp; QR</CardTitle>
                <p className="text-sm text-muted-foreground">Scan either code to identify this product.</p>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-5">
                <div className="w-full overflow-x-auto text-center">
                    <svg ref={setBarcodeElement} aria-label={`Barcode for ${code}`} />
                </div>
                {qrCode?.code === code && <Image src={qrCode.url} alt={`QR code for ${code}`} width={180} height={180} unoptimized />}
                {error?.code === code && <p role="alert" className="text-sm text-destructive">{error.message}</p>}
                <p className="font-mono text-sm">{code}</p>
            </CardContent>
        </Card>
    );
}
