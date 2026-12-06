#!/usr/bin/env python3
"""Make the demo's sample documents: small PDFs with a text layer, written here from nothing (no file fetched from
anywhere), each a made-up letter of a made-up allotment society. The text layer lets the document manager read them
without OCR (its default skips pages that already have text), so the demo stays light.

    python3 demo/make-documents.py <folder>              (the documents the build consumes)
    python3 demo/make-documents.py --uploads <folder>    (the files the features upload: tests/files/)
"""
import os
import sys
import zlib

DOCUMENTS = [
    ('invoice-seeds-2026-03.pdf', 'Invoice 2026-031', ['Green Valley Seeds', 'Invoice 2026-031', 'Tomato seeds, 12 packets: 18.00', 'Total due: 18.00', 'Payable within 30 days.']),
    ('invoice-tools-2026-04.pdf', 'Invoice 2026-047', ['Hillside Tools', 'Invoice 2026-047', 'Two spades and a rake: 64.50', 'Total due: 64.50']),
    ('letter-water-rates.pdf', 'Water rates for the season', ['Riverside Water Board', 'Water rates for the season', 'The allotment pays a flat rate of 120.00 for the season.']),
    ('minutes-spring-meeting.pdf', 'Minutes of the spring meeting', ['Allotment Society', 'Minutes of the spring meeting', 'The members agreed to plant a shared herb bed.', 'Next meeting: first Saturday of May.']),
    ('receipt-compost.pdf', 'Receipt for compost', ['Green Valley Seeds', 'Receipt for compost', 'Ten bags of compost: 35.00', 'Paid in cash.']),
    ('notice-shed-repairs.pdf', 'Notice of shed repairs', ['Allotment Society', 'Notice of shed repairs', 'The tool shed will be closed on Saturday for repairs.']),
]

# Files a feature uploads (never put in the consume folder by the build): python3 demo/make-documents.py --uploads <folder>
UPLOADS = [
    ('receipt-netting.pdf', 'Receipt for netting', ['Hillside Tools', 'Receipt for netting', 'Bird netting, 20 metres: 22.00', 'Paid by card.']),
]


def pdf(lines):
    """A one-page PDF (A4) with the lines in Helvetica, as plain PDF objects."""
    text = ['BT', '/F1 14 Tf', '72 770 Td', '18 TL']
    for i, line in enumerate(lines):
        safe = line.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)')
        text.append(f'({safe}) Tj' if i == 0 else f'T* ({safe}) Tj')
    text.append('ET')
    stream = zlib.compress('\n'.join(text).encode('latin-1'))
    objects = [
        b'<< /Type /Catalog /Pages 2 0 R >>',
        b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
        b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
        b'<< /Length %d /Filter /FlateDecode >>\nstream\n' % len(stream) + stream + b'\nendstream',
    ]
    out = bytearray(b'%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')
    offsets = []
    for n, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += b'%d 0 obj\n' % n + body + b'\nendobj\n'
    xref = len(out)
    out += b'xref\n0 %d\n0000000000 65535 f \n' % (len(objects) + 1)
    for off in offsets:
        out += b'%010d 00000 n \n' % off
    out += b'trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n' % (len(objects) + 1, xref)
    return bytes(out)


def main():
    args = sys.argv[1:]
    which = DOCUMENTS
    if args and args[0] == '--uploads':
        which = UPLOADS
        args = args[1:]
    folder = args[0] if args else 'demo-documents'
    os.makedirs(folder, exist_ok=True)
    for name, _title, lines in which:
        with open(os.path.join(folder, name), 'wb') as fh:
            fh.write(pdf(lines))
    print(f'{len(which)} documents in {folder}')


if __name__ == '__main__':
    main()
