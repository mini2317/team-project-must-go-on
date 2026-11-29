"""Build the first-party document kit. Uses python-docx and python-pptx locally."""
import base64
import hashlib
import io
import json
import re
import subprocess
import zipfile
from pathlib import Path

from docx import Document
from docx.shared import Cm, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE, XL_LEGEND_POSITION
from pptx.enum.shapes import MSO_CONNECTOR
from pptx.dml.color import RGBColor as Color
from pptx.util import Inches, Pt as SlidePt

ROOT = Path(__file__).resolve().parents[1]
FONT = "Noto Sans CJK KR"
INK, GRAY, TEAL, LIGHT = "223047", "64748B", "16776D", "F0F5F5"


def stable_zip(data):
    result = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(data)) as source, zipfile.ZipFile(result, "w", zipfile.ZIP_DEFLATED) as out:
        for name in sorted(source.namelist()):
            body = source.read(name)
            if name.endswith(".xlsx"):
                body = stable_zip(body)
            if name == "docProps/core.xml":
                body = re.sub(rb"(<dcterms:(?:created|modified)[^>]*>)[^<]+", rb"\g<1>2026-11-29T00:00:00Z", body)
            info = zipfile.ZipInfo(name, (2026, 11, 29, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            out.writestr(info, body)
    return result.getvalue()


def packed(obj):
    target = io.BytesIO()
    obj.save(target)
    return stable_zip(target.getvalue())


def report(academic=False):
    doc = Document()
    doc.core_properties.title = "학술 보고서 양식" if academic else "프로젝트 보고서 양식"
    doc.core_properties.author = "tmgo"
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.top_margin = sec.bottom_margin = Cm(2.2)
    sec.left_margin = sec.right_margin = Cm(2.3)
    for name in ["Normal", "Title", "Subtitle", "Heading 1", "Heading 2", "Caption"]:
        style = doc.styles[name]
        style.font.name = FONT
        style.element.get_or_add_rPr().get_or_add_rFonts().set(qn("w:eastAsia"), FONT)
        style.font.color.rgb = RGBColor.from_string(INK)
        for border in style.element.xpath("./w:pPr/w:pBdr"):
            border.getparent().remove(border)
    normal = doc.styles["Normal"]
    normal.font.size = Pt(10.5)
    normal.paragraph_format.line_spacing = 1.45
    normal.paragraph_format.space_after = Pt(5)
    for name, size in [("Title", 27), ("Heading 1", 16), ("Heading 2", 12)]:
        style = doc.styles[name]
        style.font.size = Pt(size)
        style.font.bold = True
        style.paragraph_format.space_before = Pt(12)
        style.paragraph_format.space_after = Pt(6)
        style.paragraph_format.keep_with_next = True
    doc.styles["Caption"].font.size = Pt(9)
    doc.styles["Caption"].font.color.rgb = RGBColor.from_string(GRAY)
    doc.add_heading("[보고서 제목]", 0)
    doc.add_paragraph("[팀 이름]  /  [작성일]", "Subtitle")
    doc.add_heading("요약" if academic else "핵심 결론", 1)
    doc.add_paragraph("[독자가 알아야 할 결론과 그 근거를 간결하게 적습니다. 기대효과와 실제 결과를 구분합니다.]")
    headings = (["1. 문제와 연구 질문", "2. 방법", "3. 결과", "4. 해석과 결론"] if academic else
                ["1. 해결할 문제", "2. 선택한 해결법", "3. 확인한 결과", "4. 결론과 필요한 판단"])
    for h in headings[:2]:
        doc.add_heading(h, 1)
        doc.add_paragraph("[이 절의 핵심을 먼저 쓰고, 필요한 설명과 출처를 덧붙입니다.]")
    doc.add_heading(headings[2], 1)
    table = doc.add_table(rows=1, cols=3)
    table.autofit = False
    for cell, text in zip(table.rows[0].cells, ["비교 기준", "기존 방식", "제안 방식"]):
        cell.text = text
        shade = OxmlElement("w:shd")
        shade.set(qn("w:fill"), "EDF2F5")
        cell._tc.get_or_add_tcPr().append(shade)
        for run in cell.paragraphs[0].runs:
            run.bold = True
    for row in [["[지표와 단위]", "[확인한 값]", "[확인한 값]"], ["[조건이나 비용]", "[조건]", "[조건]"]]:
        for cell, text in zip(table.add_row().cells, row):
            cell.text = text
    for row in table.rows:
        cant_split = OxmlElement("w:cantSplit")
        row._tr.get_or_add_trPr().append(cant_split)
        for cell in row.cells:
            cell.width = Cm(5.4)
    header = OxmlElement("w:tblHeader")
    table.rows[0]._tr.get_or_add_trPr().append(header)
    doc.add_paragraph("표 1. [무엇을 어떤 조건에서 비교했는지와 출처]", "Caption")
    doc.add_heading(headings[3], 1)
    doc.add_paragraph("[청중에게 의미 있는 이점과 선택에 영향을 주는 비용을 설명합니다. 요청 목적에 맞춰 마무리합니다.]")
    doc.add_heading("참고 자료", 1)
    doc.add_paragraph("[실제로 사용한 자료의 제목, 작성자, 날짜, URL 또는 문헌 정보]")
    footer = sec.footer.paragraphs[0]
    footer.alignment = 2
    field = OxmlElement("w:fldSimple")
    field.set(qn("w:instr"), "PAGE")
    footer._p.append(field)
    return packed(doc)


def presentation(technical=False):
    prs = Presentation()
    prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
    accent = "2858A5" if technical else TEAL

    def text(slide, value, x, y, w, h, size=22, bold=False, color=INK):
        box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
        tf = box.text_frame
        tf.word_wrap = True
        tf.margin_left = tf.margin_right = 0
        tf.margin_top = tf.margin_bottom = 0
        for i, line in enumerate(value.split("\n")):
            p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
            p.text = line
            p.font.name, p.font.size = FONT, SlidePt(size)
            p.font.bold, p.font.color.rgb = bold, Color.from_string(color)
        return box

    def slide(title):
        s = prs.slides.add_slide(prs.slide_layouts[6])
        s.background.fill.solid()
        s.background.fill.fore_color.rgb = Color(255, 255, 255)
        text(s, title, .65, .5, 12, 1, 30, True)
        text(s, str(len(prs.slides)), 12, 7.04, .55, .25, 11, color=GRAY)
        return s

    s = slide("[발표 제목]")
    text(s, "[청중이 기억할 핵심 결론]", .7, 2.3, 11.8, 1.8, 40, True, accent)
    text(s, "[팀 이름]  /  [발표일]", .7, 5.9, 11, .5, 18, color=GRAY)
    s = slide("[어떤 문제를 왜 해결해야 하는가]")
    text(s, "[누구의 어떤 상황인가]", .7, 2, 5.4, .7, 24, True)
    text(s, "[현재 겪는 불편을 구체적으로 설명]", .7, 3, 5.4, 2, 22)
    text(s, "[관찰 또는 근거]", 7, 2, 5.4, .7, 24, True, accent)
    text(s, "[문제를 보여주는 자료를 배치]", 7, 3, 5.4, 2, 22)
    text(s, "출처: [실제 사용한 자료]", .7, 6.6, 11.5, .3, 12, color=GRAY)
    s = slide("[해결법은 어떤 순서로 작동하는가]")
    for i, label in enumerate(["[입력]", "[처리]", "[결과]"]):
        x = .7 + i * 4.15
        text(s, f"0{i+1}", x, 2.1, 1, .6, 25, True, accent)
        text(s, label, x, 3, 3.6, .8, 26, True)
        text(s, "[이 단계에서 일어나는 일]", x, 4.1, 3.5, 1.5, 21)
        if i < 2:
            c = s.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x+3.1), Inches(3.3), Inches(x+3.9), Inches(3.3))
            c.line.color.rgb, c.line.width = Color.from_string(GRAY), SlidePt(1.5)
    s = slide("[같은 기준에서 무엇이 다른가]")
    table = s.shapes.add_table(4, 3, Inches(.7), Inches(2), Inches(11.9), Inches(3.7)).table
    table.columns[0].width, table.columns[1].width, table.columns[2].width = Inches(3.5), Inches(4.2), Inches(4.2)
    rows = [["비교 기준", "기존 방식", "제안 방식"], ["[효과]", "[근거 있는 설명]", "[근거 있는 설명]"],
            ["[비용·조건]", "[확인한 조건]", "[확인한 조건]"], ["[적합한 상황]", "[상황]", "[상황]"]]
    for r, row in enumerate(rows):
        for col, value in enumerate(row):
            cell = table.cell(r, col)
            cell.text = value
            cell.fill.solid()
            cell.fill.fore_color.rgb = Color.from_string("EDF2F5" if r == 0 else "FFFFFF")
            cell.margin_left, cell.margin_top = Inches(.15), Inches(.12)
            for p in cell.text_frame.paragraphs:
                p.font.name, p.font.size, p.font.bold = FONT, SlidePt(20), r == 0
                p.font.color.rgb = Color.from_string(INK)
    s = slide("[비교 결과가 의미하는 것]")
    data = CategoryChartData()
    data.categories = ["예시 A", "예시 B"]
    data.add_series("예시 값 — 실제 데이터로 교체", (1, 2))
    chart = s.shapes.add_chart(XL_CHART_TYPE.COLUMN_CLUSTERED, Inches(.7), Inches(1.9), Inches(7.5), Inches(4.4), data).chart
    chart.has_legend = False
    chart.chart_style = 10
    chart.value_axis.tick_labels.font.size = SlidePt(16)
    chart.category_axis.tick_labels.font.size = SlidePt(16)
    chart.series[0].format.fill.solid()
    chart.series[0].format.fill.fore_color.rgb = Color.from_string(accent)
    text(s, "[결과 해석]", 8.8, 2, 3.7, .6, 24, True, accent)
    text(s, "[지표의 뜻과 차이를 설명]\n[청중의 판단에 주는 의미]", 8.8, 3, 3.7, 2.7, 22)
    text(s, "예시 차트입니다. 실제 값·축 단위·표본·출처로 교체하거나 삭제합니다.", .7, 6.6, 11.8, .35, 12, color=GRAY)
    s = slide("[결론과 필요한 판단]")
    text(s, "[가장 중요한 결론]", .7, 2.1, 11.6, 1.2, 34, True, accent)
    text(s, "[이점과 적용 조건을 간결하게 설명]\n[필요한 경우에만 다음 행동이나 선택 요청]", .7, 3.8, 11.6, 2, 25)
    return packed(prs)


TYPST = '''#let report(title: "", authors: "", academic: false, body) = {
  set document(title: title, author: authors)
  set page(paper: "a4", margin: (x: 23mm, y: 22mm), numbering: "1")
  set text(font: ("Noto Sans CJK KR", "Apple SD Gothic Neo", "Malgun Gothic"), size: if academic { 10pt } else { 10.5pt }, lang: "ko")
  set par(leading: 0.7em, justify: true)
  set heading(numbering: "1.1")
  show heading: it => block(above: 1.5em, below: 0.7em, text(fill: rgb("223047"), it))
  set table(stroke: 0.4pt + rgb("cbd5e1"), inset: 8pt, fill: (x, y) => if y == 0 { rgb("edf2f5") })
  align(left, text(size: 26pt, weight: "bold", title))
  if authors != "" { block(above: 8pt, below: 18pt, text(fill: rgb("64748b"), authors)) }
  body
}
'''


def main():
    files = {"SKILL.md": (ROOT / "public/tmgo-document-writing.md").read_bytes(), "report.typ": TYPST.encode()}
    styles = json.loads(subprocess.check_output(["node", "--input-type=module", "-e",
        "import {DOCUMENT_STYLES} from './functions/document-styles.mjs'; console.log(JSON.stringify(DOCUMENT_STYLES))"], cwd=ROOT))
    for id, style in styles.items():
        name = id + (".docx" if style["kind"] == "report" else ".pptx")
        files[name] = report(id == "academic-report") if style["kind"] == "report" else presentation(id == "technical-presentation")
        style["template"] = name
    result = {"version": "1", "styles": styles, "files": {
        name: {"sha256": hashlib.sha256(data).hexdigest(), "data": base64.b64encode(data).decode()}
        for name, data in files.items()}}
    data = (json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n").encode()
    (ROOT / "public/tmgo-document-kit-v1.json").write_bytes(data)
    runner = ROOT / "public/tmgo-document-runner.mjs"
    text = runner.read_text()
    text = re.sub(r"DOCUMENT_KIT_SHA='[^']*'", "DOCUMENT_KIT_SHA='" + hashlib.sha256(data).hexdigest() + "'", text)
    runner.write_text(text)
    spec = ROOT / "functions/document-styles.mjs"
    spec.write_text(re.sub(r"sha256:'[^']*'", "sha256:'" + hashlib.sha256(data).hexdigest() + "'", spec.read_text()))
    print(f"Document kit: {len(files)} files, {len(data)} bytes, SHA256 {hashlib.sha256(data).hexdigest()}")


if __name__ == "__main__":
    main()
