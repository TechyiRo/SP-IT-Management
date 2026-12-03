import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';

/**
 * Waits for every <img> inside the target element to finish loading
 * so the SP IT logo is guaranteed to appear crisp in the exported PDF.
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
 * at high DPI (2.4x) and exports it as a pixel-accurate A4 PDF.
 */
export const downloadLiquidGlassPdf = async (element, fileName = 'SP-IT-Document.pdf') => {
    if (!element) throw new Error('Document container not ready');

    await waitForImages(element);
    if (document.fonts && document.fonts.ready) {
        try { await document.fonts.ready; } catch { /* ignore */ }
    }

    const canvas = await html2canvas(element, {
        scale: 2.4,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#eaf1ff',
        width: 794,
        windowWidth: 794,
        scrollX: 0,
        scrollY: 0,
        logging: false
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
    const imgWidth = pageWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;

    // Fit cleanly on a single A4 page when content height is within 1 page (+ small tolerance)
    if (imgHeight <= pageHeight + 2) {
        pdf.addImage(imgData, 'PNG', 0, 0, imgWidth, Math.min(imgHeight, pageHeight), undefined, 'FAST');
    } else {
        // Multi-page A4 slice for long item tables
        let heightLeft = imgHeight;
        let position = 0;

        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
        heightLeft -= pageHeight;

        while (heightLeft > 1) {
            position -= pageHeight;
            pdf.addPage();
            pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
            heightLeft -= pageHeight;
        }
    }

    pdf.save(fileName);
};
