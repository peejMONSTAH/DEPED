"""Build the role-based manual from its editable Markdown source."""
from pathlib import Path
import re
import html
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

root = Path(__file__).resolve().parents[1]
source = root / 'docs' / 'Digital-201-User-Manual.md'
output = root / 'docs' / 'Digital-201-User-Manual.docx'
pages = source.read_text(encoding='utf-8').split('---PAGE---')
doc = Document()
section = doc.sections[0]
section.page_width, section.page_height = Inches(8.5), Inches(11)
section.top_margin = section.bottom_margin = Inches(.65)
section.left_margin = section.right_margin = Inches(.75)
section.footer_distance = Inches(.25)
for style in ['Normal', 'Title', 'Subtitle', 'Heading 1', 'Heading 2', 'List Bullet', 'List Number']:
    s = doc.styles[style]
    s.font.name = 'Calibri'
    s.font.color.rgb = RGBColor(0, 0, 0)
    s.paragraph_format.space_after = Pt(7)
doc.styles['Normal'].font.size = Pt(11)
doc.styles['Normal'].paragraph_format.line_spacing = 1.08
for style, size in [('Title', 30), ('Heading 1', 23), ('Heading 2', 14)]:
    doc.styles[style].font.size = Pt(size)
    doc.styles[style].font.bold = True
    doc.styles[style].paragraph_format.space_before = Pt(12 if style == 'Heading 2' else 0)
    doc.styles[style].paragraph_format.keep_with_next = True
doc.core_properties.title = 'Digital 201 User Manual'
doc.core_properties.subject = 'Personnel records and HR workflow user instructions'
doc.core_properties.author = 'Digital 201'
footer = section.footer.paragraphs[0]
footer.alignment = 2
run = footer.add_run('Digital 201 User Manual  |  ')
run.font.size = Pt(9)
field = OxmlElement('w:fldSimple'); field.set(qn('w:instr'), 'PAGE')
footer._p.append(field)

def inline(paragraph, text):
    for i, part in enumerate(re.split(r'\*\*(.*?)\*\*', text)):
        run = paragraph.add_run(part)
        run.bold = bool(i % 2)

def table(rows):
    t = doc.add_table(rows=0, cols=len(rows[0]))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    widths = [1.8, 5.2] if len(rows) < 12 else [6.15, .85]
    props = t._tbl.tblPr
    borders = OxmlElement('w:tblBorders')
    for side in ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']:
        edge = OxmlElement('w:' + side)
        for k, v in [('val', 'single'), ('sz', '4'), ('color', 'D9D9D9')]: edge.set(qn('w:' + k), v)
        borders.append(edge)
    props.append(borders)
    for i, row in enumerate(rows):
        cells = t.add_row().cells
        trpr = cells[0]._tc.getparent().get_or_add_trPr()
        dont = OxmlElement('w:cantSplit'); trpr.append(dont)
        if i == 0:
            repeat = OxmlElement('w:tblHeader'); trpr.append(repeat)
        for j, value in enumerate(row):
            cells[j].width = Inches(widths[j])
            cells[j].vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            tcpr = cells[j]._tc.get_or_add_tcPr()
            margins = OxmlElement('w:tcMar')
            for side in ['top', 'left', 'bottom', 'right']:
                margin = OxmlElement('w:' + side); margin.set(qn('w:w'), '85'); margin.set(qn('w:type'), 'dxa'); margins.append(margin)
            tcpr.append(margins)
            shade = OxmlElement('w:shd'); shade.set(qn('w:fill'), 'E8ECEF' if i == 0 else ('F7F8F9' if i % 2 == 0 else 'FFFFFF')); tcpr.append(shade)
            p = cells[j].paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1
            inline(p, value)
            for run in p.runs: run.font.size = Pt(10.5); run.bold = i == 0 or run.bold
    doc.add_paragraph().paragraph_format.space_after = Pt(1)

html_pages = []
def hinline(text):
    return re.sub(r'\*\*(.*?)\*\*', r'<strong>\1</strong>', html.escape(text))
for page_index, page in enumerate(pages):
    if page_index: doc.add_page_break()
    lines = page.strip().splitlines(); i = 0; blocks = []
    while i < len(lines):
        line = lines[i].strip()
        if not line: i += 1; continue
        if line.startswith('|'):
            rows = []
            while i < len(lines) and lines[i].strip().startswith('|'):
                row = [v.strip() for v in lines[i].strip().strip('|').split('|')]
                if not all(re.fullmatch(r'[:\- ]+', v) for v in row): rows.append(row)
                i += 1
            table(rows)
            blocks.append('<table>' + ''.join('<tr>' + ''.join(f'<{"th" if n == 0 else "td"}>{hinline(v)}</{"th" if n == 0 else "td"}>' for v in row) + '</tr>' for n, row in enumerate(rows)) + '</table>')
            continue
        if line.startswith('# '):
            p = doc.add_paragraph(style='Title' if page_index == 0 else 'Heading 1'); inline(p, line[2:])
            blocks.append(f'<h1>{hinline(line[2:])}</h1>')
        elif line.startswith('## '):
            p = doc.add_paragraph(style='Heading 2'); inline(p, line[3:])
            blocks.append(f'<h2>{hinline(line[3:])}</h2>')
        elif line.startswith('- ') or re.match(r'^\d+\. ', line):
            numbered = not line.startswith('- ')
            # Explicit numbers restart each procedure and do not drift across chapters.
            p = doc.add_paragraph()
            p.paragraph_format.left_indent = Inches(.16)
            p.paragraph_format.first_line_indent = Inches(-.16)
            inline(p, line if numbered else '• ' + line[2:])
            blocks.append(f'<p class="step">{hinline(line if numbered else "• " + line[2:])}</p>')
        else:
            p = doc.add_paragraph(); inline(p, line)
            blocks.append(f'<p>{hinline(line)}</p>')
        i += 1
    html_pages.append(f'<section class="page" aria-label="Page {page_index + 1}">' + ''.join(blocks) + f'<footer>Digital 201 User Manual · {page_index + 1}</footer></section>')
doc.save(output)
css = '''
@page {size:letter; margin:0} *{box-sizing:border-box} body{margin:0;background:#e9eceb;color:#111;font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.22}
.page{width:8.5in;min-height:11in;height:11in;padding:.65in .75in;position:relative;margin:20px auto;background:white;page-break-after:always;overflow:visible}
h1{font-size:23pt;line-height:1.13;margin:0 0 16px;font-weight:700;color:#000} .page:first-child h1{font-size:30pt}
h2{font-size:14pt;line-height:1.2;margin:16px 0 7px;color:#000} p{margin:0 0 9px}.step{padding-left:16px;text-indent:-16px;margin-bottom:7px}
table{width:100%;border-collapse:collapse;table-layout:fixed;font-size:10.5pt;line-height:1.15;margin:8px 0 14px}
th,td{border:1px solid #d9d9d9;padding:7px 8px;vertical-align:middle;text-align:left}th{background:#e8ecef;color:#000}tr:nth-child(odd) td{background:#f7f8f9}
th:first-child,td:first-child{width:28%}.page:first-child th:first-child,.page:first-child td:first-child{width:88%}
footer{position:absolute;bottom:.25in;right:.75in;font-size:9pt;color:#555}
@media print{body{background:white}.page{margin:0;box-shadow:none}.page:last-child{page-break-after:auto}}
'''
html_path = root / 'docs' / 'Digital-201-User-Manual.html'
html_path.write_text('<!doctype html><html lang="en"><meta charset="utf-8"><title>Digital 201 User Manual</title><style>' + css + '</style><body>' + ''.join(html_pages) + '</body></html>', encoding='utf-8')
print(f'Created DOCX and printable HTML with {len(pages)} task sections.')
