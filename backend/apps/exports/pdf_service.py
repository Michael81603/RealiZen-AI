from io import BytesIO
import textwrap

from .text_service import build_idea_text


def _escape_pdf_string(value: str):
    escaped = value.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    return "".join(ch if 32 <= ord(ch) <= 126 else "?" for ch in escaped)


def _wrap_lines(raw_text: str, width: int = 95):
    wrapped = []
    for line in raw_text.splitlines():
        if not line.strip():
            wrapped.append("")
            continue
        parts = textwrap.wrap(line, width=width, break_long_words=True, replace_whitespace=False)
        wrapped.extend(parts if parts else [""])
    return wrapped


def build_pdf_bytes(idea):
    raw_text = build_idea_text(idea)
    lines = _wrap_lines(raw_text)
    max_lines = 55
    if len(lines) > max_lines:
        lines = lines[: max_lines - 1] + ["[... truncated ...]"]

    commands = ["BT", "/F1 11 Tf", "1 0 0 1 40 800 Tm"]
    first = True
    for line in lines:
        if not first:
            commands.append("0 -14 Td")
        first = False
        commands.append(f"({_escape_pdf_string(line)}) Tj")
    commands.append("ET")

    stream_content = ("\n".join(commands) + "\n").encode("latin-1", errors="replace")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Count 1 /Kids [4 0 R] >>",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents 5 0 R >>",
        b"<< /Length " + str(len(stream_content)).encode("ascii") + b" >>\nstream\n" + stream_content + b"endstream",
    ]

    def render_obj(index: int, content: bytes):
        return f"{index} 0 obj\n".encode("ascii") + content + b"\nendobj\n"

    pdf = b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"
    offsets = [0]
    for idx, obj in enumerate(objects, start=1):
        offsets.append(len(pdf))
        pdf += render_obj(idx, obj)

    xref_offset = len(pdf)
    pdf += f"xref\n0 {len(objects) + 1}\n".encode("ascii")
    pdf += b"0000000000 65535 f \n"
    for offset in offsets[1:]:
        pdf += f"{offset:010d} 00000 n \n".encode("ascii")

    pdf += (
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF".encode(
            "ascii"
        )
    )
    return BytesIO(pdf)
