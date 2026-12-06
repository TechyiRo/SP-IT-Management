/**
 * Waits for every <img> inside the target element to finish loading
 * so the SP IT logo & official stamp/signature are guaranteed crisp in PDF.
 */
const waitForImages = async (container) => {
    const imgs = Array.from(container.querySelectorAll('img'));
    await Promise.all(
        imgs.map((img) => {
            if (img.complete && img.naturalWidth > 0) return Promise.resolve();
            return new Promise((resolve) => {
                const done = () => resolve();
                img.addEventListener('load', done, { once: true });
                img.addEventListener('error', done, { once: true });
                setTimeout(done, 3000);
            });
        })
    );
};

/**
 * Captures the exact Liquid Glass QuotationInvoiceDocument DOM element
 * at high DPI (2.4x) and exports it as a pixel-accurate A4 PDF:
 * - Corrects html2canvas's vertical pill text baseline drift cleanly inside onclone.
 * - Fits single-page documents cleanly on 1 A4 page so the signature/stamp is NEVER cut.
 * - For long multi-page item tables, pushes keep-together sections cleanly past page breaks.
 */
export const downloadLiquidGlassPdf = async (element, fileName = 'SP-IT-Document.pdf') => {
    if (!element) throw new Error('Document container not ready');

    await waitForImages(element);
    if (document.fonts && document.fonts.ready) {
        try { await document.fonts.ready; } catch { /* ignore */ }
    }

    // Dynamically import heavy PDF libraries ONLY when the user clicks Download PDF
    const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
        import('html2canvas'),
        import('jspdf')
    ]);

    const A4_PX_WIDTH = 794;
    const A4_PX_HEIGHT = 1122; // 794 * (297 / 210)

    const canvas = await html2canvas(element, {
        scale: 2.4,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#eaf1ff',
        width: A4_PX_WIDTH,
        windowWidth: A4_PX_WIDTH,
        scrollX: 0,
        scrollY: 0,
        logging: false,
        onclone: (clonedDoc) => {
            const root = clonedDoc.querySelector('.liquid-doc-canvas');
            if (!root) return;

            // 1. Fix html2canvas vertical text baseline drop inside rounded pills
            root.querySelectorAll('[data-pdf-pill-text="lg"]').forEach((span) => {
                span.style.position = 'relative';
                span.style.top = '-5px';
            });
            root.querySelectorAll('[data-pdf-pill-text="sm"]').forEach((span) => {
                span.style.position = 'relative';
                span.style.top = '-3px';
            });

            // 2. If the document genuinely spans multiple pages (> 1.18x A4 height),
            // prevent any keep-together block (Totals / Signature Footer) from being sliced at a page seam
            const totalHeight = root.scrollHeight;
            if (totalHeight > A4_PX_HEIGHT * 1.18) {
                const rootTop = root.getBoundingClientRect().top;
                root.querySelectorAll('[data-pdf-keep-together="true"]').forEach((block) => {
                    const rect = block.getBoundingClientRect();
                    const topInDoc = rect.top - rootTop;
                    const bottomInDoc = rect.bottom - rootTop;
                    const startPage = Math.floor(topInDoc / A4_PX_HEIGHT);
                    const endPage = Math.floor((bottomInDoc - 2) / A4_PX_HEIGHT);
                    if (endPage > startPage && rect.height < A4_PX_HEIGHT * 0.8) {
                        const nextPageStart = (startPage + 1) * A4_PX_HEIGHT;
                        const pushPx = Math.ceil(nextPageStart - topInDoc + 22);
                        const prevMargin = parseFloat(clonedDoc.defaultView?.getComputedStyle(block).marginTop || '0') || 0;
                        block.style.marginTop = `${prevMargin + pushPx}px`;
                    }
                });
            }
        }
    });

    const imgData = canvas.toDataURL('image/png', 1.0);
    const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true
    });

    const pageWidth = 210;
    const pageHeight = 297;
    const naturalHeightMm = (canvas.height * pageWidth) / canvas.width;

    // Smart Single-Page Fit: if content fits within ~1.18 pages, scale cleanly onto 1 full A4 page
    // so the SP IT Stamp & Signature NEVER spill onto a split Page 2!
    if (naturalHeightMm <= pageHeight * 1.18) {
        if (naturalHeightMm <= pageHeight) {
            pdf.setFillColor(234, 241, 255);
            pdf.rect(0, 0, pageWidth, pageHeight, 'F');
            pdf.addImage(imgData, 'PNG', 0, 0, pageWidth, naturalHeightMm, undefined, 'FAST');
        } else {
            // Proportionally scale to exact 297mm height and center on matching Liquid Glass backdrop
            const fittedWidth = (canvas.width * pageHeight) / canvas.height;
            const offsetX = (pageWidth - fittedWidth) / 2;
            pdf.setFillColor(234, 241, 255);
            pdf.rect(0, 0, pageWidth, pageHeight, 'F');
            pdf.addImage(imgData, 'PNG', offsetX, 0, fittedWidth, pageHeight, undefined, 'FAST');
        }
    } else {
        // True multi-page document (long item list): slice cleanly across A4 pages
        let heightLeft = naturalHeightMm;
        let position = 0;

        pdf.addImage(imgData, 'PNG', 0, position, pageWidth, naturalHeightMm, undefined, 'FAST');
        heightLeft -= pageHeight;

        while (heightLeft > 2) {
            position -= pageHeight;
            pdf.addPage();
            pdf.setFillColor(234, 241, 255);
            pdf.rect(0, 0, pageWidth, pageHeight, 'F');
            pdf.addImage(imgData, 'PNG', 0, position, pageWidth, naturalHeightMm, undefined, 'FAST');
            heightLeft -= pageHeight;
        }
    }

    pdf.save(fileName);
};
