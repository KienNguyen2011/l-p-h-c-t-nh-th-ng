"""Count topic cues in local reference PDFs; never copy or print source passages."""

from pathlib import Path
import re
import unicodedata
from pypdf import PdfReader

root = Path(__file__).resolve().parent.parent
source = root / "learning-resources"
if source.parent != root or not source.is_dir():
    raise RuntimeError("Chỉ đọc thư mục learning-resources local của K12.")

terms = {
    "A1": ("phuong trinh", "he phuong trinh"),
    "A2": ("bat phuong trinh", "bat dang thuc"),
    "A3-A4": ("can thuc", "rut gon"),
    "A5-A7": ("ham so", "do thi", "phuong trinh bac hai", "viete"),
    "G": ("hinh hoc", "duong tron", "tam giac", "hinh tru", "hinh non", "hinh cau"),
    "S1-S2": ("thong ke", "tan so", "xac suat"),
}

files = sorted(source.glob("*.pdf"))
if len(files) != 13:
    raise RuntimeError(f"Cần đúng 13 PDF tham khảo, tìm thấy {len(files)}.")
print("Tài liệu | Trang | Trang có text | Mạch có dấu hiệu")
for path in files:
    reader = PdfReader(str(path))
    hits = {topic: 0 for topic in terms}
    readable = 0
    for page in reader.pages:
        raw = page.extract_text() or ""
        if len(raw.strip()) < 20:
            continue
        readable += 1
        text = unicodedata.normalize("NFD", raw.lower())
        text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
        text = re.sub(r"\s+", " ", text.replace("đ", "d"))
        for topic, words in terms.items():
            if any(word in text for word in words):
                hits[topic] += 1
    present = ",".join(f"{topic}:{count}" for topic, count in hits.items() if count)
    print(f"{path.name} | {len(reader.pages)} | {readable} | {present or 'không trích được dấu hiệu'}")
