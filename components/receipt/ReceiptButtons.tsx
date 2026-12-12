"use client";

import { useEffect, useState } from "react";
import { Printer, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/use-toast";
import {
    downloadReceiptPdf,
    getSavedReceiptWidth,
    printReceipt,
    saveReceiptWidth,
    type ReceiptOrder,
    type ReceiptLayout,
    type ReceiptShop,
    type ReceiptWidth,
} from "@/lib/receipt";

export function ReceiptButtons({ order, shop }: { order: ReceiptOrder; shop: ReceiptShop }) {
    const [width, setWidth] = useState<ReceiptWidth>(80);
    const [layout, setLayout] = useState<ReceiptLayout>("thermal");

    useEffect(() => {
        setWidth(getSavedReceiptWidth());
    }, []);

    const downloadPdf = async () => {
        try {
            await downloadReceiptPdf(order, width, shop, layout);
        } catch (error) {
            toast({
                title: "PDF could not be created",
                description: error instanceof Error ? error.message : "Please check the shop logo and try again.",
                variant: "destructive",
            });
        }
    };

    return (
        <div className="flex flex-wrap items-center gap-2 border-t pt-4">
            <select
                aria-label="Receipt layout"
                className="h-9 rounded-md border bg-transparent px-2 text-sm"
                value={layout}
                onChange={(event) => setLayout(event.target.value === "a4" ? "a4" : "thermal")}
            >
                <option value="thermal">Thermal</option>
                <option value="a4">A4</option>
            </select>
            {layout === "thermal" && (
                <select
                    aria-label="Thermal paper width"
                    className="h-9 rounded-md border bg-transparent px-2 text-sm"
                    value={width}
                    onChange={(event) => {
                        const selectedWidth = Number(event.target.value) === 58 ? 58 : 80;
                        setWidth(selectedWidth);
                        saveReceiptWidth(selectedWidth);
                    }}
                >
                    <option value={80}>80mm paper</option>
                    <option value={58}>58mm paper</option>
                </select>
            )}
            <Button type="button" onClick={() => printReceipt(order, width, shop, layout)}>
                <Printer className="h-4 w-4 mr-2" />
                Print {layout === "a4" ? "A4 invoice" : "receipt"}
            </Button>
            <Button type="button" variant="outline" onClick={downloadPdf}>
                <Download className="h-4 w-4 mr-2" />
                Save {layout === "a4" ? "A4 PDF" : "Thermal PDF"}
            </Button>
        </div>
    );
}
