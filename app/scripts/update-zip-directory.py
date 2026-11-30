from io import BytesIO
from pathlib import Path
from urllib.request import urlopen
from zipfile import ZipFile
import json
import re
import sys

SOURCE = "https://download.geonames.org/export/zip/US.zip"
OUTPUT = Path(__file__).resolve().parent.parent / "data" / "zip-directory.json"


def directory(data):
    records = {}
    with ZipFile(BytesIO(data)) as archive:
        for line in archive.read("US.txt").decode("utf-8").splitlines():
            country, zip_code, city, _, state, *_, lat, lon, accuracy = line.split("\t")
            if country != "US" or not re.fullmatch(r"\d{5}", zip_code) or not city or not state:
                continue
            latitude, longitude = float(lat), float(lon)
            if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
                continue
            score = int(accuracy or 0)
            if zip_code not in records or score > records[zip_code][0]:
                records[zip_code] = (score, [zip_code, f"{city}, {state}", latitude, longitude])
    if len(records) < 40_000:
        raise ValueError(f"Only {len(records)} valid ZIP codes")
    return [record for _, record in sorted(records.values(), key=lambda entry: entry[1][0])]


if len(sys.argv) > 1:
    source = Path(sys.argv[1]).read_bytes()
else:
    with urlopen(SOURCE, timeout=30) as response:
        source = response.read()
rows = directory(source)
OUTPUT.write_text("[\n" + ",\n".join(json.dumps(row, ensure_ascii=False) for row in rows) + "\n]\n", encoding="utf-8")
print(f"Saved {len(rows)} ZIP centers from GeoNames.")
