import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

export async function generateCertificatePdf(data: {
  certificateNumber: string;
  studentName: string;
  participantId: string;
  department: string;
  collegeName: string;
  title: string;
  certificateType: string;
  awardPosition?: string | null;
  issuedAt: string;
}): Promise<Buffer> {
  const qrDataUrl = await QRCode.toDataURL(
    `FESTORA2027|CERT|${data.certificateNumber}|${data.participantId}`,
    { width: 120, margin: 1 }
  );
  const qrBuffer = Buffer.from(qrDataUrl.split(',')[1], 'base64');

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const w = doc.page.width;
    const h = doc.page.height;

    // Dark cosmic luxury backdrop
    doc.rect(0, 0, w, h).fill('#070B1A');
    doc.lineWidth(3).strokeColor('#7C3AED').rect(24, 24, w - 48, h - 48).stroke();
    doc.lineWidth(1).strokeColor('#2563EB').rect(34, 34, w - 68, h - 68).stroke();

    doc
      .fillColor('#C084FC')
      .font('Helvetica-Bold')
      .fontSize(13)
      .text('GOVERNMENT POLYTECHNIC BANSDEEH, BALLIA (UTTAR PRADESH)', 0, 62, {
        align: 'center'
      });

    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(34)
      .text('FESTORA 2027', 0, 88, { align: 'center' });

    doc
      .fillColor('#93C5FD')
      .font('Helvetica')
      .fontSize(12)
      .text(
        'Cultural Fest cum Technical Fest • 13 & 14 February 2027 • Two Days. One Campus. Countless Memories.',
        0,
        132,
        { align: 'center' }
      );

    doc
      .fillColor('#F472B6')
      .font('Helvetica-Bold')
      .fontSize(20)
      .text(`CERTIFICATE OF ${data.certificateType.toUpperCase()}`, 0, 178, {
        align: 'center'
      });

    doc
      .fillColor('#CBD5E1')
      .font('Helvetica')
      .fontSize(14)
      .text('This is proudly presented to', 0, 222, { align: 'center' });

    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(30)
      .text(data.studentName, 0, 250, { align: 'center' });

    doc
      .fillColor('#A5B4FC')
      .font('Helvetica')
      .fontSize(13)
      .text(
        `Participant ID: ${data.participantId}   •   Department: ${data.department}`,
        0,
        292,
        { align: 'center' }
      );

    doc
      .fillColor('#E2E8F0')
      .font('Helvetica')
      .fontSize(14)
      .text(
        `of ${data.collegeName} for ${data.awardPosition ? `${data.awardPosition} in ` : 'active participation in '}`,
        0,
        326,
        { align: 'center' }
      );

    doc
      .fillColor('#38BDF8')
      .font('Helvetica-Bold')
      .fontSize(20)
      .text(data.title, 0, 354, { align: 'center' });

    // Footer signatures & QR
    doc.image(qrBuffer, 64, h - 155, { width: 88, height: 88 });
    doc
      .fillColor('#94A3B8')
      .font('Helvetica')
      .fontSize(9)
      .text(`Cert No: ${data.certificateNumber}`, 64, h - 60);

    doc
      .moveTo(w - 290, h - 88)
      .lineTo(w - 80, h - 88)
      .strokeColor('#64748B')
      .stroke();
    doc
      .fillColor('#E2E8F0')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('Organizing Committee & Principal', w - 290, h - 78, {
        width: 210,
        align: 'center'
      });
    doc
      .fillColor('#94A3B8')
      .font('Helvetica')
      .fontSize(9)
      .text(`Issued: ${data.issuedAt}`, 0, h - 60, { align: 'center' });

    doc.end();
  });
}

export async function generateReceiptPdf(data: {
  participantId: string;
  studentName: string;
  email: string;
  department: string;
  passTier: string;
  receiptReference: string;
  paymentMode: string;
  verificationStatus: string;
  amountInr: number;
  foodTokens: number;
  activatedAt: string;
  qrPayload: string;
}): Promise<Buffer> {
  const qrDataUrl = await QRCode.toDataURL(data.qrPayload, { width: 150, margin: 1 });
  const qrBuffer = Buffer.from(qrDataUrl.split(',')[1], 'base64');

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.rect(0, 0, doc.page.width, 120).fill('#0B1026');
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(24)
      .text('FESTORA 2027 — OFFICIAL PASS RECEIPT', 48, 36);
    doc
      .fillColor('#C084FC')
      .font('Helvetica')
      .fontSize(11)
      .text('Government Polytechnic Bansdeeh, Ballia • 13 & 14 February 2027', 48, 70);

    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(14).text('Participant Details', 48, 148);
    doc.font('Helvetica').fontSize(11).fillColor('#334155');
    const lines = [
      `Participant ID: ${data.participantId}`,
      `Full Name: ${data.studentName}`,
      `Email: ${data.email}`,
      `Department: ${data.department}`,
      `Pass Tier: ${data.passTier.toUpperCase()}`,
      `Prepaid Food Token Entitlement: ${data.foodTokens} tokens`,
      `Activated On: ${data.activatedAt}`
    ];
    let y = 176;
    for (const line of lines) {
      doc.text(line, 48, y);
      y += 22;
    }

    doc.image(qrBuffer, 395, 148, { width: 145, height: 145 });
    doc.fontSize(9).fillColor('#64748B').text('Official Gate QR Pass', 415, 298);

    y += 20;
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(14).text('Prepaid Payment Verification', 48, y);
    y += 26;
    doc.font('Helvetica').fontSize(11).fillColor('#334155');
    doc.text(`Receipt Reference: ${data.receiptReference}`, 48, y);
    y += 20;
    doc.text(`Collection Mode: ${data.paymentMode}`, 48, y);
    y += 20;
    doc.text(`Verification Status: ${data.verificationStatus.toUpperCase()}`, 48, y);
    y += 20;
    doc.text(`Recorded Prepaid Amount: INR ${data.amountInr.toFixed(2)}`, 48, y);

    doc
      .fontSize(9)
      .fillColor('#64748B')
      .text(
        'Note: All payments are collected via approved offline / college processes. No online repayment is required at activation.',
        48,
        740,
        { width: 500 }
      );

    doc.end();
  });
}

export async function generateSummaryReportPdf(
  title: string,
  subtitle: string,
  columns: string[],
  rows: Array<Array<string | number>>
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.font('Helvetica-Bold').fontSize(18).fillColor('#0F172A').text(title);
    doc.font('Helvetica').fontSize(10).fillColor('#475569').text(subtitle);
    doc.moveDown(1);

    const colWidth = (doc.page.width - 72) / Math.max(columns.length, 1);
    let y = doc.y;

    doc.rect(36, y, doc.page.width - 72, 22).fill('#1E1B4B');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(9);
    columns.forEach((col, i) => {
      doc.text(String(col), 40 + i * colWidth, y + 6, { width: colWidth - 8, ellipsis: true });
    });
    y += 24;

    doc.font('Helvetica').fontSize(8.5).fillColor('#1E293B');
    for (const row of rows.slice(0, 120)) {
      if (y > doc.page.height - 48) {
        doc.addPage();
        y = 36;
      }
      row.forEach((cell, i) => {
        doc.text(String(cell ?? ''), 40 + i * colWidth, y + 4, {
          width: colWidth - 8,
          ellipsis: true
        });
      });
      y += 18;
      doc.moveTo(36, y).lineTo(doc.page.width - 36, y).strokeColor('#E2E8F0').stroke();
    }

    doc.end();
  });
}
