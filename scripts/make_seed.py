"""Genera el SQL que publica los datos de una extensión en Supabase (se ejecuta en SQL Editor)."""
import json
from pathlib import Path

root = Path(__file__).resolve().parent.parent
data = {name: json.loads((root / f"data/{name}.json").read_text(encoding="utf-8")) for name in ("keys", "taxa")}
body = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
assert "$datos$" not in body

out = root / "supabase/seed/cangrejos.sql"
out.write_text(
    "-- Generado por scripts/make_seed.py. Publica una versión nueva de los datos de cangrejos.\n"
    "insert into public.content_versions (extension_id, version, status, published_at, data)\n"
    "select 'cangrejos', coalesce(max(version), 0) + 1, 'publicada', now(),\n"
    f"$datos${body}$datos$::jsonb\n"
    "from public.content_versions where extension_id = 'cangrejos';\n",
    encoding="utf-8",
    newline="\n",
)
print(out, out.stat().st_size, "bytes")
