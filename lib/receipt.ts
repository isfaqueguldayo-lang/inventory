/**
 * Thermal-receipt helpers (browser only). No server imports on purpose.
 *
 * Receipt helpers are browser-only. Shop details are loaded from settings and
 * passed in by the orders page; environment values remain a safe fallback.
 */
export type ReceiptWidth = 80 | 58;
export type ReceiptLayout = "thermal" | "a4";
export type ReceiptShop = {
    name: string;
    phone?: string | null;
    address?: string | null;
    logoUrl?: string | null;
    footer?: string | null;
};

export type ReceiptOrder = {
    orderNumber: string;
    orderDate?: string | Date | null;
    createdAt?: string | Date | null;
    status?: string | null;
    customer?: { name?: string | null; phone?: string | null } | null;
    items: {
        quantity: number;
        unitPrice: number;
        baseUnitPrice?: number | null;
        priceAdjustment?: number;
        totalPrice: number;
        product?: { name?: string | null } | null;
    }[];
    taxAmount: number;
    discountAmount: number;
    totalAmount: number;
    paidAmount?: number;
    remainingBalance?: number;
    priceAdjustment?: number;
    commissionAmount?: number;
    commissionRate?: number | null;
};

const DEFAULT_SHOP: ReceiptShop = {
    name: process.env.NEXT_PUBLIC_STORE_NAME || "My Store",
    address: process.env.NEXT_PUBLIC_STORE_ADDRESS || "",
    phone: process.env.NEXT_PUBLIC_STORE_PHONE || "",
    footer: process.env.NEXT_PUBLIC_RECEIPT_FOOTER || "Thank you for shopping!",
};
const CUR = (process.env.NEXT_PUBLIC_CURRENCY || "Rs").replace(/\$/g, "") || "Rs";

const money = (n: number) => `${CUR} ${Number(n || 0).toFixed(2)}`;
const signedMoney = (n: number) => `${n > 0 ? "+" : "-"}${money(Math.abs(n))}`;

function esc(s: string) {
    return s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function summary(order: ReceiptOrder) {
    const subtotal = order.items.reduce((s, i) => s + Number(i.totalPrice || 0), 0);
    const date = new Date((order.orderDate ?? order.createdAt ?? Date.now()) as string);
    const remainingBalance = Number(order.remainingBalance ?? 0);
    const commissionAmount = Number(order.commissionAmount ?? 0);
    return {
        subtotal,
        dateText: isNaN(date.getTime()) ? "" : date.toLocaleString(),
        customer: order.customer?.name || "Walk-in customer",
        paidAmount: Number(order.paidAmount ?? (order.totalAmount + commissionAmount - remainingBalance)),
        remainingBalance,
        commissionAmount,
    };
}

export function getSavedReceiptWidth(): ReceiptWidth {
    try {
        return localStorage.getItem("receiptWidth") === "58" ? 58 : 80;
    } catch {
        return 80;
    }
}

export function saveReceiptWidth(w: ReceiptWidth) {
    try {
        localStorage.setItem("receiptWidth", String(w));
    } catch {
        /* ignore */
    }
}

export function buildReceiptHtml(
    order: ReceiptOrder,
    width: ReceiptWidth = 80,
    shop: ReceiptShop = DEFAULT_SHOP,
    layout: ReceiptLayout = "thermal"
) {
    const { subtotal, dateText, customer, paidAmount, remainingBalance, commissionAmount } = summary(order);
    const isA4 = layout === "a4";
    const bodyMm = width === 58 ? 48 : 72;
    const bodyWidth = isA4 ? "190mm" : `${bodyMm}mm`;
    const pageSize = isA4 ? "A4" : `${width}mm auto`;

    const items = order.items
        .map((i) => {
            const adjustment = Number(i.priceAdjustment ?? 0);
            const adjustmentDetails = adjustment !== 0
                ? `<div class="row small adjustment"><span>${i.baseUnitPrice == null ? "Price adjustment" : `Catalog rate ${money(Number(i.baseUnitPrice))}`}</span><span>${signedMoney(adjustment)}</span></div>`
                : "";
            return `
      <div class="item">
        <div class="name">${esc(i.product?.name || "Item")}</div>
        <div class="row"><span>Qty ${i.quantity} x Rate ${money(Number(i.unitPrice))}</span><span>${money(Number(i.totalPrice))}</span></div>
        ${adjustmentDetails}
      </div>`
        })
        .join("");

    return `<!doctype html>
<html><head><meta charset="utf-8"><title>${esc(order.orderNumber)}</title>
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body {
    width: ${bodyWidth}; max-width: 100%; margin: 0 auto; padding: ${isA4 ? "0" : "3mm 0 8mm"};
    font-family: "Courier New", Courier, monospace; font-size: 12px; line-height: 1.3;
    color: #000; overflow-x: hidden; overflow-wrap: anywhere;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  @media print {
    @page { size: ${pageSize}; margin: ${isA4 ? "10mm" : "0"}; }
    html, body { width: ${bodyWidth}; max-width: 100%; margin: 0 auto; overflow-x: hidden; }
  }
  .c { text-align: center; }
  .store { font-size: 16px; font-weight: bold; }
  .sep { border-top: 1px dashed #000; margin: 6px 0; }
  .row { display: flex; justify-content: space-between; gap: 4px; min-width: 0; }
  .row > span { min-width: 0; overflow-wrap: anywhere; }
  .row > span:last-child { text-align: right; }
  .item { margin-bottom: 4px; }
  .adjustment { color: #333; }
  .name { word-break: break-word; }
  .total { font-size: 15px; font-weight: bold; }
  .small { font-size: 11px; }
  .logo { display: block; max-width: ${isA4 ? "45mm" : "22mm"}; max-height: ${isA4 ? "24mm" : "16mm"}; margin: 0 auto 3mm; object-fit: contain; }
  .paid { font-weight: bold; ${isA4 ? "padding: 4px; background: #dcfce7;" : "border-top: 1px solid #000; padding-top: 2px;"} }
  .balance { font-weight: bold; ${isA4 ? "padding: 4px; background: #fee2e2; color: #991b1b;" : "border: 1px solid #000; padding: 2px; margin-top: 2px;"} }
  .totals, .item, .footer { break-inside: avoid; page-break-inside: avoid; }
  ${isA4 ? ".item .row { font-size: 13px; }.item { padding: 3px 0; border-bottom: 1px solid #ddd; }" : ""}
</style></head>
<body>
  <div class="c">
    ${shop.logoUrl ? `<img class="logo" src="${esc(shop.logoUrl)}" alt="Shop logo">` : ""}
    <div class="store">${esc(shop.name)}</div>
    ${shop.address ? `<div class="small">${esc(shop.address)}</div>` : ""}
    ${shop.phone ? `<div class="small">Tel: ${esc(shop.phone)}</div>` : ""}
  </div>
  <div class="sep"></div>
  <div class="small">
    <div>Bill #: ${esc(order.orderNumber)}</div>
    <div>Date &amp; Time: ${esc(dateText)}</div>
    <div>Customer: ${esc(customer)}</div>
  </div>
  <div class="sep"></div>
  ${items}
  <div class="sep"></div>
  <div class="totals">
  <div class="row"><span>Subtotal</span><span>${money(subtotal)}</span></div>
  ${Number(order.discountAmount) > 0 ? `<div class="row"><span>Discount</span><span>-${money(Number(order.discountAmount))}</span></div>` : ""}
  ${Number(order.taxAmount) > 0 ? `<div class="row"><span>Tax</span><span>${money(Number(order.taxAmount))}</span></div>` : ""}
  <div class="sep"></div>
  <div class="row total"><span>TOTAL</span><span>${money(order.totalAmount)}</span></div>
  <div class="row paid"><span>Amount Paid</span><span>${money(paidAmount)}</span></div>
  ${commissionAmount > 0 ? `<div class="row"><span>Remaining Balance Commission / Markup</span><span>${money(commissionAmount)}</span></div>` : ""}
  ${remainingBalance > 0 ? `<div class="row balance"><span>Remaining Balance</span><span>${money(remainingBalance)}</span></div>` : ""}
  <div class="sep"></div>
  </div>
  <div class="c small footer">${esc(shop.footer || "Thank you for shopping!")}</div>
</body></html>`;
}

/**
 * Prints the receipt through a hidden iframe so none of the app's layout or
 * CSS is printed. In the print dialog choose your thermal printer; if there
 * is a "Margins" option set it to "None" and turn "Headers and footers" off.
 */
export function printReceipt(
    order: ReceiptOrder,
    width: ReceiptWidth = 80,
    shop: ReceiptShop = DEFAULT_SHOP,
    layout: ReceiptLayout = "thermal"
) {
    printHtml(buildReceiptHtml(order, width, shop, layout));
}

export type PaymentReceipt = {
    customerName: string;
    amount: number;
    paymentMethod: string;
    note?: string;
    receivedAt: string | Date;
};

export function buildPaymentReceiptHtml(
    payment: PaymentReceipt,
    width: ReceiptWidth = 80,
    shop: ReceiptShop = DEFAULT_SHOP
) {
    const bodyWidth = width === 58 ? "48mm" : "72mm";
    const receivedAt = new Date(payment.receivedAt);
    const dateText = Number.isNaN(receivedAt.getTime()) ? "" : receivedAt.toLocaleString();
    return `<!doctype html>
<html><head><meta charset="utf-8"><title>Payment Receipt</title>
<style>
  * { box-sizing: border-box; }
  html, body { width: ${bodyWidth}; max-width: 100%; margin: 0 auto; padding: 0; background: #fff; overflow-x: hidden; }
  body { padding: 3mm 0 8mm; color: #000; font: 12px/1.3 "Courier New", Courier, monospace; overflow-wrap: anywhere; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  @media print {
    @page { size: ${width}mm auto; margin: 0; }
    html, body { width: ${bodyWidth}; max-width: 100%; margin: 0 auto; overflow-x: hidden; }
  }
  .center { text-align: center; }
  .store { font-size: 16px; font-weight: bold; }
  .separator { margin: 6px 0; border-top: 1px dashed #000; }
  .row { display: flex; justify-content: space-between; gap: 4px; }
  .row > span { min-width: 0; overflow-wrap: anywhere; }
  .row > span:last-child { text-align: right; }
  .amount { margin-top: 4px; font-size: 15px; font-weight: bold; }
</style></head>
<body>
  <div class="center">
    <div class="store">${esc(shop.name)}</div>
    ${shop.address ? `<div>${esc(shop.address)}</div>` : ""}
    ${shop.phone ? `<div>Tel: ${esc(shop.phone)}</div>` : ""}
  </div>
  <div class="separator"></div>
  <div class="center"><strong>PAYMENT RECEIPT</strong></div>
  <div>Date: ${esc(dateText)}</div>
  <div>Customer: ${esc(payment.customerName)}</div>
  <div class="separator"></div>
  <div class="row amount"><span>Received</span><span>${money(payment.amount)}</span></div>
  <div class="row"><span>Method</span><span>${esc(payment.paymentMethod)}</span></div>
  ${payment.note ? `<div>Note: ${esc(payment.note)}</div>` : ""}
  <div class="separator"></div>
  <div class="center">Thank you</div>
</body></html>`;
}

function printHtml(html: string) {
    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.cssText =
        "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none;";

    const cleanup = () => setTimeout(() => iframe.remove(), 500);

    iframe.onload = () => {
        const win = iframe.contentWindow;
        if (!win) return cleanup();
        win.onafterprint = cleanup;
        win.focus();
        // tiny delay so fonts/layout settle before the print dialog opens
        setTimeout(() => {
            win.print();
            // if the browser never fires afterprint, still clean up eventually
            setTimeout(cleanup, 60_000);
        }, 150);
    };

    iframe.srcdoc = html;
    document.body.appendChild(iframe);
}

export function printPaymentReceipt(
    payment: PaymentReceipt,
    width: ReceiptWidth = 80,
    shop: ReceiptShop = DEFAULT_SHOP
) {
    printHtml(buildPaymentReceiptHtml(payment, width, shop));
}

async function loadLogoDataUrl(logoUrl: string) {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = logoUrl.startsWith("/") ? new URL(logoUrl, window.location.origin).toString() : logoUrl;
    await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("Shop logo could not be loaded for the PDF"));
    });
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not prepare shop logo for the PDF");
    context.drawImage(image, 0, 0);
    return canvas.toDataURL("image/png");
}

async function downloadA4ReceiptPdf(
    order: ReceiptOrder,
    shop: ReceiptShop,
    logoData: string | null
) {
    const { jsPDF } = await import("jspdf");
    const { subtotal, dateText, customer, paidAmount, remainingBalance, commissionAmount } = summary(order);
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    const margin = 16;
    const right = 194;
    let y = 18;

    if (logoData) doc.addImage(logoData, "PNG", margin, y, 28, 20, undefined, "FAST");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text(doc.splitTextToSize(shop.name, logoData ? 130 : 170), logoData ? 50 : margin, y + 7);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    if (shop.address) doc.text(doc.splitTextToSize(shop.address, 130), logoData ? 50 : margin, y + 13);
    if (shop.phone) doc.text(`Phone: ${shop.phone}`, logoData ? 50 : margin, y + 19);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text("INVOICE", right, y + 7, { align: "right" });

    y = 48;
    doc.setDrawColor(180);
    doc.line(margin, y, right, y);
    y += 9;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`Invoice: ${order.orderNumber}`, margin, y);
    doc.text(`Date & Time: ${dateText}`, right, y, { align: "right" });
    y += 7;
    doc.text(doc.splitTextToSize(`Customer: ${customer}`, order.customer?.phone ? 115 : 178), margin, y);
    if (order.customer?.phone) doc.text(`Phone: ${order.customer.phone}`, right, y, { align: "right" });
    y += 10;

    const drawItemsHeader = () => {
        doc.setFillColor(238, 242, 247);
        doc.rect(margin, y - 5, right - margin, 9, "F");
        doc.setFont("helvetica", "bold");
        doc.text("Item", margin + 2, y);
        doc.text("Qty", 122, y, { align: "right" });
        doc.text("Rate", 157, y, { align: "right" });
        doc.text("Amount", right - 2, y, { align: "right" });
        y += 8;
        doc.setFont("helvetica", "normal");
    };
    drawItemsHeader();

    for (const item of order.items) {
        const nameLines = doc.splitTextToSize(item.product?.name || "Item", 92) as string[];
        const adjustment = Number(item.priceAdjustment ?? 0);
        const details = adjustment !== 0
            ? `${item.baseUnitPrice == null ? "Price adjustment" : `Catalog rate ${money(Number(item.baseUnitPrice))}`} · ${signedMoney(adjustment)}`
            : "";
        const detailLines = details ? doc.splitTextToSize(details, 92) as string[] : [];
        const rowHeight = Math.max(7, (nameLines.length + detailLines.length) * 5);
        if (y + rowHeight > 275) {
            doc.addPage();
            y = 20;
            drawItemsHeader();
        }
        doc.text(nameLines, margin + 2, y);
        if (detailLines.length) {
            doc.setFontSize(8);
            doc.text(detailLines, margin + 2, y + nameLines.length * 5);
            doc.setFontSize(10);
        }
        doc.text(String(item.quantity), 122, y, { align: "right" });
        doc.text(money(Number(item.unitPrice)), 157, y, { align: "right" });
        doc.text(money(Number(item.totalPrice)), right - 2, y, { align: "right" });
        y += rowHeight;
        doc.setDrawColor(225);
        doc.line(margin, y - 2, right, y - 2);
    }

    if (y + 60 > 275) {
        doc.addPage();
        y = 20;
    }
    y += 5;
    const summaryRow = (label: string, value: string, bold = false) => {
        doc.setFont("helvetica", bold ? "bold" : "normal");
        doc.setFontSize(bold ? 11 : 10);
        doc.text(label, 130, y, { align: "right" });
        doc.text(value, right, y, { align: "right" });
        y += 7;
    };
    summaryRow("Subtotal", money(subtotal));
    if (Number(order.discountAmount) > 0) summaryRow("Discount", `- ${money(Number(order.discountAmount))}`);
    if (Number(order.taxAmount) > 0) summaryRow("Tax", money(Number(order.taxAmount)));
    summaryRow("Total", money(order.totalAmount), true);
    doc.setFillColor(220, 252, 231);
    doc.rect(117, y - 5, right - 117, 9, "F");
    doc.setTextColor(22, 101, 52);
    summaryRow("Amount Paid", money(paidAmount), true);
    doc.setTextColor(0, 0, 0);
    if (remainingBalance > 0) {
        doc.setFillColor(254, 226, 226);
        doc.rect(117, y - 5, right - 117, 9, "F");
        doc.setTextColor(153, 27, 27);
        if (commissionAmount > 0) {
            summaryRow("Remaining Balance Commission / Markup", money(commissionAmount));
        }
        summaryRow("Remaining Balance", money(remainingBalance), true);
        doc.setTextColor(0, 0, 0);
    }

    y += 12;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    const footerLines = doc.splitTextToSize(shop.footer || "Thank you for shopping!", right - margin) as string[];
    if (y + footerLines.length * 5 > 280) {
        doc.addPage();
        y = 20;
    }
    doc.text(footerLines, 105, y, { align: "center" });
    doc.save(`${order.orderNumber}.pdf`);
}

/** Saves the receipt as a thermal-roll or A4 PDF. */
export async function downloadReceiptPdf(
    order: ReceiptOrder,
    width: ReceiptWidth = 80,
    shop: ReceiptShop = DEFAULT_SHOP,
    layout: ReceiptLayout = "thermal"
) {
    const logoData = shop.logoUrl ? await loadLogoDataUrl(shop.logoUrl) : null;
    if (layout === "a4") {
        await downloadA4ReceiptPdf(order, shop, logoData);
        return;
    }
    const { jsPDF } = await import("jspdf");
    const { subtotal, dateText, customer, paidAmount, remainingBalance, commissionAmount } = summary(order);

    const w = width;
    const margin = 3;
    const usable = w - margin * 2;
    const LH = 0.44; // mm per pt of font size (line height)

    const render = (doc: InstanceType<typeof jsPDF>) => {
        let y = 7;
        const font = (size: number, bold = false) => {
            doc.setFont("courier", bold ? "bold" : "normal");
            doc.setFontSize(size);
        };
        const center = (text: string, size = 9, bold = false) => {
            font(size, bold);
            for (const l of doc.splitTextToSize(text, usable) as string[]) {
                doc.text(l, w / 2, y, { align: "center" });
                y += size * LH;
            }
        };
        const left = (text: string, size = 8) => {
            font(size);
            for (const l of doc.splitTextToSize(text, usable) as string[]) {
                doc.text(l, margin, y);
                y += size * LH;
            }
        };
        const row = (l: string, r: string, size = 9, bold = false) => {
            font(size, bold);
            doc.text(l, margin, y);
            doc.text(r, w - margin, y, { align: "right" });
            y += size * LH;
        };
        const highlightedRow = (l: string, r: string, size: number) => {
            doc.setLineWidth(0.35);
            const labelLines = doc.splitTextToSize(l, usable * 0.58) as string[];
            const lineHeight = size * LH;
            const rowHeight = Math.max(labelLines.length * lineHeight, lineHeight) + 2;
            doc.rect(margin, y - lineHeight + 0.5, usable, rowHeight);
            font(size, true);
            doc.text(labelLines, margin + 1, y);
            doc.text(r, w - margin - 1, y, { align: "right" });
            y += rowHeight;
        };
        const sep = () => {
            y += 0.8; // clear the descenders of the line above
            doc.setLineDashPattern([0.8, 0.8], 0);
            doc.setLineWidth(0.15);
            doc.line(margin, y, w - margin, y);
            doc.setLineDashPattern([], 0);
            y += 4.2; // y is a text BASELINE: leave room for the next line's height
        };

        if (logoData) {
            doc.addImage(logoData, "PNG", w / 2 - 8, y, 16, 12, undefined, "FAST");
            y += 15;
        }
        center(shop.name, 13, true);
        if (shop.address) center(shop.address, 8);
        if (shop.phone) center(`Tel: ${shop.phone}`, 8);
        sep();
        left(`Bill #: ${order.orderNumber}`);
        left(`Date & Time: ${dateText}`);
        left(`Customer: ${customer}`);
        sep();
        for (const i of order.items) {
            left(i.product?.name || "Item", 9);
            row(`Qty ${i.quantity} x Rate ${money(Number(i.unitPrice))}`, money(Number(i.totalPrice)), 9);
            const adjustment = Number(i.priceAdjustment ?? 0);
            if (adjustment !== 0) {
                left(
                    `${i.baseUnitPrice == null ? "" : `Catalog rate ${money(Number(i.baseUnitPrice))} · `}Price adjustment ${signedMoney(adjustment)}`,
                    8
                );
            }
            y += 0.8;
        }
        sep();
        row("Subtotal", money(subtotal));
        if (Number(order.discountAmount) > 0) row("Discount", `-${money(Number(order.discountAmount))}`);
        if (Number(order.taxAmount) > 0) row("Tax", money(Number(order.taxAmount)));
        sep();
        row("TOTAL", money(order.totalAmount), 11, true);
        highlightedRow("Amount Paid", money(paidAmount), 9);
        if (commissionAmount > 0) {
            highlightedRow("Remaining Balance Commission / Markup", money(commissionAmount), 9);
        }
        if (remainingBalance > 0) {
            highlightedRow("Remaining Balance", money(remainingBalance), 9);
        }
        sep();
        center(shop.footer || "Thank you for shopping!", 8);
        return y + 6;
    };

    // pass 1: measure height, pass 2: draw on a page of exactly that height
    const measure = new jsPDF({ unit: "mm", format: [w, 1000] });
    const height = render(measure);
    const doc = new jsPDF({ unit: "mm", format: [w, height] });
    render(doc);
    doc.save(`${order.orderNumber}.pdf`);
}
