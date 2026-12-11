import React, { forwardRef } from 'react';

const COMPANY_INFO = {
    name: 'SP IT TECHNOLOGIES',
    tagline: 'Enterprise IT Infrastructure, Security & Solutions',
    addressLine1: 'Office-217, 2nd Floor, Parmar Trade Centre, A Wing,',
    addressLine2: 'Sadhu Vaswani Chowk, Agarkar Nagar, Pune, MH 411001',
    phone: '+91 99224 66579',
    email: 'helpdesk@spittechnologies.co.in',
    website: 'spittechnologies.co.in'
};

const numberToIndianWords = (amount) => {
    const num = Math.round(Number(amount) || 0);
    if (num === 0) return 'Zero Rupees Only';

    const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
        'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
    const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    const convertBelowThousand = (n) => {
        let out = '';
        if (n >= 100) {
            out += `${ones[Math.floor(n / 100)]} Hundred `;
            n %= 100;
        }
        if (n >= 20) {
            out += `${tens[Math.floor(n / 10)]} `;
            n %= 10;
        }
        if (n > 0) {
            out += `${ones[n]} `;
        }
        return out.trim();
    };

    const parts = [];
    let remaining = num;

    const crore = Math.floor(remaining / 10000000);
    if (crore > 0) {
        parts.push(`${convertBelowThousand(crore)} Crore`);
        remaining %= 10000000;
    }

    const lakh = Math.floor(remaining / 100000);
    if (lakh > 0) {
        parts.push(`${convertBelowThousand(lakh)} Lakh`);
        remaining %= 100000;
    }

    const thousand = Math.floor(remaining / 1000);
    if (thousand > 0) {
        parts.push(`${convertBelowThousand(thousand)} Thousand`);
        remaining %= 1000;
    }

    if (remaining > 0) {
        parts.push(convertBelowThousand(remaining));
    }

    return `Rupees ${parts.join(' ')} Only`;
};

const formatINR = (val) =>
    `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatShortDate = (value) => {
    if (!value) return '—';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const computeLineTotal = (item) => {
    const base = (Number(item.qty) || 0) * (Number(item.unitPrice) || 0);
    const disc = (base * (Number(item.discountPercent) || 0)) / 100;
    const taxable = base - disc;
    const tax = (taxable * (item.taxPercent !== undefined ? Number(item.taxPercent) : 18)) / 100;
    return taxable + tax;
};

const DEFAULT_DC_PREVIEW_TERMS = `1. Please verify all delivered items, quantities, and serial numbers upon receipt.
2. Any transit damage or discrepancy must be reported within 24 hours of delivery.
3. Goods delivered are covered under standard OEM manufacturer warranty unless stated otherwise.
4. This is a Delivery Challan for material movement only and not a Tax Invoice.`;

const swapDocPrefix = (rawNo, targetType) => {
    const targetPrefix = targetType === 'Invoice' ? 'INV' : targetType === 'DC' ? 'DC' : 'QT';
    if (!rawNo) return `${targetPrefix}-2026-0001`;
    if (/^(QT|INV|DC)-/i.test(rawNo)) {
        return rawNo.replace(/^(QT|INV|DC)-/i, `${targetPrefix}-`);
    }
    return rawNo;
};

/**
 * Pixel-exact A4 (794px wide) Liquid Glass Quotation, Tax Invoice & Delivery Challan (DC) Template.
 * Uses translucent layered gradients, specular borders, and radial light blooms
 * so the live preview and html2canvas PDF download match 100% identically.
 */
const QuotationInvoiceDocument = forwardRef(({ data, modeOverride = null }, ref) => {
    if (!data) return null;

    const docType = modeOverride || data.docType || 'Quotation';
    const isInvoice = docType === 'Invoice';
    const isDC = docType === 'DC';

    // Automatically swap QT- / INV- / DC- prefix when previewing or exporting across formats
    const displayDocNo = swapDocPrefix(data.quotationNo, docType);

    const items = data.items || [];
    const subtotal = Number(data.subtotal || 0);
    const discountAmount = Number(data.discountAmount || 0);
    const taxAmount = Number(data.taxAmount || 0);
    const grandTotal = Number(data.grandTotal || 0);
    const totalQuantity = items.reduce((sum, it) => sum + (Number(it.qty) || 0), 0);

    const accentColor = isInvoice ? '#059669' : isDC ? '#d97706' : '#2563eb';
    const accentBadgeBg = isInvoice
        ? 'linear-gradient(135deg, rgba(16, 185, 129, 0.24), rgba(6, 182, 212, 0.2))'
        : isDC
            ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.28), rgba(249, 115, 22, 0.22))'
            : 'linear-gradient(135deg, rgba(56, 189, 248, 0.25), rgba(99, 102, 241, 0.25))';
    const accentBadgeBorder = isInvoice
        ? 'rgba(52, 211, 153, 0.55)'
        : isDC
            ? 'rgba(251, 191, 36, 0.60)'
            : 'rgba(125, 211, 252, 0.55)';
    const accentBadgeText = isInvoice ? '#6ee7b7' : isDC ? '#fde68a' : '#7dd3fc';

    const dcRefNo = data.poNumber || (data.docType !== 'DC' && data.quotationNo ? data.quotationNo : '');
    const dcTermsText = isDC
        ? (data.docType === 'DC' ? (data.terms || DEFAULT_DC_PREVIEW_TERMS) : DEFAULT_DC_PREVIEW_TERMS)
        : data.terms;
    const deliveryAddress = isDC ? (data.siteAddress || data.clientAddress) : data.clientAddress;

    const statusPillLabel = isInvoice
        ? (data.paymentStatus || 'Unpaid')
        : isDC
            ? (data.docType === 'DC' ? (data.status || 'Dispatched') : 'Delivery Challan')
            : (data.status || 'Draft');

    const statusPillStyle = isInvoice
        ? (data.paymentStatus === 'Paid'
            ? { bg: 'rgba(16,185,129,0.16)', color: '#047857', border: 'rgba(16,185,129,0.35)' }
            : { bg: 'rgba(245,158,11,0.16)', color: '#b45309', border: 'rgba(245,158,11,0.35)' })
        : isDC
            ? (data.status === 'Delivered'
                ? { bg: 'rgba(16,185,129,0.16)', color: '#047857', border: 'rgba(16,185,129,0.35)' }
                : { bg: 'rgba(245,158,11,0.16)', color: '#b45309', border: 'rgba(245,158,11,0.38)' })
            : { bg: 'rgba(59,130,246,0.14)', color: '#1d4ed8', border: 'rgba(59,130,246,0.32)' };

    return (
        <div
            ref={ref}
            className="liquid-doc-canvas"
            style={{
                width: '794px',
                minHeight: '1090px',
                background: 'linear-gradient(155deg, #eaf1ff 0%, #f7f9fe 48%, #edf2fb 100%)',
                position: 'relative',
                overflow: 'hidden',
                fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
                color: '#0f172a',
                padding: '22px 26px 20px 26px',
                boxSizing: 'border-box',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between'
            }}
        >
            {/* Ambient Liquid Glass Radial Prism Glows (Inspired by SP IT Red / Blue / Gold Logo) */}
            <div
                style={{
                    position: 'absolute',
                    top: '-110px',
                    right: '-90px',
                    width: '380px',
                    height: '380px',
                    borderRadius: '50%',
                    background: isInvoice
                        ? 'radial-gradient(circle, rgba(16,185,129,0.22) 0%, rgba(56,189,248,0.12) 45%, rgba(255,255,255,0) 72%)'
                        : isDC
                            ? 'radial-gradient(circle, rgba(245,158,11,0.22) 0%, rgba(249,115,22,0.12) 45%, rgba(255,255,255,0) 72%)'
                            : 'radial-gradient(circle, rgba(59,130,246,0.22) 0%, rgba(6,182,212,0.12) 45%, rgba(255,255,255,0) 72%)',
                    pointerEvents: 'none',
                    zIndex: 0
                }}
            />
            <div
                style={{
                    position: 'absolute',
                    top: '290px',
                    left: '-130px',
                    width: '360px',
                    height: '360px',
                    borderRadius: '50%',
                    background: 'radial-gradient(circle, rgba(239,68,68,0.10) 0%, rgba(245,158,11,0.08) 45%, rgba(255,255,255,0) 72%)',
                    pointerEvents: 'none',
                    zIndex: 0
                }}
            />
            <div
                style={{
                    position: 'absolute',
                    bottom: '-110px',
                    right: '40px',
                    width: '400px',
                    height: '400px',
                    borderRadius: '50%',
                    background: 'radial-gradient(circle, rgba(245,158,11,0.14) 0%, rgba(99,102,241,0.10) 45%, rgba(255,255,255,0) 72%)',
                    pointerEvents: 'none',
                    zIndex: 0
                }}
            />

            {/* Main Content Wrapper */}
            <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', gap: '13px' }}>
                {/* ══════════════════════════════════════════════════
                    1. LIQUID GLASS HEADER BANNER (WITH SP IT LOGO)
                ══════════════════════════════════════════════════ */}
                <div
                    style={{
                        background: 'linear-gradient(135deg, #0b142c 0%, #14244b 52%, #1d366b 100%)',
                        borderRadius: '18px',
                        padding: '18px 22px',
                        border: '1.5px solid rgba(148, 197, 255, 0.35)',
                        boxShadow: '0 14px 32px rgba(15, 23, 42, 0.18)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '18px',
                        position: 'relative',
                        overflow: 'hidden'
                    }}
                >
                    {/* Left: SP IT Logo + Compact Brand Block */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', position: 'relative', zIndex: 1 }}>
                        <div
                            style={{
                                width: '62px',
                                height: '62px',
                                borderRadius: '14px',
                                background: '#ffffff',
                                border: '1.5px solid rgba(255,255,255,0.9)',
                                boxShadow: '0 8px 18px rgba(0,0,0,0.22)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: '7px',
                                flexShrink: 0
                            }}
                        >
                            <img
                                src="/sp-it-logo.png"
                                alt="SP IT Logo"
                                crossOrigin="anonymous"
                                style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
                            />
                        </div>

                        <div>
                            <div style={{ fontSize: '19px', fontWeight: 900, letterSpacing: '0.03em', color: '#ffffff', lineHeight: 1.2 }}>
                                {COMPANY_INFO.name}
                            </div>
                            <div style={{ fontSize: '10.5px', fontWeight: 600, color: '#cbd5e1', marginTop: '3px', letterSpacing: '0.02em' }}>
                                {COMPANY_INFO.tagline}
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '6px', fontSize: '9.5px', color: '#e2e8f0' }}>
                                <span>{COMPANY_INFO.phone}</span>
                                <span style={{ color: '#64748b' }}>|</span>
                                <span>{COMPANY_INFO.email}</span>
                            </div>
                        </div>
                    </div>

                    {/* Right: Document Type Glass Pill + Metadata */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', textAlign: 'right', position: 'relative', zIndex: 1, flexShrink: 0 }}>
                        <div
                            data-pdf-pill="lg"
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                height: '28px',
                                padding: '0 16px',
                                borderRadius: '999px',
                                background: accentBadgeBg,
                                border: `1px solid ${accentBadgeBorder}`,
                                color: accentBadgeText,
                                fontSize: '11.5px',
                                fontWeight: 900,
                                letterSpacing: '0.14em',
                                textTransform: 'uppercase',
                                lineHeight: 1,
                                marginBottom: '8px'
                            }}
                        >
                            <span data-pdf-pill-text="lg" style={{ display: 'inline-block', lineHeight: 1 }}>
                                {isInvoice ? 'TAX INVOICE' : isDC ? 'DELIVERY CHALLAN' : 'QUOTATION'}
                            </span>
                        </div>
                        <div style={{ fontSize: '13.5px', fontWeight: 800, color: '#ffffff', lineHeight: 1.2, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
                            {displayDocNo}
                        </div>
                        <div style={{ fontSize: '10px', color: '#cbd5e1', marginTop: '4px', lineHeight: 1.35 }}>
                            {isDC ? 'Challan Date: ' : 'Date: '}
                            <strong style={{ color: '#ffffff' }}>{formatShortDate(data.date)}</strong>
                        </div>
                        {isDC ? (
                            data.deliveryDate && (
                                <div style={{ fontSize: '10px', color: '#cbd5e1', marginTop: '2px', lineHeight: 1.35 }}>
                                    Delivery Date:{' '}
                                    <strong style={{ color: '#ffffff' }}>{formatShortDate(data.deliveryDate)}</strong>
                                </div>
                            )
                        ) : (
                            (isInvoice ? (data.dueDate || data.validUntil) : data.validUntil) && (
                                <div style={{ fontSize: '10px', color: '#cbd5e1', marginTop: '2px', lineHeight: 1.35 }}>
                                    {isInvoice ? 'Due Date: ' : 'Valid Until: '}
                                    <strong style={{ color: '#ffffff' }}>
                                        {formatShortDate(isInvoice ? (data.dueDate || data.validUntil) : data.validUntil)}
                                    </strong>
                                </div>
                            )
                        )}
                    </div>
                </div>

                {/* ══════════════════════════════════════════════════
                    2. COMPACT 2-COLUMN LIQUID GLASS ADDRESS & META CARDS
                       (Neat, balanced layout — no oversized sprawling text)
                ══════════════════════════════════════════════════ */}
                <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: '14px' }}>
                    {/* Left Glass Card: Client / Bill To */}
                    <div
                        style={{
                            background: 'linear-gradient(145deg, rgba(255,255,255,0.90) 0%, rgba(248,251,255,0.74) 100%)',
                            border: '1.5px solid rgba(255, 255, 255, 0.96)',
                            borderRadius: '16px',
                            padding: '14px 16px',
                            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.06)',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: '8px'
                        }}
                    >
                        <div>
                            <div style={{ fontSize: '9px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.14em', color: accentColor, marginBottom: '5px' }}>
                                {isInvoice ? 'Billed To / Customer' : isDC ? 'Deliver To / Consignee' : 'Prepared For / Client'}
                            </div>
                            <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a', lineHeight: 1.25 }}>
                                {data.clientName || 'Client Name'}
                            </div>
                            {isDC && data.receiverName && (
                                <div style={{ fontSize: '10px', fontWeight: 700, color: '#334155', marginTop: '3px' }}>
                                    Attn / Receiver: <span style={{ color: '#0f172a' }}>{data.receiverName}</span>
                                </div>
                            )}
                            {deliveryAddress && (
                                <div
                                    style={{
                                        fontSize: '10.5px',
                                        color: '#475569',
                                        lineHeight: 1.5,
                                        marginTop: '5px',
                                        maxWidth: '340px',
                                        wordBreak: 'break-word'
                                    }}
                                >
                                    {deliveryAddress}
                                </div>
                            )}
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', paddingTop: '6px', borderTop: '1px solid rgba(148, 163, 184, 0.22)' }}>
                            {data.clientPhone && (
                                <span
                                    data-pdf-pill="sm"
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        fontSize: '9.5px',
                                        fontWeight: 600,
                                        color: '#334155',
                                        background: 'rgba(226, 232, 240, 0.55)',
                                        border: '1px solid rgba(203, 213, 225, 0.8)',
                                        borderRadius: '8px',
                                        padding: '4px 8px',
                                        lineHeight: 1.1
                                    }}
                                >
                                    <span data-pdf-pill-text="sm">Phone: {data.clientPhone}</span>
                                </span>
                            )}
                            {data.clientEmail && (
                                <span
                                    data-pdf-pill="sm"
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        fontSize: '9.5px',
                                        fontWeight: 600,
                                        color: '#334155',
                                        background: 'rgba(226, 232, 240, 0.55)',
                                        border: '1px solid rgba(203, 213, 225, 0.8)',
                                        borderRadius: '8px',
                                        padding: '4px 8px',
                                        lineHeight: 1.1
                                    }}
                                >
                                    <span data-pdf-pill-text="sm">Email: {data.clientEmail}</span>
                                </span>
                            )}
                            {data.clientGst && (
                                <span
                                    data-pdf-pill="sm"
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        fontSize: '9.5px',
                                        fontWeight: 700,
                                        color: '#1e293b',
                                        background: 'rgba(59, 130, 246, 0.10)',
                                        border: '1px solid rgba(59, 130, 246, 0.28)',
                                        borderRadius: '8px',
                                        padding: '4px 8px',
                                        lineHeight: 1.1,
                                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace'
                                    }}
                                >
                                    <span data-pdf-pill-text="sm">GSTIN: {data.clientGst}</span>
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Right Glass Card: From Office + Document Summary */}
                    <div
                        style={{
                            background: 'linear-gradient(145deg, rgba(255,255,255,0.90) 0%, rgba(248,251,255,0.74) 100%)',
                            border: '1.5px solid rgba(255, 255, 255, 0.96)',
                            borderRadius: '16px',
                            padding: '14px 16px',
                            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.06)',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: '8px'
                        }}
                    >
                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
                                <span style={{ fontSize: '9px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.14em', color: '#475569' }}>
                                    {isDC ? 'Dispatched From' : 'Issued From'}
                                </span>
                                <span
                                    data-pdf-pill="sm"
                                    style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        fontSize: '9px',
                                        fontWeight: 800,
                                        textTransform: 'uppercase',
                                        letterSpacing: '0.08em',
                                        padding: '4px 10px',
                                        lineHeight: 1,
                                        borderRadius: '999px',
                                        background: statusPillStyle.bg,
                                        color: statusPillStyle.color,
                                        border: `1px solid ${statusPillStyle.border}`
                                    }}
                                >
                                    <span data-pdf-pill-text="sm">
                                        {statusPillLabel}
                                    </span>
                                </span>
                            </div>
                            <div style={{ fontSize: '10.5px', color: '#475569', lineHeight: 1.48 }}>
                                <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: '2px' }}>{COMPANY_INFO.name}</div>
                                <div>{COMPANY_INFO.addressLine1}</div>
                                <div>{COMPANY_INFO.addressLine2}</div>
                            </div>
                        </div>

                        <div style={{ paddingTop: '6px', borderTop: '1px solid rgba(148, 163, 184, 0.22)', fontSize: '10px', color: '#475569', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            {isDC ? (
                                <>
                                    <div>
                                        Challan Type: <strong style={{ color: '#0f172a' }}>{data.challanType || 'Supply / Delivery'}</strong>
                                    </div>
                                    {dcRefNo && (
                                        <div>
                                            PO / Ref No: <strong style={{ color: '#0f172a', fontFamily: 'ui-monospace, monospace' }}>{dcRefNo}</strong>
                                        </div>
                                    )}
                                    {data.dispatchedThrough && (
                                        <div>
                                            Dispatched Via: <strong style={{ color: '#0f172a' }}>{data.dispatchedThrough}</strong>
                                        </div>
                                    )}
                                    {data.vehicleNo && (
                                        <div>
                                            Vehicle / Docket: <strong style={{ color: '#0f172a', fontFamily: 'ui-monospace, monospace' }}>{data.vehicleNo}</strong>
                                        </div>
                                    )}
                                    {data.createdBy?.fullName && (
                                        <div>
                                            Prepared By: <strong style={{ color: '#0f172a' }}>{data.createdBy.fullName}</strong>
                                        </div>
                                    )}
                                </>
                            ) : (
                                <>
                                    {data.poNumber && (
                                        <div>
                                            PO Reference: <strong style={{ color: '#0f172a', fontFamily: 'ui-monospace, monospace' }}>{data.poNumber}</strong>
                                        </div>
                                    )}
                                    {data.createdBy?.fullName && (
                                        <div>
                                            Prepared By: <strong style={{ color: '#0f172a' }}>{data.createdBy.fullName}</strong>
                                        </div>
                                    )}
                                    <div>
                                        Currency: <strong style={{ color: '#0f172a' }}>INR (₹)</strong>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* Subject Glass Strip (Only if Subject Exists) */}
                {data.subject && (
                    <div
                        style={{
                            background: isDC
                                ? 'linear-gradient(90deg, rgba(245,158,11,0.12) 0%, rgba(255,255,255,0.84) 40%, rgba(255,255,255,0.88) 100%)'
                                : isInvoice
                                    ? 'linear-gradient(90deg, rgba(16,185,129,0.10) 0%, rgba(255,255,255,0.84) 40%, rgba(255,255,255,0.88) 100%)'
                                    : 'linear-gradient(90deg, rgba(59,130,246,0.10) 0%, rgba(255,255,255,0.84) 40%, rgba(255,255,255,0.88) 100%)',
                            border: '1.5px solid rgba(255, 255, 255, 0.96)',
                            borderLeft: `4px solid ${accentColor}`,
                            borderRadius: '12px',
                            padding: '9px 14px',
                            boxShadow: '0 4px 14px rgba(15, 23, 42, 0.04)',
                            fontSize: '11px',
                            color: '#0f172a',
                            display: 'flex',
                            alignItems: 'baseline',
                            gap: '8px'
                        }}
                    >
                        <span style={{ fontSize: '9.5px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: accentColor, flexShrink: 0 }}>
                            {isDC ? 'Purpose / Subject:' : 'Subject:'}
                        </span>
                        <span style={{ fontWeight: 700, color: '#0f172a' }}>{data.subject}</span>
                    </div>
                )}

                {/* ══════════════════════════════════════════════════
                    3. LIQUID GLASS ITEMS TABLE
                ══════════════════════════════════════════════════ */}
                <div
                    style={{
                        background: 'linear-gradient(155deg, rgba(255,255,255,0.92) 0%, rgba(248,251,255,0.80) 100%)',
                        border: '1.5px solid rgba(255, 255, 255, 0.98)',
                        borderRadius: '16px',
                        overflow: 'hidden',
                        boxShadow: '0 10px 28px rgba(15, 23, 42, 0.07)'
                    }}
                >
                    {isDC ? (
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10.5px' }}>
                            <thead>
                                <tr
                                    style={{
                                        background: 'linear-gradient(90deg, #0f172a 0%, #1e293b 100%)',
                                        color: '#f8fafc',
                                        textTransform: 'uppercase',
                                        fontSize: '9px',
                                        letterSpacing: '0.08em'
                                    }}
                                >
                                    <th style={{ padding: '10px 10px', textAlign: 'center', width: '36px', fontWeight: 800 }}>#</th>
                                    <th style={{ padding: '10px 10px', textAlign: 'left', fontWeight: 800 }}>Item / Material Description</th>
                                    <th style={{ padding: '10px 8px', textAlign: 'left', width: '114px', fontWeight: 800 }}>Model No</th>
                                    <th style={{ padding: '10px 8px', textAlign: 'left', width: '140px', fontWeight: 800 }}>Serial No / Remarks</th>
                                    <th style={{ padding: '10px 6px', textAlign: 'center', width: '62px', fontWeight: 800 }}>Unit</th>
                                    <th style={{ padding: '10px 12px', textAlign: 'center', width: '68px', fontWeight: 800 }}>Qty</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((item, idx) => (
                                    <tr
                                        key={idx}
                                        style={{
                                            background: idx % 2 === 1 ? 'rgba(254, 243, 199, 0.28)' : 'rgba(255, 255, 255, 0.48)',
                                            borderBottom: '1px solid rgba(203, 213, 225, 0.45)'
                                        }}
                                    >
                                        <td style={{ padding: '10px 10px', textAlign: 'center', color: '#64748b', fontWeight: 700, verticalAlign: 'top' }}>
                                            {idx + 1}
                                        </td>
                                        <td style={{ padding: '10px 10px', verticalAlign: 'top' }}>
                                            <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '11px', lineHeight: 1.3 }}>
                                                {item.name}
                                            </div>
                                            {(item.brand || item.category) && (
                                                <div style={{ fontSize: '9px', fontWeight: 700, color: accentColor, marginTop: '2px' }}>
                                                    {[item.brand, item.category].filter(Boolean).join(' • ')}
                                                </div>
                                            )}
                                            {item.description && (
                                                <div style={{ fontSize: '9.5px', color: '#475569', marginTop: '2px', lineHeight: 1.4 }}>
                                                    {item.description}
                                                </div>
                                            )}
                                        </td>
                                        <td
                                            style={{
                                                padding: '10px 8px',
                                                color: '#334155',
                                                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                                fontSize: '9.5px',
                                                fontWeight: 600,
                                                verticalAlign: 'top'
                                            }}
                                        >
                                            {item.modelNo || '—'}
                                        </td>
                                        <td
                                            style={{
                                                padding: '10px 8px',
                                                color: '#334155',
                                                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                                fontSize: '9.5px',
                                                fontWeight: 600,
                                                verticalAlign: 'top'
                                            }}
                                        >
                                            {item.serialNo || '—'}
                                        </td>
                                        <td style={{ padding: '10px 6px', textAlign: 'center', color: '#475569', fontWeight: 600, verticalAlign: 'top' }}>
                                            {item.unit || 'Unit'}
                                        </td>
                                        <td
                                            style={{
                                                padding: '10px 12px',
                                                textAlign: 'center',
                                                color: '#0f172a',
                                                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                                fontSize: '11.5px',
                                                fontWeight: 800,
                                                verticalAlign: 'top'
                                            }}
                                        >
                                            {item.qty}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10.5px' }}>
                            <thead>
                                <tr
                                    style={{
                                        background: 'linear-gradient(90deg, #0f172a 0%, #1e293b 100%)',
                                        color: '#f8fafc',
                                        textTransform: 'uppercase',
                                        fontSize: '9px',
                                        letterSpacing: '0.08em'
                                    }}
                                >
                                    <th style={{ padding: '10px 10px', textAlign: 'center', width: '32px', fontWeight: 800 }}>#</th>
                                    <th style={{ padding: '10px 10px', textAlign: 'left', fontWeight: 800 }}>Product / Service</th>
                                    <th style={{ padding: '10px 8px', textAlign: 'left', width: '96px', fontWeight: 800 }}>Model No</th>
                                    <th style={{ padding: '10px 6px', textAlign: 'center', width: '54px', fontWeight: 800 }}>Qty</th>
                                    <th style={{ padding: '10px 8px', textAlign: 'right', width: '88px', fontWeight: 800 }}>Rate (₹)</th>
                                    <th style={{ padding: '10px 6px', textAlign: 'center', width: '48px', fontWeight: 800 }}>Disc</th>
                                    <th style={{ padding: '10px 6px', textAlign: 'center', width: '48px', fontWeight: 800 }}>GST</th>
                                    <th style={{ padding: '10px 12px', textAlign: 'right', width: '102px', fontWeight: 800 }}>Amount (₹)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((item, idx) => {
                                    const lineTotal = item.total !== undefined ? Number(item.total) : computeLineTotal(item);
                                    return (
                                        <tr
                                            key={idx}
                                            style={{
                                                background: idx % 2 === 1 ? 'rgba(241, 245, 255, 0.55)' : 'rgba(255, 255, 255, 0.45)',
                                                borderBottom: '1px solid rgba(203, 213, 225, 0.45)'
                                            }}
                                        >
                                            <td style={{ padding: '10px 10px', textAlign: 'center', color: '#64748b', fontWeight: 700, verticalAlign: 'top' }}>
                                                {idx + 1}
                                            </td>
                                            <td style={{ padding: '10px 10px', verticalAlign: 'top' }}>
                                                <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '11px', lineHeight: 1.3 }}>
                                                    {item.name}
                                                </div>
                                                {(item.brand || item.category) && (
                                                    <div style={{ fontSize: '9px', fontWeight: 700, color: accentColor, marginTop: '2px' }}>
                                                        {[item.brand, item.category].filter(Boolean).join(' • ')}
                                                    </div>
                                                )}
                                                {item.description && (
                                                    <div style={{ fontSize: '9.5px', color: '#475569', marginTop: '2px', lineHeight: 1.4 }}>
                                                        {item.description}
                                                    </div>
                                                )}
                                            </td>
                                            <td
                                                style={{
                                                    padding: '10px 8px',
                                                    color: '#334155',
                                                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                                    fontSize: '9.5px',
                                                    fontWeight: 600,
                                                    verticalAlign: 'top'
                                                }}
                                            >
                                                {item.modelNo || '—'}
                                            </td>
                                            <td style={{ padding: '10px 6px', textAlign: 'center', color: '#0f172a', fontWeight: 700, verticalAlign: 'top' }}>
                                                {item.qty}
                                                {item.unit && item.unit !== 'Unit' ? ` ${item.unit}` : ''}
                                            </td>
                                            <td
                                                style={{
                                                    padding: '10px 8px',
                                                    textAlign: 'right',
                                                    color: '#1e293b',
                                                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                                    fontWeight: 600,
                                                    verticalAlign: 'top'
                                                }}
                                            >
                                                {Number(item.unitPrice || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                            </td>
                                            <td style={{ padding: '10px 6px', textAlign: 'center', color: '#475569', verticalAlign: 'top' }}>
                                                {item.discountPercent || 0}%
                                            </td>
                                            <td style={{ padding: '10px 6px', textAlign: 'center', color: '#475569', verticalAlign: 'top' }}>
                                                {item.taxPercent ?? 18}%
                                            </td>
                                            <td
                                                style={{
                                                    padding: '10px 12px',
                                                    textAlign: 'right',
                                                    color: '#0f172a',
                                                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                                    fontWeight: 800,
                                                    verticalAlign: 'top'
                                                }}
                                            >
                                                {lineTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>

                {/* ══════════════════════════════════════════════════
                    4. TERMS / NOTES + LIQUID GLASS TOTALS OR DISPATCH SUMMARY CARD
                ══════════════════════════════════════════════════ */}
                <div data-pdf-keep-together="true" style={{ display: 'grid', gridTemplateColumns: '1.22fr 1fr', gap: '14px', alignItems: 'start' }}>
                    {/* Left: Declaration / Amount in Words + Terms & Conditions */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        <div
                            style={{
                                background: 'linear-gradient(145deg, rgba(255,255,255,0.88) 0%, rgba(248,251,255,0.74) 100%)',
                                border: '1.5px solid rgba(255, 255, 255, 0.96)',
                                borderRadius: '14px',
                                padding: '10px 14px',
                                boxShadow: '0 6px 18px rgba(15, 23, 42, 0.05)'
                            }}
                        >
                            <div style={{ fontSize: '8.5px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.12em', color: isDC ? accentColor : '#64748b' }}>
                                {isDC ? 'Consignee Declaration' : 'Amount In Words'}
                            </div>
                            <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#0f172a', marginTop: '3px', lineHeight: 1.45 }}>
                                {isDC
                                    ? 'Received the above-mentioned material(s) in good order and working condition as per specifications.'
                                    : numberToIndianWords(grandTotal)}
                            </div>
                        </div>

                        {dcTermsText && (
                            <div
                                style={{
                                    background: 'linear-gradient(145deg, rgba(255,255,255,0.86) 0%, rgba(248,251,255,0.72) 100%)',
                                    border: '1.5px solid rgba(255, 255, 255, 0.96)',
                                    borderRadius: '14px',
                                    padding: '12px 14px',
                                    boxShadow: '0 6px 18px rgba(15, 23, 42, 0.05)'
                                }}
                            >
                                <div style={{ fontSize: '9px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.12em', color: accentColor, marginBottom: '5px' }}>
                                    {isInvoice ? 'Payment & Invoice Terms' : isDC ? 'Delivery Terms & Instructions' : 'Terms & Conditions'}
                                </div>
                                <div style={{ fontSize: '9.5px', color: '#334155', lineHeight: 1.55, whiteSpace: 'pre-line' }}>
                                    {dcTermsText}
                                </div>
                            </div>
                        )}

                        {data.notes && (
                            <div
                                style={{
                                    background: 'rgba(255, 255, 255, 0.78)',
                                    border: '1px solid rgba(203, 213, 225, 0.7)',
                                    borderRadius: '12px',
                                    padding: '9px 12px',
                                    fontSize: '9.5px',
                                    color: '#475569'
                                }}
                            >
                                <strong style={{ color: '#0f172a' }}>Notes: </strong>
                                {data.notes}
                            </div>
                        )}
                    </div>

                    {/* Right: Luminous Liquid Glass Totals / Dispatch Summary Card */}
                    <div
                        style={{
                            background: 'linear-gradient(155deg, rgba(255,255,255,0.92) 0%, rgba(241,247,255,0.80) 100%)',
                            border: '1.5px solid rgba(255, 255, 255, 0.98)',
                            borderRadius: '16px',
                            padding: '15px 16px',
                            boxShadow: '0 12px 30px rgba(15, 23, 42, 0.08)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px'
                        }}
                    >
                        {isDC ? (
                            <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#475569' }}>
                                    <span>Total Line Items</span>
                                    <span style={{ fontFamily: 'ui-monospace, monospace', fontWeight: 700, color: '#0f172a' }}>
                                        {items.length}
                                    </span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#475569' }}>
                                    <span>Challan Type</span>
                                    <span style={{ fontWeight: 700, color: '#b45309' }}>
                                        {data.challanType || 'Supply / Delivery'}
                                    </span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#475569' }}>
                                    <span>Transport / Mode</span>
                                    <span style={{ fontWeight: 700, color: '#0f172a' }}>
                                        {data.dispatchedThrough || 'Standard Delivery'}
                                    </span>
                                </div>
                                {data.vehicleNo && (
                                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#475569' }}>
                                        <span>Vehicle / Docket</span>
                                        <span style={{ fontFamily: 'ui-monospace, monospace', fontWeight: 700, color: '#0f172a' }}>
                                            {data.vehicleNo}
                                        </span>
                                    </div>
                                )}

                                <div style={{ height: '1px', background: 'rgba(148, 163, 184, 0.35)', margin: '4px 0' }} />

                                {/* Total Dispatched Quantity Glass Pill */}
                                <div
                                    style={{
                                        background: 'linear-gradient(135deg, #78350f 0%, #b45309 100%)',
                                        borderRadius: '12px',
                                        padding: '12px 15px',
                                        border: '1px solid rgba(251, 191, 36, 0.45)',
                                        boxShadow: '0 8px 20px rgba(15, 23, 42, 0.16)',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center'
                                    }}
                                >
                                    <div>
                                        <div style={{ fontSize: '9px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.12em', color: '#fde68a' }}>
                                            Total Quantity
                                        </div>
                                        <div style={{ fontSize: '9px', color: '#fef3c7' }}>Verified for Dispatch</div>
                                    </div>
                                    <div style={{ fontSize: '17px', fontWeight: 900, color: '#ffffff', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
                                        {totalQuantity} {totalQuantity === 1 ? 'Unit' : 'Units'}
                                    </div>
                                </div>
                            </>
                        ) : (
                            <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#475569' }}>
                                    <span>Subtotal</span>
                                    <span style={{ fontFamily: 'ui-monospace, monospace', fontWeight: 700, color: '#0f172a' }}>
                                        {formatINR(subtotal)}
                                    </span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#475569' }}>
                                    <span>Discount</span>
                                    <span style={{ fontFamily: 'ui-monospace, monospace', fontWeight: 700, color: '#d97706' }}>
                                        - {formatINR(discountAmount)}
                                    </span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#475569' }}>
                                    <span>GST / Tax</span>
                                    <span style={{ fontFamily: 'ui-monospace, monospace', fontWeight: 700, color: '#0284c7' }}>
                                        + {formatINR(taxAmount)}
                                    </span>
                                </div>

                                <div style={{ height: '1px', background: 'rgba(148, 163, 184, 0.35)', margin: '4px 0' }} />

                                {/* Grand Total Glass Pill */}
                                <div
                                    style={{
                                        background: isInvoice
                                            ? 'linear-gradient(135deg, #064e3b 0%, #047857 100%)'
                                            : 'linear-gradient(135deg, #0b142c 0%, #1d3a78 100%)',
                                        borderRadius: '12px',
                                        padding: '12px 15px',
                                        border: '1px solid rgba(148, 197, 255, 0.35)',
                                        boxShadow: '0 8px 20px rgba(15, 23, 42, 0.16)',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center'
                                    }}
                                >
                                    <div>
                                        <div style={{ fontSize: '9px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.12em', color: '#cbd5e1' }}>
                                            {isInvoice ? 'Total Payable' : 'Grand Total'}
                                        </div>
                                        <div style={{ fontSize: '9px', color: '#94a3b8' }}>Inclusive of Taxes</div>
                                    </div>
                                    <div style={{ fontSize: '17px', fontWeight: 900, color: '#ffffff', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}>
                                        {formatINR(grandTotal)}
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* ══════════════════════════════════════════════════
                5. AUTHORIZED SIGNATORY & FOOTER STRIP
            ══════════════════════════════════════════════════ */}
            {isDC ? (
                <div
                    data-pdf-keep-together="true"
                    style={{
                        position: 'relative',
                        zIndex: 1,
                        marginTop: '14px',
                        paddingTop: '10px',
                        borderTop: '1.5px solid rgba(148, 163, 184, 0.30)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px'
                    }}
                >
                    {/* Dual Signatory Row: Customer Receiver Box + SP IT Official Stamp & Signature */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: '20px' }}>
                        <div style={{ minWidth: '235px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                            <div style={{ fontSize: '10px', fontWeight: 800, color: '#0f172a', marginBottom: '6px' }}>
                                Received By (Customer / Site)
                            </div>
                            <div
                                style={{
                                    width: '235px',
                                    height: '58px',
                                    borderRadius: '10px',
                                    background: 'rgba(255, 255, 255, 0.65)',
                                    border: '1px dashed rgba(100, 116, 139, 0.45)',
                                    display: 'flex',
                                    alignItems: 'flex-end',
                                    justifyContent: 'space-between',
                                    padding: '5px 8px',
                                    fontSize: '8.5px',
                                    color: '#94a3b8',
                                    boxSizing: 'border-box',
                                    marginBottom: '6px'
                                }}
                            >
                                <span>Name &amp; Stamp</span>
                                <span>Date: ____/____/20____</span>
                            </div>
                            <div style={{ width: '100%', borderTop: '1px solid #64748b', paddingTop: '4px', fontSize: '9.5px', fontWeight: 700, color: '#475569', textAlign: 'center' }}>
                                Receiver&apos;s Signature &amp; Seal
                            </div>
                        </div>

                        <div style={{ textAlign: 'center', minWidth: '195px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                            <div style={{ fontSize: '10px', fontWeight: 800, color: '#0f172a', marginBottom: '2px' }}>
                                For {COMPANY_INFO.name}
                            </div>
                            <img
                                src="/sp-it-signature.png"
                                alt="SP IT Authorized Signature & Stamp"
                                crossOrigin="anonymous"
                                style={{
                                    height: '72px',
                                    width: 'auto',
                                    maxWidth: '175px',
                                    objectFit: 'contain',
                                    display: 'block',
                                    margin: '0 0 -2px 0'
                                }}
                            />
                            <div style={{ width: '100%', borderTop: '1px solid #64748b', paddingTop: '4px', fontSize: '9.5px', fontWeight: 700, color: '#475569' }}>
                                Authorized Signatory
                            </div>
                        </div>
                    </div>

                    {/* Compact SP IT Logo Brand Footer Strip */}
                    <div
                        style={{
                            paddingTop: '8px',
                            borderTop: '1px solid rgba(148, 163, 184, 0.22)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '12px'
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <img
                                src="/sp-it-logo.png"
                                alt="SP IT"
                                crossOrigin="anonymous"
                                style={{ width: '22px', height: '22px', objectFit: 'contain', opacity: 0.92 }}
                            />
                            <div style={{ fontSize: '9px', color: '#475569', lineHeight: 1.35 }}>
                                <strong style={{ color: '#0f172a' }}>Thank you for your business!</strong> • Officially authorized delivery challan • {COMPANY_INFO.website}
                            </div>
                        </div>
                        <div style={{ fontSize: '8.5px', fontWeight: 700, color: '#b45309', textTransform: 'uppercase', letterSpacing: '0.06em', flexShrink: 0 }}>
                            Material Delivery Challan • Not a Tax Invoice
                        </div>
                    </div>
                </div>
            ) : (
                <div
                    data-pdf-keep-together="true"
                    style={{
                        position: 'relative',
                        zIndex: 1,
                        marginTop: '14px',
                        paddingTop: '10px',
                        borderTop: '1.5px solid rgba(148, 163, 184, 0.30)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-end',
                        gap: '16px'
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <img
                            src="/sp-it-logo.png"
                            alt="SP IT"
                            crossOrigin="anonymous"
                            style={{ width: '26px', height: '26px', objectFit: 'contain', opacity: 0.9 }}
                        />
                        <div style={{ fontSize: '9.5px', color: '#475569', lineHeight: 1.4 }}>
                            <div style={{ fontWeight: 800, color: '#0f172a' }}>Thank you for your business!</div>
                            <div>Officially authorized {isInvoice ? 'tax invoice' : 'quotation'} • {COMPANY_INFO.website}</div>
                        </div>
                    </div>

                    <div style={{ textAlign: 'center', minWidth: '195px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                        <div style={{ fontSize: '10px', fontWeight: 800, color: '#0f172a', marginBottom: '2px' }}>
                            For {COMPANY_INFO.name}
                        </div>
                        <img
                            src="/sp-it-signature.png"
                            alt="SP IT Authorized Signature & Stamp"
                            crossOrigin="anonymous"
                            style={{
                                height: '72px',
                                width: 'auto',
                                maxWidth: '175px',
                                objectFit: 'contain',
                                display: 'block',
                                margin: '0 0 -2px 0'
                            }}
                        />
                        <div style={{ width: '100%', borderTop: '1px solid #64748b', paddingTop: '4px', fontSize: '9.5px', fontWeight: 700, color: '#475569' }}>
                            Authorized Signatory
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
});

QuotationInvoiceDocument.displayName = 'QuotationInvoiceDocument';

export default QuotationInvoiceDocument;
