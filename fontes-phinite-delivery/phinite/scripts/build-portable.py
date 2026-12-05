from pathlib import Path
import re
root = Path(__file__).resolve().parents[1]
s = (root / 'index.html').read_text()
s = re.sub(r'<link rel="stylesheet" href="([^"]+)">', lambda m: '<style>\n' + (root / m[1]).read_text() + '\n</style>', s)
s = re.sub(r'<script src="([^"]+)"></script>', lambda m: '<script>\n' + (root / m[1]).read_text().replace('</script', '<\\/script') + '\n</script>', s)
(root / 'Phinite-Experience.html').write_text(s)
print('Portable HTML generated:', len(s.encode()), 'bytes')
