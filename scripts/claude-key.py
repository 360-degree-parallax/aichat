"""Run locally from aichat. Never pass the key as a command line argument."""
import os
import re
import sys
import tempfile
from pathlib import Path


def save(root, key):
    if not re.fullmatch(r"sk-ant-[A-Za-z0-9_-]{20,}", key):
        raise ValueError("키 형식을 확인하세요.")
    target = root / ".env.local"
    if target.is_symlink():
        raise ValueError("심볼릭 링크에는 저장할 수 없습니다.")
    old = target.read_text(encoding="utf8") if target.exists() else ""
    if re.search(r"(?m)^\s*(?:export\s+)?ANTHROPIC_API_KEY\s*=\s*\S", old):
        raise ValueError("이미 키가 있습니다. 기존 키는 유지했습니다.")
    old = re.sub(r"(?m)^[ \t]*(?:export[ \t]+)?ANTHROPIC_API_KEY[ \t]*=[ \t]*$", "", old)
    with tempfile.NamedTemporaryFile(mode="w", dir=root, encoding="utf8", delete=False, prefix=".env.") as f:
        f.write(old.rstrip("\n") + "\nANTHROPIC_API_KEY=" + key + "\n")
    try:
        os.replace(f.name, target)
    finally:
        Path(f.name).unlink(missing_ok=True)


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    if not (root / "src/lib/combat.ts").exists():
        sys.exit("aichat/scripts 폴더에서 실행해 주세요.")
    try:
        import tkinter as tk
        from tkinter import simpledialog
        window = tk.Tk()
        window.withdraw()
    except Exception:
        import getpass
        import warnings
        warnings.simplefilter("error", getpass.GetPassWarning)
        if not sys.stdin.isatty():
            sys.exit("개인 터미널에서 실행해 주세요.")
        key = getpass.getpass("Claude API key (.env.local): ")
    else:
        key = simpledialog.askstring("FEVER", "Claude API 키 · .env.local에 저장", show="*", parent=window)
        window.destroy()
    if key:
        try:
            save(root, key.strip())
        except ValueError as e:
            sys.exit(str(e))
        print("저장했습니다. 실행 모드는 변경하지 않았습니다.")
